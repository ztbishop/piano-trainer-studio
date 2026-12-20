// User-initiated setup only. The HTTP server never installs or updates software.
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline/promises');
const {findHomr} = require('../../desktop-homr');
const win = process.platform==='win32';
const dir = path.join(os.homedir(),'.piano-trainer','homr');
const python = path.join(dir,win?'Scripts/python.exe':'bin/python');
const env = {...process.env,PYTHONUTF8:'1'};

function run(exe,args) {
  const result = spawnSync(exe,args,{stdio:'inherit',env});
  if (result.status!==0) throw Error('Could not complete '+path.basename(exe)+'. Check the messages above.');
}

function interpreter() {
  const candidates = win ? [['py','-3.12'],['py','-3.11'],['python']] :
    [['python3.12'],['python3.11'],['python3']];
  return candidates.find(([exe,...args])=>spawnSync(exe,[...args,'-I','-c',
    'import sys; sys.exit(sys.version_info[:2] not in [(3,11),(3,12)])'],{stdio:'ignore'}).status===0);
}

async function main() {
  const current = await findHomr();
  console.log('Official homr for Piano Trainer - Desktop');
  console.log(current ? 'Detected '+(current.version || 'homr')+' at '+current.file : 'No homr executable detected.');
  console.log('Setup location: '+dir);
  console.log('Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0');
  console.log('Models by Christian Liebhardt and homr contributors (CC BY-SA 4.0).');
  console.log('Review https://github.com/liebharc/homr/blob/main/LICENSE_FAQ.md before use.');
  if (process.argv.includes('--check')) return;
  if (process.env.PIANO_TRAINER_HOMR) throw Error('A custom PIANO_TRAINER_HOMR path is active. Update that installation separately.');
  if (fs.existsSync(dir) && !fs.existsSync(path.join(dir,'pyvenv.cfg'))) {
    throw Error('The setup folder already exists and is not a Python virtual environment.');
  }
  const base = fs.existsSync(python) ? null : interpreter();
  if (!base && !fs.existsSync(python)) throw Error('Install Python 3.12 from https://www.python.org/downloads/ and run setup again.');
  console.log('This downloads the CPU package and dependencies from PyPI and models from GitHub.');
  console.log('Close running scans first. A new version may change recognition results.');
  const ui = readline.createInterface({input:process.stdin,output:process.stdout});
  let choice;
  try { choice = await ui.question('1 = tested 1.0.0, 2 = latest stable compatible version, Enter = cancel: '); }
  finally { ui.close(); }
  if (!['1','2'].includes(choice)) return;
  if (base) run(base[0],[...base.slice(1),'-I','-m','venv',dir]);
  run(python,['-I','-m','pip','install','--upgrade',choice==='1'?'homr[cpu]==1.0.0':'homr[cpu]']);
  run(python,['-I','-m','homr.main','--no-title','--init']);
  const installed = await findHomr();
  if (!installed || path.resolve(installed.file)!==path.join(dir,win?'Scripts/homr.exe':'bin/homr'))
    throw Error('Setup finished but the expected homr executable was not detected.');
  console.log('Ready: official homr '+(installed.version || '')+'. Reopen the PDF in Piano Trainer - Desktop.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
