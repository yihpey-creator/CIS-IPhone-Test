/* V88: optional standards-based Web Bluetooth measurements; never simulate data. */
(function(root){
'use strict';
const f=Number.isFinite,now=()=>Date.now(),MAX_AGE=5000;
const kinds={power:{label:'Power Meter',service:0x1818,measurement:0x2a63},cad:{label:'Cadence Sensor',service:0x1816,measurement:0x2a5b},hr:{label:'Heart Rate Monitor',service:0x180d,measurement:0x2a37}};
function crank(view,offset,previous,t){
 if(view.byteLength<offset+4)return {value:null,previous:null};
 const rev=view.getUint16(offset,true),tick=view.getUint16(offset+2,true),pair={rev,tick,t,changedAt:t,last:previous?.last??null};let value=null;
 if(previous){const dr=(rev-previous.rev+65536)%65536,dt=(tick-previous.tick+65536)%65536;
  if(dr>0&&dt>0&&t-previous.t<64000){const rpm=dr*61440/dt;value=rpm<=220?rpm:null;pair.last=value}
  else if(!dr&&!dt){pair.changedAt=previous.changedAt;value=t-pair.changedAt>=3000?0:previous.last;pair.last=value}
 }
 return {value,previous:pair}
}
function decode(type,view,previous=null,t=now()){
 if(type==='hr'){if(view.byteLength<2)return {};const wide=view.getUint8(0)&1;if(wide&&view.byteLength<3)return {};const hr=wide?view.getUint16(1,true):view.getUint8(1);return {hr:hr>0&&hr<255?hr:null}}
 if(type==='cad'){if(view.byteLength<1)return {};const flags=view.getUint8(0);if(!(flags&2))return {cad:null,previous:null};const v=crank(view,1+(flags&1?6:0),previous,t);return {cad:v.value,previous:v.previous}}
 if(type==='power'){if(view.byteLength<4)return {};const flags=view.getUint16(0,true),watts=view.getInt16(2,true);let out={power:watts>=0&&watts<=3000?watts:null};if(flags&32){const at=4+(flags&1?1:0)+(flags&4?2:0)+(flags&16?6:0),v=crank(view,at,previous,t);out.cad=v.value;out.previous=v.previous}return out}
 return {};
}
const pairs={},listeners=new Set();
function supported(){return !!root.navigator?.bluetooth?.requestDevice&&root.isSecureContext!==false}
function emit(){for(const cb of listeners)try{cb()}catch(_){}if(root.document)root.document.dispatchEvent(new Event('cis-sensor-update'))}
function snapshot(t=now()){
 const read=(type,key)=>{const p=pairs[type],m=p?.values?.[key];return p?.connected&&m&&t-m.t<=MAX_AGE?m.value:null};
 return {power:read('power','power'),cad:read('cad','cad')??read('power','cad'),hr:read('hr','hr'),available:{power:!!pairs.power?.connected,cad:!!pairs.cad?.connected||f(read('power','cad')),hr:!!pairs.hr?.connected}}
}
async function connect(type){
 if(!supported()||!kinds[type])throw Error('Bluetooth sensors require a compatible browser.');
 if(pairs[type]?.connected){disconnect(type);return}
 const conf=kinds[type],p={connected:false,busy:true,values:{},name:'',previous:null,error:''};pairs[type]=p;emit();
 try{const device=await root.navigator.bluetooth.requestDevice({filters:[{services:[conf.service]}]});p.device=device;p.name=device.name||conf.label;
  device.addEventListener('gattserverdisconnected',()=>{p.connected=false;p.values={};p.previous=null;emit()});
  const server=await device.gatt.connect(),service=await server.getPrimaryService(conf.service),char=await service.getCharacteristic(conf.measurement);
  const listener=e=>{const t=now(),v=decode(type,e.target.value,p.previous,t);if(Object.hasOwn(v,'previous'))p.previous=v.previous;for(const key of ['power','hr','cad'])if(Object.hasOwn(v,key))p.values[key]={value:v[key],t};emit()};
  p.char=char;p.listener=listener;char.addEventListener('characteristicvaluechanged',listener);await char.startNotifications();p.connected=true;
 }catch(e){p.error=e.name==='NotFoundError'?'No device selected':e.message||'Connection failed';p.device?.gatt?.disconnect();throw e}
 finally{p.busy=false;emit()}
}
function disconnect(type){const p=pairs[type];if(!p)return;try{p.char?.removeEventListener('characteristicvaluechanged',p.listener);p.device?.gatt?.disconnect()}catch(_){}p.connected=false;p.values={};p.previous=null;emit()}
function mount(el){if(!el)return;el.replaceChildren();const help=document.createElement('p');help.className='v86-stat-note';help.textContent='Bluetooth Unavailable';if(!supported())el.append(help);
 if(!supported())return;
 for(const [type,conf] of Object.entries(kinds)){const row=document.createElement('div');row.className='v88-sensor';const words=document.createElement('div'),label=document.createElement('b'),status=document.createElement('small'),button=document.createElement('button');label.textContent=conf.label;words.append(label,status);row.append(words,button);el.append(row);button.type='button';const update=()=>{const p=pairs[type];button.textContent=p?.connected?'Disconnect':p?.busy?'Connecting…':'Connect';button.disabled=!!p?.busy;status.textContent=p?.connected?(p.name||'Connected'):p?.error||'Disconnected'};button.onclick=()=>connect(type).catch(()=>{});listeners.add(update);update()}
}
root.CISSensors={supported,snapshot,connect,disconnect,mount,decode};if(typeof module!=='undefined')module.exports=root.CISSensors;
})(typeof window==='undefined'?globalThis:window);
