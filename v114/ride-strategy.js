/* CIS V88: one reference clock and stable tactical roadbook for every IQ. */
(function(root){
'use strict';
const f=Number.isFinite,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),sum=(a,fn)=>a.reduce((s,x)=>s+fn(x),0),cache=new WeakMap();
function timerIntervals(events){
 const ordered=events.filter(e=>f(e.time)).sort((a,b)=>a.time-b.time),out=[];let start=null;
 for(const e of ordered){if(e.type===0){if(start===null)start=e.time}else if([1,4,8,9].includes(e.type)&&start!==null){if(e.time>start)out.push([start,e.time]);start=null}}
 return out;
}
function referenceClock(r){
 if(cache.has(r))return cache.get(r);
 const unavailable={basis:'none',label:'No recorded reference',total:null,at:()=>null};
 const pts=(r.points||[]).filter(p=>f(p.time));
 if(!r.activity||pts.length<2||pts.some((p,i)=>i&&p.time<pts[i-1].time)){cache.set(r,unavailable);return unavailable}
 const first=pts[0].time,last=pts.at(-1).time,span=last-first;
 if(!(span>0)){cache.set(r,unavailable);return unavailable}
 const ranges=(r.timerIntervals||[]).filter(a=>a?.length===2&&f(a[0])&&f(a[1])&&a[1]>a[0]).map(a=>[Math.max(first,a[0]),Math.min(last,a[1])]).filter(a=>a[1]>a[0]).sort((a,b)=>a[0]-b[0]),merged=[];
 for(const a of ranges){const last=merged.at(-1);if(last&&a[0]<=last[1])last[1]=Math.max(last[1],a[1]);else merged.push(a.slice())}
 const active=sum(merged,a=>a[1]-a[0]),validTimer=f(r.timer)&&r.timer>0&&Math.abs(active-r.timer)<=Math.max(5,r.timer*.003);
 let result;
 if(active>0&&validTimer){const scale=r.timer/active;result={basis:'timer',label:'Recorded timer · start/stop events',total:r.timer,at:t=>f(t)?scale*sum(merged,a=>Math.max(0,Math.min(t,a[1])-a[0])):null}}
 else{const total=f(r.elapsed)&&r.elapsed>0&&Math.abs(r.elapsed-span)<=Math.max(5,span*.003)?r.elapsed:span;result={basis:'elapsed',label:validTimer?'Recorded elapsed':'Track elapsed · includes stops',total,at:t=>f(t)?clamp((t-first)*total/span,0,total):null}}
 cache.set(r,result);return result;
}
function kind(g){return g<=-2?'descent':g>=2?'climb':'steady'}
function cadence(g){return g<=-2?null:g>=7?[65,85]:[80,95]}
function technique(g){return g<=-2?'Control descent':g>=7?'Light gear':g>=2?'Smooth climb':'Steady rhythm'}
function action(row){return row.grade<=-2?'Control descent':row.grade>=2?'Steady climb':row.grade<-.5?'Recover & control':'Steady rhythm'}
function group(rows){
 // Subtasks group equivalent terrain without crossing climb boundaries.
 const types=rows.map(r=>kind(r.grade));
 const tasks=[];let run=[];
 function flush(){if(!run.length)return;const parts=run.map(i=>rows[i]),first=parts[0],last=parts.at(-1),k=types[run[0]],reference=parts.every(p=>f(p.reference))?sum(parts,p=>p.reference):null,target=sum(parts,p=>p.target),distance=last.end-first.start;
  const watts=parts.filter(p=>p.grade>-2&&f(p.watts)).map(p=>Math.round(p.watts)),task={id:tasks.length+1,first:run[0],last:run.at(-1),start:first.start,end:last.end,grade:sum(parts,p=>p.grade*(p.end-p.start))/distance,climbId:first.climbId??null,climbCategory:first.climbCategory??null,kind:k,reference,target,before:first.before,wattsMin:watts.length?Math.min(...watts):null,wattsMax:watts.length?Math.max(...watts):null,action:k==='climb'?'Steady climb':k==='descent'?'Controlled descent':'Steady rhythm'};tasks.push(task);for(let i of run)rows[i].task=task.id;run=[];
 }
 for(let i=0;i<rows.length;i++){const row=rows[i];if(run.length){const first=rows[run[0]],duration=sum(run,j=>rows[j].target);const effort=run.map(j=>rows[j].watts).concat(row.watts).filter(f);if(types[i]!==types[run[0]]||row.climbId!==first.climbId||row.end-first.start>6||duration+row.target>900||effort.length&&Math.max(...effort)-Math.min(...effort)>40)flush()}run.push(i)}
 flush();
 // Round cumulative boundaries, not each split independently, so the
 // displayed splits add up to the displayed finish time.
 let refBefore=0;
 for(const task of tasks){
  task.targetDisplay=Math.round(task.before+task.target)-Math.round(task.before);
  if(f(task.reference)){task.referenceDisplay=Math.round(refBefore+task.reference)-Math.round(refBefore);refBefore+=task.reference}
  else task.referenceDisplay=null;
 }
 return tasks;
}
const indexAt=(rows,km)=>{const i=rows.findIndex(r=>km<r.end-1e-7);return i<0?Math.max(0,rows.length-1):i};
function execution(tasks){
 const states=tasks.map(()=>({start:null,end:null,status:'pending'}));let last=null,lastKm=null,routeStart=null,finish=null,routeComplete=false,connected=false;
 function update(km,time,continuous=true){
  if(!f(km)||!f(time)||!tasks.length)return snapshot(time);
  km=clamp(km,tasks[0].start,tasks.at(-1).end);
  if(lastKm!==null)km=Math.max(lastKm,km);
  const idx=indexAt(tasks,km),prev=last?indexAt(tasks,last.km):-1,ok=!!last&&connected&&continuous&&time>=last.time&&time-last.time<=20&&km-last.km<=.7;
  if(!last){
   for(let j=0;j<idx;j++)states[j].status='unverified';
   if(km-tasks[idx].start<=.035){states[idx].start=time;states[idx].status='active';if(idx===0)routeStart=time}
   else states[idx].status='active-unknown';
  }else if(idx>prev){
   for(let j=prev;j<idx;j++){
    const r=states[j],boundary=tasks[j].end,cross=ok&&km>last.km?last.time+(time-last.time)*(boundary-last.km)/(km-last.km):null;
    if(f(cross)&&f(r.start)){r.end=Math.max(r.start,cross);r.status='done'}else r.status='unverified';
    if(j+1<states.length){states[j+1].start=cross;states[j+1].status=f(cross)?'active':'active-unknown'}
   }
  }
  const current=states[idx];
  if(km>=tasks.at(-1).end-.005&&idx===tasks.length-1&&!routeComplete){
   routeComplete=true;
   if(f(current.start)&&ok){const end=tasks.at(-1).end,frac=km>last.km?clamp((end-last.km)/(km-last.km),0,1):1;finish=last.time+(time-last.time)*frac;current.end=Math.max(current.start,finish);current.status='done'}
   else current.status='unverified';
  }
  last={km,time};lastKm=km;connected=true;return snapshot(time);
 }
 function snapshot(time){const idx=indexAt(tasks,lastKm??tasks[0]?.start??0),s=states[idx],task=tasks[idx],elapsed=s&&f(s.start)&&f(time)?Math.max(0,(f(s.end)?s.end:time)-s.start):null,actual=f(routeStart)&&f(time)?Math.max(0,(finish??time)-routeStart):null;
  return {idx,task,km:lastKm??0,states:states.map((state,j)=>({...state,elapsed:f(state.start)&&f(state.end)?state.end-state.start:null,delta:f(state.start)&&f(state.end)?tasks[j].target-(state.end-state.start):null})),elapsed,actual,finished:routeComplete,finishVerified:finish!==null&&states.every(z=>z.status==='done')};
 }
 return {update,snapshot,disconnect(){connected=false}};
}
root.CISStrategy={timerIntervals,referenceClock,group,kind,cadence,technique,action,indexAt,execution};
if(typeof module!=='undefined')module.exports=root.CISStrategy;
})(typeof window==='undefined'?globalThis:window);
