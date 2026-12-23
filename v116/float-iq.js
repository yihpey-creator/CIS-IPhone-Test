/* CIS Float IQ positioning + foreground display timing. No sensor/GPS sampling changes. */
((root)=>{
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const validPin=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const span=(s,size,pad)=>Math.max(0,s-size-2*pad);
function fromPin(p,{w,h,fw,fh,pad}){return {x:pad+p.x*span(w,fw,pad),y:pad+p.y*span(h,fh,pad)}}
function toPin(p,{w,h,fw,fh,pad}){return {x:clamp((p.x-pad)/(span(w,fw,pad)||1),0,1),y:clamp((p.y-pad)/(span(h,fh,pad)||1),0,1)}}
function place(wanted,{w,h,fw,fh,pad=7},obstacles=[]){
 const maxX=w-fw-pad,maxY=h-fh-pad;if(maxX<pad||maxY<pad)return null;
 const x=clamp(wanted.x,pad,maxX),y=clamp(wanted.y,pad,maxY);
 const xs=[x,pad,maxX],ys=[y,pad,maxY];
 for(const r of obstacles){xs.push(clamp(r.x-fw,pad,maxX),clamp(r.x+r.w,pad,maxX));ys.push(clamp(r.y-fh,pad,maxY),clamp(r.y+r.h,pad,maxY))}
 let best=null,dist=Infinity;
 for(const a of xs)for(const b of ys){
  if(obstacles.some(r=>a<r.x+r.w-0.01&&a+fw>r.x+0.01&&b<r.y+r.h-0.01&&b+fh>r.y+0.01))continue;
  const d=(a-x)**2+(b-y)**2;if(d<dist){dist=d;best={x:a,y:b}}
 }
 return best;
}
function paintWait(mode,now,last,urgent=false){
 if(urgent)return 0;
 const interval=mode==='eco'?1000:mode==='orbit'?250:0;
 return Math.max(0,interval-(now-last));
}
const validOffset=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=2000&&Math.abs(p.y)<=2000;
function fromOffset(p,x,y){return {x:x+p.x,y:y+p.y}}
function toOffset(p,x,y){return {x:p.x-x,y:p.y-y}}
const api={place,toPin,fromPin,validPin,validOffset,fromOffset,toOffset,paintWait};
if(typeof module!=='undefined')module.exports=api;else root.CISFloatIQ=api;
})(typeof window!=='undefined'?window:globalThis);
