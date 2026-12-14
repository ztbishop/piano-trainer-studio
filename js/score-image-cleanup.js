// Work on copies of one page at a time. All handles stay in source coordinates.
const fullPage = () => [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const radians = degrees => degrees*Math.PI/180;

export function isValidCrop(corners) {
  if (!Array.isArray(corners) || corners.length!==4) return false;
  for (const p of corners) {
    if (!p || ![p.x,p.y].every(v=>Number.isFinite(v) && v>=0 && v<=1)) return false;
  }
  return corners.every((a,i)=>{
    const b=corners[(i+1)%4], c=corners[(i+2)%4];
    return (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x) >= .005;
  });
}

function surface(width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width));
  canvas.height=Math.max(1,Math.round(height));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality='high';
  return ctx;
}

function copyPage(source,limit) {
  const scale=Math.min(1,limit/Math.max(source.width,source.height));
  const ctx=surface(source.width*scale,source.height*scale);
  ctx.drawImage(source,0,0,ctx.canvas.width,ctx.canvas.height);
  return ctx.canvas;
}

function grayscale(page) {
  const {width,height}=page;
  const {data}=page.getContext('2d').getImageData(0,0,width,height);
  const gray=new Uint8Array(width*height);
  for (let i=0;i<gray.length;i++) gray[i]=(data[4*i]+2*data[4*i+1]+data[4*i+2])/4;
  return gray;
}

// Look for a sustained dark-to-light step along many rays from each side.
// Fit each edge independently and leave the whole photo if a side is missing.
function paperEdges(gray,width,height) {
  if (Math.min(width,height)<100) return null;
  function edge(vertical,reverse) {
    const length=vertical?width:height, span=vertical?height:width;
    const stride=(vertical?1:width)*(reverse?-1:1), points=[];
    for (let i=0;i<=40;i++) {
      const t=.2+.6*i/40;
      const offset=Math.floor(t*span)*(vertical?width:1)+(reverse?(length-1)*-stride:0);
      const pixel=d=>gray[offset+d*stride];
      // A barline, frame or dark title can also have a straight bright edge.
      // Only accept rays starting on a visibly darker surface outside the page.
      const border=(pixel(0)+pixel(1)+pixel(2))/3;
      if (border>192) continue;
      for (let d=3;d<length*.43;d++) {
        const inside=(pixel(d)+pixel(d+1)+pixel(d+2))/3;
        const outside=(pixel(d-1)+pixel(d-2)+pixel(d-3))/3;
        if (inside<150 || inside-outside<46 || pixel(d+4)<140) continue;
        if (inside-Math.max(border,pixel(Math.floor(d/2)))<30) continue;
        const pos=(d+2)/length;
        points.push({t,pos:reverse?1-pos:pos});
        break;
      }
    }
    if (points.length<28) return null;
    // A few rays can hit the binding or another object before the paper.
    const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
    const slopes=[];
    for (const a of points) for (const b of points) {
      if (b.t-a.t>.12) slopes.push((b.pos-a.pos)/(b.t-a.t));
    }
    const m=median(slopes), b=median(points.map(p=>p.pos-m*p.t));
    const good=points.filter(p=>Math.abs(p.pos-m*p.t-b)<.006);
    if (good.length<28 || Math.abs(m)>.55) return null;
    const mean=f=>good.reduce((sum,p)=>sum+f(p),0)/good.length;
    const middle=mean(p=>p.t);
    const slope=mean(p=>(p.t-middle)*p.pos)/mean(p=>(p.t-middle)**2);
    return {slope,intercept:mean(p=>p.pos)-slope*middle};
  }
  const left=edge(true,false), right=edge(true,true), top=edge(false,false), bottom=edge(false,true);
  if (!left || !right || !top || !bottom) return null;
  function intersect(side,end) {
    const x=(side.intercept+side.slope*end.intercept)/(1-side.slope*end.slope);
    return {x,y:end.intercept+end.slope*x};
  }
  const corners=[intersect(left,top),intersect(right,top),intersect(right,bottom),intersect(left,bottom)];
  if (!isValidCrop(corners) || !fullPage().every(({x,y},i)=>
    Math.abs(corners[i].x-x)<.36 && Math.abs(corners[i].y-y)<.36)) return null;
  return corners;
}

