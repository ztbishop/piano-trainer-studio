// Run with Node 22+, Playwright and a local trainer at PT_TEST_ORIGIN.
const assert = require('node:assert/strict');
const {crc32} = require('node:zlib');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Two stored ZIP entries. Keep the XML bytes under test independent of any converter.
function archive(bytes) {
    const container = '<container><rootfiles><rootfile full-path="music.xml"/></rootfiles></container>';
    const local = [], directory = [];
    let offset = 0;
    for (const [path, data] of [['META-INF/container.xml', Buffer.from(container)], ['music.xml', bytes]]) {
        const name = Buffer.from(path);
        const header = Buffer.alloc(30), record = Buffer.alloc(46);
        header.writeUInt32LE(0x04034b50);
        header.writeUInt16LE(20,4);
        header.writeUInt32LE(crc32(data),14);
        header.writeUInt32LE(data.length,18);
        header.writeUInt32LE(data.length,22);
        header.writeUInt16LE(name.length,26);
        record.writeUInt32LE(0x02014b50);
        record.writeUInt16LE(20,4);
        header.copy(record,6,4);
        record.writeUInt32LE(offset,42);
        local.push(header,name,data);
        directory.push(record,name);
        offset += header.length + name.length + data.length;
    }
    const end = Buffer.alloc(22), index = Buffer.concat(directory);
    end.writeUInt32LE(0x06054b50);
    end.writeUInt16LE(2,8);
    end.writeUInt16LE(2,10);
    end.writeUInt32LE(index.length,12);
    end.writeUInt32LE(offset,16);
    return Buffer.concat([...local,index,end]);
}

const xml = '<?xml version="1.0" encoding="UTF-16"?>' +
    '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Étude ♯</part-name></score-part></part-list>' +
    '<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key>' +
    '<time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
    ['C','D'].map(step => '<note><pitch><step>'+step+'</step><octave>4</octave></pitch>' +
        '<duration>1</duration><voice>1</voice><type>quarter</type></note>').join('') +
    '</measure></part></score-partwise>';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.evaluate(() => {
            const proto = opensheetmusicdisplay.OpenSheetMusicDisplay.prototype;
            const load = proto.load;
            proto.load = function(payload, ...args) {
                // Exclude OSMD's background warm-up score.
                if (this.container?.id === 'osmd-container') window.payloads.push(payload);
                return load.call(this,payload,...args);
            };
        });
        async function open(name, buffer) {
            await page.evaluate(() => { window.payloads = []; });
            await page.locator('#file-input').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
            await page.waitForFunction(() => !activeScoreLoads && !document.querySelector('#file-input').value);
            return page.evaluate(async () => ({
                name: AppState.currentScoreFileName, hint: document.querySelector('#score-file-hint').textContent,
                source: AppState.currentScoreOriginalData, key: HandAssignment.scoreIdentity(),
                current: serializeScoreRawData(AppState.currentScoreData),
                payloads: await Promise.all(payloads.map(async p => typeof p === 'string' ? p : [...new Uint8Array(await p.arrayBuffer())])),
                notes: osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers.map(c =>
                    c.StaffEntries[0].VoiceEntries[0].Notes[0].halfTone + 12)
            }));
        }
        let key;
        for (const [name,bytes] of [
            ['little.xml',Buffer.from(xml,'utf16le')],
            ['big.musicxml',Buffer.from(xml,'utf16le').swap16()],
            ['little-bom.musicxml',Buffer.from('\ufeff'+xml,'utf16le')],
            ['big-bom.xml',Buffer.from('\ufeff'+xml,'utf16le').swap16()],
            ['mislabelled.xml',Buffer.from(xml)]
        ]) {
            const result = await open(name,bytes);
            assert.equal(result.name,name,result.hint);
            assert.deepEqual(result.payloads,[xml]);
            assert.deepEqual(result.current,{kind:'text',text:xml});
            assert.equal(result.source,xml);
            assert.deepEqual(result.notes,[60,62]);
            key ??= result.key;
            assert(key && result.key === key);
        }
        const ordinary = archive(Buffer.from(xml.replace('UTF-16','UTF-8')));
        assert.deepEqual((await open('ordinary.mxl',ordinary)).payloads,[[...ordinary]]);
        const big = archive(Buffer.from('\ufeff'+xml,'utf16le').swap16());
        const recovered = await open('study.mxl',big);
        assert.equal(recovered.name,'study.mxl',recovered.hint);
        assert.deepEqual(recovered.payloads,[[...big],xml]);
        assert.deepEqual(recovered.current,{kind:'arraybuffer',bytes:[...big]});
        assert.equal(recovered.source,xml);
        assert.equal(recovered.key,key);
        assert.deepEqual(recovered.notes,[60,62]);

        // A broken replacement preserves the preceding renderer, iterator and original bytes.
        await page.evaluate(() => { window.previous = osmd.cursor.Iterator; });
        const shift = type => '<direction><direction-type><octave-shift type="'+type+'" size="22"/></direction-type></direction>';
        const tremolo = (beam,type) => '<dot/><time-modification><actual-notes>2</actual-notes><normal-notes>1</normal-notes>' +
            '</time-modification>' + [1,2,3].map(i=>'<beam number="'+i+'">'+beam+'</beam>').join('') +
            '<notations><ornaments><tremolo type="'+type+'">0</tremolo>' +
            '</ornaments></notations></note>';
        for (const [bad,expected] of [
            [xml.replace('<fifths>0','<fifths>11'),/key signature/],
            [xml.replace('<beats>2','<beats>a').replace('<beat-type>4','<beat-type>b'),/time signature/],
            [xml.replace('<note>',shift('down')+'<note>').replace('</measure>',shift('stop')+'</measure>'),/octave shift/],
            [xml.replace('<divisions>1','<divisions>4').replaceAll('<duration>1','<duration>3').replace('</note>',tremolo('begin','start'))
                .replace('</note></measure>',tremolo('end','stop')+'</measure>'),/beams/]
        ]) {
            const result = await open('unsupported.xml',Buffer.from(bad.replace('UTF-16','UTF-8')));
            assert.match(result.hint,expected);
            assert.equal(result.name,'study.mxl');
            assert.deepEqual(result.current,recovered.current);
            assert.equal(result.key,key);
            assert(await page.evaluate(() => previous === osmd.cursor.Iterator));
        }
        assert.deepEqual(errors,[]);
        console.log('UTF-16, native MXL delivery, big-endian recovery and rejected score replacement passed.');
    } finally {
        await browser.close();
    }
}
main().catch(error => {console.error(error);process.exitCode=1;});
