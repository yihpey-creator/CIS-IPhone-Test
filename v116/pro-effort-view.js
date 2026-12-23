/* V119 professional report: compact summary and drill-down tabs. */
(function(root){
'use strict';
const api=root.CISProEffort,f=root.CISRideData.finite;
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const n=(v,d=0)=>f(v)?v.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
const val=(v,u='',d=0)=>f(v)?n(v,d)+(u?' '+u:''):'—';
const fmt=s=>f(s)&&s>=0?(s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(Math.floor(s)%60).padStart(2,'0'):'—';
const dur=s=>s<60?s+'s':s<3600?s/60+'m':'1h';
const colors=['#7797ac','#83b8c9','#c8fa64','#e1c65f','#f0a05c','#ee827d','#bc90ee'];
function cards(items){const box=make('div','cis119-grid');for(const [label,value,sub] of items){const c=make('div','cis119-card');c.append(make('small','',label),make('b','',value));if(sub)c.append(make('span','',sub));box.append(c)}return box}
function note(box,t){box.append(make('p','cis119-note',t))}
function refKey(r){let h=2166136261;const s=JSON.stringify([r.name,r.points?.find(x=>f(x.time))?.time,r.km,r.elapsed]);for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return 'cis.v119.analysis.'+(h>>>0).toString(36)}
function load(r){try{return api.params(JSON.parse(localStorage.getItem(refKey(r))||'{}'))}catch(_){return api.params({})}}
function sectionTitle(box,t,sub){box.append(make('h4','cis119-subtitle',t));if(sub)note(box,sub)}
function rowButton(label,meta,value,onTap){const b=make('button','cis119-row');b.type='button';const a=make('span','cis119-row-main');a.append(make('b','',label));if(meta)a.append(make('small','',meta));b.append(a,make('b','cis119-row-value',value));if(onTap)b.onclick=onTap;else b.disabled=true;return b}
function zoneBars(box,dist,reference,unit){
 if(!dist)return;
 for(let i=0;i<dist.zones.length;i++){
  const z=dist.zones[i],low=i?dist.zones[i-1].upper*reference:0,high=z.upper*reference;
  const r=make('div','cis119-zone'),head=make('div','cis119-zone-head');
  head.append(make('b','',z.id+' · '+z.name),make('small','',f(high)?(i?'>'+Number(low.toFixed(1))+'–':'≤')+Number(high.toFixed(1))+' '+unit:'>'+Number(low.toFixed(1))+' '+unit),make('b','',fmt(z.seconds)));
  const track=make('div','cis119-zone-track'),fill=make('i');fill.style.width=z.pct+'%';fill.style.background=colors[i];track.append(fill);r.append(head,track,make('small','cis119-zone-pct',n(z.pct,1)+'%'));box.append(r)
 }
 note(box,'Distribution of '+fmt(dist.observed)+' valid recorded time. Missing time is excluded; zones are based on the entered reference.');
}
function render(r,container,{onSelect,profileTarget}={}){
 const terrain=root.CISInsight?.terrain(r),prepared=api.intervals(r),cycling=r.activity&&(r.sport==null||r.sport===0||r.sport===2);
 let p=load(r),model=api.analyse(r,p,terrain,prepared),tab=cycling&&model.power.seconds?'power':r.activity?'pacing':'climbs';
 const section=make('section','cis119-pro'),title=make('h3','','Performance Analysis');section.append(title);
 if(cycling){
  if(r.sport!==2)note(section,'Sport unspecified; cycling metrics apply to cycling activities only.');
  const settings=make('details','cis119-reference'),summary=make('summary','','Ride references · FTP / weight / HR');settings.append(summary);
  const form=make('form','cis119-reference-fields'),inputs={};
  for(const [key,label,unit,min,max] of [['ftp','FTP at ride date','W',30,700],['weight','Rider weight','kg',25,180],['maxHR','Maximum HR','bpm',80,240]]){
   const l=make('label','');l.append(make('span','',label+' ('+unit+')'));const input=make('input');input.type='number';input.inputMode='decimal';input.min=min;input.max=max;input.step=key==='weight'?'.1':'1';input.placeholder='Not set';input.value=p[key]??'';inputs[key]=input;l.append(input);form.append(l)
  }
  const save=make('button','cis119-apply','Apply');save.type='submit';form.append(save);
  const feedback=make('small','cis119-note');form.append(feedback);settings.append(form);note(settings,'Use your actual values when this ride was completed. Rider weight excludes bike and kit; FTP is not critical power. Saved locally for this activity.');
  form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;p=api.params(Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value===''?null:Number(v.value)])));try{localStorage.setItem(refKey(r),JSON.stringify(p));feedback.textContent='References saved for this ride.'}catch(_){feedback.textContent='Applied for this session only.'}model=api.analyse(r,p,terrain,prepared);refresh()};
  section.append(settings)
 }else if(!r.activity)note(section,'Route plan only. Recorded power, heart rate, pacing and training load require an activity.');
 else note(section,'Non-cycling activity. Cycling-specific power and training-load metrics are not applied.');
 const top=make('div','cis119-top'),nav=make('div','cis119-tabs'),panel=make('div','cis119-panel');
 const tabs=cycling?[['power','Power'],['zones','Zones'],['pacing','Pacing'],['climbs','Climbs'],['endurance','Endurance']]:r.activity?[['pacing','Pacing'],['climbs','Climbs']]:[['climbs','Climbs']];
 nav.setAttribute('role','group');nav.setAttribute('aria-label','Performance analysis category');
 const buttons=tabs.map(([id,label])=>{const b=make('button','',label);b.type='button';b.onclick=()=>{tab=id;refreshPanel()};nav.append(b);return [id,b]});
 section.append(top,nav,panel);
 const method=make('details','cis119-method');method.append(make('summary','','Calculation & data quality'));
 note(method,'CIS estimates normalized power using a 30-second rolling mean, fourth-power average and fourth root. Intensity = normalized power / FTP; load = observed power hours × intensity² × 100. Estimates require ≥10 minutes, ≥90% power coverage and ≥85% valid rolling-window coverage. VI = normalized / average power. They are not vendor-certified NP®, IF® or TSS® values.');
 note(method,'Power and cadence zeros are valid. A sample is held only until a valid next sample, up to 10 seconds; breaks, pauses and larger gaps terminate all continuous efforts. Peak power is the highest average over a full uninterrupted window on a 1-second grid. Short peaks are withheld if source intervals exceed one-third of the window (1.5 s minimum tolerance). Work is observed mechanical energy only (W × s / 1000), not calories.');
 note(method,'Power zones use seven FTP bands (55/75/90/105/120/150% boundaries). HR uses five max-HR bands (60/70/80/90% boundaries). Lower bounds are exclusive; upper bounds inclusive. Percentages refer to observed time. Coasting is the fraction of time with valid moving speed and cadence where cadence is zero. Climb VAM uses net gain divided by elapsed time, including stops; section sensor averages require ≥80% elapsed coverage. Climb boundaries use CIS terrain detection.');
 note(method,'Aerobic drift compares the first and second active-observed halves using paired normalized power / HR under steady conditions; heat, terrain, hydration and deliberate pacing can affect the result. It is not a fitness or recovery diagnosis.');
 const sources=make('p','cis119-note');for(const [label,url] of [['Power metrics','https://www.trainingpeaks.com/learn/articles/normalized-power-intensity-factor-training-stress/'],['Power zones','https://www.trainingpeaks.com/blog/power-training-levels/'],['Aerobic efficiency','https://help.trainingpeaks.com/hc/en-us/articles/204071724-Aerobic-Decoupling-Pw-Hr-and-Pa-HR-and-Efficiency-Factor-EF']]){const a=make('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';sources.append(a,document.createTextNode('  '))}method.append(sources);section.append(method);
 container.append(section);
 function select(index){if(index==null||index<0||index>=r.points.length)return;onSelect?.(index);profileTarget?.()}
 function refresh(){
  top.replaceChildren();
  if(cycling&&model.power.seconds){
   top.append(cards([['Normalized Power (est.)',val(model.np,'W')],['Intensity (est.)',val(model.intensity,'',2)],['Training Load (est.)',val(model.load,'',0)],['Mechanical Work',val(model.work,'kJ')],['Variability Index',val(model.vi,'',2)],['Avg. Power / Weight',val(p.weight&&f(model.power.avg)?model.power.avg/p.weight:null,'W/kg',2)]]));
   note(top,'Power coverage '+n(model.coverage.power*100,1)+'%'+(!p.ftp?' · Set FTP for intensity and load.':'')+(!p.weight?' · Set rider weight for W/kg.':'')+(!f(model.np)?' · Normalized power withheld: insufficient continuous data.':''));
  }else if(cycling)note(top,'Power not recorded or insufficient continuous samples. Power-based load and peak efforts are unavailable.');
  refreshPanel()
 }
 function refreshPanel(){
  buttons.forEach(([id,b])=>b.setAttribute('aria-pressed',String(tab===id)));panel.replaceChildren();
  if(tab==='power'){
   sectionTitle(panel,'Power Duration','Best sustained power in this ride, not an all-time PR.');
   const peaks=model.peaks.filter(x=>f(x.watts));
   if(!peaks.length){note(panel,'No valid continuous power windows.');return}
   const chart=make('div','cis119-curve');chart.setAttribute('aria-label','Power duration chart, scaled to the highest recorded average power');
   const max=Math.max(1,...peaks.map(x=>x.watts));
   for(const peak of peaks){const b=make('button','cis119-peak');b.type='button';b.setAttribute('aria-label',dur(peak.seconds)+' best '+Math.round(peak.watts)+' watts; inspect effort');const bar=make('span','cis119-peak-bar');bar.style.height=(Math.max(1,peak.watts/max*100))+'%';const text=make('b','',n(peak.watts));bar.append(text);b.append(bar,make('small','',dur(peak.seconds)));b.onclick=()=>select(api.nearestTime(r.points,peak.start));chart.append(b)}
   panel.append(chart);
   const key=model.peaks.filter(x=>[5,60,300,1200].includes(x.seconds));panel.append(cards(key.map(x=>[dur(x.seconds)+' Best',val(x.watts,'W'),p.weight&&f(x.watts)?val(x.watts/p.weight,'W/kg',2):undefined])));
   if(f(model.above))panel.append(cards([['Time above FTP',fmt(model.above)],['Zero-power time',fmt(model.power.zero)]]));
   else panel.append(cards([['Average Power',val(model.power.avg,'W')],['Zero-power Time',fmt(model.power.zero)]]))
  }else if(tab==='zones'){
   sectionTitle(panel,'Power Zones',p.ftp?'FTP '+p.ftp+' W':'Set FTP in Ride references.');
   if(model.powerZones)zoneBars(panel,model.powerZones,p.ftp,'W');else if(p.ftp)note(panel,'Power data unavailable.');
   sectionTitle(panel,'Heart Rate Zones',p.maxHR?'Maximum HR '+p.maxHR+' bpm':'Set maximum HR in Ride references.');
   if(model.hrZones)zoneBars(panel,model.hrZones,p.maxHR,'bpm');else if(p.maxHR)note(panel,'Heart-rate data unavailable.');
  }else if(tab==='pacing'){
   sectionTitle(panel,'Pacing Splits',model.splitKm+' km · elapsed basis (includes stops). Tap a row to inspect its start.');
   if(cycling)panel.append(cards([['Pedalling Cadence',val(model.activeCad,'rpm')],['Coasting (observed)',val(model.coast,'%',1)]]));
   if(!model.splits.length){note(panel,'No timed distance available for splits.');return}
   const list=make('div','cis119-list');
   for(const x of model.splits){const meta=[cycling&&f(x.avgPower)?val(x.avgPower,'W'):null,f(x.avgHR)?val(x.avgHR,'bpm'):null,f(x.avgSpeed)?val(x.avgSpeed,'km/h',1):null].filter(Boolean).join(' · ');
    list.append(rowButton(n(x.start,1)+'–'+n(x.end,1)+' km',meta,fmt(x.elapsed),()=>select(x.index)))}
   panel.append(list)
  }else if(tab==='climbs'){
   sectionTitle(panel,'Climb Performance',r.activity?'Elapsed climb time and net gain per hour. Tap to locate the climb.':'Detected climbs and gradient from the route profile.');
   if(!model.climbs.length){note(panel,'No qualifying climbs detected in the available elevation profile.');return}
   for(const c of model.climbs){const box=make('section','cis119-climb');const heading=rowButton('Climb '+c.id+' · '+c.category,n(c.start,2)+'–'+n(c.end,2)+' km',val(c.gain,'m'),()=>select(c.index??r.points.findIndex(x=>x.km>=c.start)));box.append(heading);
    const details=[['Distance',val(c.km,'km',2)],['Avg. Grade',val(c.grade,'%',1)]];
    if(r.activity)details.push(['Elapsed',fmt(c.elapsed)],['VAM',val(c.vam,'m/h')]);
    if(cycling&&f(c.avgPower))details.push(['Avg. Power',val(c.avgPower,'W')],['Power / Weight',val(p.weight?c.avgPower/p.weight:null,'W/kg',2)]);
    if(r.activity&&f(c.avgHR))details.push(['Avg. HR',val(c.avgHR,'bpm')],['Avg. Speed',val(c.avgSpeed,'km/h',1)]);
    box.append(cards(details));panel.append(box)}
  }else{
   sectionTitle(panel,'Aerobic Efficiency','For steady endurance rides, not interval or race efforts.');
   const e=model.endurance;
   if(!e.eligible){note(panel,e.reason);note(panel,'Paired power/HR coverage '+n(e.coverage*100,1)+'%.');return}
   panel.append(cards([['Efficiency Factor',val(e.ef,'W/bpm',2)],['Aerobic Drift',val(e.drift,'%',1)]]));
   const halves=e.halves;for(let i=0;i<2;i++){const h=halves[i];panel.append(rowButton((i?'Second':'First')+' half',val(h.power,'W')+' · '+val(h.hr,'bpm'),val(h.ef,'W/bpm',2),null))}
   note(panel,'Positive drift indicates lower power-to-heart-rate efficiency in the second half. Compare repeat rides under similar conditions.')
  }
 }
 refresh();return {section}
}
root.CISProEffortView={render};
})(window);
