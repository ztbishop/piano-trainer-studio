import {makeImagePdf, openSourcePdf, isScoreImage} from './score-images.js';
import {sheetWidth, sheetHeight} from './score-excerpt-layout.js';
import {rasterStaves} from './pdf-measure-detection.js';

export const whole = {x:0,y:0,w:1,h:1};

function surface(w,h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(w));
  canvas.height = Math.max(1,Math.round(h));
  const ctx = canvas.getContext('2d',{alpha:false});
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function crop(ctx,source,box) {
  const {width,height} = source;
  ctx.drawImage(source,box.x*width,box.y*height,box.w*width,box.h*height,
    0,0,ctx.canvas.width,ctx.canvas.height);
}

// Read just one source page for display or export. An output crop is rendered
// directly from the PDF viewport or the original image, never its thumbnail.
async function render(source, box, size) {
  const page = source.doc && await source.doc.getPage(source.number);
  const bitmap = page ? null : await createImageBitmap(source.file,{imageOrientation:'from-image'});
  try {
    const {width,height} = page ? page.getViewport({scale:1}) : bitmap;
    const factor = Math.min(page ? Infinity : 1,1800/Math.max(width,height));
    const ctx = size ? surface(size.width,size.height) : surface(width*factor,height*factor);
    if (page) {
      const viewport = page.getViewport({scale:1});
      const sx = ctx.canvas.width/(width*box.w), sy = ctx.canvas.height/(height*box.h);
      const transform = [sx,0,0,sy,-box.x*width*sx,-box.y*height*sy];
      await page.render({canvasContext:ctx, viewport, transform}).promise;
    } else crop(ctx,bitmap,box);
    return {canvas:ctx.canvas,width,height};
  } finally {
    bitmap?.close();
    page?.cleanup();
  }
}

export function previewPage(source) { return render(source,whole); }

export function thumbnail(preview, box) {
  const w = preview.width*box.w, h = preview.height*box.h;
  const s = Math.min(1,650/Math.max(w,h));
  const ctx = surface(w*s,h*s);
  crop(ctx,preview,box);
  const url = ctx.canvas.toDataURL('image/jpeg',.9);
  ctx.canvas.width = 0;
  return url;
}

// Estimate detail on the input pixels, before any enlargement for printing.
// A sparse passage or a photo may have no reliably detectable staff.
export function imageDetail(preview,box,nativeWidth) {
  const w = preview.width*box.w, h = preview.height*box.h;
  const ctx = surface(w,h);
  crop(ctx,preview,box);
  const {width,height} = ctx.canvas;
  const data = ctx.getImageData(0,0,width,height).data;
  ctx.canvas.width = 0;
  const gray = new Uint8Array(width*height);
  for (let i=0; i<gray.length; i++) gray[i]=(data[4*i]+2*data[4*i+1]+data[4*i+2])/4;
  const gaps = rasterStaves(gray,width,height).map(s=>s.gap).sort((a,b)=>a-b);
  return gaps.length ? Math.round(gaps[Math.floor(gaps.length/2)]*nativeWidth/preview.width) : null;
}

export async function sourcePages(files) {
  if (files.every(isScoreImage)) return files.map(file=>({file,label:file.name}));
  if (files.length !== 1 || !(/\.pdf$/i.test(files[0].name) || files[0].type==='application/pdf')) {
    throw Error('Choose one PDF or PNG, JPEG or WebP images.');
  }
  const {doc} = await openSourcePdf(files[0],{excerpts:true});
  return Array.from({length:doc.numPages},(_,i)=>({doc,number:i+1,label:files[0].name}));
}

export function exportSheet(name,pages,sources,signal,progress) {
  return makeImagePdf(name,pages,progress,async items=>{
    signal.throwIfAborted();
    const ctx = surface(sheetWidth,sheetHeight);
    for (const item of items) {
      signal.throwIfAborted();
      const {clip,x,y} = item;
      const {canvas} = await render(sources[clip.page],clip.box,item);
      ctx.drawImage(canvas,x,y);
      canvas.width = 0;
    }
    return ctx.canvas;
  });
}
