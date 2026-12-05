/* Spectral pitch evidence, normalized chroma and continuous score-to-geometry state. */
(function(root){
'use strict';
const TAU=2*Math.PI, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
function spectrum(db,binHz){
 const peaks=[];
 let top=-110;
 const first=Math.max(2,Math.floor(92/binHz)), last=Math.min(db.length-2,Math.ceil(2340/binHz));
 for(let i=first;i<last;i++) if(db[i]>top) top=db[i];
 if(top<-66)return null;
 for(let i=first;i<last;i++){
   const a=db[i-1],b=db[i],c=db[i+1];
   if(b<top-23||b<=a||b<c)continue;
   const off=Number.isFinite(a+c)?clamp(.5*(a-c)/Math.min(-.001,a-2*b+c),-.46,.46):0;
   const hz=(i+off)*binHz;
   const midi=69+12*Math.log2(hz/440);
   const weight=Math.pow(10,(b-top)/23)/Math.pow(hz/180,.34);
   peaks.push({midi,hz,weight});
 }
 peaks.sort((a,b)=>b.weight-a.weight);
 if(!peaks.length)return null;
 const chroma=Array(12).fill(0);
 let sum=0;
 for(const p of peaks.slice(0,10)){
   const note=Math.round(p.midi), x=Math.abs(p.midi-note);
   const w=p.weight*(1-.44*x), id=((note%12)+12)%12;
   chroma[id]+=w;sum+=w;
 }
 return {chroma:chroma.map(x=>x/sum),pitch:peaks[0].midi,confidence:clamp((top+66)/29)};
}
const cssVector=[.26,.40,.32,.57,.19,.35,.38,.56];
class HarmonicField{
 constructor(){
  this.fast=Array(12).fill(0);this.ref=Array(12).fill(0);
  this.from=Array.from(cssVector);this.current=Array.from(cssVector);this.to=Array.from(cssVector);
  this.progress=1;this.note=58;this.detected=false;this.changes=0;this.novelty=0;
  this.interval=0;this.hold=0;this.readyAge=0;this.section=0;
 }
 update(dt,source,lanes,settings){
  if(!dt)return this;
  const s=source?.available!==false?source?.tone:null;
  const valid=!!s&&s.confidence>.24&&s.chroma?.length===12&&Number.isFinite(s.pitch);
  this.detected=valid;
  if(valid){
   const k=1-Math.exp(-dt/.24);
   this.readyAge+=dt;
   const before=this.note;
   this.note=mix(this.note,clamp(s.pitch,32,102),1-Math.exp(-dt/.18));
   this.interval=mix(this.interval,clamp((this.note-before)/Math.max(dt,.001)/15,-1,1),k);
   let delta=0;
   for(let i=0;i<12;i++){
    this.fast[i]=mix(this.fast[i],clamp(Number(s.chroma[i])||0),k);
    if(this.readyAge<.64)this.ref[i]=this.fast[i];
    delta+=Math.abs(this.fast[i]-this.ref[i])*.5;
   }
   this.novelty=delta;
   const response=clamp(settings?.morph??1,.55,1.8);
   if(this.readyAge>.34&&(this.changes===0||delta>.23/response)){
    this.hold+=dt;
    // Dwell here filters transient tonal evidence, not a timer for a scheduled scene.
    if((this.progress>.82||delta>.67)&&this.hold>(this.changes===0?.13:.24/response)){
     let x=0,y=0,twist=0,weight=0,dyad=0;
     for(let i=0;i<12;i++){
      const e=this.fast[i], a=TAU*((i*7)%12)/12;
      x+=Math.cos(a)*e;y+=Math.sin(a)*e;
      twist+=Math.sin(a*3+.32)*e;weight+=e;
      dyad+=Math.sqrt(e*this.fast[(i+7)%12]);
     }
     const reg=clamp((this.note-42)/45), angle=Math.atan2(y,x)/TAU;
     this.from=this.current.slice();
     this.to=[
       clamp(.50+.50*x/Math.max(.25,weight)),clamp(.50+.48*y/Math.max(.25,weight)),
       clamp(.18+.74*reg),clamp(.31+.50*dyad+.15*lanes.bass),
       clamp(.50+.49*twist),clamp(.38+.28*Math.sin(angle*TAU+.9)+.21*reg),
       clamp(.28+.49*Math.hypot(x,y)+.22*lanes.mid),clamp(.25+.44*reg+.18*lanes.treble)
     ];
     this.progress=0;this.changes++;this.hold=0;this.ref=this.fast.slice();
    }
   }else this.hold=0;
  }else{
   this.hold=0;this.novelty=0;this.interval*=Math.exp(-dt*3);
   if(this.readyAge>0)this.readyAge=Math.max(0,this.readyAge-dt*.7);
  }
  this.progress=Math.min(1,this.progress+dt*(.28+.12*lanes.kick+.10*clamp(Math.abs(this.interval))));
  // Preserve independent old/new vectors for per-depth, per-tile choreography in GLSL.
  const t=this.progress*this.progress*(3-2*this.progress);
  for(let i=0;i<8;i++)this.current[i]=mix(this.from[i],this.to[i],t);
  this.section=mix(this.section,valid?this.novelty:0,1-Math.exp(-dt*.8));
  return this;
 }
}
const api={spectrum,HarmonicField};
if(root)root.VoyagerHarmonics=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:null);
