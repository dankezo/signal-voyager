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
const ease=t=>{t=clamp(t);return t*t*t*(t*(6*t-15)+10);};
function hash32(x){
 x=Math.imul(x^(x>>>16),0x21f0aaad);
 x=Math.imul(x^(x>>>15),0x735a2d97);
 return (x^(x>>>15))>>>0;
}
function grammar(seed,chroma,note,prior){
 let key=hash32(seed^Math.round(note*3)*0x9e3779b1);
 for(let j=0;j<12;j++)key=hash32(key^Math.round(chroma[j]*1000)*(j+7)*103);
 let v, gap=0;
 for(let i=0;i<7;i++){
   v=Array.from({length:4},(_,j)=>(hash32(key+(i*4+j+1)*0x9e3779b1)/4294967296)*.88+.06);
   gap=prior?v.reduce((t,x,k)=>t+Math.abs(x-prior[k]),0):1;
   if(gap>.85)break;
 }
 return {key,v};
}
class HarmonicField{
 constructor(seed=0x316259){
  this.fast=Array(12).fill(0);this.ref=Array(12).fill(0);this.candidate=null;
  this.from=Array.from(cssVector);this.current=Array.from(cssVector);this.to=Array.from(cssVector);
  this.seed=seed>>>0;
  this.topologyNew=grammar(this.seed,Array(12).fill(0),54).v;
  this.topologyOld=this.topologyNew.slice();
  this.progress=1;this.note=58;this.referenceNote=58;this.detected=false;this.changes=0;this.novelty=0;
  this.interval=0;this.hold=0;this.readyAge=0;this.section=0;this.evidence=0;this.motion=0;this.direction=1;
 }
 update(dt,source,lanes,settings){
  if(!dt)return this;
  const s=source?.available!==false?source?.tone:null;
  const valid=!!s&&s.confidence>.31&&s.chroma?.length===12&&Number.isFinite(s.pitch);
  this.detected=valid;
  if(valid){
   const k=1-Math.exp(-dt/.30);
   const before=this.note;
   this.note=mix(this.note,clamp(s.pitch,32,102),1-Math.exp(-dt/.24));
   this.interval=mix(this.interval,clamp((this.note-before)/Math.max(dt,.001)/16,-1,1),k);
   this.readyAge+=dt;
   for(let i=0;i<12;i++)this.fast[i]=mix(this.fast[i],clamp(Number(s.chroma[i])||0),k);
   const sum=this.fast.reduce((a,b)=>a+b,0), chroma=this.fast.map(x=>x/Math.max(.001,sum));
   const delta=chroma.reduce((d,x,i)=>d+Math.abs(x-this.ref[i])*.5,0);
   const register=Math.abs(this.note-this.referenceNote);
   this.novelty=delta;
   const response=clamp(settings?.morph??1,.55,1.8);
   const ready=this.readyAge>.46&&(this.changes===0||delta>.265/Math.sqrt(response)||register>9.6/Math.sqrt(response)||register>5.4/response&&delta>.07);
   // Require moving tonal evidence to agree with itself over several measurements.
   // Dropouts and short excursions cannot trigger; never interrupt a spatial morph.
   if(ready&&this.progress>=1){
    const disagreement=this.candidate&&chroma.reduce((d,x,i)=>d+Math.abs(x-this.candidate[i])*.5,0);
    if(!this.candidate||disagreement>.22){this.candidate=chroma;this.hold=0;}
    else{
      this.candidate=this.candidate.map((x,i)=>mix(x,chroma[i],k));
      this.hold+=dt;
    }
    if(this.hold>(this.changes===0?.32:.57/response)){
     let x=0,y=0,twist=0,dyad=0;
     for(let i=0;i<12;i++){
      const e=chroma[i], a=TAU*((i*7)%12)/12;
      x+=Math.cos(a)*e;y+=Math.sin(a)*e;
      twist+=Math.sin(a*3+.32)*e;
      dyad+=Math.sqrt(e*chroma[(i+7)%12]);
     }
     const reg=clamp((this.note-42)/45), angle=Math.atan2(y,x)/TAU;
     const next=grammar(this.seed,chroma,this.note,this.topologyNew), q=next.v;
     this.seed=next.key;
     this.direction=this.changes===0?(q[0]>.5?1:-1):
       Math.abs(this.note-this.referenceNote)>1.1?Math.sign(this.note-this.referenceNote):(q[0]>.5?1:-1);
     this.evidence=this.changes===0?.38:clamp(delta+.23+register*.025);
     this.topologyOld=this.topologyNew.slice();this.topologyNew=q;
     this.from=this.to.slice();
     this.to=[
       clamp(.37+.37*x+.31*q[0]),clamp(.38+.32*y+.31*q[1]),
       clamp(.13+.56*reg+.26*q[2]),clamp(.18+.48*dyad+.31*q[3]),
       clamp(.39+.34*twist+.34*q[1]),clamp(.41+.28*Math.sin(angle*TAU+.9)+.23*q[2]),
       clamp(.18+.33*Math.hypot(x,y)+.44*q[3]),clamp(.22+.34*reg+.37*q[0])
     ];
     this.progress=0;this.changes++;this.hold=0;this.candidate=null;this.ref=chroma;this.referenceNote=this.note;
    }
   }else{this.hold=0;this.candidate=null;}
  }else{
   this.hold=0;this.candidate=null;this.novelty=0;this.interval*=Math.exp(-dt*3);
   if(this.readyAge>0)this.readyAge=Math.max(0,this.readyAge-dt);
  }
  // Tonal event sets this pace; the beat cannot change it afterward.
  const response=clamp(settings?.morph??1,.55,1.8);
  this.progress=Math.min(1,this.progress+dt*(.25+.10*this.evidence)*Math.sqrt(response));
  const t=ease(this.progress);
  for(let i=0;i<8;i++)this.current[i]=mix(this.from[i],this.to[i],t);
  this.motion=4*t*(1-t);
  this.section=mix(this.section,valid?this.novelty:0,1-Math.exp(-dt*.8));
  return this;
 }
}
const api={spectrum,HarmonicField,grammar};
if(root)root.VoyagerHarmonics=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:null);
