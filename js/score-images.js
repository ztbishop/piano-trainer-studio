// Local image import is a preparation step. Only the reviewed PDF enters the
// existing reader, library and optional desktop conversion paths.
const previewSide = 1800, outputSide = 3200, maxBytes = 100 * 1024 * 1024;
let preparing = false;

export function downloadPdf(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function isScoreImage(file) {
  return /\.(?:png|jpe?g|webp)$/i.test(file?.name) || /^image\/(?:png|jpeg|webp)$/i.test(file?.type);
}

function whiteCanvas(w, h) {
  if (!(w > 0 && h > 0) || Math.max(w/h, h/w) > 10) throw Error('Choose a complete sheet of music.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return ctx;
}

async function loadImage(file, maxSide) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, {imageOrientation:'from-image'});
  } catch {
    throw Error('Could not read “' + file.name + '”. Choose a valid PNG, JPEG or WebP page.');
  }
  try {
    const {width, height} = bitmap;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    if (Math.max(width/height,height/width)>10) {
      throw Error('For a long, narrow image, choose Arrange original images… to place it on a sheet.');
    }
    const ctx = whiteCanvas(width * scale, height * scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, ctx.canvas.width, ctx.canvas.height);
    return ctx.canvas;
  } finally {
    bitmap.close();
  }
}

async function loadPdfPage(doc, number, maxSide, OPS) {
  const page = await doc.getPage(number);
  try {
    const {width, height} = page.getViewport({scale:1});
    // A second resize before deskew can blur fine staff lines. Avoid enlarging
    // a scan when the page is one bitmap with the same aspect ratio.
    if (maxSide === outputSide) {
      const ops = await page.getOperatorList();
      const images = ops.argsArray.filter((_,i) => ops.fnArray[i] === OPS.paintImageXObject);
      if (images.length === 1 && !ops.fnArray.includes(OPS.showText)) {
        const [,w,h] = images[0];
        if (Math.max(w,h) >= previewSide && Math.abs((w/h)/(width/height)-1) < .001) {
          maxSide = Math.min(maxSide, Math.max(w,h));
        }
      }
    }
    const viewport = page.getViewport({scale:maxSide / Math.max(width, height)});
    const ctx = whiteCanvas(viewport.width, viewport.height);
    await page.render({canvasContext:ctx, viewport}).promise;
    return ctx.canvas;
  } finally {
    page.cleanup();
  }
}

// Preserve fine staff lines losslessly on typical printed pages. Bound the
// storage cost of noisy photographs with a high quality JPEG fallback.
async function encodePage(canvas) {
  const {width, height} = canvas;
  if (typeof CompressionStream === 'function') {
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let channels = 1;
    for (let i=0; i<pixels.length; i+=4) {
      if (pixels[i] !== pixels[i+1] || pixels[i] !== pixels[i+2]) { channels = 3; break; }
    }
    const raw = new Uint8Array(width * height * channels);
    for (let i=0, j=0; i<pixels.length; i+=4) {
      raw[j++] = pixels[i];
      if (channels === 3) { raw[j++] = pixels[i+1]; raw[j++] = pixels[i+2]; }
    }
    const compressed = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    const image = await new Response(compressed).blob();
    if (image.size <= 1536 * 1024) {
      return {image, color:channels === 1 ? 'DeviceGray' : 'DeviceRGB', filter:'FlateDecode'};
    }
  }
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (image?.type !== 'image/jpeg') throw Error('Unable to encode the page. Try a smaller image.');
  return {image, color:'DeviceRGB', filter:'DCTDecode'};
}

// The default PDF.js fingerprint only considers the beginning of a PDF.
// Include every page so editions with an identical first page cannot share boxes.
async function documentId(blob) {
  if (!globalThis.crypto?.subtle) {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), hex).join('');
  }
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest, 0, 16), hex).join('');
}
function hex(byte) { return byte.toString(16).padStart(2, '0'); }

async function autoSettings(page, engine) {
  if (page.settings) return page.settings;
  const preview = await page.load(previewSide);
  try {
    page.settings = {...engine.analyzePage(preview), rotate:0};
    return page.settings;
  } finally {
    preview.width = 0;
  }
}

// Re-encoding a level scan can move very fine strokes by a pixel. If nothing
// changed, retain every original byte, including glyphs and the attachment ID.
async function unchangedPdf(pages, ordered, progress, engine) {
  if (ordered.length !== pages.length || ordered.some((page,i) => page !== pages[i])) return false;
  const full = [[0,0],[1,0],[1,1],[0,1]];
  for (const [i,page] of ordered.entries()) {
    progress(i+1, ordered.length, 'Checking');
    const {corners, angle, rotate, enhance} = await autoSettings(page, engine);
    if (angle || rotate || enhance || corners.some(({x,y},i) => x !== full[i][0] || y !== full[i][1])) return false;
  }
  return true;
}