// Inverse map the output unit square onto the four corners using a homography.
// Bilinear sampling keeps thin staff strokes connected through the transform.
function rectify(source,corners,limit) {
  if (!isValidCrop(corners) || fullPage().every(({x,y},i)=>x===corners[i].x && y===corners[i].y))
    return copyPage(source,limit);
  const {width:w,height:h}=source;
  const [a,b,c,d]=corners.map(({x,y})=>({x:x*w,y:y*h}));
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const wide=(distance(a,b)+distance(c,d))/2, tall=(distance(b,c)+distance(d,a))/2;
  const scale=Math.min(1,limit/Math.max(wide,tall));
  const ctx=surface(wide*scale,tall*scale);
  const {width,height}=ctx.canvas;
  const src=source.getContext('2d').getImageData(0,0,w,h).data;
  const image=ctx.createImageData(width,height), out=image.data;
  const bx=b.x-c.x, by=b.y-c.y, dx=d.x-c.x, dy=d.y-c.y;
  const ex=a.x-b.x+c.x-d.x, ey=a.y-b.y+c.y-d.y;
  const det=bx*dy-by*dx, g=(ex*dy-ey*dx)/det, k=(bx*ey-by*ex)/det;
  const ux=(1+g)*b.x-a.x, uy=(1+g)*b.y-a.y, vx=(1+k)*d.x-a.x, vy=(1+k)*d.y-a.y;
  for (let y=0,p=0;y<height;y++) {
    const v=(y+.5)/height;
    for (let x=0;x<width;x++,p+=4) {
      const u=(x+.5)/width, z=1/(1+g*u+k*v);
      const sx=clamp((a.x+ux*u+vx*v)*z-.5,0,w-1), sy=clamp((a.y+uy*u+vy*v)*z-.5,0,h-1);
      const x0=Math.floor(sx), y0=Math.floor(sy), fx=sx-x0, fy=sy-y0;
      const i=4*(y0*w+x0), j=x0===w-1?i:i+4, row=y0===h-1?0:4*w;
      for (let ch=0;ch<4;ch++) {
        out[p+ch]=((1-fx)*src[i+ch]+fx*src[j+ch])*(1-fy)
          + ((1-fx)*src[i+row+ch]+fx*src[j+row+ch])*fy;
      }
    }
  }
  ctx.putImageData(image,0,0);
  return ctx.canvas;
}

function percentile(histogram,rank) {
  let n=0;
  for (let i=0;i<256;i++) if ((n+=histogram[i])>=rank) return i;
  return 255;
}

// Estimate the paper from the brighter pixels in each tile. Interpolating
// between tile centers avoids drawing a grid into uneven lighting.
function normalize(gray,width,height) {
  const size=Math.max(16,Math.round(Math.max(width,height)/35));
  const nx=Math.ceil(width/size), ny=Math.ceil(height/size);
  const paper=new Uint8Array(nx*ny), hist=new Uint32Array(256);
  for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
    const x0=Math.round(i*width/nx), x1=Math.round((i+1)*width/nx);
    const y0=Math.round(j*height/ny), y1=Math.round((j+1)*height/ny);
    hist.fill(0);
    for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) hist[gray[y*width+x]]++;
    paper[j*nx+i]=percentile(hist,(x1-x0)*(y1-y0)*.86);
  }
  const shadow=paper.filter(level=>level<235).length>paper.length*.08;
  hist.fill(0);
  const row=new Float32Array(nx);
  for (let y=0;y<height;y++) {
    const v=clamp((y+.5)*ny/height-.5,0,ny-1);
    const j=Math.floor(v), fy=v-j;
    for (let i=0;i<nx;i++) row[i]=(1-fy)*paper[j*nx+i]+fy*paper[Math.min(j+1,ny-1)*nx+i];
    for (let x=0;x<width;x++) {
      const u=clamp((x+.5)*nx/width-.5,0,nx-1);
      const i=Math.floor(u), fx=u-i;
      const base=Math.max(64,(1-fx)*row[i]+fx*row[Math.min(i+1,nx-1)]);
      const p=y*width+x;
      gray[p]=Math.min(255,Math.round(255*gray[p]/base));
      hist[gray[p]]++;
    }
  }
  const ink=255-percentile(hist,gray.length*.002);
  const gain=clamp(290/Math.max(1,ink),1.35,4);
  for (let i=0;i<gray.length;i++) gray[i]=clamp(Math.round(255-(250-gray[i])*gain),0,255);
  return shadow || (ink>18 && ink<145);
}

