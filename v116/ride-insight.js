/* V87 shared terrain and effort statistics, used by all route and activity views. */
(function(root){
'use strict';
const data=root.CISRideData||(typeof require==='function'?require('./ride-data.js'):null),f=data.finite;
const fmt=s=>f(s)&&s>=0?[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':'):'—';
const number=(v,u='',d=0)=>f(v)?v.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d})+(u?' '+u:''):'—';
const band=g=>g>=10?4:g>=6?3:g>=2?2:g<=-10?-4:g<=-6?-3:g<=-2?-2:0;
const cache=new WeakMap(),VERSION=116;
function category(score){return score>80000?'HC':score>64000?'Cat 1':score>32000?'Cat 2':score>16000?'Cat 3':score>8000?'Cat 4':'Uncategorized'}
function terrain(r){
 if(cache.has(r))return cache.get(r);
 const pieces=[];let run=[];
 const flush=()=>{if(run.length>1&&run.at(-1).km-run[0].km>.001)pieces.push(run);run=[]};
 for(const p of data.analysisPoints(r)){if(p.break||!f(p.z)||!f(p.km)){flush();if(!f(p.z)||!f(p.km))continue}if(run.length&&p.km<run.at(-1).km)flush();if(run.length&&p.km===run.at(-1).km)continue;run.push(p)}flush();
 const reference=root.CISStrategy?.referenceClock(r);let sections=[],climbs=[],up=0,down=0,all=0,upKm=0,downKm=0,totalKm=0;
 for(const pts of pieces){
  const first=pts[0].km,last=pts.at(-1).km,length=last-first;
  function at(k){let lo=0,hi=pts.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].km<=k)lo=m;else hi=m}const a=pts[lo],b=pts[hi],t=Math.max(0,Math.min(1,(k-a.km)/Math.max(.000001,b.km-a.km)));return {z:a.z+(b.z-a.z)*t,time:f(a.time)&&f(b.time)&&b.time>=a.time?a.time+(b.time-a.time)*t:null}}
  // 50 m sampling, centered 150 m smoothing for detecting sustained uphill runs.
  const n=Math.min(30000,Math.max(1,Math.ceil(length/.05))),samples=[];
  for(let i=0;i<=n;i++){const k=first+length*i/n;let z;if(i===0||i===n)z=at(k).z;else{const lo=Math.max(first,k-.075),hi=Math.min(last,k+.075);z=(at(lo).z+2*at((lo+hi)/2).z+at(hi).z)/4}samples.push({k,z})}
  const candidates=[];let climbStart=null;
  for(let i=1;i<=n;i++){const a=samples[i-1],b=samples[i],g=(b.z-a.z)/((b.k-a.k)*10);if(g>=2){if(climbStart===null)climbStart=i-1}else if(climbStart!==null){candidates.push([climbStart,i-1]);climbStart=null}}
  if(climbStart!==null)candidates.push([climbStart,n]);
  const qualified=(a,b)=>{const x=samples[a],y=samples[b],km=y.k-x.k, gain=y.z-x.z,grade=gain/(km*10),score=km*1000*grade;return km>=.5-1e-8&&grade>=3-1e-8&&score>=1500-1e-6?{start:x.k,end:y.k,km,gain,grade,score,category:category(score)}:null};
  const merged=[];let batch=[];
  for(const c of candidates){const prev=batch.at(-1);let loss=0;if(prev)for(let j=prev[1]+1;j<=c[0];j++)loss+=Math.max(0,samples[j-1].z-samples[j].z);
   if(prev&&(samples[c[0]].k-samples[prev[1]].k>.30000001||loss>15)){merged.push(batch);batch=[]}batch.push(c)}
  if(batch.length)merged.push(batch);
  const local=[];
  for(const b of merged){const whole=qualified(b[0][0],b.at(-1)[1]);const list=whole?[whole]:b.map(([a,z])=>qualified(a,z)).filter(Boolean);for(const c of list){c.id=climbs.length+1;climbs.push(c);local.push(c)}}
  // Complete terrain partition, with each detected climb start and finish as a hard boundary.
  const boundaries=[first,...local.flatMap(c=>[c.start,c.end]),last].sort((a,b)=>a-b).filter((k,i,a)=>!i||k-a[i-1]>1e-8);
  for(let region=1;region<boundaries.length;region++){
   const lo=boundaries[region-1],hi=boundaries[region],climb=local.find(c=>(lo+hi)/2>=c.start&&(lo+hi)/2<c.end);
   const m=Math.max(1,Math.ceil((hi-lo)/.15)),sub=[];let start=lo,a=at(start);
   for(let i=1;i<=m;i++){const end=lo+(hi-lo)*i/m,b=at(end),delta=b.z-a.z,km=end-start,g=delta/(km*10);
    if(Math.abs(g)<=35){totalKm+=km;all+=Math.abs(delta);if(g>=.5){up+=delta;upKm+=km}if(g<=-.5){down+=delta;downKm+=km}}
    const k=band(g),prev=sub.at(-1);
    if(prev&&prev.band===k&&end-prev.start<=5){prev.end=end;prev.z1=b.z;prev.t1=b.time;}
    else sub.push({start,end,z0:a.z,z1:b.z,t0:a.time,t1:b.time,band:k});
    start=end;a=b;
   }
   const merge=(a,b)=>({start:a.start,end:b.end,z0:a.z0,z1:b.z1,t0:a.t0,t1:b.t1,band:band((b.z1-a.z0)/((b.end-a.start)*10))});
   for(let i=0;i<sub.length;){if(sub.length>1&&sub[i].end-sub[i].start<.30){const x=sub[i],prev=sub[i-1],next=sub[i+1];if(prev&&(!next||Math.abs(prev.band-x.band)<=Math.abs(next.band-x.band))){sub.splice(i-1,2,merge(prev,x));i=Math.max(0,i-1)}else sub.splice(i,2,merge(x,next))}else i++}
   sections.push(...sub.map(s=>({...s,climbId:climb?.id??null,climbCategory:climb?.category??null,grade:(s.z1-s.z0)/((s.end-s.start)*10),reference:reference&&f(reference.at(s.t0))&&f(reference.at(s.t1))?Math.max(0,reference.at(s.t1)-reference.at(s.t0)):null})));
  }
 }
 const result={version:VERSION,sections,climbs,climb:upKm?up/(upKm*10):null,descent:downKm?down/(downKm*10):null,absolute:totalKm?all/(totalKm*10):null,coverage:r.km?totalKm/r.km:0};
 cache.set(r,result);return result
}
function groups(r){
 const m=data.effortSummary(r),t=terrain(r),out=[];
 if(r.activity){
  const metrics=[['speed','Speed','km/h',1,'#c8fa64'],['power','Power','W',0,'#65b7e5'],['hr','Heart Rate','bpm',0,'#ee8a96'],['cad','Cadence','rpm',0,'#b8a2f3']].map(([key,label,u,d,c])=>{const metric=data.metricSummary(r,key);return ['Avg. '+label,number(key==='speed'?m.avgSpeed:metric.average,u,d),'Max. '+number(metric.max,u,d),c]});
  out.push(['Recorded Effort',2,metrics])
 }
 out.push(['Route Profile',3,[['Distance',number(r.km,'km',1)],['Ascent',number(m.ascent,'m')],['Descent',number(m.descent,'m')]]]);
 if(r.activity)out.push(['Ride Time',3,[['Elapsed Time',fmt(m.elapsed)],['Moving Time',fmt(m.moving)],['Other Time (Est.)',fmt(f(m.elapsed)&&f(m.moving)?Math.max(0,m.elapsed-m.moving):null)]]]);
 else if(f(r.estimatedRideTime)&&r.estimatedRideTime>0)out.push(['Ride Time',2,[['Est. Finish',fmt(Math.round(r.estimatedRideTime))],['Est. Avg. Speed',number(f(r.km)?r.km*3600/r.estimatedRideTime:null,'km/h',1)]]]);
 let lo=Infinity,hi=-Infinity;for(const p of data.analysisPoints(r))if(f(p.z)){lo=Math.min(lo,p.z);hi=Math.max(hi,p.z)}
 out.push(['Terrain',2,[['Min. Elevation',number(lo,'m')],['Max. Elevation',number(hi,'m')],['Segments',number(t.sections.length&&t.coverage>.95?t.sections.length:null)],['Avg. Absolute Grade',number(t.coverage>.95?t.absolute:null,'%',1)],['Climbs',number(t.coverage>.95?t.climbs.length:null)],['Climb Distance',number(t.coverage>.95?t.climbs.reduce((d,c)=>d+c.km,0):null,'km',1)],['Avg. Climb Grade',number(t.coverage>.95?t.climb:null,'%',1)],['Avg. Descent Grade',number(t.coverage>.95?t.descent:null,'%',1)]]]);
 return out;
}
function render(r,box){
 box.replaceChildren();box.classList.add('v87-insight');
 for(const [title,columns,items] of groups(r)){
  const section=document.createElement('section');section.className='v86-stat-group';const heading=document.createElement('h4');heading.textContent=title;section.append(heading);
  const grid=document.createElement('div');grid.className='v86-stat-grid';grid.dataset.columns=columns;
  for(const [label,value,peak,color] of items){const card=document.createElement('div');card.className='v86-stat-card';const l=document.createElement('small'),v=document.createElement('b');l.textContent=label;v.textContent=value;card.append(l,v);if(peak){const s=document.createElement('span');s.textContent=peak;card.append(s)}if(color){card.style.setProperty('--stat-accent',color);card.dataset.effort='true'};grid.append(card)}
  section.append(grid);box.append(section)
 }
 const t=terrain(r);if(t.climbs.length&&t.coverage>.95){const details=document.createElement('details');details.className='v91-info';const h=document.createElement('summary');h.textContent='Climbs · '+t.climbs.length;details.append(h);for(const c of t.climbs){const row=document.createElement('div');row.className='v101-climb-row';const a=document.createElement('div'),b=document.createElement('div'),label=document.createElement('b'),range=document.createElement('small'),grade=document.createElement('b'),gain=document.createElement('small');label.textContent='Climb '+c.id+' · '+c.category;range.textContent=c.start.toFixed(2)+'–'+c.end.toFixed(2)+' km';grade.textContent=c.grade.toFixed(1)+'%';gain.textContent=number(c.gain,'m')+' Gain';a.append(label,range);b.append(grade,gain);row.append(a,b);details.append(row)}box.append(details)}
 const info=document.createElement('details');info.className='v91-info';const summary=document.createElement('summary');summary.textContent='Data Notes';info.append(summary);const note=document.createElement('p');note.className='v86-stat-note';note.textContent='Charts and terrain use the shared distance-filtered elevation profile; FIT session totals may differ from profile estimates. Sensor averages are time-weighted over valid intervals (zero included for power and cadence). Other Time includes pauses and unclassified time, not just rest. '+(r.activity?(data.effortSummary(r).movingSource==='recorded-timer'?'Moving time from recorded run timer. ':'Moving time estimates use recorded speed or a 10 s distance window, requiring 3 consecutive seconds of movement at ≥2 km/h and excluding recorded pauses and GPS gaps. ')+'Average speed uses distance divided by moving time; peaks are recorded samples. ':'No recorded effort for route-only files. ')+(data.elevationSummary(r).elevationSource==='fit-session'?'Elevation totals from the FIT session. ':data.elevationSummary(r).elevationSource==='estimated'?'Elevation totals estimated from a 25 m distance profile and '+data.elevationSummary(r).elevationThreshold+' m reversal threshold; stationary altitude drift excluded. ':'Elevation totals unavailable. ')+'CIS climbs use 50 m samples, 150 m smoothing, ≥500 m and ≥3% average gradient, with short interruptions merged. Terrain segments cover the route and retain climb boundaries. Missing elevation: —.';info.append(note);if(r.activity){const m=data.effortSummary(r);if(f(m.unknownActiveSeconds)){const q=document.createElement('p');q.className='v86-stat-note';q.textContent='Active time without classified movement: '+fmt(m.unknownActiveSeconds)+'.';info.append(q)}}box.append(info);
}
root.CISInsight={terrain,groups,render,number,fmt};
if(typeof module!=='undefined')module.exports=root.CISInsight;
})(typeof window==='undefined'?globalThis:window);
