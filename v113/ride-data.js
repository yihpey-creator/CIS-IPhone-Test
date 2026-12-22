/* CIS ride data: browser-local standard FIT records, GPX tracks and routes. */
(function(root){
'use strict';
const finite=x=>typeof x==='number'&&Number.isFinite(x), num=x=>x==null||String(x).trim()===''?null:(finite(Number(x))?Number(x):null);
const time=x=>{let t=Date.parse(x||'');return finite(t)?t/1000:null};
const distance=(a,b)=>{let r=Math.PI/180,d=(b.lat-a.lat)*r,l=(b.lon-a.lon)*r,k=Math.sin(d/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(l/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,k)))};
const validCoord=p=>finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function normalize(input,meta={}){
  if(!input.length)throw Error('No track or activity samples found.');
  let km=0,prev=null,ascent=0,firstT=null,lastT=null,segments=1,points=[],lastDistance=null,validGeo=0;
  for(const raw of input){
    let p={lat:raw.lat??null,lon:raw.lon??null,z:raw.z??null,time:raw.time??null,speed:raw.speed??null,hr:raw.hr??null,power:raw.power??null,cad:raw.cad??null,break:!!raw.break};
    if(p.break&&points.length){segments++;lastDistance=null}
    if(validCoord(p))validGeo++;else{p.lat=p.lon=null}
    if(finite(raw.dist)&&raw.dist>=0){if(lastDistance!==null&&raw.dist>=lastDistance&&!p.break)km+=raw.dist-lastDistance;else if(lastDistance===null&&prev&&!p.break&&validCoord(prev)&&validCoord(p))km+=distance(prev,p);lastDistance=raw.dist}
    else if(prev&&!p.break&&validCoord(prev)&&validCoord(p)){km+=distance(prev,p);lastDistance=null}
    if(prev&&!p.break&&finite(p.z)&&finite(prev.z))ascent+=Math.max(0,p.z-prev.z);
    if(meta.activity&&prev&&!p.break&&!finite(p.speed)&&finite(p.time)&&finite(prev.time)&&p.time>prev.time&&p.time-prev.time<=120&&km>=prev.km&&(finite(raw.dist)||validCoord(prev)&&validCoord(p))){let v=(km-prev.km)*3600/(p.time-prev.time);if(v<=162)p.speed=v;}
    if(!meta.activity){p.hr=p.power=p.cad=p.speed=null}
    p.km=km;if(finite(p.time)){if(firstT===null)firstT=p.time;lastT=p.time}
    points.push(p);prev=p;
  }
  const elapsed=finite(meta.elapsed)&&meta.elapsed>0?meta.elapsed:firstT!==null&&lastT>firstT?lastT-firstT:null;
  const timer=finite(meta.timer)&&meta.timer>0?meta.timer:null;
  const geo=points.filter(validCoord), hasElev=geo.length>=2&&geo.every(p=>finite(p.z)), hasRoute=validGeo>=2&&km>=.05;
  return {...meta,points,km,ascent:points.some(p=>finite(p.z))?Math.round(ascent):null,elapsed,timer,hasRoute,hasElev,segments,activity:!!meta.activity,reference:meta.activity?(timer??elapsed):null,referenceBasis:timer?'recorded timer':'recorded elapsed',timed:elapsed,metrics:Object.fromEntries(['z','hr','power','speed','cad'].map(k=>[k,points.some(p=>finite(p[k]))]))}
}
// Compute the same report statistics for new imports, legacy history and GPS recordings.
function effortSummary(ride){
  const points=ride.points||[];
  let ascent=0,descent=0,elevPairs=0,moving=0,motionPairs=0,first=null,last=null;
  for(let i=0;i<points.length;i++){
    const p=points[i],prev=points[i-1];
    if(finite(p.time)){if(first===null)first=p.time;last=p.time}
    if(!prev||p.break)continue;
    if(finite(prev.z)&&finite(p.z)){
      const dz=p.z-prev.z;
      ascent+=Math.max(0,dz);descent+=Math.max(0,-dz);elevPairs++;
    }
    if(!ride.activity||!finite(prev.time)||!finite(p.time))continue;
    const dt=p.time-prev.time;
    if(dt<=0||dt>30)continue;
    // Prefer recorded distance / GPS movement; use speed for non-GPS activities
    // with no recorded distance. Do not bridge pauses or long recording gaps.
    let v=null;
    if(finite(p.km)&&finite(prev.km)&&p.km>=prev.km&&(ride.km>0||validCoord(prev)&&validCoord(p)))v=(p.km-prev.km)*3600/dt;
    else if([prev.speed,p.speed].some(finite)){
      const a=[prev.speed,p.speed].filter(finite);v=a.reduce((sum,x)=>sum+x,0)/a.length;
    }
    if(!finite(v)||v<0||v>162)continue;
    motionPairs++;if(v>=2)moving+=dt;
  }
  const elapsed=ride.activity?(finite(ride.elapsed)&&ride.elapsed>=0?ride.elapsed:first!==null&&last>first?last-first:null):null;
  if(motionPairs&&finite(ride.timer)&&ride.timer>=0)moving=Math.min(moving,ride.timer);
  if(motionPairs&&finite(elapsed))moving=Math.min(moving,elapsed);
  return {ascent:elevPairs?Math.round(ascent):null,descent:elevPairs?Math.round(descent):null,elapsed,moving:motionPairs?moving:null};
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
    if(def.global===18){sessions.push({elapsed:finite(f[7])?f[7]/1000:null,timer:finite(f[8])?f[8]/1000:null,sport:f[5]});}
    if(def.global===20){const z=f[78]??f[2],sp=f[73]??f[6];records.push({lat:finite(f[0])?f[0]*180/2147483648:null,lon:finite(f[1])?f[1]*180/2147483648:null,z:finite(z)?z/5-500:null,time:finite(f[253])?f[253]+631065600:null,dist:finite(f[5])?f[5]/100000:null,hr:f[3]??null,cad:f[4]??null,speed:finite(sp)?sp*3.6/1000:null,power:f[7]??null});if(records.length>150000)throw Error('This ride exceeds 150,000 samples.');}
  }
  if(records.length<2)throw Error('No supported FIT activity/course records found.');
  if(sessions.length>1)throw Error('This prototype supports single-session FIT activities.');if(fileType!==null&&fileType!==4&&fileType!==6)throw Error('Select a FIT Activity or Course file.');
  const activity=fileType===4||(fileType===null&&sessions.length>0);
  return normalize(records,{name:name.replace(/\.fit$/i,''),type:activity?'FIT Activity':'FIT Course',activity,elapsed:activity?sessions[0]?.elapsed:null,timer:activity?sessions[0]?.timer:null,timerIntervals:activity&&root.CISStrategy?root.CISStrategy.timerIntervals(timerEvents):[]});
}
async function load(file){if(file.size>20*1024*1024)throw Error('Choose a file smaller than 20 MB.');if(/\.fit$/i.test(file.name)){const bytes=await file.arrayBuffer();return {...fit(bytes,file.name),originalFit:bytes}}if(/\.gpx$/i.test(file.name))return gpx(await file.text(),file.name);throw Error('Choose a .fit or .gpx file.')}
root.CISRideData={load,fit,gpx,normalize,effortSummary,finite,distance,validCoord};
if(typeof module!=='undefined')module.exports=root.CISRideData;
})(typeof window==='undefined'?globalThis:window);
