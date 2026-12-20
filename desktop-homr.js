// Optional official CLI. No executable path or command options come from the browser.
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const execute = promisify(execFile);

async function findHomr() {
  const win = process.platform === 'win32';
  const home = os.homedir();
  const dirs = [path.join(home,'.piano-trainer','homr',win?'Scripts':'bin'),
    path.join(home,'.local','bin'), ...(process.env.PATH || '').split(path.delimiter)];
  const files = process.env.PIANO_TRAINER_HOMR ? [process.env.PIANO_TRAINER_HOMR] :
    dirs.filter(d=>path.isAbsolute(d)).map(d=>path.join(d,win?'homr.exe':'homr'));
  for (const file of new Set(files)) {
    if (!path.isAbsolute(file)) continue;
    try {
      await fs.access(file,constants.X_OK);
      if (!(await fs.stat(file)).isFile()) continue;
    } catch { continue; }
    // Read package metadata when available. Probing must never start a model download.
    let version;
    try {
      const prefix = path.dirname(path.dirname(await fs.realpath(file)));
      const lib = path.join(prefix,win?'Lib':'lib');
      const sites = win ? [path.join(lib,'site-packages')] :
        (await fs.readdir(lib)).filter(n=>/^python3\.\d+$/.test(n)).map(n=>path.join(lib,n,'site-packages'));
      for (const site of sites) {
        const info = (await fs.readdir(site)).find(n=>/^homr-\d+(\.\d+)+\.dist-info$/.test(n));
        if (info) { version=info.slice(5,-10); break; }
      }
    } catch { /* Standalone launchers may have no adjacent package metadata. */ }
    return {file,version};
  }
  return null;
}

function homrProgress(job, line) {
  const count = line.match(/^Merging (\d+) files/);
  if (count) job.total = Number(count[1]);
  if (/^Processing .*score(?:_\d+)?\.png\s*$/i.test(line)) job.page++;
  if (/^Finished .*score(?:_\d+)?\.png\s*$/i.test(line)) job.finished.add(job.page);
  if (line.startsWith('Skipping empty page')) job.skipped.push(job.page);
}

async function runHomr(binary, input, options, job) {
  const task = execute(binary, ['--no-title',input], options);
  let pending = '';
  task.child.stderr.setEncoding('utf8').on('data', chunk=>{
    const lines = (pending+chunk).split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) homrProgress(job,line);
  });
  await task;
  if (pending) homrProgress(job,pending);
  // homr may return success after dropping an unreadable page.
  if (job.skipped.length) throw Error('Skipped pages');
  const files = (await fs.readdir(options.cwd,{withFileTypes:true}))
    .filter(entry=>entry.isFile() && /\.musicxml$/i.test(entry.name));
  if (files.length!==1 || files[0].name!=='score.musicxml') throw Error('Missing combined MusicXML');
  return [path.join(options.cwd,files[0].name)];
}

module.exports = {findHomr,runHomr,homrProgress};
