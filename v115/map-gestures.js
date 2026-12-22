/* One live-map gesture recognizer. A second contact consumes the first tap;
   the second held contact adjusts zoom, never opens IQ or pans. */
(function(root){
'use strict';
function create({tap,pan,zoom,motion=()=>{},now=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}){
 const pointers=new Map();let pending=null,pinch=null,blocked=false;
 const gap=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
 function clear(){if(pending){cancel(pending.timer);pending=null}}
 function down(id,x,y,eligible=true,cursor=false){
  if(pointers.size===0)blocked=false;
  const second=!!(eligible&&!cursor&&pending&&now()-pending.time<=320&&Math.hypot(x-pending.x,y-pending.y)<=36);
  clear();
  pointers.set(id,{x,y,ox:x,oy:y,time:now(),eligible,cursor,second,drag:false});
  if(pointers.size>1){blocked=true;pinch=gap();motion()}
 }
 function move(id,x,y){
  const p=pointers.get(id);if(!p)return;const dx=x-p.x,dy=y-p.y;p.x=x;p.y=y;
  if(Math.hypot(x-p.ox,y-p.oy)>8)p.drag=true;
  if(pointers.size>1){const g=gap();if(pinch)zoom(g/pinch);pinch=g;motion();return}
  if(blocked||!p.drag)return;
  if(p.second){if(Math.abs(y-p.oy)>=Math.abs(x-p.ox)*.65){zoom(Math.exp(-dy*.009));motion()}return}
  if(p.eligible&&!p.cursor){pan(dx,dy);motion()}
 }
 function up(id,x,y,valid=true){
  const p=pointers.get(id);if(!p)return false;const wasBlocked=blocked;
  pointers.delete(id);if(pointers.size<2)pinch=null;
  const short=!p.drag&&Math.hypot(x-p.ox,y-p.oy)<=8&&now()-p.time<500;
  if(valid&&!wasBlocked&&p.eligible&&!p.cursor){
   if(p.second){if(short){motion();zoom(1.7)}}
   else if(short){const next={x,y,time:now()};pending=next;next.timer=schedule(()=>{if(pending!==next)return;pending=null;tap()},320)}
  }
  if(!pointers.size)blocked=false;
  return valid&&!wasBlocked&&short&&p.cursor;
 }
 return {down,move,up,cancelTap:clear};
}
const api={create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISMapGestures=api;
})(typeof window!=='undefined'?window:globalThis);
