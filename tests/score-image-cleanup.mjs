// Exercise actual Canvas sampling in an empty Chrome page. No app data or server.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {after,before,test} from 'node:test';
import {isValidCrop} from '../js/score-image-cleanup.js';

const whole=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
let browser, page;
before(async ()=>{
  const {chromium}=createRequire(import.meta.url)('playwright');
  browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  page=await browser.newPage();
  const engine=readFileSync(new URL('../js/score-image-cleanup.js',import.meta.url));
  await page.evaluate(async code=>{
    window.cleanup=await import('data:text/javascript;base64,'+code);
    window.paper=(width=800,height=1000,color='white')=>{
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle=color;
      ctx.fillRect(0,0,width,height);
      return ctx;
    };
    window.pixel=(canvas,x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data);
    window.music=(degrees=0,faded=false)=>{
      const ctx=paper();
      if (faded) {
        const shade=ctx.createLinearGradient(0,0,800,0);
        shade.addColorStop(0,'#aaa');
        shade.addColorStop(1,'#fafafa');
        ctx.fillStyle=shade;
        ctx.fillRect(0,0,800,1000);
      }
      ctx.translate(400,500);
      ctx.rotate(degrees*Math.PI/180);
      ctx.fillStyle=faded?'rgba(0,0,0,.34)':'black';
      for (let y=-360;y<360;y+=130) {
        for (let n=0;n<5;n++) ctx.fillRect(-330,y+9*n,660,2);
        for (let x=-330;x<=330;x+=165) ctx.fillRect(x,y,2,38);
      }
      return ctx.canvas;
    };
  },engine.toString('base64'));
});
after(async ()=>browser?.close());

test('clean, level music retains the whole page, color and original pixels',async ()=>{
  const result=await page.evaluate(()=>{
    const src=music(), ctx=src.getContext('2d');
    ctx.resetTransform();
    ctx.fillStyle='blue';
    ctx.fillRect(22,34,10,12);
    const original=src.toDataURL();
    const settings=cleanup.analyzePage(src);
    const out=cleanup.renderPage(src,settings);
    return {settings,unchanged:out!==src && out.toDataURL()===original && src.toDataURL()===original};
  });
  assert.deepEqual(result,{settings:{corners:whole,angle:0,enhance:false},unchanged:true});
});

test('a faint, shaded staff gains contrast without darkening the paper',async ()=>{
  const result=await page.evaluate(()=>{
    const src=music(0,true), settings=cleanup.analyzePage(src);
    const out=cleanup.renderPage(src,settings);
    return {settings,line:pixel(out,120,140)[0], left:pixel(out,120,145)[0], right:pixel(out,681,145)[0]};
  });
  assert.equal(result.settings.enhance,true);
  assert.equal(result.settings.angle,0);
  assert.ok(result.left>250 && result.right>250 && result.line<40,JSON.stringify(result));
});

test('staff slope corrects both directions, including faded lines, and leaves a lone edge alone',async ()=>{
  const estimates=await page.evaluate(()=>{
    const values=[.5,-2,8.4].map(angle=>{
      const src=music(angle,angle<0), settings=cleanup.analyzePage(src);
      const out=cleanup.renderPage(src,settings);
      const residual=cleanup.analyzePage(out).angle;
      return {angle,correction:settings.angle,residual,white:pixel(out,0,0)};
    });
    const line=paper();
    line.rotate(.05);
    line.fillStyle='black';
    line.fillRect(80,240,620,2);
    return {values,single:cleanup.analyzePage(line.canvas).angle,blank:cleanup.analyzePage(paper().canvas).angle};
  });
  assert.equal(estimates.single,0);
  assert.equal(estimates.blank,0);
  for (const estimate of estimates.values) {
    assert.ok(Math.abs(estimate.angle+estimate.correction)<.04,JSON.stringify(estimate));
    assert.equal(estimate.residual,0);
    assert.deepEqual(estimate.white,[255,255,255,255]);
  }
});

test('a trapezoid rectifies its diagonal intersection to the center, with all four edges required',async ()=>{
  const result=await page.evaluate(()=>{
    const ctx=paper(800,1000,'#333');
    ctx.fillStyle='white';
    ctx.beginPath();
    ctx.moveTo(160,100);
    ctx.lineTo(640,100);
    ctx.lineTo(720,900);
    ctx.lineTo(80,900);
    ctx.fill();
    ctx.fillStyle='red';
    ctx.fillRect(394,100+800*3/7-6,12,12);
    const src=ctx.canvas, settings=cleanup.analyzePage(src);
    const out=cleanup.renderPage(src,settings);
    const disabled=cleanup.analyzePage(src,{detectEdges:false}).corners;
    ctx.fillStyle='white';
    ctx.fillRect(0,0,800,200);
    return {corners:settings.corners,center:pixel(out,out.width/2,out.height/2),
      disabled,missing:cleanup.analyzePage(src).corners};
  });
  const expected=[[.2,.1],[.8,.1],[.9,.9],[.1,.9]];
  result.corners.forEach(({x,y},i)=>{
    assert.ok(Math.hypot(x-expected[i][0],y-expected[i][1])<.008,JSON.stringify(result.corners));
  });
  assert.deepEqual(result.center,[255,0,0,255]);
  assert.deepEqual(result.disabled,whole);
  assert.deepEqual(result.missing,whole);
});

test('printed barlines or a frame inside white margins cannot trigger automatic cropping',async ()=>{
  const corners=await page.evaluate(()=>{
    const ctx=music().getContext('2d');
    ctx.resetTransform();
    ctx.strokeStyle='black';
    ctx.lineWidth=5;
    ctx.strokeRect(48,90,704,820);
    return cleanup.analyzePage(ctx.canvas).corners;
  });
  assert.deepEqual(corners,whole);
});

test('crop uses source coordinates before rotation, respecting the requested size bound',async ()=>{
  const result=await page.evaluate(()=>{
    const ctx=paper(300,200);
    ctx.fillStyle='green';
    ctx.fillRect(55,25,10,10);
    const corners=[{x:0,y:0},{x:.5,y:0},{x:.5,y:1},{x:0,y:1}];
    const rotated=cleanup.renderPage(ctx.canvas,{corners,rotate:90});
    const small=cleanup.renderPage(ctx.canvas,{corners,rotate:270,angle:2},100);
    return {size:[rotated.width,rotated.height],green:pixel(rotated,170,60),long:Math.max(small.width,small.height)};
  });
  assert.deepEqual(result,{size:[200,150],green:[0,128,0,255],long:100});
});

test('crossed, collapsed and malformed crop handles fall back to a full copy',async ()=>{
  const [a,b,c,d]=whole;
  assert.ok(isValidCrop(whole));
  for (const invalid of [null,Array(4),[a,c,b,d],[a,a,c,d],[a,d,c,b],[{x:NaN,y:0},b,c,d],[a,b,{x:1.2,y:1},d]]) {
    assert.equal(isValidCrop(invalid),false);
  }
  assert.ok(await page.evaluate(corners=>{
    const src=music();
    return cleanup.renderPage(src,{corners}).toDataURL()===src.toDataURL();
  },[a,c,b,d]));
});
