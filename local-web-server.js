// Local static server for Piano Trainer web app
// Serves the project web root and, for Wi-Fi launchers, a connection info page.

const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("node:url");
const os = require("os");

const HOST = process.env.PIANO_TRAINER_APP_HOST || "127.0.0.1";
const PORT = process.env.PIANO_TRAINER_APP_PORT ? Number(process.env.PIANO_TRAINER_APP_PORT) : 5500;
const SITE_DIR = __dirname;
const REAL_SITE_DIR = fs.realpathSync(SITE_DIR);
const ALLOWED_ROOT_PATHS = new Set([
  "index.html",
  "style.css",
  "assets",
  "docs",
  "js",
  "favicon.ico",
  "version.json",
  "README.html",
  "README.md",
  "quick-start.html",
  "site.webmanifest"
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".mxl": "application/vnd.recordare.musicxml+xml",
  ".musicxml": "application/vnd.recordare.musicxml+xml",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".symbols": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4"
};

function send(res, status, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function getLanAddresses(port) {
  const { isIPv4 } = require("node:net");
  const interfaces = os.networkInterfaces();
  const results = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries || []) {
      if (!entry || entry.internal || (entry.family !== "IPv4" && entry.family !== 4)) continue;
      if (!isIPv4(entry.address)) continue;
      if (entry.address === "0.0.0.0" || entry.address.startsWith("127.")) continue;
      results.push({ name, address: entry.address, url: `http://${entry.address}:${port}/` });
    }
  }

  // Prefer a named Wi-Fi adapter when available. macOS may only report "en0".
  const wifi = ({name}) => /wi[ -]?fi|wireless|wlan/i.test(name);
  results.sort((a, b) => Number(wifi(b)) - Number(wifi(a)));
  const seen = new Set();
  return results.filter((item) => {
    if (seen.has(item.address)) return false;
    seen.add(item.address);
    return true;
  });
}

function addressCard({name, url}) {
  const { qrSvg } = require("./connection-qr");
  const label = name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<figure class="address">
    ${qrSvg(url)}
    <figcaption><strong>${label}</strong><code>${url}</code></figcaption>
  </figure>`;
}

function renderConnectionInfoPage(port) {
  const wifi = HOST === "0.0.0.0";
  const [primary, ...others] = wifi ? getLanAddresses(port) : [];
  const localhostUrl = `http://127.0.0.1:${port}/`;
  const unavailable = wifi
    ? "No LAN IPv4 address detected. Connect this computer to your network, then refresh this page."
    : "The desktop launcher only serves this computer. Stop it and start Piano Trainer – iPad (Wi-Fi) to connect another device.";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Connect your iPad over Wi-Fi · Piano Trainer Studio</title>
  <link rel="icon" href="/assets/icons/favicon.ico">
  <link rel="stylesheet" href="/assets/guide.css">
  <style>
    header nav, main { max-width: 65rem; }
    main { display: block; padding-block: clamp(1.4rem, 5vw, 3.5rem); }
    h1 { margin-top: 0; }
    .connect, .other { display: grid; gap: 1.25rem; }
    .connect { margin-top: 2rem; align-items: center; grid-template-columns: minmax(0, 1fr); }
    .other { grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); }
    .other .address:only-child { max-width: 23rem; }
    .address {
      margin: 0;
      padding: 1.1rem .6rem;
      border: 1px solid var(--border);
      background: var(--subtle);
      border-radius: 1rem;
      text-align: center;
      overflow-wrap: anywhere;
      break-inside: avoid;
    }
    .address svg {
      display: block;
      margin: 0 auto .75rem;
      max-width: 100%;
      height: auto;
      border-radius: .5rem;
      forced-color-adjust: none;
    }
    .address code {
      display: block;
      background: none;
      color: var(--ink);
      font-size: clamp(.875rem, 3.8vw, 1rem);
      user-select: all;
    }
    .instructions { margin: 0; }
    .instructions li + li { margin-top: 1rem; }
    .instructions li::marker { font-size: 1.1rem; }
    .instructions strong { display: block; }
    footer { margin-top: 2rem; color: var(--muted); font-size: .93rem; overflow-wrap: anywhere; }
    @media (min-width: 720px) {
      .connect { grid-template-columns: minmax(20rem, 23rem) 1fr; gap: clamp(2rem, 5vw, 4rem); }
    }
  </style>
