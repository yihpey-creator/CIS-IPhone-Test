/* Field-test-only: keep the screen awake while a foreground ride is active.
   If the API is absent or denied, recording behavior remains unchanged. */
(()=>{
'use strict';
let wanted=false,lock=null,pending=false;
async function acquire(){
 if(!wanted||document.hidden||lock||pending||!navigator.wakeLock?.request)return;
 pending=true;
 try{
  const next=await navigator.wakeLock.request('screen');
  if(!wanted||document.hidden){await next.release();return}
  lock=next;
  next.addEventListener('release',()=>{if(lock===next)lock=null});
 }catch(_){/* Device/browser may not grant the screen wake lock. */}
 finally{pending=false}
}
function start(){wanted=true;void acquire()}
function release(){const old=lock;lock=null;if(old)void old.release().catch(()=>{})}
function stop(){wanted=false;release()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else void acquire()});
window.addEventListener('pagehide',stop);
window.CISFieldWake={start,stop};
if('serviceWorker' in navigator)window.addEventListener('load',()=>{
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
});
})();
