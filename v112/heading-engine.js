/* V108 — phone orientation and GPS course are separate measurements.
   All angles are radians internally, clockwise from north. Sensor data stays local. */
(function(root){
'use strict';
const rad=Math.PI/180,finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const norm=a=>((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const lerp=(a,b,t)=>norm(a+delta(a,b)*t);
function compassReading(e,screenAngle=0){
 if(!e)return null;
 const screen=finite(screenAngle)?screenAngle*rad:0;
 // WebKit exposes a compass bearing rather than an arbitrary startup-relative alpha.
 if(finite(e.webkitCompassHeading)&&e.webkitCompassHeading>=0&&e.webkitCompassHeading<360){
  const accuracy=e.webkitCompassAccuracy;
  if(finite(accuracy)&&(accuracy<0||accuracy>45))return null;
  return {angle:norm(e.webkitCompassHeading*rad+screen),reference:'magnetic',accuracy:finite(accuracy)?accuracy:null};
 }
 if(e.absolute!==true&&e.type!=='deviceorientationabsolute')return null;
 if(!finite(e.alpha)||!finite(e.beta)||!finite(e.gamma))return null;
 const a=e.alpha*rad,b=e.beta*rad,g=e.gamma*rad,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
 // Project the current screen's top edge onto the horizontal plane using the
 // absolute Z-X'-Y'' rotation. When almost vertical, use the rear-facing axis.
 let east=(ca*cg-sa*sb*sg)*Math.sin(screen)-sa*cb*Math.cos(screen);
 let north=(sa*cg+ca*sb*sg)*Math.sin(screen)+ca*cb*Math.cos(screen);
 if(Math.hypot(east,north)<.18){east=-(ca*sg+sa*sb*cg);north=-(sa*sg-ca*sb*cg)}
 if(Math.hypot(east,north)<.15)return null;
 return {angle:norm(Math.atan2(east,north)),reference:'absolute',accuracy:null};
}
function createFusion(){
 let compass=null;
 function record(reading,t){
  if(!reading||!finite(reading.angle)||!finite(t))return false;
  const goal=norm(reading.angle);
  // Adaptive circular filter: suppress tiny jitter, follow deliberate turns rapidly.
  const previous=compass&&t-compass.t>=0&&t-compass.t<1800?compass:null;
  const difference=previous?Math.abs(delta(previous.angle,goal))/rad:Infinity;
  const angle=previous?lerp(previous.angle,goal,difference>=25?.85:difference>=6?.55:.24):goal;
  compass={...reading,angle,t};return true;
 }
 function resolve({course=null,courseTime=null,speed=null,courseValid=true,now=Date.now()}={}){
  const c=compass&&now-compass.t>=0&&now-compass.t<=3000?compass:null;
  const g=courseValid&&finite(course)&&finite(courseTime)&&now-courseTime>=-5000&&now-courseTime<=15000?norm(course):null;
  if(!c)return g===null?{angle:null,source:'none'}:{angle:g,source:'gps'};
  if(g===null||!finite(speed)||speed<=3)return {angle:c.angle,source:'compass',reference:c.reference};
  if(speed>=8)return {angle:g,source:'gps'};
  // Blend on the shortest arc. Speed increases the GPS contribution smoothly.
  const t=clamp((speed-3)/5,0,1);
  return {angle:lerp(c.angle,g,t*t*(3-2*t)),source:'hybrid',reference:c.reference};
 }
 return {record,resolve,clear:()=>{compass=null}};
}
function createController(onChange,env=root){
 const fusion=createFusion(),doc=env.document;
 const Device=env.DeviceOrientationEvent;
 let state=typeof Device?.requestPermission==='function'?'required':Device||'ondeviceorientation'in env?'available':'unsupported';
 let enabled=false,listening=false,interval=100,lastEmit=-Infinity,lastAngle=null,pending=false,expiryTimer=null,lastReading=0;
 const screenAngle=()=>{const a=env.screen?.orientation?.angle;return finite(a)?a:finite(env.orientation)?env.orientation:0};
 function expire(){
  expiryTimer=null;
  if(!listening)return;
  const wait=3100-(Date.now()-lastReading);
  if(wait>0){expiryTimer=env.setTimeout(expire,wait);return}
  fusion.clear();lastAngle=null;lastEmit=-Infinity;onChange();
 }
 function handle(e){
  if(!enabled||doc?.hidden)return;
  const now=Date.now(),r=compassReading(e,screenAngle());
  if(!r||!fusion.record(r,now))return;
  lastReading=now;if(expiryTimer===null)expiryTimer=env.setTimeout(expire,3100);
  const value=fusion.resolve({now}).angle;
  if(now-lastEmit<interval)return;
  if(lastAngle!==null&&Math.abs(delta(lastAngle,value))<.6*rad)return;
  lastEmit=now;lastAngle=value;onChange();
 }
 function attach(){
  const wanted=enabled&&!doc?.hidden&&!['required','denied','unsupported'].includes(state);
  if(wanted===listening)return;
  listening=wanted;
  for(const type of ['deviceorientation','deviceorientationabsolute']){
   if(wanted)env.addEventListener(type,handle,{passive:true});
   else env.removeEventListener(type,handle);
  }
  if(!wanted){if(expiryTimer!==null)env.clearTimeout(expiryTimer);expiryTimer=null;fusion.clear();lastAngle=null;lastEmit=-Infinity;}
 }
 function setEnabled(value,ms=100){enabled=!!value;interval=Math.max(100,ms);attach()}
 function request(){
  if(state!=='required'||pending)return;
  pending=true;
  // Must execute directly from a trusted tap/record gesture in iOS Safari.
  try{Promise.resolve(Device.requestPermission(true)).then(answer=>{state=answer==='granted'?'granted':'denied';pending=false;attach();onChange()},()=>{state='denied';pending=false;onChange()})}
  catch(_){state='denied';pending=false;onChange()}
 }
 return {setEnabled,request,resolve:fusion.resolve,permission:()=>state,isListening:()=>listening};
}
const api={compassReading,createFusion,createController,norm,delta,lerp};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISHeading=api;
})(typeof window==='undefined'?globalThis:window);
