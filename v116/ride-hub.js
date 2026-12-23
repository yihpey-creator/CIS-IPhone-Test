/* Ride entry and synchronized effort analysis. User imports and recordings stay on device. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),app=$('replay55'),data=window.CISRideData;
if(!app||!data)return;
const f=data.finite,fmt=(s)=>f(s)?[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':'):'—';
const icon={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',record:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="2.5" fill="#191e1b"/><circle cx="16" cy="17" r="2.5" fill="#191e1b"/>',history:'<path d="M4 11a8 8 0 1 1 2 6M4 4v7h7m1-5v6l4 2"/>',demo:'<path d="m7 4 13 8-13 8Z"/>',switchRoute:'<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>',clearRoute:'<path d="M5 5l14 14M19 5 5 19"/>'};
Object.assign(icon,{
 gear:'<path d="M12 2.5 14.2 5l3.2-.1 1.3 2.8 2.8 1.5v3.4l-2.8 1.5-1.3 2.8-3.2-.1L12 21.5l-2.2-2.7-3.2.1-1.3-2.8-2.8-1.5v-3.4l2.8-1.5 1.3-2.8 3.2.1Z"/><circle cx="12" cy="12" r="3.2"/>',
 profile:'<circle cx="12" cy="7" r="3.6"/><path d="M4 21v-2c0-4 3.6-6 8-6s8 2 8 6v2"/>',
 preferences:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2.3" fill="#131a16"/><circle cx="15" cy="12" r="2.3" fill="#131a16"/><circle cx="10" cy="18" r="2.3" fill="#131a16"/>',
 effort:'<path d="M3 4v16h18M6 15l4-4 4 3 6-7"/><path d="M16 7h4v4"/>',
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
 swap:'<path d="M7 3v17m-4-4 4 4 4-4M17 21V4m-4 4 4-4 4 4"/>',
 more:'<g fill="currentColor" stroke="none"><circle cx="4" cy="12" r="2.3"/><circle cx="12" cy="12" r="2.3"/><circle cx="20" cy="12" r="2.3"/></g>',
 reorder:'<path d="M5 6h14M5 12h14M5 18h14"/>',plus:'<path d="M12 5v14M5 12h14"/>'
});
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icon[k]+'</svg>';
let overlay=document.createElement('div');overlay.id='v73-hub';overlay.hidden=true;
overlay.innerHTML=`<section id="v73-sheet" role="dialog" aria-modal="true" aria-label="Ride workspace"><header><div><h2 id="v73-title">Start ride</h2><span id="v73-sub"></span></div><button id="v73-close" type="button" aria-label="Close">×</button></header><div id="v73-body"></div><footer id="v73-foot" hidden></footer></section><input type="file" accept=".fit,.gpx,application/gpx+xml" id="v73-file" hidden>`;
app.append(overlay);
const slideSheet=$('v73-sheet'),searchGrip=document.createElement('div');searchGrip.className='v92-search-grip';searchGrip.tabIndex=0;searchGrip.setAttribute('role','separator');searchGrip.setAttribute('aria-orientation','horizontal');searchGrip.setAttribute('aria-label','Resize Search Route Panel');searchGrip.setAttribute('aria-valuemin','30');searchGrip.setAttribute('aria-valuemax','92');searchGrip.setAttribute('aria-valuenow','55');slideSheet.prepend(searchGrip);
let sheetResize=null,searchHeight=null;
function resizeSearch(h){const total=app.getBoundingClientRect().height,max=total*.92,min=Math.min(300,max);searchHeight=Math.max(min,Math.min(max,h));slideSheet.style.setProperty('--v92-search-height',searchHeight+'px');searchGrip.setAttribute('aria-valuenow',String(Math.round(searchHeight/total*100)))}
searchGrip.addEventListener('pointerdown',e=>{if(e.button!==0||overlay.dataset.view!=='search')return;e.preventDefault();searchGrip.setPointerCapture(e.pointerId);sheetResize={id:e.pointerId,y:e.clientY,h:slideSheet.getBoundingClientRect().height}});
searchGrip.addEventListener('pointermove',e=>{if(sheetResize?.id===e.pointerId)resizeSearch(sheetResize.h+sheetResize.y-e.clientY)});
for(const event of ['pointerup','pointercancel','lostpointercapture'])searchGrip.addEventListener(event,e=>{if(sheetResize?.id===e.pointerId)sheetResize=null});
searchGrip.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const h=slideSheet.getBoundingClientRect().height;resizeSearch(e.key==='Home'?0:e.key==='End'?app.clientHeight:e.key==='ArrowUp'?h+50:h-50)});
window.addEventListener('resize',()=>{if(searchHeight!==null&&overlay.dataset.view==='search')resizeSearch(searchHeight)});

let raceSelection=null,raceRail=null;
let execution=null,trackHistory=[],lastFixId=null,liveStatus=null,selected=null,plan=null,routePreview=null,view='start',archive=[],dbReady=null,reportFrame=null,reportIndex=0,matchKm=null,matchAt=null,loadVersion=0,filePurpose='route';
const body=$('v73-body'),foot=$('v73-foot');const setText=(id,t)=>{const e=$(id);if(e.textContent!==String(t))e.textContent=t};
let returnFocus=null,searchAbort=null;
function show(title,sub=''){reportFrame?.destroy?.();reportFrame=null;const opening=overlay.hidden;if(opening)returnFocus=document.activeElement;overlay.hidden=false;overlay.dataset.view=view;$('v73-sheet').setAttribute('aria-label',title);$('v67-source').setAttribute('aria-expanded',String(!isRouteSheet()&&!['search','search-actions','alternatives'].includes(view)));$('v80-route').setAttribute('aria-expanded',String(isRouteSheet()));$('v67-search').setAttribute('aria-expanded',String(['search','search-actions','alternatives'].includes(view)));setText('v73-title',title);setText('v73-sub',sub);$('v73-sub').hidden=!sub;body.replaceChildren();body.scrollTop=0;foot.replaceChildren();foot.hidden=true;if(opening)$('v73-close').focus({preventScroll:true});}
function dismiss(){if(overlay.hidden)return;reportFrame?.destroy?.();reportFrame=null;overlay.hidden=true;loadVersion++;searchAbort?.abort();searchAbort=null;$('v67-search').setAttribute('aria-expanded','false');$('v67-source').setAttribute('aria-expanded','false');$('v80-route').setAttribute('aria-expanded','false');const target=returnFocus;returnFocus=null;if(target?.isConnected&&target.getClientRects().length)target.focus({preventScroll:true});}
$('v73-close').addEventListener('click',e=>{e.stopPropagation();dismiss()});
overlay.addEventListener('click',e=>{if(e.target===overlay)dismiss()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.hidden){e.preventDefault();e.stopImmediatePropagation();dismiss()}},true);
function openSettings(){dismiss();closeDrawer();$('v66-settings-open').click()}
function openPreferences(){openSettings();window.CISRideSetup?.preferences()}
function openRiderProfile(){openSettings();window.CISRideSetup?.profile()}
function button(label,handler,cls='v73-secondary'){let b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=handler;return b}
function panel(cls='v73-card'){let e=document.createElement('section');e.className=cls;return e}
function hint(t,parent=body){let p=document.createElement('p');p.className='v73-hint';p.textContent=t;parent.append(p);return p}
function navAction(k,title,metadata,fn){let b=button('',fn,'v73-action');b.innerHTML=svg(k)+'<span><b></b></span>';b.querySelector('b').textContent=title;if(metadata){const detail=document.createElement('small');detail.textContent=metadata;b.querySelector('span').append(detail);b.classList.add('v91-has-meta')}return b}
function footer(...buttons){foot.hidden=false;foot.append(...buttons)}
function openDB(){if(!dbReady)dbReady=new Promise((resolve,reject)=>{let req=indexedDB.open('cis-rides-v73',1);req.onupgradeneeded=()=>req.result.createObjectStore('rides',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});return dbReady}
// Public field-test build: never request owner-private activity files.
async function loadArchive(){
 try{const db=await openDB();archive=await new Promise((res,rej)=>{const r=db.transaction('rides').objectStore('rides').getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}catch(_){archive=[]}
 archive.sort((a,b)=>(b.saved||0)-(a.saved||0));return archive
}
async function save(r){let rec={...r,id:r.id||crypto.randomUUID(),saved:Date.now()};const terrain=window.CISInsight.terrain(r);rec.cisTerrain={version:terrain.version,climbs:terrain.climbs,sections:terrain.sections};let db=await openDB();await new Promise((res,rej)=>{let tx=db.transaction('rides','readwrite');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.objectStore('rides').put(rec)});selected=rec;await loadArchive();return rec}
const rideLocked=()=>!!window.CISLiveSource?.hasSession();
const safeToStart=()=>{if(rideLocked()){if(!overlay.hidden)hint('Finish and save your current GPS ride before starting another.');return false}return true};
const searchAllowed=(replace=false)=>!rideLocked()&&(!routePreview||replace);
// Map is the home screen. The menu is only opened on demand.
const dock=$('v80-drawer'),handle=$('v80-handle'),controls=dock.closest('.l61-controls');
let drawerDismissed=false,gesture=null,suppressClickUntil=0,recordingDock=false;
function setRecordingCollapsed(collapsed){
 if(!recordingDock)return false;
 const hidden=!!collapsed;
 controls.dataset.recCollapsed=String(hidden);
 handle.setAttribute('aria-controls','v80-actions');
 handle.setAttribute('aria-expanded',String(!hidden));
 handle.setAttribute('aria-label',hidden?'Expand Recording Controls':'Minimize Recording Controls');
 handle.title=hidden?'Expand recording controls':'Minimize recording controls';
 if(hidden&&$('v80-actions').contains(document.activeElement))handle.focus({preventScroll:true});
 return true;
}
function syncRecordingDock(recording){
 if(recordingDock!==recording){
  recordingDock=recording;
  if(recording)setRecordingCollapsed(false);
  else{delete controls.dataset.recCollapsed;handle.setAttribute('aria-controls',dock.id);handle.setAttribute('aria-expanded',String(!dock.hidden));handle.setAttribute('aria-label',dock.hidden?'Expand Settings':'Collapse Settings');handle.title='Settings'}
 }
}
const routeButton=$('v80-route'),searchButton=$('v67-search');
const isRouteSheet=()=>view==='route'||view==='route-actions'||view==='loading'&&filePurpose==='route';
function syncRouteControls(){
 const live=app.dataset.source==='live',locked=live&&rideLocked(),loaded=live&&!!routePreview;
 searchButton.hidden=locked;searchButton.disabled=locked;
 const searchLabel=locked?'Search Unavailable During Recording':'Search Route';
 if(searchButton.title!==searchLabel){searchButton.title=searchLabel;searchButton.setAttribute('aria-label',searchLabel)}
 routeButton.disabled=locked;
 const routeLabel=loaded?'Manage Route':'Load Route';
 if(routeButton.title!==routeLabel){routeButton.title=routeLabel;routeButton.setAttribute('aria-label',routeLabel)}
}
function setDrawer(expanded){
 if(expanded&&(app.dataset.source!=='live'||(controls.dataset.recording==='true'||rideLocked())))return false;
 const changed=dock.hidden===expanded;
 dock.hidden=!expanded;controls.dataset.expanded=String(expanded);app.dataset.drawerExpanded=String(expanded);
 if(expanded&&changed)renderDrawer();
 handle.setAttribute('aria-expanded',String(expanded));$('v67-source').setAttribute('aria-expanded',String(expanded));
 handle.setAttribute('aria-label',expanded?'Collapse Settings':'Expand Settings');
 return changed;
}
function closeDrawer(){if(dock.hidden)return false;setDrawer(false);return true}
function toggleDrawer(){if(!dock.hidden){closeDrawer();return}dismiss();setDrawer(true)}
function routeEntry(){
 if(!safeToStart())return;
 if(!overlay.hidden&&isRouteSheet()){dismiss();return}
 closeDrawer();if(routePreview)routeActions();else pick('route')
}
function routeActions(){
 if(!safeToStart())return;
 if(!routePreview){pick('route');return}
 closeDrawer();loadVersion++;view='route-actions';show('Loaded Route',routePreview.route.name);
 const summary=panel('v90-loaded-summary');summary.textContent=routePreview.route.km.toFixed(1)+' km';body.append(summary);
 body.append(navAction('switchRoute','Switch Route','',()=>pick('route')),
  navAction('clearRoute','Clear Route','',()=>{if(clearRoute())dismiss()}));
}
function menuRows(){return [
 navAction('profile','Rider Profile','',openRiderProfile),
 navAction('preferences','Ride Preferences','',openPreferences),
 navAction('effort','Analyse Effort','',()=>pick('analysis')),
 navAction('preferences','Power & Recording Test','',powerTest)
 ]}
function powerTest(){
 closeDrawer();view='power-test';show('Power & Recording Test');
 const p=window.CISPower,info=p.report(),s=info.summary;
 hint(window.CISNative?'Native GPS journal · screen-lock continuation requires physical iPhone validation.':'Web field test · recording pauses when CIS is hidden or the phone locks. Keep the app visible.');
 const section=panel('v118-power-results');body.append(section);
 const make=(heading,value)=>{const el=document.createElement('div'),a=document.createElement('span'),b=document.createElement('strong');a.textContent=heading;b.textContent=value;el.append(a,b);section.append(el)};
 function duration(ms){return fmt(Math.round(ms/1000))}
 if(s){make('Recorded test time',duration(s.activeMs));for(const mode of p.modes){if(s.ms[mode]>0)make(({map:'Map',orbit:'Orbit',eco:'Eco',locked:'Screen Off',background:'Background'})[mode],duration(s.ms[mode]))}
 make('GPS samples accepted',String(s.counts.accepted));make('Rejected / duplicate',String(Math.max(0,s.counts.received-s.counts.accepted)));make('Longest accepted GPS gap',s.maxGapMs?(s.maxGapMs/1000).toFixed(1)+' s':'—');make('Gaps over 15 s',String(s.delays));make('Street map frames',String(s.counts.map));make('Orbit frames',String(s.counts.orbit));make('Eco frames',String(s.counts.eco));make('IQ graph updates',String(s.counts.iq));
 const rate=p.drain(s);make('Recorded-time drain',rate===null?'—':rate.toFixed(1)+' %/h');
 }else hint('No completed test yet. Set start battery and record a short ride.',section);
 const fields=panel('v118-power-fields');body.append(fields);
 function field(label,value,which){const row=document.createElement('label'),span=document.createElement('span'),input=document.createElement('input');span.textContent=label;input.type='number';input.inputMode='numeric';input.min='0';input.max='100';input.step='1';input.placeholder='%';input.value=value??'';input.setAttribute('aria-label',label);input.onchange=()=>{if(input.value!==''&&p.battery(Number(input.value),which))powerTest()};row.append(span,input);fields.append(row)}
 field('Next ride · start battery',info.batteryStart,'start');if(s){field('Last test · end battery',s.batteryEnd,'end');if(s.batteryStart!=null)hint('Test started at '+s.batteryStart+'%.',fields)}
 if(window.CISNative){const btn=button('Read device battery',async()=>{try{const level=await window.CISNative.battery();if(!Number.isFinite(level))throw Error();p.battery(Math.round(level),s?'end':'start');powerTest()}catch(_){hint('Native battery reading unavailable.',fields)}});fields.append(btn)}
 hint('Repeat on the same iPhone, route, brightness and duration (at least 30 minutes per mode). Compare only single-mode tests; GPS quality and battery percentage must be checked together. Frame counts are workload indicators, not measured energy.');
 footer(button('Done',dismiss,'v73-primary'));
}
function renderDrawer(){
 dock.replaceChildren();dock.setAttribute('aria-label','Settings');
 const title=document.createElement('h3');title.className='v82-drawer-title';title.textContent='Settings';dock.append(title);
 const list=panel('v82-drawer-list');dock.append(list);list.append(...menuRows());
}
routeButton.setAttribute('aria-controls','v73-sheet');routeButton.setAttribute('aria-haspopup','dialog');routeButton.setAttribute('aria-expanded','false');$('v67-source').setAttribute('aria-controls',dock.id);
handle.onclick=()=>recordingDock?setRecordingCollapsed(controls.dataset.recCollapsed!=='true'):dock.hidden?toggleDrawer():closeDrawer();routeButton.onclick=routeEntry;
$('v67-source').onclick=()=>app.dataset.source==='live'?toggleDrawer():open('start');
controls.addEventListener('pointerdown',e=>{if(e.button!==0||!e.target.closest('#v80-handle,.v80-actions'))return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,mode:recordingDock?'recording':e.target.closest('#v80-route')?'route':'options'};});
controls.addEventListener('pointermove',e=>{if(gesture?.id!==e.pointerId)return;const dy=e.clientY-gesture.y,dx=e.clientX-gesture.x;if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)*1.3){try{controls.setPointerCapture(e.pointerId)}catch(_){}if(e.cancelable)e.preventDefault()}});
function gestureEnd(e){if(gesture?.id!==e.pointerId)return;const dy=e.clientY-gesture.y,dx=e.clientX-gesture.x,mode=gesture.mode;gesture=null;if(e.type==='pointerup'&&Math.abs(dy)>30&&Math.abs(dy)>Math.abs(dx)*1.3){suppressClickUntil=performance.now()+350;if(mode==='recording'){setRecordingCollapsed(dy>0)}else if(mode==='route'&&dy<0){routeEntry()}else setDrawer(dy<0)}}
controls.addEventListener('pointerup',gestureEnd);controls.addEventListener('pointercancel',gestureEnd);window.addEventListener('pointerup',gestureEnd);window.addEventListener('pointercancel',gestureEnd);
controls.addEventListener('click',e=>{if(performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('pointerdown',e=>{drawerDismissed=false;if(!dock.hidden&&!controls.contains(e.target)){drawerDismissed=closeDrawer()}},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dock.hidden){e.preventDefault();e.stopImmediatePropagation();closeDrawer()}},true);
function open(mode='start'){
 if(mode==='search'){searchEntry();return}if(mode==='route'){pick('route');return}if(mode==='analysis'){pick('analysis');return}
 if(app.dataset.source==='live'){dismiss();setDrawer(true);return}
 loadVersion++;view='start';show('Settings');
 body.append(
  ...menuRows(),
  navAction('upload','Load Route','',()=>pick('route'))
 );
}
function chooseFile(purpose){if(purpose==='route'&&!safeToStart())return;filePurpose=purpose;$('v73-file').click()}
function canPlan(r){return r.hasElev&&r.segments===1&&r.hasRoute}
function chooseRoute(r){
 if(!safeToStart())return;
 if(!r.hasRoute){view='route';show('No GPS Route',r.name);hint('This activity has no usable GPS track. It can still be opened in Analyse Effort.');footer(button('Load Route',()=>pick('route')),button('Analyse Effort',()=>report(r,()=>pick('analysis'))));return}
 prepare(r)
}
function pick(purpose){
 if(purpose==='route'&&!safeToStart())return;
 closeDrawer();const isAnalysis=purpose==='analysis';view=isAnalysis?'analysis':'route';const token=++loadVersion;
 show(isAnalysis?'Analyse Effort':'Load Route');
 body.append(navAction('upload','Import FIT / GPX','',()=>chooseFile(purpose)));
 const heading=document.createElement('h3');heading.className='v77-list-title';heading.textContent='Saved Routes';body.append(heading);
 const list=panel('v73-list');body.append(list);hint('Loading…',list);
 loadArchive().then(()=>{if(token!==loadVersion||overlay.hidden)return;list.replaceChildren();
  const items=archive.filter(r=>isAnalysis||r.hasRoute);
  if(!items.length)hint('No Saved Routes',list);
  for(let r of items)list.append(routeItem(r,()=>isAnalysis?report(r,()=>pick('analysis')):chooseRoute(r)));
 });
 footer(button('Back',()=>{if(isAnalysis)open();else if(routePreview)routeActions();else dismiss()}));
}
function searchEntry(){
 if(rideLocked())return;
 if(!overlay.hidden&&['search','search-actions','alternatives'].includes(view)){dismiss();return}
 if(!routePreview){search();return}
 closeDrawer();view='search-actions';show('Loaded Route',routePreview.route.name);
 body.append(navAction('switchRoute','Switch Route','',()=>search(true)),
  navAction('clearRoute','Clear Route','',()=>{if(clearRoute())dismiss()}));
}
function search(replace=false,draft=null){
 if(!searchAllowed(replace))return;
 closeDrawer();searchAbort?.abort();view='search';const token=++loadVersion;show('Search Route');
 const service=window.CISRouteSearch,session=new AbortController();searchAbort=session;
 const current=()=>token===loadVersion&&!overlay.hidden&&!session.signal.aborted&&searchAllowed(replace);
 const fields=panel('v84-search-fields v92-search-fields v96-search-fields');body.append(fields);
 const chosen={from:null,to:null},editors={},order=['from','to'];let stopId=0,multi=false,drag=null;const maxStops=5,addKey='add-stop';
 const build=button('Find Routes',generate,'v73-primary');build.disabled=true;
 const done=button('Done',()=>finishMulti(),'v73-primary');done.hidden=true;
 let busy=false,searching=false,lastLookup=0;
 const status=hint('',body);status.setAttribute('role','status');status.classList.add('v84-route-status');status.hidden=true;
 const swap=button('',swapEndpoints,'v92-swap');swap.innerHTML=svg('swap');swap.setAttribute('aria-label','Swap Start and End');swap.title='Swap Start and End';
 const more=button('',()=>{menu.hidden=!menu.hidden;more.setAttribute('aria-expanded',String(!menu.hidden))},'v96-more');more.innerHTML=svg('more');more.setAttribute('aria-label','Route Options');more.title='Route Options';more.setAttribute('aria-expanded','false');more.setAttribute('aria-haspopup','true');
 const menu=panel('v96-route-menu');menu.hidden=true;menu.id='v96-route-menu';more.setAttribute('aria-controls',menu.id);
 const add=button('Add Stop',()=>{closeMenu();enterMulti(true)},'v73-secondary');menu.append(add);
 function closeMenu(){menu.hidden=true;more.setAttribute('aria-expanded','false')}
 const selectedKeys=()=>order.slice();
 const pendingStop=()=>multi&&!editors[addKey]?.wrapper.hidden&&!!editors[addKey]?.input.value.trim();
 const update=()=>{build.hidden=multi;done.hidden=!multi;build.disabled=multi||busy||searching||!!drag||order.some(key=>!chosen[key]);done.disabled=busy||searching||!!drag||pendingStop();swap.disabled=busy||searching||multi||order.length!==2;more.disabled=busy;add.disabled=busy;for(const key of order){const ed=editors[key];if(ed?.remove)ed.remove.disabled=busy;if(ed?.handle)ed.handle.disabled=busy}};
 const tell=(text,error=false)=>{status.hidden=!text;status.textContent=text;status.dataset.error=String(error)};
 function labelAt(i){return i===0?'Start':i===order.length-1?'End':'Stop '+i}
 function field(key,label,onSelect=null){
  const wrapper=panel('v84-location');fields.append(wrapper);
  const input=document.createElement('input');input.id='v84-'+key;input.type='search';input.className='v73-search-input';input.placeholder=label;input.setAttribute('aria-label',label);input.autocomplete='off';input.enterKeyHint='search';
  wrapper.append(input);
  const results=panel('v84-search-results');wrapper.append(results);
  let revision=0,wait=null,gpsPending=false;
  function cancel(){clearTimeout(wait);wait=null;revision++}
  function select(p){
   cancel();chosen[key]=p;input.value=p.name+(p.detail&&p.detail!=='Coordinates'?' · '+p.detail:'');input.title=input.value;results.replaceChildren();
   tell('');if(onSelect)onSelect(p);update();
  }
  function queue(delay=1150){clearTimeout(wait);if(input.value.trim().length>=2&&!chosen[key]&&current())wait=setTimeout(lookup,delay)}
  function setRaw(value,p){cancel();chosen[key]=null;input.value=value;input.removeAttribute('title');results.replaceChildren();if(p)select(p);else queue()}
  function useLocation(){
   if(busy||gpsPending||!current())return;
   const loc=window.CISPreRideMap?.location();if(loc&&Date.now()-loc.t<=120000){select({name:'Current Location',accuracy:loc.accuracy,lat:loc.lat,lon:loc.lon});return}
   if(!window.CISNative&&!navigator.geolocation){if(!searching)tell('Location Unavailable · Enter Start',true);return}
   cancel();const rev=revision;gpsPending=true;input.placeholder='Current Location';update();
   const alive=()=>current()&&editors[key]&&rev===revision&&order[0]===key;
   function restore(){gpsPending=false;if(editors[key]&&order.includes(key))input.placeholder=labelAt(order.indexOf(key))}
   (window.CISNative?.locate||navigator.geolocation.getCurrentPosition.bind(navigator.geolocation))(pos=>{
    const accept=alive();restore();if(!accept||!f(pos.coords.latitude)||!f(pos.coords.longitude)){update();return}
    const c=pos.coords;select({name:'Current Location',accuracy:c.accuracy,lat:c.latitude,lon:c.longitude})
   },()=>{const accept=alive();restore();if(accept&&!searching)tell('Location Unavailable · Enter Start',true);update()},{enableHighAccuracy:true,timeout:12000,maximumAge:10000});
  }
  function offerLocation(){if(order[0]===key&&!gpsPending&&!chosen[key]&&!input.value.trim()&&!results.childElementCount){const action=button('Current Location',()=>useLocation(),'v98-use-location');results.append(action)}}
  input.addEventListener('focus',offerLocation);
  input.addEventListener('blur',()=>{if(!input.value.trim())setTimeout(()=>{if(!wrapper.contains(document.activeElement)&&!input.value.trim())results.replaceChildren()},0)});
  input.addEventListener('input',()=>{cancel();chosen[key]=null;input.removeAttribute('title');results.replaceChildren();input.placeholder=key===addKey?'Add Stop':labelAt(order.indexOf(key));closeMenu();tell('');offerLocation();update();queue()});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(wait);if(!chosen[key])lookup()}});
  async function lookup(){
   clearTimeout(wait);if(!current()||busy||chosen[key]||!editors[key])return;
   const q=input.value.trim();if(q.length<2)return;
   const remaining=1150-(Date.now()-lastLookup);
   if(searching||remaining>0){queue(Math.max(250,remaining));return}
   const v=++revision;results.replaceChildren();searching=true;lastLookup=Date.now();update();tell('Searching…');
   try{
    const matches=await service.search(q,session.signal);
    if(!current()||v!==revision||!editors[key])return;tell('');
    if(!matches.length){hint('No places found. Try another name or coordinates.',results);return}
    if(matches.length===1&&matches[0].detail==='Coordinates'){select(matches[0]);return}
    for(const p of matches){const row=button('',()=>select(p),'v92-place');const name=document.createElement('strong'),detail=document.createElement('small');name.textContent=p.name;detail.textContent=p.detail||p.lat.toFixed(4)+', '+p.lon.toFixed(4);row.append(name,detail);results.append(row)}
   }catch(e){if(current()&&v===revision)tell(e.message,true)}
   finally{if(current()){searching=false;update()}}
  }
  editors[key]={input,setRaw,wrapper,cancel,useLocation,results};return editors[key];
 }
 field('from','Start');editors.from.wrapper.append(more,menu);field('to','End');editors.to.wrapper.append(swap);
 function moveWaypoint(key,to){
  const from=order.indexOf(key);if(busy||from<0||to<0||to>=order.length||from===to)return;
  order.splice(from,1);order.splice(to,0,key);refreshRows();editors[key].handle?.focus({preventScroll:true});tell('');update()
 }
 function endDrag(commit){
  if(!drag)return;const d=drag;drag=null;for(const key of order)editors[key].wrapper.classList.remove('v98-dragging','v98-drop-target');
  if(d.handle.hasPointerCapture(d.id))d.handle.releasePointerCapture(d.id);if(commit&&d.moved)moveWaypoint(d.key,d.to);update()
 }
 function addControls(key){
  const ed=editors[key];if(ed.handle)return;
  const handle=button('',()=>{},'v98-reorder');handle.innerHTML=svg('reorder');const remove=button('',()=>removeWaypoint(key),'v96-remove');remove.innerHTML=svg('clearRoute');
  ed.handle=handle;ed.remove=remove;ed.wrapper.append(handle,remove);
  handle.addEventListener('pointerdown',e=>{if(!multi||busy||drag||e.button!==0)return;e.preventDefault();closeMenu();handle.setPointerCapture(e.pointerId);drag={key,id:e.pointerId,handle,y:e.clientY,to:order.indexOf(key),moved:false};ed.wrapper.classList.add('v98-dragging');update()});
  handle.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId)return;if(Math.abs(e.clientY-drag.y)>4)drag.moved=true;if(!drag.moved)return;
   const rect=body.getBoundingClientRect();if(e.clientY<rect.top+28)body.scrollTop-=18;else if(e.clientY>rect.bottom-28)body.scrollTop+=18;
   let nearest=0,dist=Infinity;order.forEach((k,i)=>{const box=editors[k].input.getBoundingClientRect(),delta=Math.abs(e.clientY-(box.top+box.height/2));if(delta<dist){dist=delta;nearest=i}});
   drag.to=nearest;order.forEach((k,i)=>editors[k].wrapper.classList.toggle('v98-drop-target',i===nearest&&k!==key));
  });
  handle.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)endDrag(true)});
  for(const event of ['pointercancel','lostpointercapture'])handle.addEventListener(event,e=>{if(drag?.id===e.pointerId)endDrag(false)});
  handle.addEventListener('keydown',e=>{if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;e.preventDefault();moveWaypoint(key,order.indexOf(key)+(e.key==='ArrowUp'?-1:1))});
 }
 function refreshRows(){
  fields.dataset.multi=String(multi);more.hidden=multi;swap.hidden=multi||order.length!==2;closeMenu();add.textContent=order.length>2?'Edit Stops':'Add Stop';
  order.forEach((key,i)=>{const ed=editors[key],label=labelAt(i);ed.input.placeholder=label;ed.input.setAttribute('aria-label',label);
   if(multi)addControls(key);if(ed.handle){ed.handle.hidden=!multi;ed.remove.hidden=!multi;ed.handle.setAttribute('aria-label','Reorder '+label+' (Drag or Arrow Keys)');ed.handle.title='Drag to Reorder '+label;ed.remove.setAttribute('aria-label','Remove '+label);ed.remove.title='Remove '+label}fields.insertBefore(ed.wrapper,editors[addKey]?.wrapper||null)
  });
  editors[order[0]].wrapper.append(more,menu);editors[order.at(-1)].wrapper.append(swap);
  if(editors[addKey])editors[addKey].wrapper.hidden=!multi||order.length>=maxStops+2;update()
 }
 function removeWaypoint(key){
  if(busy||!order.includes(key))return;const ed=editors[key];
  if(order.length===2){ed.setRaw('',null);tell('');refreshRows();ed.input.focus({preventScroll:true});return}
  else{ed.cancel();ed.wrapper.remove();order.splice(order.indexOf(key),1);delete editors[key];delete chosen[key]}
  tell('');refreshRows()
 }
 function insertStop(point){
  if(!point||busy||order.length>=maxStops+2)return;
  const key='stop-'+(++stopId);order.splice(order.length-1,0,key);chosen[key]=null;field(key,'Stop');editors[key].setRaw(point.name,point);editors[addKey].setRaw('',null);refreshRows()
 }
 function enterMulti(focus=false){
  if(busy)return;
  if(!multi){multi=true;if(!editors[addKey]){chosen[addKey]=null;const ed=field(addKey,'Add Stop',insertStop);ed.wrapper.classList.add('v98-add-row');const marker=document.createElement('span');marker.className='v98-add-marker';marker.innerHTML=svg('plus');marker.setAttribute('aria-hidden','true');ed.wrapper.append(marker)}refreshRows()}
  if(focus){const ed=editors[addKey];if(!ed.wrapper.hidden){ed.input.focus({preventScroll:true});ed.wrapper.scrollIntoView({block:'nearest'})}else editors[order.at(-1)].handle?.focus({preventScroll:true})}
 }
 function finishMulti(focus=true){
  if(!multi||busy||searching||drag||pendingStop())return;multi=false;refreshRows();if(focus)more.focus({preventScroll:true})
 }
 function swapEndpoints(){
  if(busy||searching||multi||order.length!==2)return;closeMenu();const keys=selectedKeys(),values=keys.map(key=>({value:editors[key].input.value,point:chosen[key]})).reverse();
  keys.forEach((key,i)=>editors[key].setRaw(values[i].value,values[i].point));tell('');update()
 }
 fields.addEventListener('click',e=>{if(!menu.contains(e.target)&&!more.contains(e.target))closeMenu()});
 overlay.addEventListener('click',e=>{if(!menu.contains(e.target)&&!more.contains(e.target))closeMenu()},{signal:session.signal});
 if(draft?.length>=2){editors.from.setRaw(draft[0].name,draft[0]);editors.to.setRaw(draft.at(-1).name,draft.at(-1));if(draft.length>2){enterMulti();for(const point of draft.slice(1,-1))insertStop(point);finishMulti(false)}}
 else editors.from.useLocation();

 const credit=hint('Location queries use Photon; Find Routes sends the selected start, stops and end to BRouter. Map tiles show the displayed area via OpenStreetMap. Recording starts only with the Record slider.');
 credit.classList.add('v84-provider');const privacy=document.createElement('details');privacy.className='v91-info';privacy.innerHTML='<summary>Routing &amp; Privacy</summary>';credit.replaceWith(privacy);privacy.append(credit);
 const attribution=document.createElement('p');attribution.className='v73-hint v84-provider';attribution.innerHTML='<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://brouter.de/" target="_blank" rel="noopener noreferrer">BRouter</a> / <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a>';body.append(attribution);
 async function generate(){
  if(multi||busy||searching||drag||pendingStop()||selectedKeys().some(key=>!chosen[key])||!current())return;
  closeMenu();busy=true;fields.inert=true;update();tell('Calculating Routes…');build.textContent='Calculating…';
  try{
   const itinerary=selectedKeys().map(key=>chosen[key]);const routes=await service.alternatives(itinerary[0],itinerary.at(-1),data.normalize,session.signal,n=>tell('Checking Alternative '+n+'…'),itinerary.slice(1,-1));if(!current())return;
   showAlternatives(routes,itinerary[0],itinerary.at(-1),replace,itinerary);
  }catch(e){if(current())tell(e.message,true)}
  finally{if(current()){busy=false;fields.inert=false;build.textContent='Find Routes';update()}}
 }
 footer(build,done);update();
}
function showAlternatives(routes,start,end,replace=false,itinerary=[start,end]){
 view='alternatives';const stops=itinerary.length-2;show('Select Route',start.name+' → '+end.name+(stops?' · '+stops+' Stop'+(stops===1?'':'s'):''));
 const ranked=routes.map(r=>({r,eta:window.CISRideSetup.estimate(r),stats:data.effortSummary(r)}));
 const best=(fn)=>ranked.reduce((a,b)=>fn(b)<fn(a)?b:a,ranked[0]);
 const fastest=best(x=>x.eta??Infinity),shortest=best(x=>x.r.km),easy=best(x=>x.stats.ascent??Infinity),climb=best(x=>-(x.stats.ascent??-Infinity));
 for(const item of ranked){const {r,eta,stats}=item,tags=[];
  if(eta!==null&&item===fastest)tags.push('Fastest Estimate');
  if(item===shortest)tags.push('Shortest');if(stats.ascent!==null&&ranked.length>1&&item===easy&&item!==climb)tags.push('Lower Ascent');if(stats.ascent!==null&&ranked.length>1&&item===climb&&item!==easy)tags.push('Higher Ascent');
  const b=button('',()=>prepare(r),'v87-alternative');const top=document.createElement('strong');top.textContent=tags.join(' · ')||'Alternative Route';b.append(top);
  const map=routeGraphic(r,false);b.append(map.el);const details=document.createElement('span');details.textContent=r.km.toFixed(1)+' km · ↑ '+(stats.ascent==null?'—':stats.ascent+' m')+' · '+(eta==null?'Time unavailable':fmt(Math.round(eta))+' est.');b.append(details);body.append(b)
 }
 if(ranked.length===1)hint('1 Route Available');
 footer(button('Search Route',()=>search(replace,itinerary)))
}
function routeItem(r,fn){
 const row=panel('v94-route-item'),exporter=window.CISRideExport,kind=exporter.fitKind(r);
 row.append(navAction('folder',r.name,(r.km>0?r.km.toFixed(1)+' km · ':'')+(r.type==='FIT Activity'?'FIT':r.type==='GPS ride'?'GPS':r.type)+(r.activity?' · Ride':' · Route'),fn));
 const b=button('',async()=>{b.disabled=true;error.hidden=true;try{await exporter.download(r,'fit')}catch(e){error.textContent=e.message||'FIT Export Failed';error.hidden=false}finally{b.disabled=!kind}},'v94-export');
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';
 const label=kind?'Export FIT '+kind:'FIT Export Unavailable';b.title=label;b.setAttribute('aria-label',label+' — '+r.name);b.disabled=!kind;
 const error=document.createElement('small');error.className='v94-export-error';error.setAttribute('role','status');error.hidden=true;row.append(b,error);return row
}
function stat(label,val,unit=''){let e=document.createElement('div');e.className='v73-stat';let l=document.createElement('small'),v=document.createElement('strong'),u=document.createElement('span');l.textContent=label;v.textContent=val;u.textContent=unit;e.append(l,v,u);return e}
function infoStats(r){const m=data.effortSummary(r),g=panel('v73-stats v78-summary');g.append(stat('Distance',f(r.km)?r.km.toFixed(1):'—','km'),stat('Ascent',m.ascent==null?'—':String(m.ascent),'m'),stat('Descent',m.descent==null?'—':String(m.descent),'m'),stat('Elapsed time',fmt(m.elapsed)),stat('Moving time',fmt(m.moving)));return g}
async function handleFile(file,purpose){if(purpose==='route'&&!safeToStart())return;closeDrawer();let token=++loadVersion;view='loading';show('Importing…');try{let r=await data.load(file);if(token!==loadVersion||purpose==='route'&&rideLocked())return;if(purpose==='analysis')report(r,()=>pick('analysis'));else chooseRoute(r)}catch(e){if(token!==loadVersion)return;show('Import Failed');hint(e.message||'The file could not be decoded.');footer(button('Retry',()=>chooseFile(purpose)),button('Back',()=>pick(purpose)))}}
$('v73-file').onchange=()=>{let file=$('v73-file').files[0];$('v73-file').value='';if(file)handleFile(file,filePurpose)};
function mapPreview(route,rows=[]){
 const groups=[];let group=[];for(const p of route.points){if(!data.validCoord(p))continue;if(p.break&&group.length){groups.push(group);group=[]}group.push(p)}if(group.length)groups.push(group);
 const step=Math.max(1,Math.ceil(route.points.length/3000)),boundaries=rows.flatMap(r=>[r.start,r.end]);
 const mapSegments=groups.map(g=>{const sampled=g.filter((_,i)=>i%step===0||i===g.length-1);for(const km of boundaries){if(km<=g[0].km||km>=g.at(-1).km)continue;let a=0,b=g.length-1;while(b-a>1){const m=(a+b)>>1;if(g[m].km<=km)a=m;else b=m}const p=g[a],q=g[b],t=(km-p.km)/(q.km-p.km);if(!Number.isFinite(t))continue;sampled.push({lat:p.lat+(q.lat-p.lat)*t,lon:p.lon+(q.lon-p.lon)*t,z:p.z+(q.z-p.z)*t,km})}return sampled.sort((a,b)=>a.km-b.km).filter((p,i,arr)=>!i||p.km-arr[i-1].km>1e-8)});
 return {route,mapSegments,mapPoints:mapSegments.flat()};
}
function updateReady(){
 $('v80-route').classList.toggle('loaded',!!routePreview);syncRouteControls();
}
function prepare(r){
 if(!safeToStart())return;
 const normalized=r.newRoute?{...r,estimatedRideTime:window.CISRideSetup.estimate(r)}:r;
 // Selection is a draft: the previous confirmed map and IQ plan remain unchanged
 // until the rider explicitly accepts the strategy preview.
 window.CISRideSetup.loadRoute(normalized);openSettings();
}
function clearRoute(){if(!safeToStart())return false;clearTaskPreview(false);raceRail=null;plan=null;routePreview=null;execution=null;trackHistory=[];lastFixId=null;liveStatus=null;matchKm=matchAt=null;delete app.dataset.planned;window.CISRideSetup.clear();updateReady();if(app.dataset.source==='live'){window.CISLiveSource.close();window.CISLiveSource.open();window.CISLiveSource.reset()}return true}
function startPlanned(p){
 if(!safeToStart()||!p?.route?.hasRoute)return;
 clearTaskPreview(false);raceRail=null;execution=null;trackHistory=[];lastFixId=null;routePreview=mapPreview(p.route,p.rows||[]);iqZoom={terrain:1,tactical:2};plan=p.trackOnly?null:{...p,mapPoints:routePreview.mapPoints};if(plan)execution=window.CISStrategy.execution(plan.tasks);liveStatus=null;matchKm=matchAt=null;
 if(plan)app.dataset.planned='true';else delete app.dataset.planned;
 $('v66-settings-close').click();dismiss();closeDrawer();updateReady();
 if(app.dataset.source==='live')window.CISLiveSource.close();window.CISLiveSource.open();window.CISLiveSource.reset();window.CISLiveSource.redraw();
}
function routeColor(km,a,b){
 if(plan?.rows?.length){const rows=plan.rows;let lo=0,hi=rows.length-1;while(lo<hi){const m=(lo+hi)>>1;if(rows[m].end<=km)lo=m+1;else hi=m}return gradeColor(rows[lo].grade)}
 if(f(a?.z)&&f(b?.z)&&b.km>a.km)return gradeColor((b.z-a.z)/((b.km-a.km)*10));
 return '#777';
}
function finishLive(snapshot,rideName=''){
 closeDrawer();view='finish';show('Save Ride');
 const n=snapshot.samples.length;
 if(n<2){hint('No complete GPS track recorded yet. Resume to collect more points or discard.');footer(button('Resume',()=>{dismiss();window.CISLiveSource.start()}),button('Discard',()=>confirmDiscard(snapshot)));return}
 const r=data.normalize(snapshot.samples,{name:'Ride · '+new Date().toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),type:'GPS ride',id:snapshot.id,activity:true,sport:2,timer:snapshot.timer,elapsed:snapshot.elapsed,timerIntervals:snapshot.timerIntervals||[]});
 const label=document.createElement('label');label.className='v87-ride-name';label.textContent='Ride Name';const input=document.createElement('input');input.className='v73-search-input';input.value=rideName||r.name;input.maxLength=100;label.append(input);body.append(label);
 const stats=panel('v87-insight');window.CISInsight.render(r,stats);body.append(stats);
 const notice=hint('');notice.setAttribute('role','status');notice.classList.add('v91-status');
 const saveButton=button('Save Ride',async()=>{saveButton.disabled=true;resume.disabled=discard.disabled=true;try{const saved=await save({...r,name:input.value.trim()||r.name});resetAfterRide();report(saved,()=>pick('analysis'))}catch(e){notice.textContent='Save failed. Your paused recording is retained; retry or resume.';saveButton.disabled=resume.disabled=discard.disabled=false}},'v73-primary');
 const resume=button('Resume',()=>{dismiss();window.CISLiveSource.start()}),discard=button('Discard',()=>confirmDiscard(snapshot,input.value));
 footer(resume,discard,saveButton)
}
function resetAfterRide(){clearTaskPreview(false);raceRail=null;plan=null;routePreview=null;execution=null;trackHistory=[];lastFixId=null;updateReady();liveStatus=null;delete app.dataset.planned;matchKm=matchAt=null;window.CISLiveSource.close();window.CISLiveSource.reset();window.CISRideSetup.clear();window.CISLiveSource.open()}
function confirmDiscard(snapshot=window.CISLiveSource.snapshot(),rideName=''){
 view='discard';show('Discard Ride?');
 const details=panel('v92-discard-summary');details.append(stat('Recorded Time',fmt(snapshot.timer)),stat('Distance',(snapshot.samples.at(-1)?.dist||0).toFixed(2),'km'));body.append(details);
 hint('This unsaved ride will be permanently lost.');
 const keep=button('Keep Ride',()=>finishLive(snapshot,rideName),'v73-primary'),discard=button('Discard Ride',()=>{resetAfterRide();dismiss()},'v92-danger');footer(keep,discard);keep.focus({preventScroll:true})
}

function demoReport(end){let rows=D.slice(0,Math.max(2,end+1)).map(x=>({time:x[0],lat:x[1],lon:x[2],dist:x[3],z:x[4],power:x[5],hr:x[6],cad:x[7],speed:x[8]}));let r=data.normalize(rows,{name:'Mountain loop · demo',type:'Demo',activity:true});r.demo=true;report(r)}
function routeGraphic(r,street){
 const el=panel(street?'v87-report-map':'v87-route-mini'),points=r.points||[],valid=points.filter(data.validCoord),ns='http://www.w3.org/2000/svg';
 if(!valid.length){hint('No recorded GPS position',el);return {el,select:()=>{}}}
 const W=440,H=street?210:104,merc=p=>({x:(p.lon+180)/360,y:(1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,p.lat))*Math.PI/180))/Math.PI)/2});
 const mp=valid.map(merc);let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;for(const p of mp){loX=Math.min(loX,p.x);hiX=Math.max(hiX,p.x);loY=Math.min(loY,p.y);hiY=Math.max(hiY,p.y)}
 const scale=Math.min((W-30)/Math.max(.000001,hiX-loX),(H-32)/Math.max(.000001,hiY-loY),256*2**17),cx=(loX+hiX)/2,cy=(loY+hiY)/2,px=p=>[(p.x-cx)*scale+W/2,(p.y-cy)*scale+H/2],svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('role','img');svg.setAttribute('aria-label',street?'Ride route map with selected sample cursor':'Bicycle route shape');
 const add=(tag,atts)=>{let n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(atts))n.setAttribute(k,v);svg.append(n);return n};
 add('rect',{width:W,height:H,fill:'#15221c'});
 if(street){const z=Math.max(1,Math.min(17,Math.round(Math.log2(scale/256)))),n=2**z,size=scale/n,left=cx*scale-W/2,top=cy*scale-H/2;
  for(let y=Math.floor(top/size);y<=Math.floor((top+H)/size);y++)for(let x=Math.floor(left/size);x<=Math.floor((left+W)/size);x++){if(y<0||y>=n)continue;const img=add('image',{x:x*size-left,y:y*size-top,width:size+1,height:size+1,href:'https://tile.openstreetmap.org/'+z+'/'+((x%n+n)%n)+'/'+y+'.png',class:'v87-tile'});img.setAttribute('preserveAspectRatio','none')}
 }
 let d='',skip=Math.max(1,Math.floor(points.length/2500)),start=true;
 for(let j=0;j<points.length;j++){const p=points[j];if(p.break||!data.validCoord(p))start=true;if(!data.validCoord(p))continue;if(start||j%skip===0||j===points.length-1||points[j+1]?.break){const [x,y]=px(merc(p));d+=(start?'M':'L')+x.toFixed(2)+' '+y.toFixed(2)+' ';start=false}}
 add('path',{d,fill:'none',stroke:'#0a110b','stroke-width':5,'stroke-linejoin':'round','stroke-linecap':'round'});
 add('path',{d,fill:'none',stroke:'#c8fa64','stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'});
 const marker=add('circle',{r:6,fill:'#c8fa64',stroke:'#fff','stroke-width':2,visibility:'hidden'});
 el.append(svg);let status=null;
 if(street){status=document.createElement('span');status.className='v87-map-selection';el.append(status);const credit=document.createElement('a');credit.href='https://www.openstreetmap.org/copyright';credit.target='_blank';credit.rel='noopener noreferrer';credit.textContent='© OpenStreetMap contributors';credit.className='v87-map-attribution';el.append(credit)}
 if(!street)return {el,select:()=>{}};
 // Remain scroll-friendly at fit view. Zoom in to pan; tap the route to
 // select an actual recorded point, never an interpolated GPS measurement.
 const api=window.CISEffortReport,projected=[];
 for(let i=0;i<points.length;i++)if(data.validCoord(points[i])){const [x,y]=px(merc(points[i]));projected.push({x,y,index:i})}
 for(const [s,end] of [[projected[0],false],[projected.at(-1),true]]){
  if(!s)continue;const c=add('circle',{cx:s.x,cy:s.y,r:4,fill:end?'#f2f5f1':'#c8fa64',stroke:'#101512','stroke-width':1.8,'vector-effect':'non-scaling-stroke'});c.style.pointerEvents='none'
 }
 svg.append(marker);
 const buttons=panel('cis117-map-tools'),mk=(label,caption,fn)=>{const b=button(caption,fn,'cis117-map-tool');b.setAttribute('aria-label',label);b.title=label;buttons.append(b);return b};
 let win={x:0,y:0,w:W,h:H},choose=null,pointers=new Map(),drag=false,gap=null;
 const plus=mk('Zoom report map in','+',()=>zoom(1.5)),minus=mk('Zoom report map out','−',()=>zoom(1/1.5)),fit=mk('Fit entire route','',()=>apply({x:0,y:0,w:W,h:H}));fit.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg>';
 el.append(buttons);
 svg.tabIndex=0;svg.setAttribute('aria-label','Recorded route map. Tap a route position to inspect measurements. Zoom in to pan. Use the map controls to fit or zoom.');
 function apply(v){win={...v,x:Math.max(0,Math.min(W-v.w,v.x)),y:Math.max(0,Math.min(H-v.h,v.y))};svg.setAttribute('viewBox',[win.x,win.y,win.w,win.h].join(' '));el.dataset.zoomed=String(win.w<W-.01);plus.disabled=win.w<=W/4+.01;minus.disabled=win.w>=W-.01;fit.disabled=win.w>=W-.01;marker.setAttribute('r',6*win.w/W)}
 function coordinate(x,y){const c=svg.createSVGPoint();c.x=x;c.y=y;return c.matrixTransform(svg.getScreenCTM().inverse())}
 function zoom(factor,c){apply(api.mapWindow(win,factor,c?.x,c?.y,W,H))}
 svg.addEventListener('pointerdown',e=>{if(e.button!==0)return;if(!pointers.size){drag=false;gap=null}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});try{svg.setPointerCapture(e.pointerId)}catch(_){}if(pointers.size>1){drag=true;const [a,b]=pointers.values();gap=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}});
 svg.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(pointers.size>1){const [a,b]=pointers.values(),g=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));if(gap)zoom(g/gap,coordinate((a.x+b.x)/2,(a.y+b.y)/2));gap=g;drag=true;return}
  if(Math.hypot(p.x-p.startX,p.y-p.startY)>7)drag=true;
  if(drag&&win.w<W){const rect=svg.getBoundingClientRect();apply({...win,x:win.x-dx*win.w/Math.max(1,rect.width),y:win.y-dy*win.h/Math.max(1,rect.height)})}
 });
 function end(e,valid){const p=pointers.get(e.pointerId);if(!p)return;const tap=valid&&!drag&&pointers.size===1&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<8;pointers.delete(e.pointerId);if(pointers.size<2)gap=null;
  if(tap){const c=coordinate(e.clientX,e.clientY),rect=svg.getBoundingClientRect(),index=api.nearestProjected(projected,c.x,c.y,28*win.w/Math.max(1,rect.width));if(index!==null)choose?.(index)}
 }
 svg.addEventListener('pointerup',e=>end(e,true));svg.addEventListener('pointercancel',e=>end(e,false));svg.addEventListener('lostpointercapture',e=>end(e,false));
 svg.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();zoom(Math.exp(-e.deltaY*.004),coordinate(e.clientX,e.clientY))}},{passive:false});
 svg.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.5)}else if(e.key==='-'){e.preventDefault();zoom(1/1.5)}else if(e.key==='Home'){e.preventDefault();apply({x:0,y:0,w:W,h:H})}else if(win.w<W&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();apply({...win,x:win.x+(e.key==='ArrowLeft'?-win.w*.1:e.key==='ArrowRight'?win.w*.1:0),y:win.y+(e.key==='ArrowUp'?-win.h*.1:e.key==='ArrowDown'?win.h*.1:0)})}});
 apply(win);
 function select(p,index){if(!data.validCoord(p)){marker.setAttribute('visibility','hidden');status.textContent='No GPS at selected sample';return}const [x,y]=px(merc(p));marker.setAttribute('cx',x);marker.setAttribute('cy',y);marker.setAttribute('visibility','visible');status.textContent=(f(p.km)?p.km.toFixed(2)+' km':'Sample '+(index+1));
  if(x<win.x||x>win.x+win.w||y<win.y||y>win.y+win.h)apply({...win,x:x-win.w/2,y:y-win.h/2})
 }
 function clear(){marker.setAttribute('visibility','hidden');status.textContent='';}
 return {el,select,clear,onSelect:fn=>{choose=fn}};
}
function report(r,onBack=()=>pick('analysis')){
 selected=r;view='report';show('Analyse Effort',r.name);
 const map=routeGraphic(r,true),reportView=panel('cis117-report');body.append(reportView);
 reportFrame=window.CISEffortReport.render(r,reportView,{map});
 // Shared terrain results and source/methodology notes, below readable graphs.
 const summary=panel('v87-insight cis117-terrain');window.CISInsight.render(r,summary);
 for(const group of summary.querySelectorAll('.v86-stat-group'))if(group.querySelector('h4')?.textContent!=='Terrain')group.remove();
 const details=document.createElement('details');details.className='cis117-terrain-details';const detailTitle=document.createElement('summary');detailTitle.textContent='Terrain & Data Notes';details.append(detailTitle,summary);body.append(details); let saveStatus=document.createElement('p');saveStatus.id='v73-save-status';saveStatus.className='v73-hint';saveStatus.textContent=r.preloaded||r.id?'Saved':r.demo?'Demo':'';body.append(saveStatus);
 const exports=panel('v87-exports');if(r.hasRoute)exports.append(button('Export GPX',()=>{try{window.CISRideExport.download(r,'gpx')}catch(e){saveStatus.textContent=e.message}}));if(window.CISRideExport.canFit(r))exports.append(button('Export FIT '+window.CISRideExport.fitKind(r),async()=>{try{await window.CISRideExport.download(r,'fit')}catch(e){saveStatus.textContent=e.message}}));else if(r.activity){const info=hint('FIT Export Unavailable',exports);info.title='FIT export requires a recorded activity with timestamps or a GPS course.';}if(exports.children.length)body.append(exports);let back=button('Back',onBack);let saveButton=button('Save Ride',async()=>{saveButton.disabled=true;try{await save(r);saveStatus.textContent='Saved';saveButton.hidden=true}catch(e){saveButton.disabled=false;saveStatus.textContent='Unable to save on this device.'}},'v73-primary');if(r.id||r.demo)saveButton.hidden=true;footer(back,saveButton);
}
function nearest(p,r){const pts=r.points,c=Math.cos(p.lat*Math.PI/180),k=111195;let best=Infinity,km=0,lo=0,hi=pts.length-1;if(matchKm!==null){while(lo<hi){let m=(lo+hi)>>1;if(pts[m].km<matchKm-.15)lo=m+1;else hi=m}}for(let i=Math.max(1,lo);i<pts.length;i++){const a=pts[i-1],b=pts[i];if(!data.validCoord(a)||!data.validCoord(b)||b.break)continue;if(matchKm!==null&&a.km>matchKm+0.6)break;if(matchKm!==null&&b.km<matchKm-.15)continue;if(matchKm===null&&a.km>0.3)break;let ax=(a.lon-p.lon)*k*c,ay=(a.lat-p.lat)*k,bx=(b.lon-p.lon)*k*c,by=(b.lat-p.lat)*k,dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den)):0,d=(ax+t*dx)**2+(ay+t*dy)**2;if(d<best){best=d;km=a.km+(b.km-a.km)*t}}return {d:Math.sqrt(best),km}}
const livePlan=document.createElement('div');livePlan.id='v73-live-plan';livePlan.hidden=true;$('v67-live-info-note').after(livePlan);
const iqPanel=$('v66-iq-panel'),iqNS='http://www.w3.org/2000/svg';
let elevCache=null,iqZoom={terrain:1,tactical:2};
function zoomRange(kind){return plan&&Object.hasOwn(iqZoom,kind)?iqZoom[kind]:null}
function setZoomRange(kind,value){if(zoomRange(kind)==null)return;const fallback=kind==='terrain'?1:2,min=kind==='terrain'?Math.min(1,.5/Math.max(.5,plan.route.km)):Math.min(.35,plan.route.km),max=kind==='terrain'?1:Math.min(10,plan.route.km);const next=value==null?fallback:Math.max(min,Math.min(max,value));iqZoom[kind]=Math.max(min,Math.min(max,next));renderLiveIQ()}
const names={terrain:'Terrain IQ',tactical:'Tactical IQ',rhythm:'Motion IQ',race:'Race IQ'};
function liveChart(label,viewBox='0 0 420 90'){
 const chart=document.createElementNS(iqNS,'svg');chart.setAttribute('viewBox',viewBox);chart.setAttribute('aria-label',label);chart.setAttribute('role','img');chart.classList.add('v82-iq-chart');return chart;
}
const S=window.CISStrategy,shortTime=v=>f(v)?(Math.floor(v/3600)?Math.floor(v/3600)+':':'')+String(Math.floor(v/60)%60).padStart(2,'0')+':'+String(Math.floor(v)%60).padStart(2,'0'):'—';
const n=v=>Number(v.toFixed(3)),num=(v,d=0)=>f(v)?v.toFixed(d):'—',pct=(km,r)=>Math.max(0,Math.min(1,(km-r.start)/Math.max(.00001,r.end-r.start)));
function elevationChart(km,matched){
 const route=plan.route,span=Math.min(1000,1000*iqZoom.terrain),center=1000*km/route.km,left=Math.max(0,Math.min(1000-span,center-span*.35)),chart=liveChart('Route elevation · current position and gradient · '+(route.km*span/1000).toFixed(1)+' km view','0 0 420 100');chart.setAttribute('preserveAspectRatio','none');
 if(elevCache?.plan!==plan){
  const points=data.analysisPoints(route),rows=plan.rows;let lo=Infinity,hi=-Infinity;for(const p of points){if(f(p.z)){lo=Math.min(lo,p.z);hi=Math.max(hi,p.z)}}
  const samples=new Set([0,route.km,...rows.map(r=>r.end)]);for(let i=0;i<=420;i++)samples.add(route.km*i/420);
  let index=0;const list=[...samples].sort((a,b)=>a-b).map(k=>{while(index<points.length-2&&points[index+1].km<k)index++;const a=points[index],b=points[Math.min(points.length-1,index+1)],t=Math.max(0,Math.min(1,(k-a.km)/Math.max(.000001,b.km-a.km))),z=a.z+(b.z-a.z)*t;return {k,x:1000*k/route.km,y:94-(z-lo)/Math.max(1,hi-lo)*82}});
  let polygons='';for(let i=1;i<list.length;i++){const a=list[i-1],b=list[i];if(b.x-a.x<.001)continue;const color=routeColor((a.k+b.k)/2);polygons+='<path d="M'+n(a.x)+' 100 L'+n(a.x)+' '+n(a.y)+' L'+n(b.x)+' '+n(b.y)+' L'+n(b.x)+' 100 Z" fill="'+color+'" fill-opacity=".82"/><path d="M'+n(a.x)+' '+n(a.y)+' L'+n(b.x)+' '+n(b.y)+'" stroke="'+color+'" stroke-width="1.3" vector-effect="non-scaling-stroke" fill="none"/>'}
  elevCache={plan,polygons,list};
 }
 const x= Math.max(4,Math.min(416,(center-left)*420/span)),list=elevCache.list,j=Math.max(1,list.findIndex(p=>p.k>=km-1e-8)<0?list.length-1:list.findIndex(p=>p.k>=km-1e-8)),a=list[j-1],b=list[j],y=a&&b?a.y+(b.y-a.y)*Math.max(0,Math.min(1,(km-a.k)/Math.max(.000001,b.k-a.k))):94,row=plan.rows[S.indexAt(plan.rows,km)],label=(row.grade>=0?'+':'')+row.grade.toFixed(1)+'%',labelX=Math.max(28,Math.min(392,x)),labelY=Math.max(18,y-8);
 chart.innerHTML='<g transform="scale('+420/span+' 1) translate('+(-left)+' 0)">'+elevCache.polygons+'</g><rect x="'+(labelX-27)+'" y="'+(labelY-15)+'" width="54" height="19" rx="3" fill="#080c0a" fill-opacity=".96"/><text x="'+labelX+'" y="'+(labelY-1)+'" font-size="15" text-anchor="middle" fill="white" font-weight="800">'+label+'</text><circle cx="'+x+'" cy="'+y+'" r="4.6" fill="'+(matched?'#fff':'#101717')+'" stroke="#fff" stroke-width="1.6" vector-effect="non-scaling-stroke" />';return chart;
}
// The original Orbit chart displays actual deviation from the issued section
// target. GPS pace is explicitly estimated, never converted to fake watts.
function targetSpeed(r){return r&&r.grade>-2&&f(r.target)&&r.target>0?(r.end-r.start)*3600/r.target:null}
function targetLabel(r,mode){if(!r)return '—';if(r.grade<=-2)return 'Control';return mode==='power'?Math.round(r.watts)+' W':f(targetSpeed(r))?'~'+targetSpeed(r).toFixed(1)+' km/h':'—'}
function targetValue(r,mode){return mode==='power'?r.watts:targetSpeed(r)}
function liveMode(st){return st?.telemetry?.available?.power||f(st?.telemetry?.power)?'power':'speed'}
function coach(row,st,mode){
 if(row.grade<=-2)return {cmd:'CONTROL',detail:'DESCEND SAFELY',color:'#7ec8ff',symbol:'⌄',instruction:'CONTROL DESCENT'};
 if(!st?.matched){const off=st?.label?.startsWith('Off route'),paused=st?.label==='Paused';return {cmd:off?'RETURN':paused?'PAUSED':'READY',detail:off?'FOLLOW ROUTE':paused?'RESUME WHEN READY':row.grade>=2?'STEADY CLIMB':'STEADY RHYTHM',color:'#c8fa64',symbol:'•',instruction:off?'OFF ROUTE':paused?'PAUSED':'READY'}};
 const value=st.telemetry?.[mode],target=targetValue(row,mode);
 if(mode==='power'&&f(value)&&f(target)&&target>0&&st.telemetry.speed!==0){const d=target-value;if(d>15)return {cmd:'BUILD',detail:'+'+Math.round(d/5)*5+' W',color:'#c8fa64',symbol:'▲',instruction:'BUILD GRADUALLY'};if(d< -15)return {cmd:'EASE',detail:'−'+Math.round(-d/5)*5+' W',color:'#7ec8ff',symbol:'▼',instruction:'EASE EFFORT'};return {cmd:'HOLD',detail:'ON TARGET',color:'#c8fa64',symbol:'◆',instruction:'HOLD'}}
 if(mode==='speed'&&f(value)&&f(target)&&value>=1){const d=value-target;return {cmd:'STEADY',detail:Math.abs(d)<=2?'NEAR PACE':d>0?'AHEAD OF EST.':'PACE BELOW EST.',color:'#c8fa64',symbol:'◆',instruction:Math.abs(d)<=2?'NEAR EST. PACE':d>2?'AHEAD OF EST.':'BELOW EST. PACE'}}
 return {cmd:'STEADY',detail:'RIDE BY FEEL',color:'#c8fa64',symbol:'•',instruction:mode==='power'?'POWER SIGNAL UNAVAILABLE':'WAITING FOR GPS PACE'}
}
function tacticalChart(row,km,st,mode,chart){
 const span=Math.min(Math.max(.1,plan.route.km),iqZoom.tactical),left=km-span/2,right=km+span/2,limit=mode==='power'?60:6,tolerance=mode==='power'?10:2,rect=chart.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),history=[];chart.setAttribute('viewBox','0 0 '+w+' '+h);let pts=[],previous=null;
 const flush=()=>{if(pts.length>1)history.push(pts);pts=[];previous=null};
 for(const p of trackHistory){if(p.km<left||p.km>km)continue;if(!p.valid||!f(p[mode])){flush();continue}const leg=plan.rows[S.indexAt(plan.rows,p.km)],v=targetValue(leg,mode);if(!f(v)||leg.grade<=-2||p.speed===0){flush();continue}if(previous&&(p.time-previous.time>15||p.km-previous.km>.25||p.km<previous.km)){flush()}pts.push([(p.km-left)/span,p[mode]-v]);previous=p;}
 flush();
 const actual=st?.telemetry?.[mode],target=targetValue(row,mode),active=!!st?.matched&&f(actual)&&f(target)&&row.grade>-2&&st.telemetry?.speed!==0,delta=active?actual-target:null,c=coach(row,st,mode),labels=[left,km,right].map(x=>x<0||x>plan.route.km?'—':x.toFixed(2)+' km');
 let out=iqTactical(w,h,{limit,tolerance,active,delta,color:c.color,instruction:c.instruction,history,distanceLabels:labels,unit:mode==='power'?'W':'km/h'}).replaceAll('iqPlot56','iqPlot88');
 if(!active)out+='<circle cx="'+w/2+'" cy="'+(h-18)+'" r="4" fill="#101717" stroke="#fff" stroke-width="1.3"/>';
 const floor=h-(h<76?15:19);
 for(const r of plan.rows){if(r.start<=left||r.start>=right)continue;const x=(r.start-left)/span*w;out+='<line x1="'+n(x)+'" y1="3" x2="'+n(x)+'" y2="'+n(floor)+'" stroke="#c2cdd1" stroke-opacity=".25" stroke-dasharray="3 4"/>'}
 chart.innerHTML=out;return chart;
}
// All non-terrain live charts draw into their measured flex slot.
function rhythmChart(row,km,st,chart){
 const rect=chart.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),band=S.cadence(row.grade),cad=st?.telemetry?.cad,available=st?.telemetry?.available?.cad||f(cad),valid=!!st?.matched&&f(cad);chart.setAttribute('viewBox','0 0 '+w+' '+h);
 const progress=pct(km,row),cx=10+(w-20)*progress,py=h-5,rail='<rect x="10" y="'+(py-2)+'" width="'+(w-20)+'" height="3" rx="1.5" fill="#283236"/><rect x="10" y="'+(py-2)+'" width="'+((w-20)*progress)+'" height="3" rx="1.5" fill="#c8fa64"/><circle cx="'+cx+'" cy="'+(py-.5)+'" r="4" fill="'+(st?.matched?'#fff':'#101717')+'" stroke="#fff" stroke-width="1.3"/>';
 if(available){const max=Math.max(120,valid?Math.ceil(cad/20)*20:120),color=!valid||!band?'#b7c1c4':cad<band[0]?'#7ec8ff':cad>band[1]?'#ffad55':'#c8fa64';chart.innerHTML=iqRhythm(w,h-13,{cadence:valid?cad:0,max,band,active:!!band,valid,color})+rail}
 else{const cue=S.technique(row.grade),sub=row.grade<=-3?'Relax grip · brake before bends':row.grade>=7?'Easy gear · smooth pedal stroke':row.grade>=2?'Steady seated effort':'Relax shoulders · smooth pedalling';const yy=Math.max(19,h*.37);chart.innerHTML='<text x="'+w/2+'" y="'+yy+'" font-size="'+Math.min(20,h*.26)+'" font-weight="800" text-anchor="middle" fill="#c8fa64">'+cue.toUpperCase()+'</text><text x="'+w/2+'" y="'+Math.min(h-16,yy+17)+'" font-size="12" text-anchor="middle" fill="#b7c1c4">'+sub+'</text>'+rail}
 return chart;
}
function paintRaceChart(chart,km,st,row){
 // Measure the SVG after the KPIs and compact subtask strip occupy their space.
 // Drawing in CSS pixels keeps the ring circular and fills its actual height.
 const rect=chart.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height);
 if(w<2||h<2)return;
 chart.setAttribute('viewBox','0 0 '+w+' '+h);
 const x=st?.exec||execution?.snapshot(null),task=x?.task||plan.tasks[0],elapsed=x?.elapsed,remaining=f(elapsed)?task.target-elapsed:(task.targetDisplay??task.target),actual=pct(km,task),expected=f(elapsed)?Math.min(1,elapsed/Math.max(1,task.target)):0,mode=liveMode(st),c=coach(row,st,mode);
 const distance=Math.max(0,(task.end-km)*1000),dist=distance>=1000?(distance/1000).toFixed(1)+' km':Math.round(distance)+' m';
 const complete=x?.finished,primary=complete?shortTime(x.actual):remaining<0?'+'+shortTime(-remaining):shortTime(remaining),label=complete?'FINISH TIME':remaining<0?'OVER TARGET':'TO TARGET';
 if(complete){const valid=x.finishVerified&&f(x.actual),gain=valid&&f(plan.pr)?plan.pr-x.actual:null;chart.innerHTML=iqRace(w,h,{finished:true,accent:'#c8fa64',primary:valid?primary:'—',label:valid?'FINISH TIME':'UNVERIFIED TIME',action:valid&&f(gain)&&gain>0?'PR BEATEN':'ROUTE COMPLETE'});}
 else{chart.innerHTML=iqRace(w,h,{prominent:true,finished:false,accent:'#c8fa64',primary,label,action:c.cmd,color:c.color,cmd:c.cmd,detail:c.detail,adjust:['BUILD','EASE'].includes(c.cmd),pct:actual,expected,distLabel:dist,symbol:c.symbol});}
}
// A selection previews one task only. Live GPS matching and split execution
// continue independently. The existing active-task gauge returns on Live.
function clearTaskPreview(update=true){
 if(raceSelection===null)return;
 raceSelection=null;window.CISPreRideMap?.clearSegment();
 if(update)renderLiveIQ();
}
function chooseTask(i){
 if(!plan?.tasks[i])return;
 if(raceSelection===i){clearTaskPreview();return}
 raceSelection=i;
 window.CISPreRideMap?.selectSegment(routePreview,plan.tasks[i]);
 renderLiveIQ();
}
function taskPower(task){return task.wattsMin==null?'Coast':task.wattsMin===task.wattsMax?task.wattsMin+' W':task.wattsMin+'–'+task.wattsMax+' W'}
function taskPreview(task){
 const chart=panel('v93-task-preview'),a=panel(''),b=panel('');
 const add=(p,primary,secondary,cls='')=>{const main=document.createElement('strong'),sub=document.createElement('small');main.textContent=primary;main.className=cls;sub.textContent=secondary;p.append(main,sub)};
 add(a,taskPower(task),task.wattsMin==null?'Controlled Descent':'Target Power');
 add(b,task.start.toFixed(2)+'–'+task.end.toFixed(2)+' km',(task.grade>=0?'+':'')+task.grade.toFixed(1)+'%  ·  '+(task.end-task.start).toFixed(2)+' km','v93-route-span');
 chart.append(a,b);return chart;
}
function taskStrip(st){
 const x=st?.exec||execution?.snapshot(null),current=x?.idx??0,selectedIndex=raceSelection??current;
 if(!raceRail||raceRail.plan!==plan){
  const strip=panel('v93-task-strip'),header=panel('v93-task-head'),head=document.createElement('span'),back=button('Live',()=>clearTaskPreview(), 'v93-task-live'),rail=panel('v93-task-rail');
  rail.setAttribute('role','group');rail.setAttribute('aria-label','Race subtasks');header.append(head,back);strip.append(header,rail);
  const buttons=plan.tasks.map((t,i)=>{const b=button(String(i+1),()=>chooseTask(i),'');b.setAttribute('aria-label','Subtask '+(i+1)+' · '+t.action+' · '+t.start.toFixed(2)+' to '+t.end.toFixed(2)+' km');b.title=b.getAttribute('aria-label');rail.append(b);return b});
  // Retain the rail DOM and scroll offset across GPS refreshes. A horizontal
  // drag on the rail browses subtasks, not IQ panels.
  let drag=null,ignoreClick=false;
  rail.addEventListener('pointerdown',e=>{e.stopPropagation();if(e.button!==0)return;ignoreClick=false;drag={id:e.pointerId,x:e.clientX,left:rail.scrollLeft,moved:false}});
  rail.addEventListener('pointermove',e=>{e.stopPropagation();if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x;if(!drag.moved&&Math.abs(dx)>6){drag.moved=true;try{rail.setPointerCapture(e.pointerId)}catch(_){}}if(drag.moved){rail.scrollLeft=drag.left-dx;e.preventDefault()}});
  const end=e=>{e.stopPropagation();if(drag?.id===e.pointerId){ignoreClick=drag.moved;drag=null}};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])rail.addEventListener(event,end);
  rail.addEventListener('click',e=>{if(ignoreClick){e.preventDefault();e.stopImmediatePropagation();ignoreClick=false}},true);
  rail.addEventListener('wheel',e=>{if(rail.scrollWidth<=rail.clientWidth)return;e.stopPropagation();e.preventDefault();rail.scrollLeft+=e.deltaX||e.deltaY},{passive:false});
  rail.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.stopPropagation();e.preventDefault();const i=buttons.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowLeft'?-1:1)));buttons[next].focus();chooseTask(next)});
  raceRail={plan,strip,head,back,rail,buttons,last:null};
 }
 const {strip,head,back,rail,buttons}=raceRail;
 head.textContent=(selectedIndex+1)+'/'+plan.tasks.length+' · '+plan.tasks[selectedIndex].action+(raceSelection!==null?' · Preview':'');
 back.hidden=raceSelection===null;
 for(const [i,b] of buttons.entries()){
  const state=x?.states[i];b.dataset.state=i===current&&!x?.finished?'current':state?.status==='done'?state.delta>=0?'done':'late':state?.status==='unverified'?'unknown':'pending';b.setAttribute('aria-pressed',String(i===selectedIndex));if(i===current&&!x?.finished)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
 }
 if(raceRail.last!==selectedIndex){raceRail.last=selectedIndex;requestAnimationFrame(()=>{const b=buttons[selectedIndex];if(!b?.isConnected)return;const r=rail.getBoundingClientRect(),q=b.getBoundingClientRect();if(q.left<r.left||q.right>r.right)rail.scrollLeft+=q.left-r.left-(r.width-q.width)/2})}
 return strip;
}
function renderLiveIQ(){
 const visible=!!routePreview&&app.dataset.source==='live';if(!visible||iqPanel.dataset.kind!=='race'||iqPanel.hidden||!['map','orbit'].includes(app.dataset.display))clearTaskPreview(false);livePlan.hidden=!visible;$('v67-live-info-note').hidden=visible;
 if(!visible){delete app.dataset.planned;delete app.dataset.routeLoaded;livePlan.replaceChildren();elevCache=null;return}
 app.dataset.routeLoaded='true';const type=names[iqPanel.dataset.kind]?iqPanel.dataset.kind:'terrain';livePlan.dataset.kind=type;
 if(!plan){delete app.dataset.planned;if(iqPanel.hidden||!['map','orbit'].includes(app.dataset.display))return;livePlan.replaceChildren();const msg=document.createElement('p');msg.className='v82-iq-empty';msg.textContent=names[type]+' · '+({terrain:'Elevation guidance unavailable',tactical:'Calculate a pacing strategy for power targets',rhythm:'No terrain-based cadence guidance',race:'No PR target or calculated strategy'})[type];livePlan.append(msg);return}
 app.dataset.planned='true';if(iqPanel.hidden||!['map','orbit'].includes(app.dataset.display)||document.hidden)return;
 const st=liveStatus||{telemetry:window.CISSensors?.snapshot()||{},matched:false,exec:execution?.snapshot(null)},matched=!!st.matched,km=st.km??matchKm??0,ix=S.indexAt(plan.rows,km),row=plan.rows[ix],next=plan.rows[ix+1],metres=String(Math.max(0,Math.round((row.end-km)*1000))),mode=liveMode(st),band=S.cadence(row.grade),nextBand=next?S.cadence(next.grade):null;
 const rowEl=document.createElement('div');rowEl.className='v73-live-kpis';let chart;
 const detail=document.createElement('small');detail.className='v73-live-state';detail.textContent=st.label||'';
 if(type==='race'){
  const current=st.exec?.idx??0,idx=raceSelection??current,task=plan.tasks[idx],actual=idx===current?st.exec?.elapsed:st.exec?.states[idx]?.elapsed;
  rowEl.append(stat('SECTION PR',f(task.reference)?fmt(task.referenceDisplay??task.reference):'—'),stat('TARGET TIME',fmt(task.targetDisplay??task.target)),stat('ELAPSED',f(actual)?fmt(actual):'—'));
  chart=raceSelection!==null?taskPreview(task):liveChart('Race IQ · current strategy subtask, timer and progress');
  const rail=taskStrip(st);
  // Replace fast-changing readings only, preserving the rail itself during GPS updates.
  if(rail.parentNode===livePlan&&livePlan.children.length===3){livePlan.children[0].replaceWith(rowEl);livePlan.children[1].replaceWith(chart)}
  else livePlan.replaceChildren(rowEl,chart,rail);
  if(raceSelection===null)paintRaceChart(chart,km,st,row);
 }
 else if(type==='tactical'){rowEl.append(stat('TARGET',targetLabel(row,mode)),stat('SECTION LEFT',metres,'m'),stat('NEXT TARGET',targetLabel(next,mode)));chart=liveChart('Tactical IQ · '+(mode==='power'?'actual power versus target':'GPS speed versus estimated pace'));detail.textContent=(mode==='power'?'Power deviation':'GPS pace estimate')+(!matched?' · '+(st.label||'Preview'):'');livePlan.replaceChildren(rowEl,chart,detail);tacticalChart(row,km,st,mode,chart);}
 else if(type==='rhythm'){const connected=st.telemetry?.available?.cad||f(st.telemetry?.cad),label=(r,b)=>!r?'—':r.grade<=-3?'Control':connected&&b?b.join('–')+' rpm':S.technique(r.grade);rowEl.append(stat('TARGET',label(row,band)),stat('SECTION LEFT',metres,'m'),stat('NEXT TARGET',label(next,nextBand)));chart=liveChart(connected?'Motion IQ · live cadence':'Motion IQ · technique and section progress');detail.textContent=connected?'Cadence sensor':band?'Technique · no cadence sensor':'Controlled descent';livePlan.replaceChildren(rowEl,chart,detail);rhythmChart(row,km,st,chart);}
 else{const g=next?.grade;rowEl.append(stat('NEXT GRADE',f(g)?(g>0?'+':'')+g.toFixed(1):'—',f(g)?'%':''),stat('IN',next?metres:'—',next?'m':''),stat('VIEW',(plan.route.km*iqZoom.terrain).toFixed(1),'km'));chart=elevationChart(km,matched);if(f(g))rowEl.children[0].querySelector('strong').style.color=gradeColor(g);livePlan.replaceChildren(rowEl,chart);}
}
let lastIQPaint=-Infinity,nearestMemo=null;
function liveUpdate(fix,active,timer,accuracy,telemetry={},paint=true){
 const drawIQ=()=>{if(paint&&['map','orbit'].includes(app.dataset.display)&&!iqPanel.hidden&&performance.now()-lastIQPaint>=1000){lastIQPaint=performance.now();window.CISPower?.count('iq');renderLiveIQ()}};
 const put=(id,t)=>{if(paint)setText(id,t)};
 if(app.dataset.source!=='live')return;
 const route=routePreview?.route,validGPS=!!fix&&f(accuracy)&&accuracy<=50&&Date.now()-(fix?.t??0)<=15000;
 const nav=(extra={})=>{if(paint)window.CISNavi?.paint(window.CISNavi.guidance({route,active,paused:timer>0,km:matchKm,heading:telemetry.heading,validGPS,gpsStatus:telemetry.gpsStatus,...extra}))};
 if(!route){put('v67-distance-label','recorded');nav();return}
 put('v67-route-name',route.name);put('v67-distance-label',active?'remaining':'route');
 const now=plan?.clockBasis==='elapsed'?(telemetry.wall??timer):timer;
 function unavailable(label){execution?.disconnect();if(trackHistory.at(-1)?.valid)trackHistory.push({km:matchKm??0,time:now,valid:false});liveStatus={matched:false,km:matchKm??0,label,telemetry,exec:execution?.snapshot(timer>0?now:null)};drawIQ()}
 if(!active||!validGPS){if(!f(matchKm))put('v67-distance-label','route');put('v65-remaining',Math.max(0,route.km-(matchKm||0)).toFixed(1)+' km');nav();unavailable(active?'Waiting for GPS match':timer>0?'Paused':'Route start preview');return}
 const match=nearestMemo?.fix===fix&&nearestMemo.route===route?nearestMemo.match:nearest(fix,route);nearestMemo={fix,route,match};if(match.d>Math.max(35,accuracy*1.5)){nav({offRoute:true});put('v65-remaining',Math.max(0,route.km-(matchKm||0)).toFixed(1)+' km');unavailable('Off route · split tracking paused');return}
 if(!plan){if(lastFixId!==fix.t){matchKm=Math.max(matchKm??0,match.km);lastFixId=fix.t;}put('v65-remaining',Math.max(0,route.km-matchKm).toFixed(1)+' km');nav({matched:true,finished:route.km-matchKm<=.012});drawIQ();return}
 let previousTask=liveStatus?.exec?.idx;
 if(lastFixId!==fix.t){
  const sampleTime=plan.clockBasis==='elapsed'?(fix.wallClock??now):(fix.timerClock??now),before=matchKm;matchKm=Math.max(matchKm??0,match.km);matchAt=Date.now();lastFixId=fix.t;
  const result=execution.update(matchKm,sampleTime,true);trackHistory.push({km:matchKm,time:sampleTime,valid:true,power:telemetry.power??null,speed:telemetry.speed??null,cad:telemetry.cad??null});if(trackHistory.length>4500)trackHistory.splice(0,trackHistory.length-4500);
  if(result.idx!==previousTask&&window.CISIQPrefs?.get().voice&&window.speechSynthesis&&typeof SpeechSynthesisUtterance==='function'){const cue=new SpeechSynthesisUtterance(result.task.kind==='descent'?'Controlled descent.':result.task.kind==='climb'?'Climb subtask. Steady effort.':'Maintain a steady rhythm.');cue.rate=1;try{speechSynthesis.cancel();speechSynthesis.speak(cue)}catch(_){}}
 }
 const x=execution.snapshot(now),row=plan.rows[S.indexAt(plan.rows,matchKm??0)];put('v65-remaining',Math.max(0,plan.route.km-(matchKm||0)).toFixed(1)+' km');nav({matched:true,finished:x.finished});
 liveStatus={matched:true,km:matchKm??0,row,exec:x,telemetry,label:''};drawIQ();
}
let gaugeResizeFrame=0;
new ResizeObserver(()=>{if(app.dataset.source!=='live'||!['map','orbit'].includes(app.dataset.display)||iqPanel.hidden||!['tactical','rhythm','race'].includes(iqPanel.dataset.kind)||gaugeResizeFrame)return;gaugeResizeFrame=requestAnimationFrame(()=>{gaugeResizeFrame=0;renderLiveIQ()})}).observe(iqPanel);
document.addEventListener('cis-record-start',()=>{
 clearTaskPreview();syncRouteControls();closeDrawer();
 if(!overlay.hidden&&['search','search-actions','alternatives','route','route-actions','loading'].includes(view))dismiss();
});
document.addEventListener('cis-live-open',syncRouteControls);
document.addEventListener('cis-live-close',syncRouteControls);
window.CISRideHub={open,closeDrawer,syncRouteControls,syncRecordingDock,setRecordingCollapsed,drawerDismissedOnPointer:()=>drawerDismissed,activeRoute:()=>routePreview,activePlan:()=>plan,startPlanned,routeColor,clearTaskPreview,finishLive,demoReport,liveUpdate,renderLiveIQ,clearRoute,zoomRange,setZoomRange};
// Open the real GPS map in an idle state; no watch or recording until Record.
window.CISSensors?.mount($('v88-sensors'));window.CISRideSetup.clear();window.CISLiveSource.open();
})();