// A single image XObject per page, no text substitution or external resources.
// Stream objects use binary Blobs. All syntax is ASCII so offsets count bytes.
export async function makeImagePdf(name, pages, progress, render) {
  const chunks = [], offsets = [0], refs = [];
  let size = 0;
  const write = part => {
    chunks.push(part);
    size += typeof part === 'string' ? part.length : part.size;
    if (size > maxBytes) throw Error('The prepared PDF exceeds 100 MB. Try fewer pages.');
  };
  function object(id, ...parts) {
    offsets[id] = size;
    write(id + ' 0 obj\n');
    parts.forEach(write);
    write('\nendobj\n');
  }
  write('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  for (const [i, page] of pages.entries()) {
    progress(i+1, pages.length);
    await new Promise(resolve => setTimeout(resolve, 0));
    const rendered = await render(page);
    const canvas = rendered.canvas ?? rendered;
    try {
      const {width, height} = canvas;
      const {image, color, filter} = await encodePage(canvas);
      const scale = 842 / Math.max(width, height);
      // Recognition copies retain the original physical page dimensions.
      const w = (rendered.points?.width ?? width * scale).toFixed(3);
      const h = (rendered.points?.height ?? height * scale).toFixed(3);
      const id = 3 + i*3;
      refs.push(id+' 0 R');
      object(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
      object(id+1, '<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /Interpolate true /ColorSpace /'+color+' /BitsPerComponent 8 /Filter /'+filter+' /Length '+image.size+' >>\nstream\n', image, '\nendstream');
      const draw = 'q '+w+' 0 0 '+h+' 0 0 cm /Im Do Q';
      object(id+2, '<< /Length '+draw.length+' >>\nstream\n'+draw+'\nendstream');
    } finally {
      canvas.width = 0;
    }
  }
  object(2, '<< /Type /Pages /Count '+refs.length+' /Kids ['+refs.join(' ')+'] >>');
  const start = size;
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10,'0')+' 00000 n \n');
  const id = await documentId(new Blob(chunks));
  write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R /ID [<'+id+'><'+id+'>] >>\nstartxref\n'+start+'\n%%EOF\n');
  return new File(chunks, name, {type:'application/pdf'});
}

export async function openSourcePdf(file, {excerpts=false}={}) {
  const lib = await import('../assets/vendor/pdfjs/build/pdf.min.mjs');
  const asset = path => new URL('../assets/vendor/pdfjs/'+path, import.meta.url).href;
  lib.GlobalWorkerOptions.workerSrc = asset('build/pdf.worker.min.mjs');
  // A large method book can be much bigger than the resulting sheet.
  // Let PDF.js request ranges from the local File as the player turns pages.
  const chunk = 256*1024;
  let input;
  if (excerpts && file.size > 8*1024*1024) {
    const read = async (start,end) => new Uint8Array(await file.slice(start,end).arrayBuffer());
    const range = new lib.PDFDataRangeTransport(file.size,await read(0,chunk),true);
    let disposed = false;
    range.abort = () => { disposed = true; };
    range.requestDataRange = async (start,end) => {
      try {
        const bytes = await read(start,end);
        if (!disposed) range.onDataRange(start,bytes);
      } catch {
        if (!disposed) await task.destroy();
      }
    };
    input = {range,rangeChunkSize:chunk,disableAutoFetch:true,disableStream:true};
  } else input = {data:new Uint8Array(await file.arrayBuffer())};
  const task = lib.getDocument({...input,isEvalSupported:false,
    wasmUrl:asset('wasm/'), cMapUrl:asset('cmaps/'), cMapPacked:true,
    standardFontDataUrl:asset('standard_fonts/'), iccUrl:asset('iccs/')});
  try {
    return {doc:await task.promise, OPS:lib.OPS};
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

export async function prepareScoreImages(files) {
  const list = Array.from(files);
  if (!list.length) return null;
  if (preparing) throw Error('Finish the current page review first.');
  const first = list[0];
  const isPdf = list.length === 1 && (/\.pdf$/i.test(first.name) || first.type === 'application/pdf');
  if (!isPdf && !list.every(isScoreImage)) throw Error('Choose one PDF or a set of PNG, JPEG or WebP images.');
  preparing = true;
  let sourcePdf;
  try {
    const [{reviewScoreImages}, engine] = await Promise.all([
      import('./score-image-review.js'), import('./score-image-cleanup.js')
    ]);
    let pages;
    if (isPdf) {
      sourcePdf = await openSourcePdf(first);
      const {doc, OPS} = sourcePdf;
      pages = Array.from({length:doc.numPages}, (_,i) => ({
        label:'Page '+(i+1), settings:null, load:side => loadPdfPage(doc, i+1, side, OPS)
      }));
    } else {
      pages = list.map(file => ({file, label:file.name, settings:null, load:side => loadImage(file, side)}));
    }
    const name = (first.name.replace(/\.[^.]+$/, '') || 'Score') + (isPdf ? '-cleaned.pdf' : '.pdf');
    const result = await reviewScoreImages({pages, isPdf, async build(ordered, progress) {
      if (isPdf && await unchangedPdf(pages, ordered, progress, engine)) return first;
      return makeImagePdf(name, ordered, progress, async page => {
        await autoSettings(page, engine);
        const source = await page.load(outputSide);
        try { return engine.renderPage(source, page.settings, outputSide); }
        finally { source.width = 0; }
      });
    }});
    if (!result?.excerpts) return result;
    const {arrangeExcerpts} = await import('./score-excerpts.js');
    return await arrangeExcerpts(result.excerpts);
  } finally {
    preparing = false;
    await sourcePdf?.doc.loadingTask.destroy();
  }
}
