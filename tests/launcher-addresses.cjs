// Exercise the launcher's success and failure paths without opening a browser.
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'local-web-server.js'), 'utf8');

function run(platform, env = {}, argv = ['--open'], isTTY = true) {
    const errors = [], logs = [], opens = [];
    const server = new EventEmitter();
    const input = new EventEmitter();
    input.close = () => { input.closed = true; };
    server.listen = (port,host,callback) => {
        server.requested = {port,host};
        server.address = () => ({port:port || 49200, address:host});
        server.once('listening',callback);
    };
    const process = {env,platform,argv,stdin:{isTTY},stdout:{}};
    vm.runInNewContext(source, {
        __dirname:root, process, console:{log:text=>logs.push(text),error:text=>errors.push(text)},
        require(name) {
            if (name === 'http') return {createServer:()=>server};
            if (name === 'os') return {networkInterfaces:()=>({test:[{address:'192.0.2.10',family:'IPv4',internal:false}]})};
            if (name === 'node:readline') return {createInterface(options) {
                assert.equal(options.input,process.stdin);
                assert.equal(options.output,process.stdout);
                return input;
            }};
            if (name === 'node:child_process') return {spawn(command,args) {
                const child = new EventEmitter();
                opens.push({command, args:[...args], child});
                return child;
            }};
            assert(['fs','path','node:url','node:net'].includes(name),name);
            return require(name);
        }
    });
    assert.equal(opens.length,0,'No browser before listening');
    return {server,logs,errors,opens,process,input};
}

for (const [platform,folder,extension] of [['win32','Windows Launchers','.bat'],['darwin','Mac Launchers','.command']]) {
    for (const [label,host] of [['Desktop','127.0.0.1'],['iPad (Wi-Fi)','0.0.0.0']]) {
        const text = fs.readFileSync(path.join(root,folder,'Piano Trainer - '+label+extension),'utf8');
        assert(text.includes('PIANO_TRAINER_APP_HOST='+host));
        assert.match(text,/local-web-server\.js" --open/);
        assert.doesNotMatch(text,/sleep|open "http|4818/i);
        if (platform === 'darwin') {
            assert(!text.includes('\r'));
            assert.match(text,/PIANO_TRAINER_LAUNCHER_TTY="\$\(tty\)"/);
        } else {
            assert.match(text,/start "[^"\r\n]+" \/min "%ComSpec%" \/d \/c ""%~f0" --console"/);
        }
        for (const requested of [undefined,8080,0]) {
            const env = {PIANO_TRAINER_APP_HOST:host, PIANO_TRAINER_LAUNCHER_TTY:'/dev/ttys001', TERM_PROGRAM:'Apple_Terminal'};
            if (requested !== undefined) env.PIANO_TRAINER_APP_PORT = String(requested);
            const {server,logs,opens,input} = run(platform,env);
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
            assert(logs.some(line=>line.startsWith('Press Enter to reopen')));
            child.emit('exit',0);
            const minimizeCount = platform === 'darwin' ? 1 : 0;
            assert.equal(opens.length,1 + minimizeCount);
            if (minimizeCount) {
                assert.equal(opens[1].command,'/usr/bin/osascript');
                assert.equal(opens[1].args.at(-1),'/dev/ttys001');
            }
            input.emit('line','other');
            assert.equal(opens.length,1 + minimizeCount);
            input.emit('line','');
            assert.deepEqual(opens.at(-1).args,args);
            assert.equal(opens.length,2 + minimizeCount);
            opens.at(-1).child.emit('error',new Error('No opener'));
            assert(logs.includes('Open this address in your browser: '+target));
            input.emit('line','');
            opens.at(-1).child.emit('exit',0);
            assert.equal(opens.length,3 + minimizeCount,'Reopening leaves the console available');
            server.emit('close');
            assert(input.closed);
        }
        const busy = run(platform,{PIANO_TRAINER_APP_HOST:host});
        busy.server.emit('error',{code:'EADDRINUSE'});
        assert.equal(busy.process.exitCode,1);
        assert.match(busy.errors[0],/Live Server/);
        assert.match(busy.errors[0],/No existing server was stopped/);
        assert.equal(busy.opens.length,0);
        assert.equal(busy.input.listenerCount('line'),0);
    }
}
const direct = run('win32',{},[]);
assert.deepEqual(direct.server.requested,{port:5500,host:'127.0.0.1'});
direct.server.emit('listening');
assert.equal(direct.opens.length,0);
assert.equal(direct.input.listenerCount('line'),0);
const redirected = run('win32',{},['--open'],false);
redirected.server.emit('listening');
assert.equal(redirected.opens.length,1);
assert.equal(redirected.input.listenerCount('line'),0);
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
console.log('Launcher checks passed: both platforms, desktop and LAN, Enter reopens the exact URL, startup-only minimize, busy/invalid ports, manual fallback and direct Node.');
