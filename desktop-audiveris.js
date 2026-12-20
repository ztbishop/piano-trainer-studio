// Optional loopback-only PDF conversion for the desktop launcher.
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const execute = promisify(execFile);
const {findHomr,runHomr} = require('./desktop-homr');
let activeJob;

// Read only complete new log lines. Some Windows installers keep the EXE's console silent.
async function updateProgress(job) {
  if (!job.directory) return;
  if (!job.log) {
    const name = (await fs.readdir(job.directory)).find(n => /^score-.*\.log$/i.test(n));
    if (!name) return;
    job.log = path.join(job.directory,name);
  }
  const log = await fs.open(job.log,'r');
  try {
    const buffer = Buffer.alloc(64*1024);
    let partial = '';
    for (;;) {
      const {bytesRead} = await log.read(buffer,0,buffer.length,job.offset);
      if (!bytesRead) break;
      job.offset += bytesRead;
      const lines = (partial + buffer.toString('latin1',0,bytesRead)).split('\n');
      partial = lines.pop();
      for (const line of lines) {
        const oversized = line.match(/Too large image:\s*([\d,]+) pixels \(vs ([\d,]+) max\)/);
        if (oversized) job.sizeError = 'Audiveris rejected a page at '+oversized[1]+' pixels. Its limit is '+oversized[2]+'. Refresh the trainer and retry, or import a copy of the PDF printed at a smaller page size.';
        const count = line.match(/\b(\d+) sheets? in /);
        if (count) job.total = Number(count[1]);
        const step = line.match(/\[score(?:#(\d+))?\].*StepMonitoring\.java:\d+\s*\|\s*([A-Z_]+)/);
        if (step) {
          job.page = Number(step[1] || 1);
          job.step = step[2];
        }
        const done = line.match(/\bSheet#(\d+) disposed/);
        if (done) job.finished.add(Number(done[1]));
      }
    }
    job.offset -= partial.length;
  } finally { await log.close(); }
}

function refreshProgress(job) {
  job.reading ??= updateProgress(job).catch(() => {}).finally(() => { job.reading = null; });
  return job.reading;
}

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
  const homr = req.url === '/desktop/homr';
  const engine = homr ? 'homr' : 'audiveris';
  const local = ['localhost', '127.0.0.1'].some(h => authority === (port === 80 ? h : h+':'+port));
  if (host !== '127.0.0.1' || !local || req.headers['x-piano-trainer'] !== engine ||
      (req.method === 'POST' && req.headers.origin !== 'http://'+authority)) return reply(403, {error:'Desktop access only.'});
  if (!['GET','POST'].includes(req.method)) return reply(405, {error:'Unsupported method.'});
  const id = req.headers['x-piano-trainer-job'];
  if (req.method === 'GET' && id) {
    const job = activeJob;
    if (!job || id !== job.id || job.engine!==engine) return reply(200, {progress:null});
    if (!homr) await refreshProgress(job);
    return reply(200, {progress:{page:job.page,total:job.total,step:job.step,finished:job.finished.size}});
  }
  const installation = homr && await findHomr();
  if (homr && req.method==='GET') return reply(200,{desktop:true,engine,installed:!!installation,
    version:installation?.version,liveProgress:true});
  const binary = homr ? installation?.file : await findAudiveris();
  if (req.method === 'GET') return reply(200, {desktop:true, installed:!!binary, liveProgress:true, pageResolution:true});
  if (!binary) return reply(503, {error:'Install '+(homr?'official homr':'Audiveris')+' on this computer and try again. See the desktop setup in the README.'});
  if (activeJob) return reply(409, {error:'Another PDF is being analyzed. Try again when it finishes.'});
  const length = Number(req.headers['content-length']);
  const dpi = req.headers['x-piano-trainer-pdf-dpi'];
  if (dpi !== undefined && (homr || !/^[1-9]\d{0,2}$/.test(dpi) || Number(dpi)>300))
    return reply(400, {error:'Invalid PDF scan resolution.'});
  if (req.headers['content-type'] !== 'application/pdf' || !(length > 0 && length <= 100*1024*1024))
    return reply(400, {error:'Choose a PDF up to 100 MB, or open an existing digital score.'});
  const job = {id,engine,skipped:[],offset:0,finished:new Set(),page:0,total:0,step:''};
  activeJob = job;
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  let directory;
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (!bytes.subarray(0,1024).includes('%PDF-')) return reply(400, {error:'The attachment is not a PDF.'});
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'piano-'+engine+'-'));
    job.directory = directory;
    const input = path.join(directory, 'score.pdf');
    await fs.writeFile(input, bytes);
    const resolution = dpi ? ['-option','org.audiveris.omr.image.ImageLoading.pdfResolution='+dpi] : [];
    const options = {
      cwd:directory, windowsHide:true, signal:controller.signal, timeout:30*60*1000, maxBuffer:8*1024*1024
    };
    let files;
    if (homr) files = await runHomr(binary,input,options,job);
    else {
      await execute(binary, ['-batch',...resolution,'-transcribe','-export','-output',directory,'--',input],options);
      files = await readExports(directory);
    }
    if (!files.length) return reply(422, {error:'Audiveris found no exportable music. Open the PDF in Audiveris to review it.'});
    const movements = [];
    let total = 0;
    for (const file of files) {
      total += (await fs.stat(file)).size;
      if (total > 32*1024*1024) return reply(413, {error:'The exports are too large. Select a shorter excerpt.'});
      movements.push({name:path.basename(file), data:await fs.readFile(file, 'base64')});
    }
    reply(200, {movements});
  } catch (error) {
    if (!controller.signal.aborted) {
      if (homr) {
        console.error('homr conversion:', String(error.stderr || error.message).slice(-1600));
        return reply(422, {error:job.skipped.length ?
          'homr skipped page(s) '+job.skipped.join(', ')+'. Select only pages with readable music or try another converter.' :
          'homr could not finish. Check the desktop launcher and the first-run model download, or try a shorter excerpt.'});
      }
      await job.reading;
      await refreshProgress(job);
      console.error('Audiveris conversion:', String(error.stderr || error.message).slice(-1600));
      reply(422, {error:job.sizeError || 'Audiveris could not finish this PDF. Check the launcher window or open the PDF in Audiveris.'});
    }
  } finally {
    try { if (directory) await fs.rm(directory, {recursive:true, force:true, maxRetries:3}); }
    catch (error) { console.error('Could not clean the temporary recognition folder:', error.message); }
    activeJob = null;
  }
}

module.exports = {handleAudiveris};
