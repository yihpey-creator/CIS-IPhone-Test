/* V116 local-only draft journal. Each GPS sample and checkpoint commit atomically. */
(function(root){
'use strict';
function create(dbFactory){
 let connection=null;
 function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=dbFactory.open('cis-active-ride-v116',1);
   req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('drafts',{keyPath:'id'});db.createObjectStore('samples',{keyPath:['id','seq']})};
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Draft database blocked'));
  });return connection;
 }
 async function write(meta,sample,seq){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction(['drafts','samples'],'readwrite');tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('Draft write failed'));
   tx.objectStore('drafts').put(meta);if(sample)tx.objectStore('samples').put({id:meta.id,seq,sample});
  })
 }
 async function recover(){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction(['drafts','samples'],'readonly');let result=null;
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Draft recovery failed'));
   const req=tx.objectStore('drafts').getAll();
   req.onsuccess=()=>{const meta=req.result.sort((a,b)=>b.updated-a.updated)[0];if(!meta)return;
    const rows=tx.objectStore('samples').getAll(IDBKeyRange.bound([meta.id,0],[meta.id,Number.MAX_SAFE_INTEGER]));
    rows.onsuccess=()=>{result={...meta,samples:rows.result.sort((a,b)=>a.seq-b.seq).map(x=>x.sample)}};
   };
  })
 }
 async function clear(id){
  if(!id)return;const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction(['drafts','samples'],'readwrite');tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Draft delete failed'));
   tx.objectStore('drafts').delete(id);tx.objectStore('samples').delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
  })
 }
 return {write,recover,clear};
}
function checkpoint({id,started,spent,recordStart,active,intervals,finished,now}){
 const end=finished||now;
 return {id,started,spent:spent+(active?Math.max(0,end-recordStart):0),intervals:intervals.map(([a,b])=>[a,b??end/1000]),finished:finished||end,updated:now};
}
root.CISRideJournal={create,checkpoint};if(typeof module!=='undefined')module.exports=root.CISRideJournal;
})(typeof window==='undefined'?globalThis:window);
