/* CIS V117: report presentation driven exclusively by the V116 measurement engine. */
(function(root){
'use strict';
const data=root.CISRideData||(typeof require==='function'?require('./ride-data.js'):null);
const f=data.finite;
const DEFINITIONS=[
 {key:'speed',label:'Speed',unit:'km/h',color:'#c8fa64',digits:1,max:162,zero:true},
 {key:'power',label:'Power',unit:'W',color:'#6abbe8',digits:0,max:3000,zero:true},
 {key:'hr',label:'Heart Rate',unit:'bpm',color:'#f18e9b',digits:0,max:250},
 {key:'cad',label:'Cadence',unit:'rpm',color:'#b5a2ef',digits:0,max:250,zero:true},
 {key:'z',label:'Elevation',unit:'m',color:'#bac5cb',digits:0}
];
const valid=(d,v)=>f(v)&&(d.key==='z'||v>=0&&v<=d.max&&(d.key!=='hr'||v>0));
function value(d,v){return f(v)?v.toFixed(d.digits)+' '+d.unit:'—'}
function duration(s){if(!f(s)||s<0)return '—';s=Math.floor(s);return Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function clock(s){if(!f(s))return '—';return s>=3600?duration(s):Math.floor(s/60)+':'+String(Math.floor(s)%60).padStart(2,'0')}
function readModel(r){
 const points=data.analysisPoints(r),m=data.effortSummary(r);
 const defs=(r.activity?DEFINITIONS:DEFINITIONS.filter(d=>d.key==='z')).map(d=>{
  let min=Infinity,max=-Infinity,count=0;for(const p of points)if(valid(d,p[d.key])){min=Math.min(min,p[d.key]);max=Math.max(max,p[d.key]);count++}
  const stat=d.key==='z'?{average:null,max:f(max)?max:null}:data.metricSummary(r,d.key);
  return {...d,min:f(min)?min:null,peak:stat.max,average:d.key==='speed'?m.avgSpeed:stat.average,count};
 });
 const first=points.find(p=>f(p.time))?.time??null;
 const timeOK=first!==null&&points.some(p=>f(p.time)&&p.time>first);
 const distanceOK=f(r.km)&&r.km>.001;
 const modes=[...(distanceOK?['distance']:[]),...(timeOK?['time']:[])];if(!modes.length)modes.push('sample');
 return {r,points,m,defs,modes,first};
}
function domain(model,mode){
 if(!model.modes.includes(mode))mode=model.modes[0];
 const values=[],indices=[];let previous=-Infinity;
 for(let i=0;i<model.points.length;i++){
  const p=model.points[i],v=mode==='distance'?p.km:mode==='time'?(f(p.time)&&f(model.first)?p.time-model.first:null):i;
  if(f(v)&&v>=0&&v>=previous){values.push(v);indices.push(i);previous=v}else values.push(null);
 }
 const max=Math.max(.0001,previous===-Infinity?0:previous,mode==='distance'&&f(model.r.km)?model.r.km:mode==='time'&&f(model.m.elapsed)?model.m.elapsed:0);
 return {mode,values,indices,max};
}
function nearest(modelDomain,target){
 const {indices,values}=modelDomain;if(!indices.length)return null;
 let lo=0,hi=indices.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(values[indices[mid]]<target)lo=mid+1;else hi=mid}
 if(lo&&Math.abs(values[indices[lo-1]]-target)<=Math.abs(values[indices[lo]]-target))lo--;
 return indices[lo];
}
function nearestProjected(samples,x,y,maxDistance=Infinity){
 let best=null,d2=maxDistance*maxDistance;
 for(const s of samples){const d=(s.x-x)**2+(s.y-y)**2;if(d<=d2){d2=d;best=s.index}}
 return best;
}
function mapWindow({x,y,w,h},factor,cx=x+w/2,cy=y+h/2,fullW=440,fullH=210){
 const nextW=Math.min(fullW,Math.max(fullW/4,w/factor)),nextH=fullH*nextW/fullW;
 return {x:Math.max(0,Math.min(fullW-nextW,cx-(cx-x)*nextW/w)),y:Math.max(0,Math.min(fullH-nextH,cy-(cy-y)*nextH/h)),w:nextW,h:nextH};
}
// Pixel-column reduction retains the first, low, high and last values in order.
// Discontinuities are always separate; no line is drawn over missing data.
function traceRuns(model,dom,d,width){
 let runs=[],run=[],bucket=null;
 const flushBucket=()=>{if(!bucket)return;const b=[bucket.first,bucket.lo,bucket.hi,bucket.last].sort((a,c)=>a.i-c.i);for(const p of b)if(run.at(-1)?.i!==p.i)run.push(p);bucket=null};
 const flush=()=>{flushBucket();if(run.length)runs.push(run);run=[]};
 for(let i=0;i<model.points.length;i++){
  const p=model.points[i],a=model.points[i-1],x=dom.values[i],v=p[d.key];
  if(p.break||(model.r.activity&&a&&f(a.time)&&f(p.time)&&(p.time-a.time>30||p.time<a.time)))flush();
  if(!f(x)||!valid(d,v)){flush();continue}
  const col=Math.round(x/dom.max*Math.max(1,width)),q={i,x,v};
  if(!bucket||bucket.col!==col){flushBucket();bucket={col,first:q,last:q,lo:q,hi:q}}
  else{bucket.last=q;if(v<bucket.lo.v)bucket.lo=q;if(v>bucket.hi.v)bucket.hi=q}
 }flush();return runs;
}
function tickScale(d){
 const lo=d.zero?0:d.min,hi=d.peak;
 if(!f(lo)||!f(hi))return {min:0,max:1,ticks:[0,1]};
 const span=Math.max(d.digits?1:2,hi-lo),base=10**Math.floor(Math.log10(span/3)),step=[1,2,5,10].map(x=>x*base).find(x=>x>=span/3)||10*base;
 const min=Math.floor(lo/step)*step,max=Math.max(min+step,Math.ceil(hi/step)*step);
 const ticks=[];for(let x=min,i=0;x<=max+step*.01&&i<7;x+=step,i++)ticks.push(x);
 return {min,max,ticks};
}
function zoomDomain(win,max,factor,anchor,offset=.5){
 const width=Math.max(max/16,Math.min(max,(win.end-win.start)/factor));
 const start=Math.max(0,Math.min(max-width,anchor-width*Math.max(0,Math.min(1,offset))));
 return {start,end:start+width};
}
function overview(model){
 const {r,m}=model;
 const n=(v,d=0)=>f(v)?v.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
 const item=(label,v,unit='')=>({label,value:v,unit});
 const cards=[item('Distance',n(r.km,2),'km'),item('Ascent',n(m.ascent),'m')];
 if(r.activity)cards.push(item('Moving Time',duration(m.moving)),item('Avg Speed',n(m.avgSpeed,1),'km/h'),item('Elapsed Time',duration(m.elapsed)),item('Descent',n(m.descent),'m'));
 else {cards.push(item('Descent',n(m.descent),'m'));if(f(r.estimatedRideTime)&&r.estimatedRideTime>0)cards.push(item('Est. Ride Time',duration(r.estimatedRideTime)))}
 return cards;
}
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
function render(r,container,{map,onClose}={}){
 const model=readModel(r);let dom=domain(model,model.modes[0]),view={start:0,end:dom.max},selected=null,frame=0,destroyed=false;
 const top=make('section','cis117-overview');top.append(map?.el||make('p','cis117-muted','No GPS route recorded'));
 const grids=make('div','cis117-summary');const cards=overview(model);grids.dataset.columns=cards.length===3?'3':'2';
 for(const c of cards){const card=make('div','cis117-stat');card.append(make('small','',c.label));const val=make('div','cis117-stat-value');val.append(make('b','',c.value));if(c.unit&&c.value!=='—')val.append(make('span','',c.unit));card.append(val);grids.append(card)}top.append(grids);
 if(r.activity&&f(model.m.elapsed)&&f(model.m.moving))top.append(make('p','cis117-other','Other time (est.) · '+duration(Math.max(0,model.m.elapsed-model.m.moving))));
 container.append(top);
 root.CISProEffortView?.render(r,container,{onSelect:select,profileTarget:()=>profile.scrollIntoView({block:'start',behavior:'auto'})});
 const profile=make('section','cis117-profile'),header=make('div','cis117-profile-head'),h=make('h3','','Effort Profile');header.append(h);
 const modes=make('div','cis117-axis');modes.setAttribute('role','group');modes.setAttribute('aria-label','Chart horizontal axis');
 const modeButtons=[];
 for(const mode of model.modes){const b=make('button','',mode==='distance'?'Distance':mode==='time'?'Elapsed':'Samples');b.type='button';b.setAttribute('aria-pressed',String(mode===dom.mode));b.onclick=()=>{dom=domain(model,mode);view={start:0,end:dom.max};if(selected!==null&&!f(dom.values[selected]))selected=null;modeButtons.forEach(([k,el])=>el.setAttribute('aria-pressed',String(k===mode)));for(const c of charts)c.cache=null;queue()};modeButtons.push([mode,b]);modes.append(b)}
 const reset=make('button','cis117-reset','Fit');reset.type='button';reset.hidden=true;reset.setAttribute('aria-label','Fit complete effort profile');reset.onclick=()=>{view={start:0,end:dom.max};queue()};
 if(model.modes.length>1)header.append(modes);header.append(reset);profile.append(header);
 const elev=model.defs.find(d=>d.key==='z'&&d.count);
 if(elev&&model.defs.some(d=>d.key!=='z'&&d.count))profile.append(make('p','cis117-backdrop-note','Grey profile: elevation context'));

 const readout=make('div','cis117-position','Tap a graph or route to inspect a position.');readout.setAttribute('aria-live','polite');profile.append(readout);
 const charts=[],missing=[];
 for(const d of model.defs){
  if(!d.count){missing.push(d.label);continue}
  const card=make('section','cis117-chart');card.style.setProperty('--metric',d.color);
  const head=make('div','cis117-chart-head'),name=make('h4','',d.label),current=make('b','cis117-current','');head.append(name,current);card.append(head);
  const meta=make('div','cis117-chart-meta');
  if(d.key==='z'){meta.append(make('span','','Min '+value(d,d.min)),make('span','','Max '+value(d,d.peak)))}else{meta.append(make('span','','Avg '+value(d,d.average)),make('span','','Max '+value(d,d.peak)))}card.append(meta);
  const canvas=make('canvas','cis117-chart-canvas');canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',d.label+' graph. Tap or use arrow keys to inspect samples. Home and End move to the start or finish.');card.append(canvas);profile.append(card);
  const c={d,canvas,current,scale:tickScale(d),cache:null};charts.push(c);
  const fraction=x=>{const b=canvas.getBoundingClientRect();return Math.max(0,Math.min(1,(x-b.left-39)/Math.max(1,b.width-48)))};
  const seek=e=>select(nearest(dom,view.start+fraction(e.clientX)*(view.end-view.start)));
  const pointers=new Map();let pinched=false,gap=null,lastMid=null;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;if(!pointers.size)pinched=false;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,horizontal:false});try{canvas.setPointerCapture(e.pointerId)}catch(_){}
   if(pointers.size===2){const [a,b]=pointers.values();pinched=true;gap=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));lastMid=(a.x+b.x)/2}
  });
  canvas.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;
   if(pointers.size>=2){const [a,b]=pointers.values(),g=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),mid=(a.x+b.x)/2,anchor=view.start+fraction(lastMid??mid)*(view.end-view.start);if(gap)view=zoomDomain(view,dom.max,g/gap,anchor,fraction(mid));gap=g;lastMid=mid;queue();return}
   const dx=p.x-p.ox,dy=p.y-p.oy;if(Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy)*1.3)p.horizontal=true;if(!pinched&&p.horizontal)seek(e)
  });
  function end(e,valid){const p=pointers.get(e.pointerId);if(!p)return;if(valid&&!pinched&&(p.horizontal||Math.hypot(e.clientX-p.ox,e.clientY-p.oy)<9))seek(e);pointers.delete(e.pointerId);if(pointers.size<2){gap=null;lastMid=null}}
  canvas.addEventListener('pointerup',e=>end(e,true));canvas.addEventListener('pointercancel',e=>end(e,false));canvas.addEventListener('lostpointercapture',e=>end(e,false));
  canvas.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();const f0=fraction(e.clientX);view=zoomDomain(view,dom.max,Math.exp(-e.deltaY*.004),view.start+f0*(view.end-view.start),f0);queue()}},{passive:false});
  canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const indices=dom.indices;if(!indices.length)return;const i=selected==null?0:Math.max(0,indices.indexOf(selected));const move=Math.max(1,Math.round(indices.length/100));select(indices[e.key==='Home'?0:e.key==='End'?indices.length-1:Math.max(0,Math.min(indices.length-1,i+(e.key==='ArrowLeft'?-move:move)))])});
 }
 if(missing.length)profile.append(make('p','cis117-muted','Not recorded: '+missing.join(', ')+'.'));
 container.append(profile);
 function chooseText(p,i){return [f(p.km)&&model.modes.includes('distance')?p.km.toFixed(2)+' km':null,f(p.time)&&f(model.first)?duration(p.time-model.first):null].filter(Boolean).join(' · ')||'Sample '+(i+1)}
 function select(i){if(i===null||!model.points[i])return;
  if(!f(dom.values[i])&&model.modes.includes('distance')&&dom.mode!=='distance'){dom=domain(model,'distance');view={start:0,end:dom.max};modeButtons.forEach(([k,el])=>el.setAttribute('aria-pressed',String(k===dom.mode)))}
  selected=i;const x=dom.values[i],span=view.end-view.start;if(f(x)&&(x<view.start||x>view.end)){const start=Math.max(0,Math.min(dom.max-span,x-span/2));view={start,end:start+span}}queue()
 }
 function draw(c){
  const {canvas,d,scale}=c,box=canvas.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
  if(w<70||h<60)return;
  const ratio=Math.min(2,window.devicePixelRatio||1),width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
  const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  const L=39,R=w-9,T=9,B=h-24,pw=R-L;
  const span=view.end-view.start,px=x=>L+pw*(x-view.start)/span,py=v=>B-(v-scale.min)/(scale.max-scale.min)*(B-T);
  ctx.font='10px system-ui';ctx.textBaseline='middle';ctx.textAlign='right';
  for(const tick of scale.ticks){const y=py(tick);if(y<T-1||y>B+1)continue;ctx.strokeStyle='#273432';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();ctx.fillStyle='#aeb9b7';ctx.fillText(Number(tick.toFixed(2)).toString(),L-5,y)}
  const resolution=Math.ceil(pw*dom.max/span);
  if(!c.cache||c.cache.width!==resolution||c.cache.dom!==dom)c.cache={width:resolution,dom,runs:traceRuns(model,dom,d,resolution),background:elev&&d.key!=='z'?traceRuns(model,dom,elev,resolution):[]};
  ctx.save();ctx.beginPath();ctx.rect(L,T,R-L,B-T);ctx.clip();
  if(c.cache.background.length){const min=elev.min,range=Math.max(1,elev.peak-min),ey=v=>B-(v-min)/range*(B-T);ctx.fillStyle='#727e7a32';for(const run of c.cache.background){if(run.length<2)continue;ctx.beginPath();ctx.moveTo(px(run[0].x),B);for(const p of run)ctx.lineTo(px(p.x),ey(p.v));ctx.lineTo(px(run.at(-1).x),B);ctx.closePath();ctx.fill()}}
  for(const run of c.cache.runs){
   if(run.length===1){ctx.fillStyle=d.color;ctx.beginPath();ctx.arc(px(run[0].x),py(run[0].v),2,0,Math.PI*2);ctx.fill();continue}
   ctx.beginPath();ctx.moveTo(px(run[0].x),B);for(const p of run)ctx.lineTo(px(p.x),py(p.v));ctx.lineTo(px(run.at(-1).x),B);ctx.closePath();ctx.fillStyle=d.key==='z'?'#68737080':d.color+'1e';ctx.fill();
   ctx.beginPath();for(let i=0;i<run.length;i++){const p=run[i];i?ctx.lineTo(px(p.x),py(p.v)):ctx.moveTo(px(p.x),py(p.v))}ctx.strokeStyle=d.color;ctx.lineWidth=1.55;ctx.stroke();
  }
  ctx.restore();ctx.textBaseline='top';ctx.font='10px system-ui';ctx.fillStyle='#aeb9b7';
  const label=x=>dom.mode==='time'?clock(x):dom.mode==='distance'?Number(x.toFixed(x<5?1:0))+' km':String(Math.round(x)+1);
  for(let j=0;j<=3;j++){const x=view.start+span*j/3;ctx.textAlign=j===0?'left':j===3?'right':'center';ctx.fillText(label(x),px(x),B+7)}
  if(selected!==null&&f(dom.values[selected])&&dom.values[selected]>=view.start&&dom.values[selected]<=view.end){const x=px(dom.values[selected]),v=model.points[selected][d.key];ctx.strokeStyle='#f4f8f5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,B);ctx.stroke();if(valid(d,v)){ctx.fillStyle=d.color;ctx.strokeStyle='#0e1513';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,py(v),4,0,Math.PI*2);ctx.fill();ctx.stroke()}}
  c.current.textContent=selected!==null?value(d,valid(d,model.points[selected][d.key])?model.points[selected][d.key]:null):'';
 }
 function update(){
  frame=0;if(destroyed||!container.isConnected)return;reset.hidden=view.end-view.start>=dom.max*.999;
  if(selected!==null){const p=model.points[selected];const t=chooseText(p,selected);if(readout.textContent!==t)readout.textContent=t;map?.select(p,selected)}
  else{readout.textContent='Tap a graph or route to inspect a position.';map?.clear?.()}
  for(const c of charts)draw(c)
 }
 function queue(){if(!destroyed&&!frame)frame=requestAnimationFrame(update)}
 const ro=new ResizeObserver(queue);for(const c of charts)ro.observe(c.canvas);
 map?.onSelect?.(select);queue();
 return {destroy(){destroyed=true;if(frame)cancelAnimationFrame(frame);ro.disconnect();map?.destroy?.();onClose?.()},select,model};
}
const api={readModel,domain,nearest,traceRuns,tickScale,nearestProjected,mapWindow,zoomDomain,overview,duration,render,DEFINITIONS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISEffortReport=api;
})(typeof window==='undefined'?globalThis:window);
