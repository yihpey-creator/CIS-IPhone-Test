/* Native host transport. In Safari/PWA there is deliberately no native bridge. */
(function(root){
'use strict';
const pipe=root.webkit?.messageHandlers?.cisNative;
if(!pipe)return;
let seq=0;const pending=new Map();
function send(action,args={}){return new Promise((resolve,reject)=>{
 const request=++seq,timeout=setTimeout(()=>{pending.delete(request);reject(Error('Native recorder did not respond'))},action==='start'||action==='locate'?120000:15000);
 pending.set(request,{resolve,reject,timeout});
 try{pipe.postMessage({request,action,args})}catch(e){clearTimeout(timeout);pending.delete(request);reject(e)}
 })}
root.CISNativeReceive=(id,value,error)=>{const p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timeout);error?p.reject(Error(error)):p.resolve(value)};
let poll=null,reading=null,offset=0,id=null,sink=null,stopping=false;
async function drain(){if(reading)return reading; if(!id||!sink)return;
 const session=id,callback=sink;
 reading=(async()=>{let more=true;while(more&&id===session){
  const r=await send('read',{id:session,offset});
  if(id!==session)return;
  for(const fix of r.fixes||[]){callback(fix);offset++}
  more=!!r.more;
  if(!more&&!stopping&&r.active===false){clearTimeout(poll);id=null;sink=null;document.dispatchEvent(new CustomEvent('cis-native-interrupted',{detail:r.failure||'Native GPS stopped · check permission'}));}
 }})().finally(()=>{reading=null});return reading
}
function schedule(){clearTimeout(poll);if(!id||document.hidden)return;poll=setTimeout(async()=>{try{await drain()}catch(_){/* Native journal remains authoritative; retry from same offset. */}schedule()},1000)}
async function start(session,started,onFix){id=session;sink=onFix;const state=await send('start',{id,started});schedule();return state}
async function stop(){clearTimeout(poll);if(!id)return;stopping=true;try{const r=await send('stop',{id});await drain();id=null;sink=null;clearTimeout(poll);return r}finally{stopping=false}}
async function recover(session,callback){let k=0;while(true){const r=await send('read',{id:session,offset:k});for(const q of r.fixes||[]){callback(q);k++}if(!r.more)break}offset=k}
function clear(session){id=null;offset=0;sink=null;clearTimeout(poll);return send('clear',{id:session})}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(poll);else{void drain().catch(()=>{});schedule()}});
const locate=(success,failure)=>send('locate').then(success,e=>failure({code:1,message:e.message}));
root.CISNative={start,stop,recover,clear,state:()=>send('state'),wake:enabled=>send('wake',{enabled}).catch(()=>{}),locate,battery:()=>send('battery'),drain};
})(window);
