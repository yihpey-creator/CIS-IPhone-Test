/* OpenMapTiles MVT Canvas 2D fallback for non-WebGL browsers.
 * No third-party SDK, no animation loop, no requests while disabled. */
(function(root){
'use strict';
const utf=new TextDecoder(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function reader(bytes){
 let i=0;const end=bytes.length;
 function uint(){let value=0,m=1;for(let k=0;k<10;k++){if(i>=end)throw Error('Truncated vector tile');const b=bytes[i++];value+=(b&127)*m;if(b<128)return value;m*=128}throw Error('Invalid vector tile')}
 function slice(){const n=uint(),s=i;i+=n;if(i>end)throw Error('Truncated vector tile');return bytes.subarray(s,i)}
 function skip(w){if(w===0)uint();else if(w===1)i+=8;else if(w===2)slice();else if(w===5)i+=4;else throw Error('Unsupported vector tile field');if(i>end)throw Error('Truncated vector tile')}
 return {uint,slice,skip,string:()=>utf.decode(slice()),done:()=>i>=end};
}
const packed=b=>{const a=[],r=reader(b);while(!r.done())a.push(r.uint());return a};
function value(b){const r=reader(b);while(!r.done()){const tag=r.uint(),f=tag>>>3,w=tag&7;if(f===1&&w===2)return r.string();if([4,5,6,7].includes(f)&&w===0)return r.uint();r.skip(w)}return null}
function geometry(g){
 let i=0,x=0,y=0,run=null,paths=[];const zig=v=>v%2?-(v+1)/2:v/2;
 while(i<g.length){const raw=g[i++],cmd=raw%8,count=Math.floor(raw/8);if(count<1||count>200000)throw Error('Invalid geometry command');
  if(cmd===1||cmd===2){if(i+count*2>g.length)throw Error('Truncated geometry');for(let j=0;j<count;j++){x+=zig(g[i++]);y+=zig(g[i++]);if(cmd===1||!run){run=[];paths.push(run)}run.push([x,y])}}
  else if(cmd===7){if(run?.length)run.push(run[0])}else throw Error('Unsupported geometry command');
 }
 return paths;
}
function feature(b,keys,vals){
 const r=reader(b);let tags=[],typ=0,g=[];
 while(!r.done()){const tag=r.uint(),f=tag>>>3,w=tag&7;if(f===2&&w===2)tags=packed(r.slice());else if(f===3&&w===0)typ=r.uint();else if(f===4&&w===2)g=packed(r.slice());else r.skip(w)}
 if(!typ||!g.length)return null;
 const props={};for(let i=0;i+1<tags.length;i+=2){const k=keys[tags[i]];if(k)props[k]=vals[tags[i+1]]}
 return {typ,props,paths:geometry(g)};
}
const keep=new Set(['water','waterway','landcover','landuse','park','transportation','transportation_name','place','boundary']);
function layer(b){
 const r=reader(b),keys=[],vals=[],raw=[];let name='',extent=4096;
 while(!r.done()){const tag=r.uint(),f=tag>>>3,w=tag&7;if(f===1&&w===2)name=r.string();else if(f===2&&w===2)raw.push(r.slice());else if(f===3&&w===2)keys.push(r.string());else if(f===4&&w===2)vals.push(value(r.slice()));else if(f===5&&w===0)extent=r.uint();else r.skip(w)}
 if(!keep.has(name)||!extent)return null;
 const features=[];for(const b of raw){try{const f=feature(b,keys,vals);if(f)features.push(f)}catch(_){}}
 return {name,extent,features};
}
function decode(data){
 const r=reader(new Uint8Array(data)),layers=[];
 while(!r.done()){const tag=r.uint(),f=tag>>>3,w=tag&7;if(f===3&&w===2){const l=layer(r.slice());if(l)layers.push(l)}else r.skip(w)}return layers;
}
const nameOf=p=>p['name:zh-Hant']||p.name||p['name:local']||p['name:latin']||p['name:en']||'';
function lineStyle(f,z){
 const c=String(f.props.class||''),sub=String(f.props.subclass||'');
 if(/rail|aerial|ferry|pier/.test(c)||/rail|aerial/.test(sub))return null;
 if(c==='motorway'||c==='trunk')return ['#54686d',z<10?1.4:3.4];
 if(c==='primary')return ['#54656a',z<12?1.2:2.8];
 if(c==='secondary'||c==='tertiary')return ['#46575c',z<12?1:2.2];
 if(z<12)return null;
 if(c==='path'||c==='track'||c==='cycleway'||sub==='cycleway')return z>=13?['#426354',1.2]:null;
 if(c==='service'||c==='minor'||c==='residential'||c==='living_street'||c==='unclassified'||c==='street')return ['#354348',z<15?1:1.7];
 return z>=15?['#344347',1]:null;
}
function create(parent,notify){
 const canvas=document.createElement('canvas');canvas.className='cis-vector-canvas2d';canvas.setAttribute('aria-hidden','true');parent.append(canvas);
 const ctx=canvas.getContext('2d',{alpha:false}),cache=new Map(),metadata=new AbortController();
 let stopped=false,template=null,maxZoom=14,minZoom=0,current=null,frame=0,visible=[],ready=false,lastKey='',failures=0;
 function emit(s){if(!stopped)notify(s)}
 function stop(){stopped=true;metadata.abort();for(const t of cache.values())t.controller?.abort();cache.clear();if(frame)cancelAnimationFrame(frame);canvas.remove()}
 function schedule(){if(!stopped&&!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
 if(!ctx){queueMicrotask(()=>emit('failed'));return {update(){},stop}}
 fetch('https://tiles.openfreemap.org/planet',{signal:metadata.signal,credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('TileJSON unavailable');return r.json()}).then(j=>{
  if(stopped)return;template=j.tiles?.find(x=>typeof x==='string'&&x.startsWith('https://'));if(!template)throw Error('Tile URL unavailable');maxZoom=finite(j.maxzoom)?j.maxzoom:14;minZoom=finite(j.minzoom)?j.minzoom:0;if(current)update(current,true)
 }).catch(()=>emit('failed'));
 const finite=Number.isFinite;
 function request(z,x,y){
  const key=z+'/'+x+'/'+y;if(cache.has(key))return cache.get(key);
  const controller=new AbortController(),t={key,controller,features:null,failed:false};cache.set(key,t);
  const url=template.replace('{z}',z).replace('{x}',x).replace('{y}',y);
  fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('Vector tile unavailable');return r.arrayBuffer()}).then(b=>{
   if(stopped||cache.get(key)!==t)return;t.features=decode(b);t.controller=null;if(!ready&&visible.some(v=>v.t===t)){ready=true;emit('ready')}schedule()
  }).catch(()=>{if(stopped||cache.get(key)!==t)return;t.controller=null;t.failed=true;failures++;if(!ready&&visible.length&&visible.every(v=>v.t.failed))emit('failed');schedule()});
  return t;
 }
 function update(view,force=false){
  if(stopped)return;current=view;
  const {w,h,c,angle}=view,key=[w,h,c.x,c.y,c.z,angle].join(':');if(!force&&lastKey===key)return;lastKey=key;
  if(!template){schedule();return}
  const z=clamp(Math.round(c.z),Math.ceil(minZoom),Math.floor(maxZoom)),n=2**z,s=256*2**c.z,size=s/n,ca=Math.abs(Math.cos(angle)),sa=Math.abs(Math.sin(angle)),hw=(ca*w+sa*h)/2,hh=(sa*w+ca*h)/2,need=new Set();visible=[];
  for(let y=Math.floor((c.y*s-hh)/size);y<=Math.floor((c.y*s+hh)/size);y++)for(let i=Math.floor((c.x*s-hw)/size);i<=Math.floor((c.x*s+hw)/size);i++){
   if(y<0||y>=n)continue;const x=((i%n)+n)%n,t=request(z,x,y);need.add(t.key);visible.push({t,i,y,z,size});
  }
  for(const [key,t] of cache){if(!need.has(key)&&t.controller){t.controller.abort();cache.delete(key)}}
  if(cache.size>96){for(const [k] of cache){if(!need.has(k))cache.delete(k);if(cache.size<=64)break}}
  if(!ready&&visible.some(v=>v.t.features)){ready=true;emit('ready')}
  schedule();
 }
 function draw(){
  if(stopped||!current||!ctx)return;const {w,h,c,angle}=current,dpr=Math.min(2,root.devicePixelRatio||1),s=256*2**c.z,ca=Math.cos(angle),sa=Math.sin(angle);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#101719';ctx.fillRect(0,0,w,h);
  const labels=[];
  function screen(x,y){return [w/2+x*ca-y*sa,h/2+x*sa+y*ca]}
  ctx.save();ctx.translate(w/2,h/2);ctx.rotate(angle);
  for(const {t,i,y,z,size} of visible){
   if(!t.features)continue;const ox=i*size-c.x*s,oy=y*size-c.y*s;
   ctx.save();ctx.translate(ox,oy);ctx.beginPath();ctx.rect(0,0,size+0.6,size+0.6);ctx.clip();
   const draws=t.features.slice().sort((a,b)=>{const order={landcover:0,landuse:1,park:2,water:3,waterway:4,boundary:5,transportation:6,transportation_name:7,place:8};return order[a.name]-order[b.name]});
   for(const l of draws){
    const scale=size/l.extent;ctx.save();ctx.scale(scale,scale);
    for(const f of l.features){
     const cls=String(f.props.class||''),p=f.paths;
     if(l.name==='place'||l.name==='transportation_name'){
      if(l.name==='transportation_name'&&(c.z<13||!['primary','secondary','tertiary','motorway','trunk'].includes(cls)&&c.z<15))continue;
      if(l.name==='place'&&c.z<10&&!['country','city','state','province','town'].includes(cls))continue;
      const name=nameOf(f.props);if(!name||!p.length||!p[0].length)continue;const q=p[0][Math.floor(p[0].length/2)],x=q[0]*scale,y=q[1]*scale;
      if(x<0||x>size||y<0||y>size)continue;const [sx,sy]=screen(ox+x,oy+y);labels.push({name,x:sx,y:sy,priority:l.name==='place'?2:1});
      continue;
     }
     let fill=null,line=null;
     if(l.name==='water')fill='#17363e';
     else if(l.name==='landcover')fill=/wood|forest/.test(cls)?'#20382c':/grass|vegetation|farmland/.test(cls)?'#26392e':null;
     else if(l.name==='landuse')fill=/residential|commercial|industrial/.test(cls)?'#222b2b':/cemetery|park|recreation|forest/.test(cls)?'#26392e':null;
     else if(l.name==='park')fill='#23382e';
     else if(l.name==='waterway'&&c.z>=10)line=['#28505b',1.35];
     else if(l.name==='boundary'&&c.z<11)line=['#52625c',.9];
     else if(l.name==='transportation')line=lineStyle(f,c.z);
     if(!fill&&!line)continue;ctx.beginPath();for(const run of p){if(!run.length)continue;ctx.moveTo(...run[0]);for(let j=1;j<run.length;j++)ctx.lineTo(...run[j]);if(f.typ===3)ctx.closePath()}
     if(fill&&f.typ===3){ctx.fillStyle=fill;ctx.fill('evenodd')}
     if(line){ctx.strokeStyle=line[0];ctx.lineWidth=line[1]/scale;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()}
    }
    ctx.restore();
   }
   ctx.restore();
  }
  ctx.restore();
  // A sparse collision grid keeps Chinese and road labels readable and upright.
  const occupied=[],used=new Set();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const l of labels.sort((a,b)=>b.priority-a.priority)){
   if(l.x<20||l.x>w-20||l.y<15||l.y>h-15)continue;
   ctx.font=l.priority===2?'600 12px system-ui,sans-serif':'500 10px system-ui,sans-serif';
   const a=ctx.measureText(l.name).width/2+5,box=[l.x-a,l.y-8,l.x+a,l.y+8],key=l.name;
   if(used.has(key)||occupied.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1]))continue;
   if(box[0]<2||box[2]>w-2)continue;used.add(key);occupied.push(box);ctx.strokeStyle='#131c1e';ctx.lineWidth=2.4;ctx.strokeText(l.name,l.x,l.y);ctx.fillStyle=l.priority===2?'#cad3cd':'#aab7b9';ctx.fillText(l.name,l.x,l.y)
  }
 }
 return {update,stop};
}
const api={decode,geometry,create};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISCanvasVector=api;
})(typeof window==='undefined'?globalThis:window);
