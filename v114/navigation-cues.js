/* Navigation presentation is independent of tactical pacing.
 * Only routing-provider cues are presented as turns. Imported GPS traces remain
 * exact track-following routes unless they contain verified maneuver metadata. */
(function(root){
'use strict';
const finite=Number.isFinite;
const commands={1:['straight','Continue Straight'],2:['left','Turn Left'],3:['left','Slight Left'],4:['left','Sharp Left'],5:['right','Turn Right'],6:['right','Slight Right'],7:['right','Sharp Right'],8:['left','Keep Left'],9:['right','Keep Right'],10:['uturn','U-Turn'],11:['uturn','U-Turn'],13:['roundabout','Roundabout'],14:['roundabout','Roundabout'],15:['uturn','U-Turn'],17:['left','Exit Left'],18:['right','Exit Right']};
function providerCues(hints,points){
 if(!Array.isArray(hints))return [];
 const result=[];
 for(const hint of hints){
  if(!Array.isArray(hint))continue;
  const [idx,code,exit]=hint,cmd=commands[code],p=points[idx];
  if(!Number.isInteger(idx)||idx<0||idx>=points.length||!cmd||!finite(p?.km))continue;
  const [kind,label]=cmd;
  const direction=kind==='roundabout'&&Number.isInteger(exit)&&exit>0&&exit<=20?'Roundabout · Exit '+exit:label;
  result.push({km:p.km,kind,direction,source:'BRouter'});
 }
 return result.sort((a,b)=>a.km-b.km).filter((a,i,arr)=>i===0||a.km!==arr[i-1].km)
}
const cardinals=['N','NE','E','SE','S','SW','W','NW'];
function headingLabel(heading){return cardinals[Math.round(((heading*180/Math.PI)%360+360)%360/45)%8]}
function distanceLabel(km){return km>=1?km.toFixed(1)+' km':Math.max(0,Math.round(km*1000))+' m'}
function guidance({route,active=false,paused=false,matched=false,offRoute=false,km=null,heading=null,validGPS=false,gpsStatus='',finished=false}={}){
 const warning=!!active&&!validGPS,quality=warning?(gpsStatus&&gpsStatus!=='GPS connected'?gpsStatus:'Waiting for GPS'):'';
 if(!route){
  const known=validGPS&&finite(heading);
  return {kind:known?'heading':'compass',angle:known?heading*180/Math.PI:0,title:known?'Heading '+headingLabel(heading):'Free Ride',detail:quality||(!active?(paused?'Ride Paused':'GPS Ready'):(known?'Free Ride':'Heading unavailable')),warning};
 }
 if(finished)return {kind:'arrive',title:'Route Complete',detail:'Ride Complete',warning:false};
 if(offRoute)return {kind:'return',title:'Return to Route',detail:'Follow the plotted track',warning:false};
 if(!active)return {kind:'straight',title:paused?'Ride Paused':'Route Ready',detail:'Follow the plotted track',warning:false};
 if(!validGPS||!matched)return {kind:'compass',title:'Follow Route',detail:quality||'Matching GPS to route',warning:true};
 const left=Math.max(0,route.km-km);
 const cue=(route.navigationCues||[]).find(c=>c.source==='BRouter'&&c.km>=km-.012);
 if(cue&&cue.km<=route.km)return {kind:cue.kind,title:distanceLabel(Math.max(0,cue.km-km)),detail:cue.direction,warning:false};
 return {kind:left<.1?'arrive':'straight',title:left<.1?distanceLabel(left):'Follow Track',detail:left<.1?'Finish Ahead':'Follow the plotted track',warning:false};
}
const paths={straight:'M27 45V9 M15 21 27 9l12 12',left:'M29 45V24q0-11-11-11H7 M18 3 7 13l11 10',right:'M25 45V24q0-11 11-11h11 M36 3l11 10-11 10',arrive:'M16 46V8h27l-7 9 7 9H16',roundabout:'M27 44v-7a14 14 0 1 1 12-8 M39 29l8-8 M39 29l-9-6',uturn:'M39 45V19a12 12 0 0 0-24 0v9 M5 18l10 10 10-10',return:'M16 10 5 21l11 11 M5 21h26a11 11 0 0 1 11 11v12',compass:'M27 9 39 39 27 32 15 39Z',heading:'M27 9 39 39 27 32 15 39Z'};
function icon(g){return '<svg viewBox="0 0 54 54" aria-hidden="true"><path '+(g.kind==='heading'?'transform="rotate('+Math.round(g.angle||0)+' 27 27)" ':'')+'d="'+(paths[g.kind]||paths.compass)+'"/></svg>'}
function paint(g,doc=document){
 const section=doc.getElementById('v65-maneuver'),arrow=doc.getElementById('v65-turn-icon'),title=doc.getElementById('v65-turn-distance'),detail=doc.getElementById('v65-turn-text');
 const svg=icon(g);if(arrow.innerHTML!==svg)arrow.innerHTML=svg;
 if(title.textContent!==g.title)title.textContent=g.title;if(detail.textContent!==g.detail)detail.textContent=g.detail;
 detail.hidden=false;section.dataset.gpsWarning=String(g.warning);section.dataset.maneuver=g.kind;
}
const api={providerCues,guidance,icon,paint};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISNavi=api;
})(typeof window==='undefined'?globalThis:window);
