// Offline integrity check. Compare inputs with upstream *before* updating
// sha256.json. Never bless a new vendor set as part of a routine test.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname,'../../assets/vendor/web-homr');
const read = name => fs.readFileSync(path.join(root,name));
const manifest = JSON.parse(read('sha256.json'));
const entries = fs.readdirSync(root,{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile() && entry.name!=='sha256.json')
  .map(entry=>path.relative(root,path.join(entry.parentPath || entry.path,entry.name)).split(path.sep).join('/')).sort();
assert.deepEqual(entries,Object.keys(manifest).sort());
for (const name of entries) {
  assert.equal(createHash('sha256').update(read(name)).digest('hex'),manifest[name],name);
}
const models = entries.filter(name=>name.endsWith('.onnx'));
assert.equal(models.length,5);
const hashes = JSON.parse(read('checkpoints.js').toString().split('export const hashes = ')[1].split(';')[0]);
assert.deepEqual(Object.fromEntries(models.map(name=>[path.basename(name),manifest[name]])),hashes);
for (const [,href] of read('credits.html').toString().matchAll(/href="([^"]+)"/g)) {
  if (!href.startsWith('https://')) assert(fs.statSync(path.resolve(root,href)).isFile(),href);
}
console.log('Verified '+entries.length+' browser homr files, five checkpoint pins and local credit links.');