</head>
<body>
  <header>
    <nav aria-label="Piano Trainer Studio">
      <a class="brand" href="/"><img src="/assets/icons/icon-192.png" alt="" width="36" height="36">Piano Trainer Studio</a>
      <a class="launch" href="/">Open trainer on this computer <span aria-hidden="true">→</span></a>
    </nav>
  </header>
  <main>
    <h1>Connect your iPad over Wi-Fi</h1>
    ${primary ? `<p>Open the copy of Piano Trainer running on this computer. Connect both devices to the same trusted Wi-Fi network and leave the launcher window open.</p>
    <div class="connect">
      ${addressCard(primary)}
      <ol class="instructions">
        <li><strong>Scan the QR code</strong>Point your iPad camera at the code and tap the link. You can also type the full address below the code.</li>
        <li><strong>Choose how to play</strong>Use the on-screen keys in your browser. For a MIDI piano, copy the address into MIDIWeb and select your piano under <b>Settings → MIDI Setup → MIDI In</b>.</li>
        <li><strong>Open a score on your iPad</strong>Try a demo or open a file. Your computer’s library and settings stay on the computer.</li>
      </ol>
    </div>` : `<p>${unavailable}</p>`}
    ${others.length ? `<h2>Other addresses</h2>
    <p>If the first link doesn’t open the trainer, scan another code below.</p>
    <div class="other">${others.map(addressCard).join("\n")}</div>` : ""}
    <footer>
      <a href="/README.html#connect-your-tablet">Tablet setup and MIDIWeb guide</a>
      <p>On this computer only <code>${localhostUrl}</code></p>
    </footer>
  </main>
</body>
</html>`;
}

function isWithinSite(root, filePath) {
  const relative = path.relative(root, filePath);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function safeResolve(requestPath) {
  let pathname;
  try {
    const authority = /^https?:\/\/[^/?#\\]*/i.exec(requestPath);
    if (authority) {
      // Validate absolute-form HTTP requests while keeping the original path.
      new URL(authority[0]);
      requestPath = requestPath.slice(authority[0].length);
    }
    // An opaque URL path keeps dot segments for the filesystem containment check below.
    const parsed = new URL(`request:_${requestPath}`);
    pathname = decodeURIComponent(parsed.pathname.slice(1) || "/");
  } catch {
    return { type: "bad-request" };
  }
  if (pathname.includes("\0")) return { type: "bad-request" };
  // Treat URL and Windows separators alike before checking containment/allowlisting.
  pathname = pathname.replace(/\\/g, "/");

  if (pathname === "/connection-info") {
    return { type: "connection-info" };
  }

  if (pathname === "/") pathname = "/index.html";

  const relativePath = pathname.replace(/^\/+/, "");
  const topLevel = relativePath.split("/")[0];
  if (!ALLOWED_ROOT_PATHS.has(topLevel)) return null;

  const fullPath = path.resolve(SITE_DIR, relativePath);
  if (!isWithinSite(SITE_DIR, fullPath)) return null;
  const resolvedTopLevel = path.relative(SITE_DIR, fullPath).split(path.sep)[0];
  if (!ALLOWED_ROOT_PATHS.has(resolvedTopLevel)) return null;

  return { type: "file", fullPath };
}

const server = http.createServer((req, res) => {
  if (req.url === '/desktop/audiveris' || req.url === '/desktop/homr') {
    require('./desktop-audiveris').handleAudiveris(req, res, HOST, req.socket.localPort).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    return;
  }
  const resolved = safeResolve(req.url || "/");
  if (!resolved) return send(res, 404, "Not found");
  if (resolved.type === "bad-request") return send(res, 400, "Bad request");

  if (resolved.type === "connection-info") {
    return send(res, 200, renderConnectionInfoPage(req.socket.localPort), "text/html; charset=utf-8");
  }

  const filePath = resolved.fullPath;
  fs.stat(filePath, (err, stats) => {
    if (err || !stats) return send(res, 404, "Not found");

    let finalPath = filePath;
    if (stats.isDirectory()) finalPath = path.join(filePath, "index.html");

    // Check the actual file too, including directory indexes and junction/symlink targets.
    fs.realpath(finalPath, (realErr, realPath) => {
      if (realErr || !isWithinSite(REAL_SITE_DIR, realPath)) return send(res, 404, "Not found");
      fs.readFile(realPath, (readErr, data) => {
        if (readErr) return send(res, 404, "Not found");
        if (HOST === "0.0.0.0" && filePath === path.join(SITE_DIR, "version.json")) {
          res.setHeader("X-Piano-Trainer-WiFi", "1");
        }
        const ext = path.extname(finalPath).toLowerCase();
        const type = MIME_TYPES[ext] || "application/octet-stream";
        send(res, 200, data, type);
      });
    });
  });
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. If Live Server is running, use http://127.0.0.1:${PORT}/ or stop Live Server before using this launcher. No existing server was stopped. For LAN access, stop Live Server and run the Wi-Fi launcher.`);
  } else {
    console.error(`Could not start Piano Trainer: ${error.message}`);
  }
  process.exitCode = 1;
});

