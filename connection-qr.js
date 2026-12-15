// A launcher URL is at most 29 ASCII bytes (IPv4 and a five-digit port).
// QR Model 2, version 3-M: 29 × 29 modules, one block, up to 42 bytes.
const SIZE = 29;
const DATA = 44;
const PARITY = 26;

// GF(256) multiplication modulo x^8 + x^4 + x^3 + x^2 + 1.
function multiply(a, b) {
  let product = 0;
  while (b) {
    if (b & 1) product ^= a;
    a <<= 1;
    if (a & 256) a ^= 0x11d;
    b >>= 1;
  }
  return product;
}

// Reed-Solomon generator, highest degree first, with roots 2^0 ... 2^25.
const generator = [1];
for (let i = 0, root = 1; i < PARITY; i++, root = multiply(root, 2)) {
  generator.push(0);
  for (let j = generator.length - 1; j > 0; j--) {
    generator[j] ^= multiply(generator[j - 1], root);
  }
}

function codewords(text) {
  const bytes = Buffer.from(text);
  if (bytes.length > DATA - 2) throw RangeError("Connection address too long");
  // Byte mode (0100), eight-bit byte count, payload, four zero terminator bits.
  const data = [0x40 | (bytes.length >> 4)];
  let carry = (bytes.length & 15) << 4;
  for (const byte of bytes) {
    data.push(carry | (byte >> 4));
    carry = (byte & 15) << 4;
  }
  data.push(carry);
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);

  const dividend = data.concat(Array(PARITY).fill(0));
  for (let i = 0; i < DATA; i++) {
    const leading = dividend[i];
    for (let j = 0; j <= PARITY; j++) dividend[i + j] ^= multiply(leading, generator[j]);
  }
  return data.concat(dividend.slice(DATA));
}

const masks = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
];

function matrix(words, mask) {
  const rows = Array.from({length: SIZE}, () => Array(SIZE).fill(null));
  for (let i = 0; i < SIZE; i++) rows[i][6] = rows[6][i] = 1 - i % 2;
  // Three finder patterns with white separators and one alignment pattern.
  function rings(cx, cy, radius) {
    for (let y = Math.max(0, cy - radius); y <= Math.min(SIZE - 1, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x <= Math.min(SIZE - 1, cx + radius); x++) {
        const distance = Math.max(Math.abs(x - cx), Math.abs(y - cy));
        rows[y][x] = Number(radius === 4 ? distance === 3 || distance <= 1 : distance !== 1);
      }
    }
  }
  rings(3, 3, 4);
  rings(SIZE - 4, 3, 4);
  rings(3, SIZE - 4, 4);
  rings(22, 22, 2);

  // Write both copies of the BCH-protected format bits. Level M is 00.
  let remainder = mask << 10;
  for (let i = 12; i >= 10; i--) {
    if (remainder & (1 << i)) remainder ^= 0x537 << (i - 10);
  }
  const format = ((mask << 10) | remainder) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = (format >> i) & 1;
    if (i < 8) {
      rows[i < 6 ? i : i + 1][8] = rows[8][SIZE - 1 - i] = bit;
    } else {
      rows[8][i === 8 ? 7 : 14 - i] = rows[SIZE - 15 + i][8] = bit;
    }
  }
  rows[SIZE - 8][8] = 1;

  // Zigzag through pairs of columns from bottom right, skipping fixed modules.
  let index = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) {
      const y = up ? SIZE - 1 - i : i;
      for (let x = right; x >= right - 1; x--) {
        if (rows[y][x] !== null) continue;
        const word = words[index >> 3] ?? 0; // Seven zero remainder bits in version 3.
        const bit = (word >> (7 - index % 8)) & 1;
        rows[y][x] = bit ^ Number(masks[mask](x, y));
        index++;
      }
    }
  }
  return rows;
}

function penalty(rows) {
  let score = 0, dark = 0;
  // Long single-color runs and finder-like patterns, in both directions.
  function line(bits) {
    let run = 0, pattern = 0;
    for (let i = 0; i < SIZE; i++) {
      run = bits[i] === bits[i - 1] ? run + 1 : 1;
      if (run >= 5) score += run === 5 ? 3 : 1;
      pattern = ((pattern << 1) | bits[i]) & 0x7ff;
      if (i >= 10 && (pattern === 0b10111010000 || pattern === 0b00001011101)) score += 40;
    }
  }
  for (let y = 0; y < SIZE; y++) {
    line(rows[y]);
    line(rows.map(row => row[y]));
    for (let x = 0; x < SIZE; x++) {
      const bit = rows[y][x];
      dark += bit;
      if (x && y && bit === rows[y][x - 1] && bit === rows[y - 1][x] && bit === rows[y - 1][x - 1]) score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs(20 * dark / (SIZE * SIZE) - 10));
}

function qrSvg(text) {
  const words = codewords(text);
  let best, lowest = Infinity;
  for (let mask = 0; mask < masks.length; mask++) {
    const candidate = matrix(words, mask);
    const cost = penalty(candidate);
    if (cost < lowest) {
      best = candidate;
      lowest = cost;
    }
  }
  // Include a four-module quiet zone. Only numeric path coordinates enter SVG.
  let path = "";
  for (const [y, row] of best.entries()) {
    for (let x = 0; x < SIZE; x++) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x++;
      path += `M${start + 4} ${y + 4}h${x - start + 1}v1H${start + 4}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" width="259" height="259" shape-rendering="crispEdges" aria-hidden="true"><rect width="37" height="37" fill="white"/><path fill="black" d="${path}"/></svg>`;
}

module.exports = {qrSvg};
