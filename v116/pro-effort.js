/* CIS V119: independent, quality-gated cycling performance analysis. */
(function(root){
'use strict';
const data=root.CISRideData||(typeof require==='function'?require('./ride-data.js'):null);
const f=data.finite,valid=(k,v)=>f(v)&&v>=0&&v<=(k==='power'?3000:k==='hr'?250:k==='cad'?250:162)&&(k!=='hr'||v>0);
const DURATIONS=[1,5,15,30,60,180,300,600,1200,1800,3600];
const POWER_ZONES=[['Z1','Recovery',.55],['Z2','Endurance',.75],['Z3','Tempo',.90],['Z4','Threshold',1.05],['Z5','VO₂ Max',1.20],['Z6','Anaerobic',1.50],['Z7','Sprint',Infinity]];
const HR_ZONES=[['Z1','Easy',.60],['Z2','Endurance',.70],['Z3','Moderate',.80],['Z4','Hard',.90],['Z5','Very hard',Infinity]];
const bounds=(v,lo,hi)=>f(v)&&v>=lo&&v<=hi?v:null;
const params=p=>({ftp:bounds(p?.ftp,30,700),weight:bounds(p?.weight,25,180),maxHR:bounds(p?.maxHR,80,240)});
function ranges(r){
 const a=(r.timerIntervals||[]).filter(x=>Array.isArray(x)&&f(x[0])&&f(x[1])&&x[1]>x[0]).map(x=>x.slice()).sort((x,y)=>x[0]-y[0]),out=[];
 for(const x of a){const last=out.at(-1);if(last&&x[0]<=last[1])last[1]=Math.max(last[1],x[1]);else out.push(x)}
 const total=out.reduce((s,x)=>s+x[1]-x[0],0);
 return out.length&&(!f(r.timer)||Math.abs(total-r.timer)<=Math.max(5,r.timer*.005))?out:[];
}
// Use sample-and-hold for recorded channels, never across a pause, break,
// missing endpoint, reversed time or gap >10 seconds. No synthetic sensor data.
function intervals(r){
 const points=r.points||[],rr=ranges(r),out=[];let ri=0,lastEnd=-Infinity;
 if(!r.activity)return out;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dt=b.time-a.time;
  if(b.break||!f(a.time)||!f(b.time)||dt<=0||dt>10||a.time<lastEnd)continue;
  while(ri<rr.length&&rr[ri][1]<=a.time)ri++;
  if(rr.length&&!(rr[ri]&&a.time>=rr[ri][0]&&b.time<=rr[ri][1]))continue;
  const row={start:a.time,end:b.time,dt,index:i-1,km0:a.km,km1:b.km};
  for(const k of ['power','hr','cad','speed'])row[k]=valid(k,a[k])&&valid(k,b[k])?a[k]:null;
  out.push(row);lastEnd=b.time
 }
 return out;
}
function stats(rows,k){
 let seconds=0,sum=0,zero=0,peak=null;
 for(const r of rows)if(valid(k,r[k])){seconds+=r.dt;sum+=r[k]*r.dt;if(r[k]===0)zero+=r.dt;peak=peak===null?r[k]:Math.max(peak,r[k])}
 return {seconds,sum,avg:seconds?sum/seconds:null,zero,peak}
}
function powerRuns(rows){
 const runs=[];let run=null,partial=0,energy=0,quality=0,previous=null,previousIndex=null;
 function flush(){if(run?.values.length)runs.push(run);run=null;partial=energy=quality=0}
 for(const p of rows){
  if(!valid('power',p.power)){flush();previous=null;previousIndex=null;continue}
  if(previous===null||Math.abs(p.start-previous)>1e-6||p.index!==previousIndex+1||!run){flush();run={start:p.start,values:[],quality:[]}}
  let dt=p.dt;
  while(dt>1e-7){const add=Math.min(dt,1-partial);energy+=add*p.power;quality=Math.max(quality,p.dt);partial+=add;dt-=add;if(partial>=1-1e-7){run.values.push(energy);run.quality.push(quality);partial=energy=quality=0}}
  previous=p.end;previousIndex=p.index;
 }
 flush();return runs
}
function rolling(rows,ds=DURATIONS){
 let peaks=ds.map(seconds=>({seconds,watts:null,start:null,end:null})),fourth=0,windows=0,runSeconds=0;
 for(const run of powerRuns(rows)){
  const v=run.values,n=v.length,prefix=new Float64Array(n+1);runSeconds+=n;
  for(let j=0;j<n;j++)prefix[j+1]=prefix[j]+v[j];
  for(let end=30;end<=n;end++){fourth+=((prefix[end]-prefix[end-30])/30)**4;windows++}
  for(const p of peaks){let bad=0;const maxGap=Math.max(1.5,p.seconds/3);for(let end=1;end<=n;end++){if(run.quality[end-1]>maxGap)bad++;if(end>p.seconds&&run.quality[end-p.seconds-1]>maxGap)bad--;if(end<p.seconds||bad)continue;const watts=(prefix[end]-prefix[end-p.seconds])/p.seconds;if(p.watts===null||watts>p.watts){p.watts=watts;p.start=run.start+end-p.seconds;p.end=run.start+end}}}
 }
 return {peaks,np:windows?Math.pow(fourth/windows,.25):null,windows,runSeconds};
}
function distribution(rows,k,reference,defs){
 const counts=defs.map(([id,name,upper])=>({id,name,upper,seconds:0}));let observed=0;
 if(!f(reference)||reference<=0)return null;
 for(const r of rows)if(valid(k,r[k])){observed+=r.dt;const b=counts.find(z=>r[k]/reference<=z.upper);b.seconds+=r.dt}
 return observed?{observed,zones:counts.map(z=>({...z,pct:100*z.seconds/observed}))}:null;
}
function splitTime(rows){
 const total=rows.reduce((s,r)=>s+r.dt,0),half=total/2,groups=[[],[]];let sum=0;
 for(const r of rows){const n=Math.max(0,Math.min(r.dt,half-sum));if(n>0)groups[0].push({...r,end:r.start+n,dt:n});if(r.dt-n>0)groups[1].push({...r,start:r.start+n,dt:r.dt-n});sum+=r.dt}
 return groups;
}
function endurance(rows,base,profile,np,vi){
 const pair=rows.filter(r=>valid('power',r.power)&&valid('hr',r.hr)),paired=pair.reduce((n,r)=>n+r.dt,0),coverage=base>0?paired/base:0;
 if(base<3600||coverage<.9||paired>base*1.02||!f(np)||!f(vi)||vi>1.15||!profile.ftp||np/profile.ftp>.85)return {eligible:false,coverage,reason:'Requires 60+ min, FTP, ≥90% paired power/HR coverage and steady aerobic effort (VI ≤1.15, intensity ≤0.85).'};
 const halves=splitTime(rows),h=halves.map(g=>{const p=g.filter(r=>valid('power',r.power)&&valid('hr',r.hr)),s=stats(p,'hr'),a=stats(p,'power'),m=rolling(p,[]),target=g.reduce((n,r)=>n+r.dt,0);return {coverage:s.seconds/target,hr:s.avg,power:a.avg,np:m.windows>=target*.8?m.np:null,ef:s.avg>0&&m.windows>=target*.8?m.np/s.avg:null}});
 if(h.some(x=>x.coverage<.9||!f(x.ef)||!x.power)||Math.abs(h[1].power/h[0].power-1)>.1)return {eligible:false,coverage,reason:'First and second halves need paired coverage and similar average power (within 10%).'};
 return {eligible:true,coverage,halves:h,ef:rolling(pair,[]).np/stats(pair,'hr').avg,drift:100*(h[0].ef-h[1].ef)/h[0].ef};
}
function lower(points,k){let lo=0,hi=points.length;while(lo<hi){const m=(lo+hi)>>1;if(points[m].km<k)lo=m+1;else hi=m}return lo}
function nearestTime(points,t){let best=null,d=Infinity;for(let i=0;i<points.length;i++)if(f(points[i].time)&&Math.abs(points[i].time-t)<d){d=Math.abs(points[i].time-t);best=i}return best}
function boundary(points,k){
 const i=lower(points,k),b=points[i],a=points[i-1];
 if(b&&Math.abs(b.km-k)<1e-7&&f(b.time))return {time:b.time,index:i};
 if(!a||!b||b.break||!f(a.time)||!f(b.time)||b.time<=a.time||b.time-a.time>30||!(b.km>a.km))return null;
 return {time:a.time+(b.time-a.time)*(k-a.km)/(b.km-a.km),index:i}
}
function section(r,rows,start,end,gain=null){
 const pts=r.points||[],a=boundary(pts,start),b=boundary(pts,end);
 if(!a||!b||b.time<=a.time)return {start,end,km:end-start,elapsed:null,avgPower:null,avgHR:null,avgCad:null,avgSpeed:null,vam:null,index:lower(pts,start),coverage:0};
 // Elapsed segment time includes stops. Do not report a crossing if route
 // continuity or chronological ordering is broken inside its boundaries.
 for(let i=a.index+1;i<=b.index;i++)if(pts[i]?.break||!f(pts[i]?.time)||pts[i].time<pts[i-1].time)return {start,end,km:end-start,elapsed:null,avgPower:null,avgHR:null,avgCad:null,avgSpeed:null,vam:null,index:a.index,coverage:0};
 const elapsed=b.time-a.time,selected=[];
 // Intervals are chronologically ordered and non-overlapping.
 let lo=0,hi=rows.length;while(lo<hi){const m=(lo+hi)>>1;if(rows[m].end<=a.time)lo=m+1;else hi=m}
 for(let i=lo;i<rows.length&&rows[i].start<b.time;i++){const row=rows[i];const t0=Math.max(row.start,a.time),t1=Math.min(row.end,b.time);if(t1>t0)selected.push({...row,start:t0,end:t1,dt:t1-t0})}
 const observed=selected.reduce((s,x)=>s+x.dt,0),s=k=>stats(selected,k),p=s('power'),h=s('hr'),c=s('cad');
 return {start,end,km:end-start,elapsed,index:a.index,coverage:Math.min(1,observed/elapsed),avgPower:p.seconds>=elapsed*.8?p.avg:null,avgHR:h.seconds>=elapsed*.8?h.avg:null,avgCad:c.seconds>=elapsed*.8?c.avg:null,avgSpeed:(end-start)*3600/elapsed,vam:f(gain)&&gain>0?gain*3600/elapsed:null};
}
function analyse(r,input={},terrain=null,prepared=null){
 const profile=params(input),rows=prepared||intervals(r),observed=rows.reduce((s,x)=>s+x.dt,0),base=f(r.timer)&&r.timer>0?r.timer:f(r.elapsed)&&r.elapsed>0?r.elapsed:observed;
 const power=stats(rows,'power'),hr=stats(rows,'hr'),cad=stats(rows,'cad');
 const coverage=k=>base>0?Math.min(1,k.seconds/base):0;
 const roll=rolling(rows),qualified=base>=600&&coverage(power)>=.9&&power.seconds<=base*1.02&&roll.windows>=base*.85;
 const np=qualified?roll.np:null,vi=f(np)&&power.avg>0?np/power.avg:null,intensity=f(np)&&profile.ftp?np/profile.ftp:null;
 let above=0,coast=0,motion=0,cadSum=0,pedalling=0;
 for(const x of rows){if(profile.ftp&&valid('power',x.power)&&x.power>profile.ftp)above+=x.dt;if(valid('cad',x.cad)&&x.cad>0){pedalling+=x.dt;cadSum+=x.cad*x.dt}if(valid('cad',x.cad)&&valid('speed',x.speed)&&x.speed>=2){motion+=x.dt;if(x.cad===0)coast+=x.dt}}
 const climbs=(terrain?.climbs||[]).map(c=>({...c,...(r.activity?section(r,rows,c.start,c.end,c.gain):{} )}));
 const splitKm=r.km>=100?10:5,splits=[];
 if(r.activity&&f(r.km)&&r.km>0&&r.km<=1000){for(let start=0;start<r.km-1e-6;start+=splitKm)splits.push(section(r,rows,start,Math.min(r.km,start+splitKm)))}
 return {profile,base,observed,power,hr,cad,coverage:{power:coverage(power),hr:coverage(hr),cad:coverage(cad)},np,vi,intensity,load:f(intensity)?power.seconds/3600*intensity**2*100:null,work:power.seconds?power.sum/1000:null,above:profile.ftp&&power.seconds?above:null,coast:motion>0?100*coast/motion:null,coastSeconds:motion,activeCad:pedalling?cadSum/pedalling:null,peaks:roll.peaks,powerZones:distribution(rows,'power',profile.ftp,POWER_ZONES),hrZones:distribution(rows,'hr',profile.maxHR,HR_ZONES),endurance:endurance(rows,base,profile,np,vi),climbs,splits,splitKm};
}
const api={analyse,intervals,rolling,section,distribution,params,nearestTime,DURATIONS,POWER_ZONES,HR_ZONES};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISProEffort=api;
})(typeof window==='undefined'?globalThis:window);
