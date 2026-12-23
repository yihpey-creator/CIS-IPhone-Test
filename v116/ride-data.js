/* CIS ride data: browser-local standard FIT records, GPX tracks and routes. */
(function(root){
'use strict';
const finite=x=>typeof x==='number'&&Number.isFinite(x), num=x=>x==null||String(x).trim()===''?null:(finite(Number(x))?Number(x):null);
const time=x=>{let t=Date.parse(x||'');return finite(t)?t/1000:null};
const distance=(a,b)=>{let r=Math.PI/180,d=(b.lat-a.lat)*r,l=(b.lon-a.lon)*r,k=Math.sin(d/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(l/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,k)))};
const validCoord=p=>finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
// Elevation totals: prefer paired recorded FIT session values. Otherwise
// estimate from travel distance, not the number of GPS altitude samples.
// Preserve the original record data for graphs, analysis and exports.
const elevationCache=new WeakMap();
const recordedPair=v=>v&&finite(v.ascent)&&finite(v.descent)&&v.ascent>=0&&v.descent>=0;
// Raw source samples remain immutable; analytical elevation is calculated once
// per ride and shared by the report, terrain segmentation and IQ.
const profileCache=new WeakMap();
const elevationThreshold=ride=>ride.elevationQuality==='barometric'?2:ride.newRoute&&ride.provider==='BRouter / OpenStreetMap'?3:10;
function elevationProfile(points){
 const profile=points.map(p=>({...p})),runs=[];let indices=[];
 function flush(){
  if(indices.length<2){indices=[];return}
  const unique=indices.filter((i,j)=>!j||points[i].km>points[indices[j-1]].km+1e-8);
  if(unique.length<2){indices=[];return}
  const run=unique.map(i=>points[i]),first=run[0].km,last=run.at(-1).km,length=last-first;
  if(!(length>0)){indices=[];return}
  const count=Math.min(30000,Math.max(1,Math.ceil(length/.025)));let i=1;
  function at(k){while(i<run.length-1&&run[i].km<k)i++;const a=run[i-1],b=run[i];return a.z+(b.z-a.z)*Math.max(0,Math.min(1,(k-a.km)/(b.km-a.km)))}
  const z=Array.from({length:count+1},(_,j)=>at(first+length*j/count));
  const filtered=z.map((v,j)=>j===0||j===count?v:[z[j-1],v,z[j+1]].sort((a,b)=>a-b)[1]);
  runs.push({length,filtered});
  for(const j of indices){const x=Math.max(0,Math.min(count,(points[j].km-first)*count/length)),l=Math.floor(x),h=Math.min(count,l+1);profile[j].z=filtered[l]+(filtered[h]-filtered[l])*(x-l)}
  indices=[];
 }
 for(let i=0;i<points.length;i++){
  const p=points[i],last=points[indices.at(-1)];
  if(p.break||!finite(p.z)||!finite(p.km)||(last&&p.km<last.km)){flush();if(!finite(p.z)||!finite(p.km)){profile[i].z=null;continue}}
  indices.push(i)
 }
 flush();return {points:profile,runs};
}
function profileFor(ride){if(!profileCache.has(ride))profileCache.set(ride,elevationProfile(ride.points||[]));return profileCache.get(ride)}
function analysisPoints(ride){return profileFor(ride).points}
function elevationTotals(profile,threshold){
 let ascent=0,descent=0,coverage=0;
 for(const {length,filtered} of profile.runs){
  let anchor=filtered[0],extreme=anchor,dir=0;
  for(const v of filtered.slice(1)){
   if(!dir){if(v-anchor>=threshold){dir=1;extreme=v}else if(anchor-v>=threshold){dir=-1;extreme=v}}
   else if(dir===1){if(v>extreme)extreme=v;else if(extreme-v>=threshold){ascent+=extreme-anchor;anchor=extreme;extreme=v;dir=-1}}
   else{if(v<extreme)extreme=v;else if(v-extreme>=threshold){descent+=anchor-extreme;anchor=extreme;extreme=v;dir=1}}
  }
  if(dir===1)ascent+=extreme-anchor;else if(dir===-1)descent+=anchor-extreme;
  coverage+=length;
 }
 return coverage>0?{ascent:Math.round(ascent),descent:Math.round(descent),elevationSource:'estimated',elevationCoverage:coverage,elevationThreshold:threshold}:{ascent:null,descent:null,elevationSource:null,elevationCoverage:0};
}
function estimateElevation(points,threshold=10){return elevationTotals(elevationProfile(points),threshold)}
function elevationSummary(ride){
 if(elevationCache.has(ride))return elevationCache.get(ride);
 let recorded=ride.recordedElevation;
 // Existing V114 archives may have an unchanged FIT attached but no parsed
 // summary metadata. Recover it without modifying the original FIT bytes.
 if(recorded===undefined&&ride.originalFit instanceof ArrayBuffer){try{recorded=fit(ride.originalFit,ride.name||'activity.fit').recordedElevation}catch(_){}}
 // A barometric source must be explicitly established, not inferred from altitude presence.
 const threshold=elevationThreshold(ride);
 const result=recordedPair(recorded)?{ascent:Math.round(recorded.ascent),descent:Math.round(recorded.descent),elevationSource:'fit-session',elevationCoverage:null}:elevationTotals(profileFor(ride),threshold);
 elevationCache.set(ride,result);return result;
}
function normalize(input,meta={}){
  if(!input.length)throw Error('No track or activity samples found.');
  let km=0,prev=null,firstT=null,lastT=null,segments=1,points=[],lastDistance=null,validGeo=0;
  for(const raw of input){
    let p={lat:raw.lat??null,lon:raw.lon??null,z:raw.z??null,time:raw.time??null,speed:raw.speed??null,speedSource:finite(raw.speed)?(raw.speedSource||'recorded'):null,accuracy:raw.accuracy??null,altitudeAccuracy:raw.altitudeAccuracy??null,hr:raw.hr??null,power:raw.power??null,cad:raw.cad??null,break:!!raw.break};
    if(p.break&&points.length){segments++;lastDistance=null}
    if(validCoord(p))validGeo++;else{p.lat=p.lon=null}
    if(finite(raw.dist)&&raw.dist>=0){if(lastDistance!==null&&raw.dist>=lastDistance&&!p.break){const delta=raw.dist-lastDistance,dt=prev&&finite(p.time)&&finite(prev.time)?p.time-prev.time:null;if(meta.activity&&finite(dt)&&dt>0&&delta/dt>0.045){p.break=true;segments++}else km+=delta;}else if(lastDistance===null&&prev&&!p.break&&validCoord(prev)&&validCoord(p))km+=distance(prev,p);lastDistance=raw.dist}
    else if(prev&&!p.break&&validCoord(prev)&&validCoord(p)){
      // Only correct GPS-derived distance; a supplied device distance stream is preserved.
      let delta=distance(prev,p),dt=finite(p.time)&&finite(prev.time)?p.time-prev.time:null;
      if(meta.activity&&finite(dt)&&(dt<0||dt>45||(dt===0&&delta>0)||(dt>0&&delta/dt>0.045))){p.break=true;segments++}
      else if(!(meta.activity&&p.speedSource==='recorded'&&prev.speedSource==='recorded'&&p.speed<1.62&&prev.speed<1.62&&delta<.015))km+=delta;
      lastDistance=null;
    }
    if(meta.activity&&prev&&!p.break&&!finite(p.speed)&&finite(p.time)&&finite(prev.time)&&p.time>prev.time&&p.time-prev.time<=120&&km>=prev.km&&(finite(raw.dist)||validCoord(prev)&&validCoord(p))){let v=(km-prev.km)*3600/(p.time-prev.time);if(v<=162){p.speed=v;p.speedSource='derived';}}
    if(!meta.activity){p.hr=p.power=p.cad=p.speed=p.speedSource=null}
    p.km=km;if(finite(p.time)){if(firstT===null)firstT=p.time;lastT=p.time}
    points.push(p);prev=p;
  }
  const elapsed=finite(meta.elapsed)&&meta.elapsed>0?meta.elapsed:firstT!==null&&lastT>firstT?lastT-firstT:null;
  const timer=finite(meta.timer)&&meta.timer>0?meta.timer:null;
  const geo=points.filter(validCoord), hasElev=geo.length>=2&&geo.every(p=>finite(p.z)), hasRoute=validGeo>=2&&km>=.05;
  return {...meta,points,km,...elevationSummary({...meta,points,km}),elapsed,timer,hasRoute,hasElev,segments,activity:!!meta.activity,reference:meta.activity?(timer??elapsed):null,referenceBasis:timer?'recorded timer':'recorded elapsed',timed:elapsed,metrics:Object.fromEntries(['z','hr','power','speed','cad'].map(k=>[k,points.some(p=>finite(p[k]))]))}
}
// Compute the same report statistics for new imports, legacy history and GPS recordings.
function timerRanges(ride){
  const ranges=(ride.timerIntervals||[]).filter(a=>Array.isArray(a)&&a.length===2&&finite(a[0])&&finite(a[1])&&a[1]>a[0]).map(a=>a.slice()).sort((a,b)=>a[0]-b[0]),merged=[];
  for(const a of ranges){const last=merged.at(-1);if(last&&a[0]<=last[1])last[1]=Math.max(last[1],a[1]);else merged.push(a)}
  const sum=merged.reduce((n,a)=>n+a[1]-a[0],0);
  // Only use explicit event ranges if consistent with the declared timer.
  return merged.length&&(!finite(ride.timer)||Math.abs(sum-ride.timer)<=Math.max(5,ride.timer*.005))?merged:[];
}
function parseTimerEvents(events){
  const out=[];let start=null;
  for(const e of events.slice().sort((a,b)=>a.time-b.time)){if(e.type===0&&start===null)start=e.time;else if([1,4,8,9].includes(e.type)&&start!==null){if(e.time>start)out.push([start,e.time]);start=null}}
  return out;
}
function effortSummary(ride){
  const points=ride.points||[],ranges=timerRanges(ride);
  let moving=0,motionPairs=0,observedSeconds=0,first=null,last=null;
  let measuredPairs=0,derivedPairs=0;
  const validSpeed=p=>finite(p.speed)&&p.speed>=0&&p.speed<=162&&p.speedSource!=='derived';
  function countRun(run){
    if(run.length<2)return;
    let lo=0,hi=0,rangeIndex=0,bout=0;
    const flushBout=()=>{if(bout>=3)moving+=bout;bout=0};
    for(let i=1;i<run.length;i++){
      const a=run[i-1],b=run[i],dt=b.time-a.time,mid=(a.time+b.time)/2;
      let active=dt;
      if(ranges.length){while(rangeIndex<ranges.length&&ranges[rangeIndex][1]<=a.time)rangeIndex++;active=0;for(let j=rangeIndex;j<ranges.length&&ranges[j][0]<b.time;j++)active+=Math.max(0,Math.min(b.time,ranges[j][1])-Math.max(a.time,ranges[j][0]))}
      if(active<=0){flushBout();continue}
      let v=null;
      // Speed is independent of the stair-step distance accumulator in CIS live recordings.
      if(validSpeed(b)){v=b.speed;measuredPairs++}
      else{
        // Centered 10 s distance window, bounded by a continuous GPS/time segment.
        while(lo<i-1&&run[lo+1].time<=mid-5)lo++;
        hi=Math.max(i,hi);while(hi<run.length-1&&run[hi].time<mid+5)hi++;
        const p=run[lo],q=run[hi];
        if(finite(p.km)&&finite(q.km)&&q.km>=p.km&&(ride.km>0||validCoord(p)&&validCoord(q))&&q.time>p.time){v=(q.km-p.km)*3600/(q.time-p.time);derivedPairs++}
        else if(validSpeed(a)){v=a.speed;measuredPairs++}
      }
      if(!finite(v)||v<0||v>162){flushBout();continue}
      motionPairs++;observedSeconds+=active;
      // Hysteresis retains very slow continuous motion without treating every
      // low-speed GPS fluctuation as a new moving bout.
      const pedalling=ride.sport===2&&finite(b.cad)&&b.cad>=25&&validSpeed(b)&&v>=1.2&&b.km>a.km;
      if(v>=2||pedalling||(bout>=3&&v>=1.2)){bout+=active;if(active<dt)flushBout()}else flushBout();
    }
    flushBout();
  }
  let run=[];
  if(ride.activity)for(const p of points){
    if(!finite(p.time)){countRun(run);run=[];continue}
    if(first===null)first=p.time;last=p.time;
    const prev=run.at(-1);
    if(prev&&(p.break||p.time<=prev.time||p.time-prev.time>30||(ranges.length&&!ranges.some(([a,b])=>prev.time>=a&&p.time<=b)))){countRun(run);run=[]}
    run.push(p);
  }
  countRun(run);
  const elapsed=ride.activity?(finite(ride.elapsed)&&ride.elapsed>=0?ride.elapsed:first!==null&&last>first?last-first:null):null;
  // FIT running activity with explicit pauses: use the valid recorded timer.
  const recordedRun=ride.sport===1&&ranges.length>1&&finite(ride.timer)&&ride.timer>=0;
  let movingSource=recordedRun?'recorded-timer':motionPairs?(measuredPairs&&derivedPairs?'speed-and-distance':measuredPairs?'recorded-speed':'distance-window'):null;
  let result=recordedRun?ride.timer:motionPairs?moving:null;
  if(finite(result)&&finite(ride.timer)&&ride.timer>=0)result=Math.min(result,ride.timer);
  if(finite(result)&&finite(elapsed))result=Math.min(result,elapsed);
  const activeSeconds=finite(ride.timer)?ride.timer:elapsed;
  return {...elevationSummary(ride),elapsed,moving:result,movingSource,observedSeconds:ride.activity?observedSeconds:null,unknownActiveSeconds:ride.activity&&finite(activeSeconds)?Math.max(0,activeSeconds-observedSeconds):null,avgSpeed:finite(result)&&result>0&&finite(ride.km)?ride.km*3600/result:null};
}
function metricSummary(ride,key){
 const pts=ride.points||[],ranges=timerRanges(ride),limits={speed:162,hr:250,power:3000,cad:250},valid=v=>finite(v)&&v>=0&&v<=(limits[key]??Infinity)&&(key!=='hr'||v>0);
 let sum=0,seconds=0,max=null,validSamples=0;
 for(let i=0;i<pts.length;i++){
  const p=pts[i],v=p[key];if(valid(v)){validSamples++;max=max===null?v:Math.max(max,v)}
  if(!i)continue;const a=pts[i-1],dt=p.time-a.time;if(p.break||!finite(a.time)||!finite(p.time)||dt<=0||dt>30||!valid(a[key])||!valid(v))continue;
  const active=ranges.length?(ranges.some(([start,end])=>a.time>=start&&p.time<=end)?dt:0):dt;
  if(active>0){sum+=(a[key]+v)/2*active;seconds+=active}
 }
 return {average:seconds>0?sum/seconds:null,max,seconds,validSamples};
}
function gpx(xml,name){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported XML declaration.');
  let doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror')||doc.documentElement.localName!=='gpx')throw Error('Select a valid GPX file.');
  const child=(x,n)=>[...x.children].find(c=>c.localName===n)?.textContent?.trim();
  const ext=(x,names)=>[...x.getElementsByTagName('*')].find(c=>names.includes(c.localName.toLowerCase()))?.textContent?.trim();
  const trks=[...doc.getElementsByTagNameNS('*','trk')],routes=[...doc.getElementsByTagNameNS('*','rte')];
  if(trks.length>1||(!trks.length&&routes.length>1))throw Error('Select a GPX containing one track or route.');
  let segments=trks.length?[...trks[0].getElementsByTagNameNS('*','trkseg')].map(s=>[...s.children].filter(x=>x.localName==='trkpt')):routes.length?[[...routes[0].children].filter(x=>x.localName==='rtept')]:[];
  let points=[];for(const seg of segments){for(let j=0;j<seg.length;j++){let n=seg[j],p={lat:num(n.getAttribute('lat')),lon:num(n.getAttribute('lon')),z:num(child(n,'ele')),time:time(child(n,'time'))??num(ext(n,['elapsedseconds'])),hr:num(ext(n,['hr','heartrate'])),power:num(ext(n,['power','watts'])),cad:num(ext(n,['cad','cadence'])),speed:num(child(n,'speed')??ext(n,['speed'])),break:j===0&&points.length>0};if(!validCoord(p))continue;if(p.speed!==null)p.speed*=3.6;points.push(p);}}
  if(points.length<2||points.length>150000)throw Error('GPX needs 2–150,000 valid points.');
  const activity=trks.length>0&&points.some(p=>finite(p.time))&&points.filter(p=>finite(p.time)).length>=2;
  // GPX times may be synthetic: reference is opt-in at setup, not automatically a PR.
  return normalize(points,{name:child(trks[0]||routes[0],'name')||name.replace(/\.gpx$/i,''),type:'GPX',activity});
}
function fit(buffer,name){
  const d=new DataView(buffer),u=i=>d.getUint8(i);
  if(d.byteLength<14)throw Error('FIT file is too short.');
  let header=u(0);if(header<12||header>64||header>d.byteLength||String.fromCharCode(u(8),u(9),u(10),u(11))!=='.FIT')throw Error('Invalid FIT header.');
  let end=header+d.getUint32(4,true);if(end+2>d.byteLength||end<header)throw Error('FIT file is incomplete.');
  function crc(n){let c=0;for(let j=0;j<n;j++){c^=u(j);for(let bit=0;bit<8;bit++)c=(c&1)?(c>>>1)^0xa001:c>>>1}return c}
  const expected=d.getUint16(end,true);if(crc(end)!==expected)throw Error('FIT integrity check failed. Re-export the original file.');
  let i=header,defs=new Map(),records=[],sessions=[],timerEvents=[],lastTs=null,fileType=null,sessionSports=[];
  function need(n){if(i+n>end)throw Error('FIT record is truncated.')}
  function val(field,le){
    need(field.size);let a=i; i+=field.size;let typ=field.base&31,v=null;
    const size={0:1,1:1,2:1,3:2,4:2,5:4,6:4,8:4,9:8,10:1,11:2,12:4,13:1}[typ];if(!size||field.size!==size)return null;
    if([0,2,10,13].includes(typ)){v=u(a);if(v===(typ===10?0:255))return null}
    else if(typ===1){v=d.getInt8(a);if(v===127)return null}
    else if(typ===3){v=d.getInt16(a,le);if(v===32767)return null}
    else if(typ===4||typ===11){v=d.getUint16(a,le);if(v===(typ===11?0:65535))return null}
    else if(typ===5){v=d.getInt32(a,le);if(v===2147483647)return null}
    else if(typ===6||typ===12){v=d.getUint32(a,le);if(v===(typ===12?0:4294967295))return null}
    else if(typ===8)v=d.getFloat32(a,le);else if(typ===9)v=d.getFloat64(a,le);
    return finite(v)?v:null;
  }
  while(i<end){let h=u(i++),compressed=!!(h&128),local=compressed?(h>>5)&3:h&15;
    if(!compressed&&(h&64)){need(5);i++;let arch=u(i++);if(arch>1)throw Error('Unsupported FIT architecture.');let le=arch===0,global=d.getUint16(i,le);i+=2;let n=u(i++),fields=[],dev=[];need(n*3);for(let j=0;j<n;j++)fields.push({id:u(i++),size:u(i++),base:u(i++)});if(h&32){need(1);let count=u(i++);need(count*3);for(let j=0;j<count;j++){i++;dev.push(u(i++));i++}}defs.set(local,{global,le,fields,dev});continue}
    const def=defs.get(local);if(!def)throw Error('FIT uses an undefined record.');
    let f={};if(compressed&&lastTs!==null){let t=(lastTs&~31)|(h&31);if((h&31)<(lastTs&31))t+=32;f[253]=t}
    // FIT compressed timestamp data omit the timestamp field if it is first in the definition.
    for(let j=0;j<def.fields.length;j++){const field=def.fields[j];if(compressed&&j===0&&field.id===253&&field.size===4)continue;f[field.id]=val(field,def.le)}
    for(const size of def.dev){need(size);i+=size}
    if(finite(f[253]))lastTs=f[253];
    if(def.global===0&&finite(f[0]))fileType=f[0];
    if(def.global===21&&f[0]===0&&finite(f[253])&&finite(f[1]))timerEvents.push({time:f[253]+631065600,type:f[1]});
    if(def.global===18){sessions.push({elapsed:finite(f[7])?f[7]/1000:null,timer:finite(f[8])?f[8]/1000:null,ascent:f[22]??null,descent:f[23]??null,sport:f[5]});}
    if(def.global===20){const z=f[78]??f[2],sp=f[73]??f[6];records.push({lat:finite(f[0])?f[0]*180/2147483648:null,lon:finite(f[1])?f[1]*180/2147483648:null,z:finite(z)?z/5-500:null,time:finite(f[253])?f[253]+631065600:null,dist:finite(f[5])?f[5]/100000:null,hr:f[3]??null,cad:f[4]??null,speed:finite(sp)?sp*3.6/1000:null,power:f[7]??null});if(records.length>150000)throw Error('This ride exceeds 150,000 samples.');}
  }
  if(records.length<2)throw Error('No supported FIT activity/course records found.');
  if(sessions.length>1)throw Error('This prototype supports single-session FIT activities.');if(fileType!==null&&fileType!==4&&fileType!==6)throw Error('Select a FIT Activity or Course file.');
  const activity=fileType===4||(fileType===null&&sessions.length>0);
  return normalize(records,{name:name.replace(/\.fit$/i,''),type:activity?'FIT Activity':'FIT Course',activity,sport:activity?sessions[0]?.sport:null,recordedElevation:activity&&recordedPair(sessions[0])?{ascent:sessions[0].ascent,descent:sessions[0].descent}:null,elapsed:activity?sessions[0]?.elapsed:null,timer:activity?sessions[0]?.timer:null,timerIntervals:activity?parseTimerEvents(timerEvents):[]});
}
async function load(file){if(file.size>20*1024*1024)throw Error('Choose a file smaller than 20 MB.');if(/\.fit$/i.test(file.name)){const bytes=await file.arrayBuffer();return {...fit(bytes,file.name),originalFit:bytes}}if(/\.gpx$/i.test(file.name))return gpx(await file.text(),file.name);throw Error('Choose a .fit or .gpx file.')}
root.CISRideData={load,fit,gpx,normalize,effortSummary,metricSummary,analysisPoints,elevationSummary,estimateElevation,finite,distance,validCoord};
if(typeof module!=='undefined')module.exports=root.CISRideData;
})(typeof window==='undefined'?globalThis:window);
