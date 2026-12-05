/* Lossless waveform fixture; known song timing is not passed to the detector. */
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), assert=require('node:assert/strict'), {test}=require('node:test');
const {Flight}=require('../flight.js');
const SR=48000, N=2048, HOP=800, TAU=2*Math.PI;
function sine(x){return Math.sin(TAU*x);}
function fixture(bpm,duration,kickGain,hats=true){
  const pcm=new Int16Array(Math.round(duration*SR)), truth=[];
  const beat=60/bpm, offset=.51;
  for(let j=0;offset+j*beat<duration-.13;j++) if(kickGain>0)truth.push(offset+j*beat);
  let state=91;
  for(let i=0;i<pcm.length;i++){
    const t=i/SR, time=t-offset, q=time<0?10:time%beat, z=t%(beat/2);
    state=(1664525*state+1013904223)>>>0;
    const ramp=Math.min(1,q*350);
    const hit=kickGain*sine(53*q+2.0*(1-Math.exp(-28*q)))*Math.exp(-q*21)*ramp;
    const sustained=.108*sine(83*t+.031*sine(.13*t))+.055*sine(232.9*t)+.043*sine(349.23*t);
    const hi=hats?.13*(state/4294967296-.5)*Math.exp(-z*61)*(sine(7214*t)*.77+sine(9591*t)*.23):0;
    const lead=.055*sine((t%4<2?466:392)*t)*Math.exp(-z*8)*Math.min(1,z*100);
    pcm[i]=Math.round(32767*Math.max(-.96,Math.min(.96,sustained+hit+hi+lead)));
  }
  return {pcm,truth};
}
function bandFilter(kind,fc){
  const w=TAU*fc/SR,c=Math.cos(w),alpha=Math.sin(w)/(2*Math.SQRT1_2),a0=1+alpha;
  const b0=(kind==='hp'?(1+c):(1-c))/2/a0;
  const b1=kind==='hp'?-2*b0:2*b0,b2=b0, a1=-2*c/a0,a2=(1-alpha)/a0;
  let x1=0,x2=0,y1=0,y2=0;
  return x=>{const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1;x1=x;y2=y1;y1=y;return y;};
}
function analyze(pcm,observe){
  const filters=[bandFilter('hp',34),bandFilter('hp',34),bandFilter('lp',145),bandFilter('lp',145)];
  let kick=new Float32Array(pcm.length),r=new Float64Array(N), im=new Float64Array(N);
  let lookup=Array.from({length:N},(_,x)=>parseInt(x.toString(2).padStart(11,'0').split('').reverse().join(''),2));
  const hann=Array.from({length:N},(_,i)=>.5-.5*Math.cos(TAU*i/(N-1)));
  for(let i=0;i<pcm.length;i++)kick[i]=filters.reduce((f,k)=>k(f),pcm[i]/32768);
  const f=new Flight(), hits=[];
  for(let end=N;end<pcm.length;end+=HOP){
    let energy=0,bass=0;
    for(let i=0;i<N;i++){
      const x=pcm[end-N+i]/32768, y=kick[end-N+i];
      r[lookup[i]]=x*hann[i];im[lookup[i]]=0;
      if(i>=N-1024){energy+=x*x;bass+=y*y;}
    }
    for(let len=2;len<=N;len*=2){
      const half=len/2,theta=-TAU/len;
      for(let j=0;j<half;j++){
       const c=Math.cos(theta*j),s=Math.sin(theta*j);
       for(let at=j;at<N;at+=len){
        const b=at+half,ar=r[b]*c-im[b]*s,ai=r[b]*s+im[b]*c;
        r[b]=r[at]-ar;im[b]=im[at]-ai;r[at]+=ar;im[at]+=ai;
       }
      }
    }
    const hz=SR/N;
    const bins=Array.from({length:64},(_,m)=>{
      const lo=Math.max(1,Math.floor(26*260**(m/64)/hz));
      const hi=Math.max(lo+1,Math.min(N/2,Math.ceil(26*260**((m+1)/64)/hz)));
      let peak=0;for(let i=lo;i<hi;i++)peak=Math.max(peak,4*Math.hypot(r[i],im[i])/N);
      return Math.min(1,Math.max(0,(20*Math.log10(peak+1e-12)+82)/62));
    });
    const sample={available:true,kind:'waveform',bins,kickLevel:Math.sqrt(bass/1024),rms:Math.sqrt(energy/1024)};
    if(observe)observe(sample,end/SR);
    f.update(HOP/SR,sample);
    if(f.onset)hits.push(end/SR);
  }
  return hits;
}
function compare(truth,hits){
  const left=new Set(hits.map((_,i)=>i)), err=[];
  for(const t of truth){
    let min=.093, match=-1;
    for(const i of left){const e=Math.abs(t-hits[i]); if(e<min){min=e;match=i;}}
    if(match>=0){left.delete(match);err.push((hits[match]-t)*1000);}
  }
  return {detected:err.length,expected:truth.length,falsePositives:left.size,medianDelayMs:err.length?Math.round(err.sort((a,b)=>a-b)[Math.floor(err.length/2)]):null};
}
for(const [tempo,kick] of [[95,.42],[120,.32],[120,.14]]){
  test(`PCM ${tempo} BPM, kick gain ${kick}, sustained bass + hi-hat`,()=>{
   const {pcm,truth}=fixture(tempo,13,kick);
   const score=compare(truth,analyze(pcm));
   console.log(JSON.stringify({tempo,kick,...score}));
   assert(score.detected/score.expected>=.84,JSON.stringify(score));
   assert(score.falsePositives<=2,JSON.stringify(score));
  });
}
test('A sustained bass line and hi-hats do not pretend to be kicks',()=>{
 const {pcm,truth}=fixture(120,10,0);
 const score=compare(truth,analyze(pcm));console.log(JSON.stringify({control:'no-kick',...score}));
 assert(score.falsePositives<2,JSON.stringify(score));
});
test('The actual Beacon Loop synth supplies detectable kicks at its composed tempo',async()=>{
 let rendered;
 class AudioContext{
   constructor(){this.sampleRate=SR;this.state='suspended'; this.destination={};}
   createAnalyser(){return {frequencyBinCount:1024,fftSize:N,connect(){}};}
   createGain(){return {gain:{},connect(){}};}
   createBiquadFilter(){return {frequency:{},Q:{},connect(){}};}
   createBuffer(_,count,rate){
     const left=new Float32Array(count),right=new Float32Array(count);
     return {sampleRate:rate,getChannelData:i=>i?right:left};
   }
   createBufferSource(){return {connect(){},start(){rendered=this.buffer;}};}
   async resume(){this.state='running';}
 }
 const win={AudioContext,dispatchEvent(){},addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','audio.js'),'utf8'),{window:win,CustomEvent:class {},performance:{now:()=>0}});
 await win.VoyagerAudio.demo();
 const a=rendered.getChannelData(0),b=rendered.getChannelData(1);
 const pcm=Int16Array.from(a,(v,i)=>Math.round((v+b[i])*.5*.78*32767));
 const truth=Array.from({length:15},(_,i)=>(i+1)*60/95);
 const score=compare(truth,analyze(pcm));
 console.log(JSON.stringify({source:'Beacon Loop PCM output with app gain',...score}));
 assert(score.detected>=14&&score.falsePositives<=1,JSON.stringify(score));
});
if(process.env.VOYAGER_FIXTURE_PATH||process.env.VOYAGER_TRACE_PATH){
 const {pcm}=fixture(120,13,.32), raw=Buffer.from(pcm.buffer), out=Buffer.alloc(44);
 out.write('RIFF');out.writeUInt32LE(36+raw.length,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(SR,24);out.writeUInt32LE(2*SR,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(raw.length,40);if(process.env.VOYAGER_FIXTURE_PATH)fs.writeFileSync(process.env.VOYAGER_FIXTURE_PATH,Buffer.concat([out,raw]));
 if(process.env.VOYAGER_TRACE_PATH){
  const frames=[];
  analyze(pcm,(source,t)=>frames.push({t,...source}));
  fs.writeFileSync(process.env.VOYAGER_TRACE_PATH,JSON.stringify(frames));
 }
}