// Only the desktop and Wi-Fi shortcuts request a browser. An occupied port
// must never send the user to a different server that happens to be there.
function minimizeLauncherTerminal() {
  const tty = process.env.PIANO_TRAINER_LAUNCHER_TTY;
  if (process.platform !== "darwin" || process.env.TERM_PROGRAM !== "Apple_Terminal" || !tty?.startsWith("/dev/")) return;

  // Only minimize the launcher's own window, and leave shared tabbed windows alone.
  const script = `on run arguments
    tell application id "com.apple.Terminal"
      repeat with launcherWindow in windows
        if (count tabs of launcherWindow) is 1 then
          if (tty of tab 1 of launcherWindow) is (item 1 of arguments) then
            set miniaturized of launcherWindow to true
            return
          end if
        end if
      end repeat
    end tell
  end run`;
  const { spawn } = require("node:child_process");
  spawn("/usr/bin/osascript", ["-e", script, tty], { stdio: "ignore" }).once("error", () => {});
}

function openBrowser(localhostUrl, onOpened) {
  const { spawn } = require("node:child_process");
  const windows = process.platform === "win32";
  const command = windows ? "powershell.exe" : "open";
  const args = windows
    ? ["-NoProfile", "-WindowStyle", "Hidden", "-Command", `Start-Process '${localhostUrl}'`]
    : [localhostUrl];
  const child = spawn(command, args, { stdio: "ignore", windowsHide: true });
  const manual = () => console.log(`Open this address in your browser: ${localhostUrl}`);
  child.once("error", manual);
  child.once("exit", code => {
    if (code === 0) onOpened?.();
    else manual();
  });
}

function onListening() {
  const { port } = server.address();
  const localhostUrl = `http://127.0.0.1:${port}/`;
  const startUrl = HOST === "0.0.0.0" ? localhostUrl + "connection-info" : localhostUrl;

  console.log(`Piano Trainer app server listening on http://${HOST}:${port}`);
  console.log(`Serving site files from ${SITE_DIR}`);
  console.log(`Host computer access: ${localhostUrl}`);

  if (HOST === "0.0.0.0") {
    const lanUrls = getLanAddresses(port).map((entry) => entry.url);
    if (lanUrls.length) {
      console.log("LAN access:");
      lanUrls.forEach((lanUrl) => console.log(`  ${lanUrl}`));
    } else {
      console.log("LAN access unavailable: no non-internal IPv4 address detected.");
    }
    console.log(`Connection info page: ${startUrl}`);
  }
  if (process.argv.includes("--open")) {
    if (process.stdin.isTTY) {
      console.log("Press Enter to reopen this address. Press Ctrl+C to stop the server.");
      const input = require("node:readline").createInterface({ input: process.stdin, output: process.stdout });
      input.on("line", line => { if (line === "") openBrowser(startUrl); });
      server.once("close", () => input.close());
    }
    openBrowser(startUrl, minimizeLauncherTerminal);
  }
}

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  console.error("Choose a valid port for PIANO_TRAINER_APP_PORT or remove the override to use 5500.");
  process.exitCode = 1;
} else {
  server.listen(PORT, HOST, onListening);
}
