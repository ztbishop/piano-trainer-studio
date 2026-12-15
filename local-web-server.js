// Local static server for Piano Trainer web app
// Serves the project web root and, for Wi-Fi launchers, a connection info page.

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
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
  const interfaces = os.networkInterfaces();
  const results = [];

  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name] || [];
    for (const entry of entries) {
      if (!entry || entry.internal) continue;
      if (entry.family !== "IPv4") continue;
      results.push({ name, address: entry.address, url: `http://${entry.address}:${port}/` });
    }
  }

  const seen = new Set();
  return results.filter((item) => {
    if (seen.has(item.address)) return false;
    seen.add(item.address);
    return true;
  });
}

function renderConnectionInfoPage(port) {
  const lanEntries = getLanAddresses(port);
  const localhostUrl = `http://127.0.0.1:${port}/`;
  const lanPrimaryUrl = lanEntries.length ? lanEntries[0].url : "LAN address unavailable";
  const lanList = lanEntries.length
    ? lanEntries.map((entry) => `\n        <li><strong>${entry.name}</strong>: <code>${entry.url}</code></li>`).join("")
    : "\n        <li>No LAN IPv4 address detected. Make sure Wi-Fi is connected.</li>";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Piano Trainer - iPad Connection</title>
  <style>
    body {
      margin: 0;
      font-family: Arial, sans-serif;
      background: #101216;
      color: #f3f4f6;
      line-height: 1.5;
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
      padding: 24px;
    }
    .card {
      background: #1a1f27;
      border: 1px solid #2d3748;
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 16px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.25);
    }
    h1, h2 { margin-top: 0; }
    code {
      display: inline-block;
      padding: 6px 8px;
      border-radius: 8px;
      background: #0b0f14;
      color: #7dd3fc;
      word-break: break-all;
    }
    li { overflow-wrap: anywhere; }
    .primary code {
      font-size: clamp(.875rem, 4.5vw, 1.15rem);
      color: #86efac;
    }
    @media (max-width: 400px) {
      .wrap, .card { padding: 12px; }
      .card ul { padding-left: 16px; }
    }
    a {
      color: #7dd3fc;
    }
    ol, ul { padding-left: 1.25rem; }
    .muted { color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card primary">
      <h1>Open this on your iPad</h1>
      <p class="muted">Connect both devices to the same Wi-Fi network. For a MIDI piano, enter this address in MIDIWeb on your iPad. For the on-screen keys, you can also use Safari.</p>
      <p><code>${lanPrimaryUrl}</code></p>
    </div>

    <div class="card">
      <h2>Available LAN addresses</h2>
      <ul>${lanList}
      </ul>
    </div>

    <div class="card">
      <h2>This computer only</h2>
      <p>Use this address only on the computer running the launcher.</p>
      <p><code>${localhostUrl}</code></p>
      <p><a href="/">Open Piano Trainer on this computer</a></p>
    </div>

    <div class="card">
      <h2>Quick checklist</h2>
      <ol>
        <li>Keep the Wi-Fi launcher window open on your computer.</li>
        <li>Include <code>http://</code> and the port number. If the first address fails, try another LAN address above.</li>
        <li>In MIDIWeb, choose your keyboard in Settings → MIDI Setup → MIDI In. <a href="/README.html#ipad-and-iphone">iPad and iPhone guide</a></li>
      </ol>
    </div>
  </div>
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
    const parsed = url.parse(requestPath);
    pathname = decodeURIComponent(parsed.pathname || "/");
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
  if (req.url === '/desktop/audiveris') {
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
function openBrowser(localhostUrl) {
  const { spawn } = require("node:child_process");
  const windows = process.platform === "win32";
  const command = windows ? "powershell.exe" : "open";
  const args = windows
    ? ["-NoProfile", "-WindowStyle", "Hidden", "-Command", `Start-Process '${localhostUrl}'`]
    : [localhostUrl];
  const child = spawn(command, args, { stdio: "ignore", windowsHide: true });
  const manual = () => console.log(`Open this address in your browser: ${localhostUrl}`);
  child.once("error", manual);
  child.once("exit", code => { if (code !== 0) manual(); });
}

function onListening() {
  const { port } = server.address();
  const localhostUrl = `http://127.0.0.1:${port}/`;

  console.log(`Piano Trainer app server listening on http://${HOST}:${port}`);
  console.log(`Serving site files from ${SITE_DIR}`);
  console.log(`Host computer access: ${localhostUrl}`);

  if (HOST === "0.0.0.0") {
    const lanUrls = getLanAddresses(port).map((entry) => entry.url);
    if (lanUrls.length) {
      console.log("LAN access:");
      lanUrls.forEach((lanUrl) => console.log(`  ${lanUrl}`));
      console.log(`Connection info page: ${localhostUrl}connection-info`);
    } else {
      console.log("LAN access unavailable: no non-internal IPv4 address detected.");
    }
  }
  if (process.argv.includes("--open")) openBrowser(localhostUrl);
}

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  console.error("Choose a valid port for PIANO_TRAINER_APP_PORT or remove the override to use 5500.");
  process.exitCode = 1;
} else {
  server.listen(PORT, HOST, onListening);
}
