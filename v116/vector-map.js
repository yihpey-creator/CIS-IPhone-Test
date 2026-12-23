/* Optional OSM vector basemap. CIS owns camera, route, GPS and gestures.
 * The provider receives map tile requests, never the ride sample stream. */
(function(root){
'use strict';
const scriptURL='https://unpkg.com/maplibre-gl@5.6.1/dist/maplibre-gl.js';
const styleURL='https://tiles.openfreemap.org/styles/dark';
const toCamera=(c,angle)=>({center:[c.x*360-180,Math.atan(Math.sinh(Math.PI*(1-2*c.y)))*180/Math.PI],zoom:c.z-1,bearing:-angle*180/Math.PI,pitch:0});
function styleForCIS(style){
 const layers=style.layers.filter(l=>!['fill-extrusion','hillshade','raster'].includes(l.type)&&!(/poi|housenumber|building|aeroway|aerodrome|shop|amenity|transit|railway/i.test(l.id)||['poi','housenumber','building','aeroway','aerodrome_label'].includes(l['source-layer'])));
 return {...style,name:'CIS Night',transition:{duration:0,delay:0},projection:{type:'mercator'},layers:layers.map(l=>{
  let paint={...l.paint},layout={...l.layout},id=l.id.toLowerCase(),source=l['source-layer'];
  if(l.type==='background')paint['background-color']='#101719';
  if(l.type==='fill'){
   if(source==='water'||/water|ocean|lake/.test(id))paint['fill-color']='#17363e';
   else if(source==='landcover'||source==='park'||/forest|wood|grass|park/.test(id))paint['fill-color']=/forest|wood/.test(id)?'#20382c':'#25382e';
   else if(source==='landuse')paint['fill-color']='#222b2b';
  }
  if(l.type==='line'&&source==='transportation'&&!/rail|ferry|bridge.*outline/.test(id)){
   if(/casing|outline|shadow/.test(id))paint['line-color']='#142022';
   else if(/motorway|trunk|primary/.test(id))paint['line-color']='#647477';
   else if(/secondary|tertiary/.test(id))paint['line-color']='#536165';
   else if(/path|track|cycle/.test(id))paint['line-color']='#52705e';
   else paint['line-color']='#39474b';
  }
  if(l.type==='symbol'){
   if(/road|street|highway|transportation/.test(id)||source==='transportation_name'){
    paint['text-color']='#abb8ba';paint['text-halo-color']='#151d20';paint['text-halo-width']=1;layout['text-optional']=true;
   }else{paint['text-color']='#c7d1ca';paint['text-halo-color']='#172023';paint['text-halo-width']=1;}
  }
  return {...l,paint,layout}
 })};
}
if(typeof module!=='undefined'&&module.exports){module.exports={toCamera,styleForCIS};return}
let library=null;
function loadLibrary(){
 if(root.maplibregl?.Map)return Promise.resolve(root.maplibregl);
 if(library)return library;
 library=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=scriptURL;s.async=true;s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
  const timeout=setTimeout(()=>{s.remove();reject(Error('Map library timeout'))},11000);
  s.onload=()=>{clearTimeout(timeout);root.maplibregl?.Map?resolve(root.maplibregl):reject(Error('Map library unavailable'))};
  s.onerror=()=>{clearTimeout(timeout);s.remove();reject(Error('Map library unavailable'))};document.head.append(s);
 }).catch(e=>{library=null;throw e});return library;
}
function create(parent,notify){
 let instance=null,container=null,canvasFallback=null,controller=null,timeout=null,epoch=0,state='off',latest=null,last=null,styleCache=null;
 function change(s){if(state===s)return;state=s;notify(s)}
 function stop(next='off'){
  epoch++;clearTimeout(timeout);timeout=null;controller?.abort();controller=null;
  if(instance){try{instance.remove()}catch(_){}instance=null}canvasFallback?.stop();canvasFallback=null;container?.remove();container=null;last=null;change(next);
 }
 function fail(token,error){
  if(token!==epoch||state==='off')return;
  if(canvasFallback||!root.CISCanvasVector){stop('failed');return}
  console.info('[CIS vector] WebGL unavailable; using Canvas vector map.');
  clearTimeout(timeout);controller?.abort();controller=null;
  if(instance){try{instance.remove()}catch(_){}instance=null}
  container?.remove();container=null;last=null;
  const fallbackToken=++epoch;change('loading');
  canvasFallback=root.CISCanvasVector.create(parent,s=>{
   if(fallbackToken!==epoch)return;
   if(s==='ready'){clearTimeout(timeout);timeout=null;parent.dataset.vectorEngine='canvas';change('ready')}
   if(s==='failed')stop('failed');
  });
  timeout=setTimeout(()=>{if(fallbackToken===epoch)stop('failed')},15000);
  if(latest)canvasFallback.update(latest);
 }
 function move(){
  if(canvasFallback&&latest){canvasFallback.update(latest);return}if(!instance||!latest)return;
  const {c,angle,w,h}=latest,cam=toCamera(c,angle),sizeChanged=!last||w!==last.w||h!==last.h;
  if(sizeChanged)instance.resize();
  if(!last||sizeChanged||Math.abs(c.x-last.c.x)>1e-10||Math.abs(c.y-last.c.y)>1e-10||Math.abs(c.z-last.c.z)>1e-7||Math.abs(angle-last.angle)>1e-7)instance.jumpTo(cam);
  last={c:{...c},angle,w,h};
 }
 async function start(){
  const token=++epoch;change('loading');controller=new AbortController();
  timeout=setTimeout(()=>fail(token),20000);
  try{
   const stylePromise=styleCache?Promise.resolve(styleCache):fetch(styleURL,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('Map style unavailable');return r.json()}).then(s=>styleCache=styleForCIS(s));
   const [lib,style]=await Promise.all([loadLibrary(),stylePromise]);
   if(token!==epoch||state!=='loading'||!latest)return;
   container=document.createElement('div');container.className='cis-vector-surface';container.setAttribute('aria-hidden','true');parent.append(container);
   instance=new lib.Map({container,style,...toCamera(latest.c,latest.angle),interactive:false,attributionControl:false,trackResize:false,maxPitch:0,fadeDuration:0,renderWorldCopies:true,canvasContextAttributes:{antialias:false,preserveDrawingBuffer:false,powerPreference:'low-power'}});
   instance.on('load',()=>{if(token!==epoch)return;clearTimeout(timeout);timeout=null;parent.dataset.vectorEngine='webgl';change('ready');move()});
   instance.on('webglcontextlost',()=>fail(token));
   instance.on('error',e=>{if(token!==epoch)return;if(state==='ready'&&e?.error?.message?.includes('WebGL'))fail(token)});
   move();
  }catch(error){fail(token,error)}
 }
 return {update(view){latest=view;if(state==='off')start();else if(state==='loading'||state==='ready')move();return state},stop:()=>stop(),state:()=>state};
}
root.CISVectorMap={create};
})(typeof window==='undefined'?globalThis:window);