// At the correct slope the ink on staff lines projects onto narrow rows.
// Score the change between adjacent rows to favor long lines over text.
function deskew(gray,width,height) {
  if (Math.min(width,height)<80) return 0;
  const xs=[], ys=[], step=Math.max(1,Math.round(width/420));
  const margin=Math.ceil(width*.04), border=Math.ceil(height*.04);
  for (let y=border;y<height-border;y++) for (let x=margin;x<width-margin;x+=step) {
    const i=y*width+x;
    if (gray[i]<207 && Math.max(gray[i-2*width],gray[i+2*width])-gray[i]>28) {
      xs.push(x);
      ys.push(y);
    }
  }
  if (xs.length<width/step || xs.length>width*height/step*.25) return 0;
  const pad=Math.ceil(width*.24)+2;
  // Combine four subpixel alignments. A single grid favors slopes where the
  // middle of the ink happens to land exactly on an integer row.
  const bins=new Float32Array(4*(height+2*pad)), rows=new Float32Array(bins.length);
  function score(degrees) {
    const slope=Math.tan(radians(degrees));
    bins.fill(0);
    for (let i=0;i<xs.length;i++) {
      const y=4*(ys[i]+pad-slope*xs[i]), j=Math.floor(y);
      bins[j]+=j+1-y;
      bins[j+1]+=y-j;
    }
    let energy=0;
    for (let j=4;j<bins.length-3;j++) {
      rows[j]=bins[j]+.75*(bins[j-1]+bins[j+1])+.5*(bins[j-2]+bins[j+2])+.25*(bins[j-3]+bins[j+3]);
      energy+=(rows[j]-rows[j-4])**2;
    }
    return energy;
  }
  const level=score(0);
  let best=0, value=level;
  for (const [stepSize,count] of [[.2,60],[.01,20],[.001,10]]) {
    const center=best;
    for (let i=-count;i<=count;i++) {
      const angle=center+stepSize*i;
      const energy=score(angle);
      if (energy>value) { best=angle; value=energy; }
    }
  }
  if (Math.abs(best)<.04 || Math.abs(best)>12 || value<level*1.15) return 0;
  score(best);
  let peaks=0;
  for (let i=1;i<rows.length-1;i++) {
    if (rows[i]>width/step*.22 && rows[i]>rows[i-1] && rows[i]>=rows[i+1]) peaks++;
  }
  return peaks>=4 ? -Number(best.toFixed(3)) : 0;
}

export function analyzePage(source,{detectEdges=true}={}) {
  const preview=copyPage(source,2000);
  const pixels=grayscale(preview);
  const crop=detectEdges && paperEdges(pixels,preview.width,preview.height);
  const page=crop?rectify(preview,crop,2000):preview;
  const gray=crop?grayscale(page):pixels;
  const enhance=normalize(gray,page.width,page.height);
  const angle=deskew(gray,page.width,page.height);
  page.width=preview.width=1;
  return {corners:crop || fullPage(),angle,enhance};
}

export function renderPage(source,{corners,angle=0,rotate=0,enhance=false}={},maxSide=3200) {
  const page=rectify(source,corners,maxSide);
  const {width,height}=page;
  if (enhance) {
    const gray=grayscale(page);
    normalize(gray,width,height);
    const ctx=page.getContext('2d'), image=ctx.createImageData(width,height);
    for (let i=0;i<gray.length;i++) {
      image.data[4*i]=image.data[4*i+1]=image.data[4*i+2]=gray[i];
      image.data[4*i+3]=255;
    }
    ctx.putImageData(image,0,0);
  }
  const turn=radians(rotate+angle);
  if (!turn || !Number.isFinite(turn)) return page;
  const c=Math.abs(Math.cos(turn)), s=Math.abs(Math.sin(turn));
  const w=c*width+s*height, h=s*width+c*height;
  const scale=Math.min(1,maxSide/Math.max(w,h));
  const ctx=surface(w*scale,h*scale);
  ctx.translate(ctx.canvas.width/2,ctx.canvas.height/2);
  ctx.rotate(turn);
  ctx.scale(scale,scale);
  ctx.drawImage(page,-width/2,-height/2);
  page.width=1;
  return ctx.canvas;
}
