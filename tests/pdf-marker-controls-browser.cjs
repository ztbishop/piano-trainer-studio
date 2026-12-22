// An optional library backup exercises the same controls on a real saved Audiveris score.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => fs.readFileSync(path.join(__dirname,'fixtures','grand-staff-repeat.'+ext));

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  async function profile() {
    const p = await browser.newPage({viewport:{width:1240,height:820}});
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      localStorage.setItem('pt_fullscreenOnPlay','false');
    });
    await p.goto(origin);
    await p.evaluate(() => window.__PT_READY__);
    return p;
  }
  try {
    let p = await profile();
    const data = fixture('pdf').toString('base64');
    const hash = await p.evaluate(d=>LibraryPDF.hash(Uint8Array.from(atob(d),c=>c.charCodeAt(0)).buffer),data);
    const backup = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2],'utf8')) :
      {version:2,folders:[],pdfs:[{hash,data}],scores:[{id:'legacy-markers',title:'Repeat study',fileName:'study.musicxml',
        rawData:{kind:'text',text:fixture('musicxml').toString()},pdf:{hash,fileName:'study.pdf',pageCount:2,
          mapping:[1,2,1,2,3,4],boxes:{
            1:{page:1,x:.15,y:.2,w:.4,h:.12,highlights:{source:1,points:[{t:0,x:.4,candidates:[.4,.6]}]}},
            2:{page:1,x:.55,y:.2,w:.4,h:.12,highlights:{source:2,points:[{t:0,x:.4}]}}
          }}}]};
    const title = backup.scores[0].title;
    async function open(name) {
      // Saving note positions awaits the library transaction. Reload only
      // when the review has closed and the new positions are committed.
      await p.locator('#pdf-highlight-review').waitFor({state:'hidden'});
      await p.reload();
      await p.evaluate(() => window.__PT_READY__);
      await p.locator('#btn-scores').click();
      await p.locator('.scores-item-button').filter({has:p.getByText(name,{exact:true})}).click();
      await p.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    }
    const snapshot = () => p.evaluate(()=>CompanionPDF.attachment().pdf);
    const menu = async () => {
      if (!await p.locator('#pdf-marker-controls').isVisible()) await openPdfMenu(p);
    };
    async function clear(kind, accept=true) {
      await menu();
      p.once('dialog',d=>accept?d.accept():d.dismiss());
      assert(await p.locator('#pdf-menu #pdf-clear-'+kind).isVisible());
      await p.locator('#pdf-clear-'+kind).click();
      assert(await p.locator('#pdf-start-marking').isVisible());
      if (accept) {
        assert(await p.locator('#pdf-tools').isHidden());
        assert(await p.locator('#pdf-clear-'+kind).isDisabled());
      }
    }
    async function play() {
      if (await p.locator('#scores-panel').isVisible()) await p.locator('#btn-scores').click();
      await p.locator('#mode-wait').evaluate(r=>r.click());
      await p.locator('#btn-play').click();
      await p.locator('.active-event[data-printed-position]').waitFor();
    }
    await p.evaluate(b=>ScoreLibrary.importBackup(b),backup);
    await open(title);
    const initial = await snapshot();
    const field = name=>p.locator('#pdf-highlight-review [data-field="'+name+'"]');
    const edit = async () => { await menu(); await p.locator('#pdf-resume-positions').click(); await p.locator('#pdf-edit-positions').click(); };
    const multiAttack = Object.entries(initial.boxes).find(([,b])=>b.highlights?.points.length>=2);
    if (multiAttack) {
      const [number] = multiAttack;
      await edit();
      await field('bar').selectOption(number);
      await field('attack').selectOption('1');
      await field('clear').click();
      await field('attack').selectOption('0');
      await field('clear').click();
      await field('auto-next-missing').check();
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),number);
      assert.equal(await field('attack').inputValue(),'1','advances within a measure');
      await field('auto-next-missing').uncheck();
      await field('cancel').click();
      assert.deepEqual(await snapshot(),initial);
    }
    if (!process.argv[2]) {
      await menu();
      await p.locator('#pdf-start-marking').click();
      assert.equal(await p.locator('#pdf-mark-positions').innerText(),'Edit note positions…');
      await p.locator('#pdf-map').click();
      // A shifted box must not reuse a precise position from the wrong music.
      await menu();
      await p.locator('#pdf-start-order').click();
      await p.locator('#pdf-first').selectOption('2');
      await p.locator('#pdf-apply-range').click();
      await p.locator('#pdf-order-done').click();
      assert.deepEqual((await snapshot()).boxes,initial.boxes);
      await p.locator('#mode-wait').evaluate(r=>r.click());
      await p.locator('#btn-play').click();
      const shifted=p.locator('[data-measure="2"] .pdf-beat-mark.active-event');
      await shifted.waitFor();
      assert.equal(await shifted.getAttribute('data-printed-position'),null);
      await menu();
      await p.locator('#pdf-show-beats').uncheck();
      assert(await shifted.isHidden());
      await p.locator('#pdf-show-beats').check();
      assert(await shifted.isVisible());
      await p.locator('#pdf-start-order').click();
      p.once('dialog',d=>d.accept());
      await p.locator('#pdf-order-saved summary').click();
      await p.locator('#pdf-restore-order').click();
      await p.locator('#pdf-order-done').click();
      await p.locator('#btn-reset').click();
      assert.deepEqual((await snapshot()).mapping,initial.mapping);
      assert.deepEqual((await snapshot()).boxes,initial.boxes);
      // An older library entry can be edited with just its stored points and suggestions.
      async function expectPitches(pitches) {
        const staff = field('reference-staff').getByRole('img',{name:'Digital score pitches: '+pitches.join(', '),exact:true});
        await staff.waitFor();
        const heads = await staff.locator('ellipse[data-pitch]').evaluateAll(els=>els.map(el=>el.dataset.pitch));
        assert.deepEqual(heads.sort(),pitches);
      }
      await edit();
      const autoSuggest = p.getByRole('checkbox',{name:'Show suggestions automatically',exact:true});
      const preview = field('markers').locator('.suggestion');
      assert.equal(await autoSuggest.isChecked(),false);
      await expectPitches(['C3','C4']);
      // Middle C is on the shared ledger and bass C3 is between D3 and B2.
      const geometry = await field('reference-staff').locator('svg').evaluate(svg=>{
        const lines = [...svg.querySelectorAll('line')].filter(l=>l.y1.baseVal.value===l.y2.baseVal.value);
        const length = l=>l.x2.baseVal.value-l.x1.baseVal.value;
        const staffWidth = Math.max(...lines.map(length));
        const staffLines = lines.filter(l=>length(l)===staffWidth).map(l=>l.y1.baseVal.value).sort((a,b)=>a-b);
        const headY = pitch=>svg.querySelector('[data-pitch="'+pitch+'"]').cy.baseVal.value;
        return {staffLines,c3:headY('C3'),c4:headY('C4'),ledger:lines.some(l=>length(l)<staffWidth && l.y1.baseVal.value===headY('C4'))};
      });
      assert.equal(geometry.staffLines.length,10);
      assert.equal(geometry.c4,(geometry.staffLines[4]+geometry.staffLines[5])/2);
      assert(geometry.ledger);
      assert.equal(geometry.c3,(geometry.staffLines[7]+geometry.staffLines[8])/2);
      assert.equal(await field('auto-next-missing').isChecked(),false);
      assert(await field('previous-bar').isDisabled());
      await p.keyboard.press('ArrowRight');
      assert.equal(await field('bar').inputValue(),'2');
      await expectPitches(['D4']);
      assert(await field('next-bar').isDisabled());
      await field('clear').click();
      assert.match(await field('status').innerText(),/1 missing position · 1 in this measure/);
      await field('previous-bar').click();
      assert.match(await field('status').innerText(),/1 missing position · 0 in this measure/);
      await field('next-bar').click();
      await p.keyboard.press('ArrowLeft');
      assert.equal(await field('bar').inputValue(),'1');
      await field('slider').press('ArrowRight');
      assert.equal(await field('bar').inputValue(),'1');
      await field('clear').click();
      await field('missing').click();
      assert.equal(await field('bar').inputValue(),'2');
      assert.match(await field('status').innerText(),/2 missing positions · 1 in this measure/);
      await p.setViewportSize({width:390,height:844});
      for (const name of ['bar','previous-bar','next-bar','attack','missing','auto-next-missing','auto-suggest','reference-staff']) {
        const rect = await field(name).boundingBox();
        assert(rect && rect.x>=0 && rect.x+rect.width<=390,name+' fits the narrow review');
      }
      await field('missing').click();
      assert.equal(await field('bar').inputValue(),'1');
      assert(await preview.isHidden(),'suggestions start as a manual choice');
      await autoSuggest.check();
      assert.equal(await preview.evaluate(line=>line.style.left),'40%');
      assert.match(await field('attack').locator('option:checked').innerText(),/missing/);
      if (process.env.PT_TEST_SCREENSHOTS) {
        const review = p.locator('#pdf-highlight-review');
        await review.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'automatic-preview-phone.png')});
        await p.setViewportSize({width:1240,height:820});
        await review.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'automatic-preview-desktop.png')});
        await p.setViewportSize({width:390,height:844});
      }
      await field('suggest').click();
      assert.equal(await preview.evaluate(line=>line.style.left),'60%','can inspect another candidate');
      await field('missing').click();
      assert.equal(await field('bar').inputValue(),'2');
      assert(await preview.isHidden(),'a gap without candidates stays blank');
      assert(await field('accept').isHidden());
      await field('previous-bar').click();
      assert.equal(await preview.evaluate(line=>line.style.left),'40%','returning previews the first candidate');
      await autoSuggest.uncheck();
      assert(await preview.isHidden());
      assert(await field('accept').isHidden());
      // Check ordinary manual placement first, then opt into following the gaps.
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),'1');
      await field('auto-next-missing').check();
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),'1','moving an existing point preserves selection');
      await field('clear').click();
      await field('slider').press('ArrowRight');
      assert.equal(await field('bar').inputValue(),'1','adjusting a missing point with the slider preserves selection');
      await field('clear').click();
      await field('auto-next-missing').uncheck();
      await field('suggest').click();
      await field('accept').click();
      assert.equal(await field('bar').inputValue(),'1','accepting stays put when auto-advance is off');
      await field('clear').click();
      await field('auto-next-missing').check();
      await field('suggest').click();
      await field('accept').click();
      assert.equal(await field('bar').inputValue(),'2','accepting advances across measures with manual previews');
      assert.equal(await autoSuggest.isChecked(),false);
      assert(await field('accept').isHidden());
      await expectPitches(['D4']);
      await field('undo').click();
      assert.equal(await field('bar').inputValue(),'1','Undo follows an accepted suggestion back across measures');
      assert.match(await field('status').innerText(),/2 missing positions/);
      assert.equal(await field('attack').inputValue(),'0');
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),'2','placing the missing point advances to the next measure');
      assert.match(await field('placed').innerText(),/Marked measure 1, attack 1\./);
      assert.match(await field('status').innerText(),/1 missing position · 1 in this measure/);
      await expectPitches(['D4']);
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),'2','the last correction stays selected');
      assert.match(await field('placed').innerText(),/Marked measure 2, attack 1\./);
      assert.equal(await field('status').innerText(),'All positions placed.');
      assert(await field('missing').isDisabled());
      await p.keyboard.press('Control+z');
      assert.match(await field('status').innerText(),/1 missing position/);
      await field('undo').click();
      assert.equal(await field('bar').inputValue(),'1');
      assert.match(await field('status').innerText(),/2 missing positions/);
      await field('cancel').click();
      assert.deepEqual(await snapshot(),initial,'cancel discards the entire correction pass');
      await p.setViewportSize({width:1240,height:820});
      await edit();
      assert(await field('undo').isDisabled(),'Cancel clears the history');
      assert(await field('missing').isDisabled());
      await field('clear').click();
      await autoSuggest.check();
      assert(await preview.isVisible());
      await field('save').click();
      await open(title);
      assert.equal((await snapshot()).boxes[1].highlights.points[0].x,null,'saving a preview leaves the spot open');
      await p.locator('#mode-wait').evaluate(r=>r.click());
      await p.locator('#btn-play').click();
      const unplaced = p.locator('.pdf-beat-mark.active-event:not([data-printed-position])');
      await unplaced.waitFor();
      await setMarkers(false,true);
      assert(await unplaced.isHidden());
      assert.equal(await p.locator('.active-event[data-printed-position]').count(),0);
      await setMarkers(true,true);
      assert(await unplaced.isVisible());
      await p.locator('#btn-reset').click();
      for (const action of ['cancel','save']) {
        await edit();
        await field('missing').click();
        await autoSuggest.check();
        assert.equal(await preview.evaluate(line=>line.style.left),'40%');
        if (action==='save') await field('suggest').click();
        await field('accept').click();
        assert(await preview.isHidden());
        await field(action).click();
        await open(title);
        const x = (await snapshot()).boxes[1].highlights.points[0].x;
        assert.equal(x,action==='save' ? .6 : null);
      }
      await edit();
      await field('clear').click();
      await field('next-bar').click();
      await field('clear').click();
      await field('auto-next-missing').check();
      await autoSuggest.check();
      await field('picture').click();
      assert.equal(await field('bar').inputValue(),'1','wraps to an earlier gap');
      assert.equal(await preview.evaluate(line=>line.style.left),'40%','auto-advance previews the next gap');
      await field('accept').click();
      assert.equal(await field('bar').inputValue(),'1','accepting the final gap stays on the last correction');
      assert(await field('missing').isDisabled());
      assert(await field('accept').isHidden());
      assert(await preview.isHidden());
      await field('picture').click();
      await field('save').click();
      await open(title);
      const corrected = await snapshot();
      for (const measure of [1,2]) {
        assert(Math.abs(corrected.boxes[measure].highlights.points[0].x-.5)<.01);
      }
    }
    await play();
    const cursorStyle = await p.locator('.active-event[data-printed-position]').evaluate(el=>{
      const paint = getComputedStyle(el,'::after');
      return [paint.backgroundColor,paint.maskImage];
    });
    assert.equal(cursorStyle[0],'rgba(77, 174, 234, 0.4)');
    assert.match(cursorStyle[1],/linear-gradient/);
    await menu();
    const center = async locator => {
      const r = await locator.boundingBox();
      assert(r.width>0 && r.width<30,'One compact mark per printed chord');
      return r.x+r.width/2;
    };
    const bounds = () => center(p.locator('.active-event[data-printed-position]'));
    const first = await bounds();
    const combinations = [[true,true],[false,true],[false,false],[true,false]];
    async function setMarkers(box, notes) {
      await menu();
      await p.getByRole('checkbox',{name:'Measure box',exact:true}).setChecked(box);
      assert.equal(await p.locator('#pdf-show-beats').isDisabled(),!box);
      await p.locator('#pdf-show-notes').setChecked(notes);
    }
    function activeMarkers() {
      return p.locator('.pdf-beat-mark.active-event').evaluate(mark=>{
        const painted = style => style.display!=='none' && style.backgroundColor!=='rgba(0, 0, 0, 0)';
        const style = getComputedStyle(mark);
        const showsPseudo = pseudo => {
          const part = getComputedStyle(mark,pseudo);
          return mark.getClientRects().length>0 && part.content!=='none' && painted(part);
        };
        return {box:painted(getComputedStyle(document.querySelector('button.pdf-box.current'))),
          line:painted(style) || showsPseudo('::before'), cursor:showsPseudo('::after')};
      });
    }
    for (const [box,notes] of combinations) {
      await setMarkers(box,notes);
      assert.deepEqual(await activeMarkers(),{box,line:box,cursor:notes});
      if (box || notes) assert(Math.abs(await center(p.locator('.pdf-beat-mark.active-event'))-first)<.1);
    }
    const beats = p.locator('#pdf-show-beats');
    await beats.uncheck();
    assert.deepEqual(await activeMarkers(),{box:true,line:false,cursor:false});
    await setMarkers(true,true);
    assert.deepEqual(await activeMarkers(),{box:true,line:false,cursor:true});
    await beats.check();
    // Grade a clean beat and a beat with a wrong input. Toggle the same stored result
    // through all four combinations, including the separate paused mistake overlay.
    for (const wrong of [false,true]) {
      await setMarkers(false,true);
      await p.evaluate(wrong=>{
        const keys = [...new Set(AppState.expectedNotes.map(n=>n.midi))];
        const press = key=>{ triggerVirtualKey(key,true,'midi'); triggerVirtualKey(key,false,'midi'); };
        if (wrong) press(keys.includes(90) ? 91 : 90);
        keys.forEach(press);
      },wrong);
      const result = p.locator(wrong ? '.pdf-beat-mark.missed-event' : '.pdf-beat-mark.correct-event').first();
      await result.waitFor({state:'attached'});
      const grade = await p.evaluate(()=>({...AppState.score}));
      assert(grade.correct>0);
      for (const [box,notes] of combinations) {
        await setMarkers(box,notes);
        assert.equal(await result.isVisible(),box);
        if (box) assert(Math.abs(await center(result)-first)<.1);
      }
      await beats.uncheck();
      assert(!await result.isVisible());
      await beats.check();
      assert(await result.isVisible());
      if (wrong) {
        await p.locator('#btn-play').click();
        for (const [box,notes] of combinations) {
          await setMarkers(box,notes);
          assert.equal(await result.isVisible(),box);
          if (box) assert(Math.abs(await center(result)-first)<.1);
        }
        await beats.uncheck();
        assert(!await result.isVisible());
      }
      assert.deepEqual(await p.evaluate(()=>({...AppState.score})),grade);
      await p.locator('#btn-reset').click();
      if (!wrong) { await setMarkers(true,true); await play(); }
    }
    await menu();
    await p.locator('#pdf-show-boxes').uncheck();
    await p.locator('#pdf-show-notes').uncheck();
    const hidden = await snapshot();
    await p.locator('#btn-scores-save-copy').click();
    await p.getByLabel('Score title').fill('Marker copy');
    await p.getByRole('button',{name:'Save copy',exact:true}).click();
    await p.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await open('Marker copy');
    assert.deepEqual(await snapshot(),hidden);
    await menu();
    await p.locator('#pdf-show-boxes').check();
    assert(!await beats.isChecked());
    await beats.check();
    await p.locator('#pdf-show-notes').check();
    const both = await snapshot();
    assert.deepEqual(both.mapping,initial.mapping);
    await clear('boxes',false);
    assert.deepEqual(await snapshot(),both);
    await clear('boxes');
    const notesOnly = await snapshot();
    assert.deepEqual(notesOnly.boxes,{});
    assert.deepEqual(notesOnly.noteAnchors['1'],both.boxes['1']);
    assert.deepEqual(notesOnly.mapping,initial.mapping);
    await open('Marker copy');
    assert.deepEqual(await snapshot(),notesOnly);
    await play();
    const frame = p.locator('.pdf-note-frame.current');
    assert.equal(await frame.evaluate(el=>getComputedStyle(el).borderLeftWidth),'0px');
    assert.equal(await frame.locator('.active-event').evaluate(el=>getComputedStyle(el,'::before').display),'none');
    assert(Math.abs(await bounds()-first)<1);
    await p.locator('#btn-reset').click();
    const exported = await p.evaluate(()=>ScoreLibrary.exportBackup());
    await p.close();
    p = await profile();
    await p.evaluate(b=>ScoreLibrary.importBackup(b),exported);
    await open('Marker copy');
    assert.deepEqual(await snapshot(),notesOnly);
    await menu();
    await p.locator('#pdf-start-marking').click();
    await p.locator('#pdf-measure').selectOption('1');
    const sheet = await p.locator('#pdf-sheet').boundingBox();
    await p.mouse.move(sheet.x+sheet.width*.10,sheet.y+sheet.height*.12);
    await p.mouse.down();
    await p.mouse.move(sheet.x+sheet.width*.35,sheet.y+sheet.height*.21);
    await p.mouse.up();
    await p.locator('#pdf-map').click();
    const redrawn = await snapshot();
    assert(redrawn.boxes['1']);
    assert.deepEqual(redrawn.noteAnchors,notesOnly.noteAnchors);
    await play();
    assert(Math.abs(await bounds()-first)<1);
    await p.locator('#btn-reset').click();
    await clear('notes');
    assert.deepEqual((await snapshot()).noteAnchors,{});
    assert.deepEqual((await snapshot()).boxes,redrawn.boxes);
    await open(title);
    await p.setViewportSize({width:390,height:844});
    await menu();
    for (const id of ['pdf-show-boxes','pdf-show-notes','pdf-clear-boxes','pdf-clear-notes','pdf-forget','pdf-resume-positions']) {
      const rect = await p.locator('#'+id).boundingBox();
      assert(rect && rect.x>=0 && rect.x+rect.width<=390 && rect.y>=0 && rect.y+rect.height<=844);
    }
    await clear('notes',false);
    await clear('notes');
    const boxesOnly = await snapshot();
    assert.deepEqual(boxesOnly.mapping,initial.mapping);
    assert.deepEqual(Object.keys(boxesOnly.boxes),Object.keys(initial.boxes));
    for (const [number,box] of Object.entries(initial.boxes)) {
      const {highlights,...geometry} = box;
      assert.deepEqual(boxesOnly.boxes[number],geometry);
    }
    await p.setViewportSize({width:1240,height:820});
    await open(title);
    assert.deepEqual(await snapshot(),boxesOnly);
    await menu();
    assert(await p.locator('#pdf-clear-notes').isDisabled());
    assert(await p.locator('#pdf-clear-boxes').isEnabled());
    const cursor = p.locator('#pdf-show-notes');
    assert(await cursor.isEnabled() && !await cursor.isChecked());
    await cursor.check();
    assert.equal(await p.evaluate(()=>CompanionPDF.hasUnsavedPdf()),false);
    await open(title);
    assert.deepEqual(await snapshot(),{...boxesOnly,showAutomaticNotes:true});
    await menu();
    assert(await cursor.isChecked());
    console.log('Verified measure-only, beat feedback, independent cursor and clears, repeat mappings, Save a copy, reopen and backup restore.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
