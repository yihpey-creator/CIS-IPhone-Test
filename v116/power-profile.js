/* V118: presentation workload and field-test telemetry. No location data or sensor values stored here. */
(function(root){
'use strict';
const modes=['map','orbit','eco','locked','background'];
function create({now=Date.now,load=()=>null,save=()=>{}}={}){
 let session=null,last=null,batteryStart=null,mode='map',active=false,hidden=false,t=now();
 try{const raw=load();if(raw&&typeof raw==='object'){last=raw.last||null;batteryStart=Number.isFinite(raw.batteryStart)?raw.batteryStart:null}}catch(_){}
 const persist=()=>{try{save({last,batteryStart})}catch(_){}};
 function tick(){const n=now();if(active&&session){const d=Math.max(0,n-t);session.ms[hidden?'background':mode]+=d;session.activeMs+=d;}t=n;}
 function start(id){tick();if(!session||session.id!==id){session={id,started:now(),activeMs:0,ms:Object.fromEntries(modes.map(k=>[k,0])),counts:{received:0,accepted:0,rejected:0,map:0,orbit:0,eco:0,locked:0,iq:0},maxGapMs:0,delays:0,lastFix:null,batteryStart,batteryEnd:null};batteryStart=null;persist()}session.lastFix=null;active=true;}
 function setMode(value){tick();if(modes.includes(value)&&value!=='background')mode=value;}
 function visibility(value){tick();hidden=!!value;}
 function count(key){if(active&&session&&Object.hasOwn(session.counts,key))session.counts[key]++}
 function onFix(accepted,time){if(!active||!session)return;count(accepted?'accepted':'rejected');if(accepted&&Number.isFinite(time)){if(session.lastFix!==null&&time>session.lastFix){const gap=time-session.lastFix;session.maxGapMs=Math.max(session.maxGapMs,gap);if(gap>15000)session.delays++}session.lastFix=time;}}
 function snapshot(){tick();return session?JSON.parse(JSON.stringify(session)):last?JSON.parse(JSON.stringify(last)):null}
 function pause(){tick();active=false;if(session){last=snapshot();persist()}}
 function reset(){pause();session=null}
 function battery(value,which){if(!Number.isFinite(value)||value<0||value>100)return false;if(which==='start'){batteryStart=value;}else if(last){last.batteryEnd=value;if(session&&session.id===last.id)session.batteryEnd=value;}else return false;persist();return true;}
 function report(){return {summary:snapshot(),batteryStart,active};}
 return {start,setMode,visibility,count,onFix,pause,reset,battery,report};
}
function drain(s){if(!s||s.batteryStart==null||s.batteryEnd==null||s.batteryEnd>s.batteryStart||s.activeMs<30*60000)return null;return (s.batteryStart-s.batteryEnd)/(s.activeMs/3600000)}
const api={create,drain,modes};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const p=create({load:()=>JSON.parse(localStorage.getItem('cis-v118-power-test')||'null'),save:v=>localStorage.setItem('cis-v118-power-test',JSON.stringify(v))});
root.CISPower={...p,drain,modes};
document.addEventListener('visibilitychange',()=>p.visibility(document.hidden));
})(typeof window==='undefined'?globalThis:window);
