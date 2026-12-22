/* New route only: occasional, explicitly requested public-place lookups and bicycle routing.
   No history records, telemetry or automatic location requests are sent to either service. */
(function(root){
'use strict';
const GEOCODER='https://photon.komoot.io/api/';
const ROUTER='https://brouter.de/brouter';
const cache=new Map();
let lastLookup=0;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function coordinate(q){
 const parts=q.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
 if(!parts)return null;
 const p={lat:Number(parts[1]),lon:Number(parts[2]),name:q.trim(),detail:'Coordinates'};
 if(!valid(p))throw Error('Enter valid latitude, longitude.');
 return p;
}
function places(json){
 if(!Array.isArray(json?.features))throw Error('The place service returned an unexpected response.');
 return json.features.filter(x=>x?.geometry?.type==='Point').map(x=>{
  const [lon,lat]=x.geometry.coordinates||[],p=x.properties||{};
  const name=p.name||[p.street,p.housenumber].filter(Boolean).join(' ')||p.city||p.locality||p.state;
  const detail=[...new Set([p.district,p.city,p.county,p.state,p.country].filter(v=>v&&v!==name))].join(' · ');
  return {name,detail,lat,lon};
 }).filter(x=>x.name&&valid(x)).slice(0,6);
}
async function jsonRequest(url,ms,signal){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal?.aborted)throw Error('Request cancelled.');
 signal?.addEventListener('abort',abort,{once:true});
 const timeout=setTimeout(abort,ms);
 try{
  const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Service unavailable ('+r.status+'). Try again later.');
  return await r.json();
 }catch(e){if(ctrl.signal.aborted)throw Error(signal?.aborted?'Request cancelled.':'Service timed out. Try again.');if(e instanceof TypeError)throw Error('Online service could not be reached. Check your connection and try again.');throw e}
 finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
async function search(query,signal){
 const q=query.trim();if(!q)throw Error('Enter a place name or coordinates.');
 const point=coordinate(q);if(point)return [point];
 if(q.length<2)throw Error('Enter at least two characters.');
 if(q.length>160)throw Error('Use a shorter place name.');
 const key=q.toLocaleLowerCase();if(cache.has(key))return cache.get(key);
 if(Date.now()-lastLookup<1100)throw Error('Please wait a moment before searching again.');
 lastLookup=Date.now();
 const url=new URL(GEOCODER);url.searchParams.set('q',q);url.searchParams.set('limit','6');
 const results=places(await jsonRequest(url,12000,signal));
 if(cache.size>=32)cache.delete(cache.keys().next().value);cache.set(key,results);return results;
}
function decodeRoute(json,start,end,normalize,via=[]){
 if(!Array.isArray(json?.features))throw Error('No usable bicycle route was returned.');
 const feature=json.features.find(x=>x?.geometry?.type==='LineString'),geometry=feature?.geometry;
 if(!geometry||!Array.isArray(geometry.coordinates)||geometry.coordinates.length<2||geometry.coordinates.length>150000)throw Error('No usable bicycle route was returned.');
 const points=geometry.coordinates.map(c=>({lon:c[0],lat:c[1],z:Number.isFinite(c[2])&&c[2]>=-500&&c[2]<=9000?c[2]:null}));
 if(!points.every(valid))throw Error('The route contains invalid positions.');
 const route=normalize(points,{name:end.name,type:'New bicycle route',activity:false,newRoute:true,provider:'BRouter / OpenStreetMap',waypoints:[start,...via,end].map(p=>({name:p.name,lat:p.lat,lon:p.lon}))});
 if(!route.hasRoute)throw Error('The start and destination are too close for a usable route.');
 route.navigationCues=root.CISNavi?.providerCues(feature.properties?.voicehints,route.points)||[];
 return route;
}
async function route(start,end,normalize,signal,alternative=0,via=[]){
 const waypoints=[start,...via,end];if(via.length>5||!waypoints.every(valid))throw Error('Select valid locations for Start, End and every Stop.');
 // BRouter's intermediate waypoint marker "m" requests a required via point rather than a correctable shaping point.
 const url=new URL(ROUTER);url.searchParams.set('lonlats',waypoints.map((p,i)=>p.lon+','+p.lat+(i>0&&i<waypoints.length-1?',m':'')).join('|'));url.searchParams.set('profile','trekking');url.searchParams.set('alternativeidx',String(alternative));url.searchParams.set('format','geojson');url.searchParams.set('timode','1');
 return decodeRoute(await jsonRequest(url,30000,signal),start,end,normalize,via);
}
function distinct(a,b){
 const sample=r=>r.points.filter((_,i)=>i%Math.max(1,Math.floor(r.points.length/60))===0);
 const x=sample(a),y=sample(b),near=x.filter(p=>y.some(q=>Math.hypot((p.lat-q.lat)*111,(p.lon-q.lon)*111*Math.cos(p.lat*Math.PI/180))<.15)).length;
 return Math.abs(a.km-b.km)>.2||near/x.length<.83;
}
async function alternatives(start,end,normalize,signal,progress,via=[]){
 const first=await route(start,end,normalize,signal,0,via),out=[first];
 // BRouter alternatives, not invented paths. Keep identical routes only once.
 for(const i of [1,2]){if(signal?.aborted)break;progress?.(i);try{let r=await route(start,end,normalize,signal,i,via);if(out.every(x=>distinct(x,r)))out.push(r)}catch(e){if(signal?.aborted)throw e}}
 return out;
}
root.CISRouteSearch={search,route,alternatives,coordinate,places,decodeRoute,distinct};
})(typeof window==='undefined'?globalThis:window);
