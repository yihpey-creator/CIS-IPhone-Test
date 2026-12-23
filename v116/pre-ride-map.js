/* CIS navigation map. One camera, projection and gesture model before, during
   and after recording. Orbit and Eco draw only route/trace; normal mode uses street tiles. */
(function(root){
'use strict';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),WORLD=40075016.686,rad=Math.PI/180;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function merc(p){const lat=clamp(p.lat,-85.05112878,85.05112878)*rad;return {x:(p.lon+180)/360,y:(1-Math.asinh(Math.tan(lat))/Math.PI)/2}}
function latAt(y){return Math.atan(Math.sinh(Math.PI*(1-2*y)))/rad}
function bearing(a,b){if(!a||!b)return null;const p=a.lat*rad,q=b.lat*rad,d=(b.lon-a.lon)*rad;return Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))}
const initial={lat:23.8,lon:120.95}; // regional overview, not GPS.
function fit(points,w,h){
 const ps=points.filter(valid);if(!ps.length)return null;
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,base=merc(ps[0]).x;
 for(const p of ps){const a=merc(p);let x=a.x;if(x-base>.5)x--;if(x-base<-.5)x++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,a.y);y1=Math.max(y1,a.y)}
 return {x:(x0+x1)/2,y:(y0+y1)/2,z:clamp(Math.log2(Math.min(Math.max(80,w-76)/Math.max(.000001,x1-x0),Math.max(80,h-100)/Math.max(.000001,y1-y0))/256),2,18)};
}
// Clip route polylines by cumulative distance without bridging track breaks.
function sliceSegment(segments,start,end){
 const result=[];
 for(const seg of segments||[]){
  if(seg.length<2||seg[0].km>end||seg.at(-1).km<start)continue;
  let run=[];
  const at=(a,b,k)=>{const t=clamp((k-a.km)/(b.km-a.km),0,1);let dx=b.lon-a.lon;if(dx>180)dx-=360;if(dx< -180)dx+=360;return {lat:a.lat+(b.lat-a.lat)*t,lon:((a.lon+dx*t+540)%360)-180,km:k}};
  for(let i=1;i<seg.length;i++){const a=seg[i-1],b=seg[i];if(!valid(a)||!valid(b)||!(b.km>a.km)||b.km<=start||a.km>=end)continue;const lo=Math.max(a.km,start),hi=Math.min(b.km,end);if(hi<=lo)continue;if(!run.length)run.push(at(a,b,lo));run.push(at(a,b,hi))}
  if(run.length>1)result.push(run)
 }
 return result
}
function cameraModel(){
 let view=null,mode='follow',lastRoute=null,followZoom=null,angle=0,point=null,points=[],width=0,height=0,navigating=false,manualZoom=false,exploringOverview=false,segmentPoints=null,segmentRestore=null;
 const loc=()=>({...merc(point||initial),z:followZoom??(point?15:7)});
 function normalize(){if(view){view.x=((view.x%1)+1)%1;view.y=clamp(view.y,.0001,.9999);view.z=clamp(view.z,2,19)}}
 function update(route,pts,position,w,h,head,headingUp,ride){
  const firstNav=ride&&!navigating,firstPosition=valid(position)&&!point;
  point=valid(position)?position:valid(route?.mapPoints?.[0])?route.mapPoints[0]:null;points=pts;width=w;height=h;
  if(route!==lastRoute){lastRoute=route;mode=route?'overview':'follow';view=null;followZoom=null;manualZoom=false;exploringOverview=false;segmentPoints=segmentRestore=null}
  if(firstNav){if(mode==='overview'||!manualZoom)followZoom=point?16:7;mode='follow';view=null;exploringOverview=false}
  navigating=ride;
  if(firstPosition&&!manualZoom&&mode==='follow')followZoom=ride?16:15;
  if(mode==='segment')view=fit(segmentPoints||[],w,h)||loc();
  else if(mode==='overview')view=fit(points,w,h)||loc();
  else if(mode==='follow'){view=loc();if(ride&&point&&followZoom===null)view.z=16;followZoom=view.z}
  else if(!view)view=loc();
  normalize();angle=headingUp&&mode!=='overview'&&mode!=='segment'&&Number.isFinite(head)?-head:0;
  return {view:{...view},angle,mode};
 }
 function pan(dx,dy){if(!view||(!dx&&!dy))return;if((mode==='overview'||mode==='segment')&&navigating)exploringOverview=true;mode='free';const s=256*2**view.z,ca=Math.cos(angle),sa=Math.sin(angle);view.x-=(dx*ca+dy*sa)/s;view.y-=(-dx*sa+dy*ca)/s;normalize()}
 function zoom(factor){if(!view||!Number.isFinite(factor)||factor<=0)return;if(mode==='overview'||mode==='segment'){if(navigating)exploringOverview=true;mode='free'}view.z+=Math.log2(factor);normalize();if(!exploringOverview){manualZoom=true;followZoom=view.z}}
 function center(){if(!point&&mode==='follow')return false;mode='follow';if(followZoom===null||(!manualZoom&&!exploringOverview))followZoom=point?(navigating?16:15):7;exploringOverview=false;view=loc();normalize();return true}
 function overview(){if(!points.length)return false;if(mode==='overview'){center();return true}mode='overview';exploringOverview=navigating;view=fit(points,width,height)||loc();normalize();return true}
 function orient(){if(mode==='overview')center()}
 function showSegment(ps){if(!ps?.length)return false;if(!segmentRestore)segmentRestore={mode,view:view&&{...view},followZoom,manualZoom,exploringOverview};segmentPoints=ps;mode='segment';view=fit(ps,width,height)||loc();normalize();return true}
 function clearSegment(){if(!segmentRestore)return false;({mode,view,followZoom,manualZoom,exploringOverview}=segmentRestore);segmentPoints=segmentRestore=null;return true}
 function reset(){segmentPoints=segmentRestore=null;view=null;mode='follow';lastRoute=null;followZoom=null;manualZoom=false;point=null;points=[];navigating=false;exploringOverview=false;angle=0}
 return {update,pan,zoom,center,overview,orient,reset,showSegment,clearSegment,state:()=>({mode,view:view&&{...view},angle,followZoom})};
}
if(typeof module!=='undefined'&&module.exports){module.exports={cameraModel,merc,fit,sliceSegment};return}
const camera=cameraModel();
let map,layer,badge,credit,redraw=()=>{},fix=null,requesting=false,enabled=false,street=false,idle=true,locationState='',tiles=new Map(),tileState='',tileTimer=0,pending=false,requestId=0;
let latest=null,selectedSegment=null,vector=null,headingController=null,lastCursor=null;
function headingFor(input){
 if(!input?.position)return {angle:input?.preview??null,source:'preview'};
 return headingController?.resolve(input.course)||{angle:input.course.courseValid?input.course.course:null,source:input.course.courseValid&&Number.isFinite(input.course.course)?'gps':'none'};
}
function paintCursorHeading(result,input,angle){
 const cursor=$('l64-cursor'),head=result.angle;
 cursor.dataset.heading=Number.isFinite(head)?'known':'unknown';
 cursor.dataset.headingSource=result.source;
 $('l64-arrow').setAttribute('transform','rotate('+(((head??0)+angle)/rad).toFixed(2)+')');
 const status=!input.position?'Route start preview · not current position':input.stale?'Last known GPS position':input.weak?'Approximate GPS position':'Current GPS position';
 cursor.title=status+(input.position?(Number.isFinite(head)?' · '+(result.source==='gps'?'GPS course':result.source==='hybrid'?'Combined heading':'Phone compass'):' · heading unavailable'):'');
 const permission=headingController?.permission()==='required'?' · tap to enable compass':'';
 cursor.setAttribute('aria-label',cursor.title+permission+'; '+(input.headingUp?'switch to north-up':'switch to heading-up'));
 cursor.setAttribute('aria-pressed',String(!input.headingUp));
}
function onHeadingChange(){
 if(!enabled||!lastCursor?.position||document.hidden)return;
 const result=headingFor(lastCursor);
 if(lastCursor.headingUp&&!['overview','segment'].includes(lastCursor.mode)){
  // Heading-up rotates the map, but only when the effective heading changed.
  // At riding speed GPS course wins, so phone movements do not repaint tiles.
  const a=result.angle,b=lastCursor.lastHeading;
  if((a===null)!==(b===null)||(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))>=.6*rad))redraw();
  else paintCursorHeading(result,lastCursor,latest?.angle||0);
 }else{
  // North-up / overview needs only a DOM cursor rotation, not a map repaint.
  paintCursorHeading(result,lastCursor,latest?.angle||0);
  lastCursor.lastHeading=result.angle;
 }
}
function requestHeading(){headingController?.request()}
function mount(draw){
 if(map)return;map=$('l64-map');if(!map)return;redraw=draw;
 if(root.CISHeading)headingController=root.CISHeading.createController(onHeadingChange,root);
 layer=document.createElement('div');layer.id='v86-basemap';layer.hidden=true;layer.setAttribute('aria-hidden','true');map.prepend(layer);
 badge=document.createElement('div');badge.id='v86-location';badge.setAttribute('role','status');badge.hidden=true;map.append(badge);
 credit=document.createElement('div');credit.id='v86-map-credit';credit.hidden=true;credit.innerHTML='<span id="v86-map-state"></span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';map.append(credit);
 if(root.CISVectorMap)vector=root.CISVectorMap.create(layer,state=>{
  map.dataset.basemapProvider=state==='ready'?'vector':state==='failed'?'raster':state;
  if(state==='loading')$('v86-map-state').textContent='Loading map…';
  if(state==='ready'){clearTiles();layer.style.transform='';$('v86-map-state').textContent='';$('v86-map-credit').querySelector('a').textContent='© OpenStreetMap · OpenMapTiles · OpenFreeMap'}
  else if(state==='failed'){$('v86-map-credit').querySelector('a').textContent='© OpenStreetMap contributors';$('v86-map-state').textContent=''}
  if(street&&(state==='ready'||state==='failed'))redraw();
 });
 const label=document.createElement('span');label.id='v86-search-copy';label.textContent='Search Route';$('v67-search').append(label);
}
function label(){if(!badge)return;badge.textContent=locationState;badge.hidden=!(enabled&&street&&idle&&locationState)}
function changed(){label();redraw()}
function locate(explicit=false){
 if(requesting||(!root.CISNative&&!navigator.geolocation)||!idle)return;
 const token=++requestId;requesting=true;locationState='';changed();
 (root.CISNative?.locate||navigator.geolocation.getCurrentPosition.bind(navigator.geolocation))(pos=>{
  if(token!==requestId)return;requesting=false;const c=pos.coords,p={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,t:pos.timestamp,speedKph:Number.isFinite(c.speed)&&c.speed>=0?c.speed*3.6:null,heading:Number.isFinite(c.heading)&&c.heading>=0&&c.heading<360?c.heading*rad:null};
  if(!valid(p)||!Number.isFinite(p.accuracy)||p.accuracy<0){locationState='GPS unavailable';changed();return}
  fix=p;locationState=p.accuracy>50?'Weak GPS':'';if(explicit)camera.center();changed();
 },err=>{if(token!==requestId)return;requesting=false;locationState=err.code===1?'GPS off':'GPS unavailable';changed()}, {enableHighAccuracy:true,maximumAge:explicit?0:10000,timeout:12000});
}
async function initLocation(){
 if(root.CISNative)return; // Native location is requested by an explicit locate/record gesture.
 if(!navigator.geolocation){locationState='GPS unavailable';changed();return}
 try{const q=await navigator.permissions?.query({name:'geolocation'});if(q?.state==='granted')locate();else if(q?.state==='denied'){locationState='GPS off';changed()}}catch(_){}
}
function refreshIfGranted(){if(idle&&(!fix||Date.now()-fix.t>60000))initLocation()}
function clearTiles(){clearTimeout(tileTimer);tileTimer=0;pending=false;for(const t of tiles.values()){t.img.onload=t.img.onerror=null;if(t.ok===null)t.img.removeAttribute('src');t.img.remove()}tiles.clear();tileState='';if($('v86-map-state'))$('v86-map-state').textContent=''}
function sync(state){
 if(!map)return;
 const show=!!state,normal=show&&state.street,pre=show&&state.idle;
 if(street&&!normal){clearTiles();vector?.stop();layer.style.transform='';}
 enabled=show;street=normal;idle=!show||!!state.idle;headingController?.setEnabled(show&&!document.hidden,$('replay55').dataset.display==='eco'?1000:$('replay55').dataset.display==='orbit'?250:100);if(!show)lastCursor=null;map.dataset.preRide=String(pre);$('replay55').dataset.preRide=String(pre);
 map.dataset.streetMap=String(normal);layer.hidden=!normal;label();credit.hidden=!normal;
 if(pre){label();$('l61-empty').hidden=true}
}
function reset(){selectedSegment=null;camera.reset();latest=null;lastCursor=null;if(map)delete map.dataset.segmentPreview}
function pan(dx,dy){camera.pan(dx,dy);redraw('interaction')}
function zoom(factor){camera.zoom(factor);redraw('interaction')}
function clearSegment(){if(!selectedSegment)return;selectedSegment=null;camera.clearSegment();if(map)delete map.dataset.segmentPreview;redraw()}
function selectSegment(route,task){const groups=sliceSegment(route.mapSegments,task.start,task.end);if(!groups.length)return;selectedSegment={route,task,groups};camera.showSegment(groups.flat());if(map)map.dataset.segmentPreview=String(task.id);redraw('interaction')}
function center(){requestHeading();root.CISRideHub?.clearTaskPreview();camera.center();if(idle)locate(true);redraw()}
function overview(){const preview=!!selectedSegment;root.CISRideHub?.clearTaskPreview();if(preview&&camera.state().mode==='overview'){redraw();return true}const changed=camera.overview();if(changed)redraw();return changed}
function orient(){camera.orient();redraw()}
function tileUpdate(){
 if(!enabled||!street||!latest)return;
 const {w,h,c,angle}=latest,z=clamp(Math.round(c.z),2,19),n=2**z,s=256*2**c.z,size=s/n;
 const left=c.x*s-w/2,top=c.y*s-h/2,needed=new Set();let good=0,failed=0,total=0;
 const extraX=Math.max(0,(Math.abs(Math.cos(angle))*w+Math.abs(Math.sin(angle))*h-w)/2),extraY=Math.max(0,(Math.abs(Math.sin(angle))*w+Math.abs(Math.cos(angle))*h-h)/2);
 for(let iy=Math.floor((top-extraY)/size);iy<=Math.floor((top+h-1+extraY)/size);iy++)for(let ix=Math.floor((left-extraX)/size);ix<=Math.floor((left+w-1+extraX)/size);ix++){
  if(iy<0||iy>=n)continue;const x=((ix%n)+n)%n,key=z+'/'+ix+'/'+iy;needed.add(key);total++;
  let t=tiles.get(key);
  if(!t){const img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.referrerPolicy='strict-origin-when-cross-origin';t={img,ok:null};tiles.set(key,t);img.onload=()=>{if(tiles.get(key)!==t)return;t.ok=true;redraw()};img.onerror=()=>{if(tiles.get(key)!==t)return;t.ok=false;redraw()};img.src='https://tile.openstreetmap.org/'+z+'/'+x+'/'+iy+'.png';layer.append(img)}
  if(t.ok===true)good++;if(t.ok===false)failed++;
  Object.assign(t.img.style,{left:Math.round(ix*size-left)+'px',top:Math.round(iy*size-top)+'px',width:Math.ceil(size)+1+'px',height:Math.ceil(size)+1+'px'});
 }
 for(const [key,t] of tiles){if(!needed.has(key)){t.img.onload=t.img.onerror=null;t.img.remove();tiles.delete(key)}}
 const state=total&&failed===total?'Street map unavailable':good===0?'Loading map…':failed?'Some map tiles unavailable':'';
 if(state!==tileState){tileState=state;$('v86-map-state').textContent=state}
}
function render(ctx,w,h,route,headingUp=true,state={}){
 if(valid(state.mapFix)&&state.mapFix.accuracy<=50&&(!fix||state.mapFix.t>=fix.t)){fix={...state.mapFix};locationState='';label()}
 if(selectedSegment&&selectedSegment.route!==route){clearSegment()}
 const routePoints=route?.mapPoints||[],trace=state.segments||[],position=state.mapFix||(fix&&Date.now()-fix.t<=120000?fix:null),isLive=!!state.mapFix;
 const stale=!!state.hasRide&&(!isLive||Date.now()-(position?.t??0)>15000||state.accuracy==null),weak=position?.accuracy>50;
 const course={course:state.hasRide?state.heading:position?.heading,courseTime:state.hasRide?state.headingTime:position?.t,speed:state.hasRide?state.speedKph:position?.speedKph,courseValid:!!position&&!weak&&!stale&&Number.isFinite(position.accuracy)&&Date.now()-position.t<=15000};
 const input={position,course,preview:routePoints.length>1?bearing(routePoints[0],routePoints[1]):null,stale,weak,headingUp};
 const result=headingFor(input),head=result.angle;
 // Once a ride starts, the latest watchPosition fix drives the exact same
 // camera as the street map; weak fixes remain visibly weak, not ride samples.
 const points=routePoints.length?routePoints:trace.flat(),{view:c,angle,mode}=camera.update(route,points,position,w,h,head,headingUp,!!state.hasRide);
 latest={w,h,c,angle};lastCursor={...input,mode,lastHeading:head};map.dataset.cameraMode=mode;map.dataset.mapZoom=c.z.toFixed(3);
 $('v65-overview').setAttribute('aria-pressed',String(mode==='overview'));
 $('v67-center').setAttribute('aria-label',mode==='follow'?'Recenter map':'Resume rider tracking');
 const vectorState=street&&vector?vector.update(latest):'failed',raster=street&&vectorState==='failed';
 if(raster)layer.style.transform='rotate('+angle+'rad)';else layer.style.transform='';
 const s=256*2**c.z,ca=Math.cos(angle),sa=Math.sin(angle),px=p=>{const a=merc(p);let dx=a.x-c.x;if(dx>.5)dx--;if(dx<-.5)dx++;const x=dx*s,y=(a.y-c.y)*s;return [w/2+x*ca-y*sa,h/2+x*sa+y*ca]};
 // Reposition current tiles immediately so GPS movement does not leave the
 // basemap behind the route; throttle new tile work during gestures.
 if(raster){
  for(const [key,t] of tiles){const [tz,ix,iy]=key.split('/').map(Number),size=s/(2**tz);t.img.style.transform='';Object.assign(t.img.style,{left:Math.round(ix*size-c.x*s+w/2)+'px',top:Math.round(iy*size-c.y*s+h/2)+'px',width:Math.ceil(size)+1+'px',height:Math.ceil(size)+1+'px'});}
  if(!pending){pending=true;tileTimer=setTimeout(()=>{pending=false;tileUpdate()},90)}
 }
 ctx.clearRect(0,0,w,h);if(!street){ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)}
 function path(ps,color,width){if(ps.length<2)return;ctx.beginPath();let previous=null;for(let i=0;i<ps.length;i++){const a=px(ps[i]);if(i&&i<ps.length-1&&previous&&Math.hypot(a[0]-previous[0],a[1]-previous[1])<.65)continue;i?ctx.lineTo(...a):ctx.moveTo(...a);previous=a}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()}
 if(routePoints.length){
  ctx.save();if(selectedSegment)ctx.globalAlpha=.42;
  for(const seg of route.mapSegments){if(seg.length<2)continue;if(street)path(seg,'#080e10',6);let run=[seg[0]],color=null;for(let j=1;j<seg.length;j++){const a=seg[j-1],b=seg[j],next=window.CISRideHub.routeColor((a.km+b.km)/2,a,b);if(color!==null&&next!==color){path(run,color,3.8);run=[a]}run.push(b);color=next}if(color)path(run,color,3.8)}
  ctx.restore();
  for(const [p,color] of [[routePoints[0],'#c8fa64'],[routePoints.at(-1),'#eef4ef']]){const [x,y]=px(p);ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#101514';ctx.lineWidth=2;ctx.stroke()}
 }
 for(const seg of trace){if(street)path(seg,'#0b110a',5.6);path(seg,'#c8fa64',3.6)}
 if(selectedSegment){
  for(const seg of selectedSegment.groups){path(seg,'#0a130a',10);path(seg,'#c8fa64',6);path(seg,'#f1ffd8',2)}
  const groups=selectedSegment.groups;for(const [p,fill] of [[groups[0][0],'#c8fa64'],[groups.at(-1).at(-1),'#fff']]){const [x,y]=px(p);ctx.beginPath();ctx.arc(x,y,5.5,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#101514';ctx.lineWidth=2;ctx.stroke()}
 }
 const metresPerPx=WORLD*Math.cos(latAt(c.y)*rad)/s,raw=65*metresPerPx,base=10**Math.floor(Math.log10(Math.max(.01,raw))),unit=raw/base,grid=(unit<2?1:unit<5?2:5)*base;
 $('l61-scale-text').textContent=grid>=1000?(grid/1000)+' km':Math.max(1,Math.round(grid))+' m';$('l61-scale-line').style.width=Math.min(80,Math.max(1,grid/metresPerPx))+'px';
 if(position&&Number.isFinite(position.accuracy)){const [x,y]=px(position),a=clamp(position.accuracy/metresPerPx,5,Math.max(w,h));ctx.beginPath();ctx.arc(x,y,a,0,Math.PI*2);ctx.fillStyle='#c8fa6422';ctx.fill();ctx.strokeStyle='#c8fa6460';ctx.lineWidth=1;ctx.stroke()}
 const p=position||routePoints[0],xy=p?px(p):[0,0],cursor=$('l64-cursor'),shown=!!p&&xy[0]>=0&&xy[0]<=w&&xy[1]>=0&&xy[1]<=h;
 cursor.hidden=!shown;cursor.style.left=xy[0]+'px';cursor.style.top=xy[1]+'px';
 paintCursorHeading(result,lastCursor,angle);
 window.CISFollowIQ?.place(xy[0],xy[1],w,h,shown,!!p);
}
root.CISPreRideMap={mount,sync,render,pan,zoom,center,orient,overview,reset,requestHeading,selectSegment,clearSegment,refreshIfGranted,initLocation,location:()=>fix?{...fix}:null,isEnabled:()=>enabled,locate};
})(typeof window!=='undefined'?window:globalThis);
