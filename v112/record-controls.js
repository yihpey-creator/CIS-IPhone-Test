/* V109: distinguish an intentional tap, a guarded finish/start swipe,
   and vertical dock gestures. No action on ambiguous/cancelled motion. */
(function(root){
'use strict';
function decision({session,active,dx,dy,travel,maxMotion=0,cancelled=false,stateChanged=false}){
 if(cancelled||stateChanged||![dx,dy,travel,maxMotion].every(Number.isFinite))return null;
 const horizontal=Math.abs(dx),vertical=Math.abs(dy),directed=session?-dx:dx;
 if(session&&dy>=30&&vertical>horizontal*1.3)return 'collapse';
 if(directed>=Math.max(24,travel*.72)&&vertical<=Math.max(28,directed*.55))return session?'finish':'start';
 if(session&&Math.hypot(dx,dy)<=9&&maxMotion<=12)return active?'pause':'resume';
 return null;
}
function state(session,active){
 return !session?{phase:'ready',direction:'right',label:'Swipe right to record'}:
 active?{phase:'recording',direction:'left',label:'Pause recording; swipe left to finish'}:
 {phase:'paused',direction:'left',label:'Resume recording; swipe left to finish'};
}
const api={decision,state};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CISRecordControls=api;
})(typeof window==='undefined'?globalThis:window);
