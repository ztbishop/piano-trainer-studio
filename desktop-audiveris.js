// Optional loopback-only PDF conversion for the desktop launcher.
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const execute = promisify(execFile);
let busy = false;

async function findAudiveris() {
  const name = process.platform === 'win32' ? 'Audiveris.exe' : 'audiveris';
  const candidates = process.env.PIANO_TRAINER_AUDIVERIS ? [process.env.PIANO_TRAINER_AUDIVERIS] : [
    ...(process.platform === 'win32' ? [path.join(process.env.ProgramFiles || 'C:/Program Files', 'Audiveris', name)] : []),
    ...(process.platform === 'darwin' ? ['/Applications/Audiveris.app/Contents/MacOS/Audiveris',
      path.join(os.homedir(), 'Applications/Audiveris.app/Contents/MacOS/Audiveris')] : []),
    ...(process.env.PATH || '').split(path.delimiter).filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, name))
  ];
  for (const file of candidates) {
    if (!path.isAbsolute(file)) continue;
    try {
      await fs.access(file, constants.X_OK);
      if ((await fs.stat(file)).isFile()) return file;
    } catch { /* Try the next installation location. */ }
  }
  return null;
}

async function readExports(folder) {
  const files = [];
  for (const entry of await fs.readdir(folder, {withFileTypes:true})) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) files.push(...await readExports(file));
    else if (entry.isFile() && /\.mxl$/i.test(entry.name)) files.push(file);
  }
  return files.sort((a,b) => a.localeCompare(b, 'en', {numeric:true}));
}

async function handleAudiveris(req, res, host, port) {
  function reply(status, data) {
    if (res.destroyed) return;
    res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  }
  const authority = req.headers.host;
  const local = ['localhost', '127.0.0.1'].some(h => authority === (port === 80 ? h : h+':'+port));
  if (host !== '127.0.0.1' || !local || req.headers['x-piano-trainer'] !== 'audiveris' ||
      (req.method === 'POST' && req.headers.origin !== 'http://'+authority)) return reply(403, {error:'Desktop access only.'});
  if (!['GET','POST'].includes(req.method)) return reply(405, {error:'Unsupported method.'});
  const binary = await findAudiveris();
  if (req.method === 'GET') return reply(200, {desktop:true, installed:!!binary});
  if (!binary) return reply(503, {error:'Install Audiveris on this computer and try again. See the desktop setup in the README.'});
  if (busy) return reply(409, {error:'Another PDF is being analyzed. Try again when it finishes.'});
  const length = Number(req.headers['content-length']);
  if (req.headers['content-type'] !== 'application/pdf' || !(length > 0 && length <= 100*1024*1024))
    return reply(400, {error:'Choose a PDF up to 100 MB, or import an MXL exported in Audiveris.'});
  busy = true;
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  let directory;
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (!bytes.subarray(0,1024).includes('%PDF-')) return reply(400, {error:'The attachment is not a PDF.'});
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'piano-audiveris-'));
    const input = path.join(directory, 'score.pdf');
    await fs.writeFile(input, bytes);
    await execute(binary, ['-batch','-transcribe','-export','-output',directory,'--',input], {
      cwd:directory, windowsHide:true, signal:controller.signal, timeout:30*60*1000, maxBuffer:8*1024*1024
    });
    const files = await readExports(directory);
    if (!files.length) return reply(422, {error:'Audiveris found no exportable music. Open the PDF in Audiveris to review it.'});
    const movements = [];
    let total = 0;
    for (const file of files) {
      total += (await fs.stat(file)).size;
      if (total > 32*1024*1024) return reply(413, {error:'The exports are too large. Export a movement in Audiveris and import it separately.'});
      movements.push({name:path.basename(file), data:await fs.readFile(file, 'base64')});
    }
    reply(200, {movements});
  } catch (error) {
    if (!controller.signal.aborted) {
      console.error('Audiveris conversion:', String(error.stderr || error.message).slice(-1600));
      reply(422, {error:'Audiveris could not finish this PDF. Check the launcher window or open the PDF in Audiveris.'});
    }
  } finally {
    try { if (directory) await fs.rm(directory, {recursive:true, force:true, maxRetries:3}); }
    catch (error) { console.error('Could not clean the temporary Audiveris folder:', error.message); }
    busy = false;
  }
}

module.exports = {handleAudiveris};
