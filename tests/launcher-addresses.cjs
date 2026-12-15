// Exercise the launcher's success and failure paths without opening a browser.
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'local-web-server.js'), 'utf8');

function run(platform, env = {}, argv = ['--open']) {
    const errors = [], logs = [], opens = [];
    const server = new EventEmitter();
    server.listen = (port,host,callback) => {
        server.requested = {port,host};
        server.address = () => ({port:port || 49200, address:host});
        server.once('listening',callback);
    };
    const process = {env,platform,argv};
    vm.runInNewContext(source, {
        __dirname:root, process, console:{log:text=>logs.push(text),error:text=>errors.push(text)},
        require(name) {
            if (name === 'http') return {createServer:()=>server};
            if (name === 'os') return {networkInterfaces:()=>({test:[{address:'192.0.2.10',family:'IPv4',internal:false}]})};
            if (name === 'node:child_process') return {spawn(command,args) {
                const child = new EventEmitter();
                opens.push({command, args:[...args], child});
                return child;
            }};
            assert(['fs','path','url','node:net'].includes(name),name);
            return require(name);
        }
    });
    assert.equal(opens.length,0,'No browser before listening');
    return {server,logs,errors,opens,process};
}

for (const [platform,folder,extension] of [['win32','Windows Launchers','.bat'],['darwin','Mac Launchers','.command']]) {
    for (const [label,host] of [['Desktop','127.0.0.1'],['iPad (Wi-Fi)','0.0.0.0']]) {
        const text = fs.readFileSync(path.join(root,folder,'Piano Trainer - '+label+extension),'utf8');
        assert(text.includes('PIANO_TRAINER_APP_HOST='+host));
        assert.match(text,/local-web-server\.js" --open/);
        assert.doesNotMatch(text,/sleep|start-process|open "http|4818/i);
        if (platform === 'darwin') assert(!text.includes('\r'));
        for (const requested of [undefined,8080,0]) {
            const env = {PIANO_TRAINER_APP_HOST:host};
            if (requested !== undefined) env.PIANO_TRAINER_APP_PORT = String(requested);
            const {server,logs,opens} = run(platform,env);
            assert.deepEqual(server.requested,{port:requested ?? 5500,host});
            server.emit('listening');
            const port = requested === 0 ? 49200 : requested ?? 5500;
            const home = `http://127.0.0.1:${port}/`;
            const target = host === '0.0.0.0' ? home+'connection-info' : home;
            assert(logs.includes('Host computer access: '+home));
            assert.equal(logs.includes('Connection info page: '+target),host==='0.0.0.0');
            assert.equal(logs.some(line=>line.includes(`http://192.0.2.10:${port}/`)),host==='0.0.0.0');
            assert.equal(opens.length,1);
            const {command,args,child} = opens[0];
            assert.equal(command,platform === 'win32' ? 'powershell.exe' : 'open');
            assert.equal(args.at(-1),platform === 'win32' ? `Start-Process '${target}'` : target);
            child.emit('error',new Error('No opener'));
            assert(logs.includes('Open this address in your browser: '+target));
        }
        const busy = run(platform,{PIANO_TRAINER_APP_HOST:host});
        busy.server.emit('error',{code:'EADDRINUSE'});
        assert.equal(busy.process.exitCode,1);
        assert.match(busy.errors[0],/Live Server/);
        assert.match(busy.errors[0],/No existing server was stopped/);
        assert.equal(busy.opens.length,0);
    }
}
const direct = run('win32',{},[]);
assert.deepEqual(direct.server.requested,{port:5500,host:'127.0.0.1'});
direct.server.emit('listening');
assert.equal(direct.opens.length,0);
const lanDirect = run('darwin',{PIANO_TRAINER_APP_HOST:'0.0.0.0'},[]);
lanDirect.server.emit('listening');
assert.equal(lanDirect.opens.length,0);
assert(lanDirect.logs.includes('Connection info page: http://127.0.0.1:5500/connection-info'));
for (const port of ['abc','1.5','-1','65536']) {
    const bad = run('win32',{PIANO_TRAINER_APP_PORT:port});
    assert.equal(bad.process.exitCode,1);
    assert.equal(bad.server.requested,undefined);
    assert.match(bad.errors[0],/PIANO_TRAINER_APP_PORT/);
}
assert(fs.readFileSync(path.join(root,'js/led.js'),'utf8').includes('http://127.0.0.1:4818'));
console.log('Launcher checks passed: both platforms, desktop and LAN, successful bind before open, busy/invalid ports, manual fallback and direct Node.');
