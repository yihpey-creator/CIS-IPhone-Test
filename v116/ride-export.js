/* Local export; no upload. GPX carries standard GPS/time and sensor extensions.
   FIT preserves original files; otherwise encodes Activity or Course records. */
(function(root){
'use strict';
const D=root.CISRideData||(typeof require==='function'?require('./ride-data.js'):null),f=D.finite;
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const realTime=t=>f(t)&&t>=631065600&&t<4102444800;
function gpx(r){
 let out=['<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="CIS" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" xmlns:cis="https://cis.example/ride/v1"><trk><name>'+xml(r.name)+'</name><trkseg>'];
 let count=0;for(const p of r.points){if(!D.validCoord(p))continue;if(count&&p.break)out.push('</trkseg><trkseg>');count++;
  let ext=[];if(f(p.hr)||f(p.cad))ext.push('<gpxtpx:TrackPointExtension>'+(f(p.hr)?'<gpxtpx:hr>'+Math.round(p.hr)+'</gpxtpx:hr>':'')+(f(p.cad)?'<gpxtpx:cad>'+Math.round(p.cad)+'</gpxtpx:cad>':'')+'</gpxtpx:TrackPointExtension>');
  if(f(p.power))ext.push('<cis:power>'+p.power+'</cis:power>');if(f(p.speed))ext.push('<cis:speed>'+p.speed/3.6+'</cis:speed>');if(f(p.time)&&!realTime(p.time))ext.push('<cis:elapsedSeconds>'+p.time+'</cis:elapsedSeconds>');
  out.push('<trkpt lat="'+p.lat+'" lon="'+p.lon+'">'+(f(p.z)?'<ele>'+p.z+'</ele>':'')+(realTime(p.time)?'<time>'+new Date(p.time*1000).toISOString()+'</time>':'')+(ext.length?'<extensions>'+ext.join('')+'</extensions>':'')+'</trkpt>');
 }
 if(!count)throw Error('No GPS track available for GPX export.');out.push('</trkseg></trk></gpx>');return out.join('');
}
const originalBytes=r=>r.originalFit instanceof ArrayBuffer?r.originalFit:null;
const hasOriginal=r=>!!originalBytes(r);
function fitKind(r){
 if(hasOriginal(r))return r.activity?'Activity':'Course';
 const ps=r.points||[];
 if(r.activity&&ps.length>=2&&ps.every((p,i)=>realTime(p.time)&&(!i||p.time>=ps[i-1].time))&&ps.at(-1).time>ps[0].time)return 'Activity';
 if(ps.filter(D.validCoord).length>=2&&f(r.km)&&r.km>0)return 'Course';
 return null;
}
function canFit(r){return !!fitKind(r)}
function fit(r){
 const original=originalBytes(r);if(original)return new Uint8Array(original);
 const kind=fitKind(r);if(!kind)throw Error('FIT export requires recorded times or a GPS route.');
 const activity=kind==='Activity',ps=activity?r.points:r.points.filter(D.validCoord),elevation=D.elevationSummary(r);
 const b=[];const u8=n=>b.push(n&255),u16=n=>{u8(n);u8(n>>>8)},u32=n=>{u16(n);u16(n>>>16)};
 const def=(local,global,fields)=>{u8(64|local);u8(0);u8(0);u16(global);u8(fields.length);for(const x of fields)x.forEach(u8)};
 const epoch=631065600,ts=t=>Math.round(t-epoch),u8v=v=>f(v)&&v>=0&&v<=254?Math.round(v):255,u16v=v=>f(v)&&v>=0&&v<65534.5?Math.round(v):65535,u32v=v=>f(v)&&v>=0&&v<4294967294.5?Math.round(v):4294967295,coord=v=>f(v)&&v>=-180&&v<180?Math.min(2147483646,Math.round(v*2147483648/180)):v===180?-2147483648:2147483647;
 const ranges=activity?(r.timerIntervals||[]).filter(a=>Array.isArray(a)&&realTime(a[0])&&realTime(a[1])&&a[1]>a[0]).sort((a,b)=>a[0]-b[0]):[];
 // Preserve original timer start/end (which may be just outside the GPS samples).
 const start=activity?Math.min(ps[0].time,ranges[0]?.[0]??Infinity):Math.floor(Date.now()/1000);
 const estimate=!activity&&f(r.estimatedRideTime)&&r.estimatedRideTime>0?r.estimatedRideTime:null;
 // Course timestamps are ordering/relative offsets, not recorded rider telemetry.
 const courseOffset=(p,i)=>estimate&&r.km>0&&f(p.km)?Math.max(0,Math.round(p.km/r.km*estimate)):i;
 const end=activity?Math.max(ps.at(-1).time,...ranges.map(a=>a[1])):start+courseOffset(ps.at(-1),ps.length-1);
 // Without separate timer data, the continuous recorded elapsed span is the FIT timer; do not infer moving time.
 const elapsed=activity?(f(r.elapsed)?r.elapsed:end-start):estimate,timer=activity?(f(r.timer)?r.timer:ranges.length?ranges.reduce((s,a)=>s+a[1]-a[0],0):elapsed):estimate;
 def(0,0,[[0,1,0],[1,2,132],[2,2,132],[3,4,140],[4,4,134]]);
 u8(0);u8(activity?4:6);u16(255);u16(1);
 let serial=2166136261;for(const c of (r.id||r.name||'CIS')+String(r.km)+String(start))serial=Math.imul(serial^c.charCodeAt(0),16777619);u32(serial>>>0||1);u32(ts(start));
 const lapFields=[[253,4,134],[2,4,134],[3,4,133],[4,4,133],[5,4,133],[6,4,133],[7,4,134],[8,4,134],[9,4,134],[0,1,0],[1,1,0],[25,1,0],[21,2,132],[22,2,132],[254,2,132]];
 const writeLap=()=>{u8(2);u32(ts(end));u32(ts(start));u32(coord(ps[0].lat));u32(coord(ps[0].lon));u32(coord(ps.at(-1).lat));u32(coord(ps.at(-1).lon));u32(u32v(f(elapsed)?elapsed*1000:null));u32(u32v(f(timer)?timer*1000:null));u32(u32v(r.km*100000));u8(9);u8(1);u8(2);u16(u16v(elevation.ascent));u16(u16v(elevation.descent));u16(0)};
 def(2,19,lapFields);
 if(!activity){
  def(5,31,[[4,1,0],[5,64,7]]);u8(5);u8(2);let len=0;for(const c of r.name||'CIS Course'){const bytes=new TextEncoder().encode(c);if(len+bytes.length>=64)break;bytes.forEach(u8);len+=bytes.length}while(len++<64)u8(0);
  writeLap();
 }
 def(3,21,[[253,4,134],[0,1,0],[1,1,0],[4,1,2]]);
 const event=(time,type)=>{u8(3);u32(ts(time));u8(0);u8(type);u8(0)};
 const events=activity&&ranges.length?ranges.flatMap(a=>[{t:a[0],type:0},{t:a[1],type:4}]).sort((a,b)=>a.t-b.t):[{t:start,type:0},{t:end,type:activity?4:9}];
 const recordFields=[[253,4,134],[0,4,133],[1,4,133],[2,2,132],[5,4,134]];
 if(activity)recordFields.push([3,1,2],[4,1,2],[6,2,132],[7,2,132]);
 def(1,20,recordFields);
 let ei=0;
 ps.forEach((p,i)=>{
  const t=activity?p.time:start+courseOffset(p,i);
  while(ei<events.length&&events[ei].t<=t&&!(events[ei].t===t&&events[ei].type!==0)){event(events[ei].t,events[ei].type);ei++}
  u8(1);u32(ts(t));u32(coord(p.lat));u32(coord(p.lon));u16(u16v(f(p.z)?(p.z+500)*5:null));u32(u32v(f(p.km)?p.km*100000:null));
  if(activity){u8(u8v(p.hr));u8(u8v(p.cad));u16(u16v(f(p.speed)?p.speed/3.6*1000:null));u16(u16v(p.power))}
 });
 while(ei<events.length){event(events[ei].t,events[ei].type);ei++}
 if(activity){
  writeLap();
  def(4,18,[[253,4,134],[2,4,134],[5,1,0],[7,4,134],[8,4,134],[9,4,134],[0,1,0],[1,1,0],[25,2,132],[26,2,132],[22,2,132],[23,2,132],[254,2,132]]);
  u8(4);u32(ts(end));u32(ts(start));u8(Number.isInteger(r.sport)&&r.sport>=0&&r.sport<255?r.sport:2);u32(u32v(f(elapsed)?elapsed*1000:null));u32(u32v(f(timer)?timer*1000:null));u32(u32v(r.km*100000));u8(8);u8(1);u16(0);u16(1);u16(u16v(elevation.ascent));u16(u16v(elevation.descent));u16(0);
  def(6,34,[[253,4,134],[0,4,134],[1,2,132],[2,1,0],[3,1,0],[4,1,0]]);
  u8(6);u32(ts(end));u32(u32v(f(timer)?timer*1000:null));u16(1);u8(0);u8(26);u8(1);
 }
 const buf=new Uint8Array(12+b.length+2),dv=new DataView(buf.buffer);buf.set([12,0x10,0,0]);dv.setUint32(4,b.length,true);buf.set([46,70,73,84],8);buf.set(b,12);let crc=0;for(let i=0;i<buf.length-2;i++){crc^=buf[i];for(let k=0;k<8;k++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;}dv.setUint16(buf.length-2,crc,true);return buf;
}
function download(r,type){
 const name=(r.name||'CIS ride').replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(0,100);
 const blob=new Blob([type==='fit'?fit(r):gpx(r)],{type:type==='fit'?'application/octet-stream':'application/gpx+xml'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name+(type==='fit'&&fitKind(r)==='Course'?' - Course':'')+'.'+type;document.body.append(a);a.click();a.remove();if(blob)setTimeout(()=>URL.revokeObjectURL(url),5000)
}
root.CISRideExport={gpx,fit,canFit,fitKind,download};if(typeof module!=='undefined')module.exports=root.CISRideExport;
})(typeof window==='undefined'?globalThis:window);
