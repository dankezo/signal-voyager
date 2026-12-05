const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
// Deterministic PCM through the configured filter graph (RBJ biquad emulator).
// This exercises audio.js routing and meters; browser decoding has a separate live smoke test.
const rate=48000;
function filter(input,type,frequency,qDb){
 const w=2*Math.PI*frequency/rate,q=Math.pow(10,qDb/20),cos=Math.cos(w), alpha=Math.sin(w)/(2*q);
 const base=(1+(type==='lowpass'?-cos:cos))/2;
 const b0=base/(1+alpha),b1=base*(type==='lowpass'?2:-2)/(1+alpha),a1=-2*cos/(1+alpha),a2=(1-alpha)/(1+alpha);
 const out=new Float32Array(input.length);let x1=0,x2=0,y1=0,y2=0;
 for(let i=0;i<input.length;i++){const x=input[i],y=b0*x+b1*x1+b0*x2-a1*y1-a2*y2;out[i]=y;x2=x1;x1=x;y2=y1;y1=y;}
 return out;
}
const tone=(hz,amplitude,len=8192)=>Float32Array.from({length:len},(_,i)=>amplitude*Math.sin(2*Math.PI*hz*i/rate));
function load(host,native){
 let webMessage;const sent=[];
 let time=1, output, receiver, media, raw=new Float32Array(8192), spectrum=new Float32Array(1024).fill(-Infinity);
 const filters=[], analysers=[];
 const window={dispatchEvent(){},addEventListener(){}};
 if(native){window.VoyagerNative=true;window.chrome={webview:{postMessage:m=>sent.push(m),addEventListener:(id,f)=>{if(id==='message')webMessage=f;}}};}
 if(host){
  window.wallpaperRegisterAudioListener=f=>receiver=f;
  window.wallpaperRegisterMediaPropertiesListener=f=>media=f;
 }
 class FakeNode {
  connect(other){other.input=this;return other;}
  disconnect(){}
  samples(){return this.input?this.input.samples():raw;}
 }
 class Ctx{
  constructor(){this.sampleRate=rate;this.state='suspended';this.destination=new FakeNode();}
  createAnalyser(){
   const n=new FakeNode();
   Object.defineProperty(n,'frequencyBinCount',{get(){return this.fftSize/2;}});
   n.getFloatFrequencyData=a=>a.set(spectrum.subarray(0,a.length));
   n.getFloatTimeDomainData=a=>{const s=n.samples();a.fill(0);a.set(s.subarray(Math.max(0,s.length-a.length)), Math.max(0,a.length-s.length));};
   analysers.push(n);return n;
  }
  createBiquadFilter(){
   const n=new FakeNode();n.frequency={};n.Q={};n.samples=()=>filter(n.input.samples(),n.type,n.frequency.value,n.Q.value);
   filters.push(n);return n;
  }
  createGain(){const n=new FakeNode();n.gain={};n.samples=()=>Float32Array.from(n.input.samples(),x=>x*n.gain.value);return n;}
  createBuffer(_,n,sampleRate){
   const x=[new Float32Array(n),new Float32Array(n)];return {sampleRate,getChannelData:i=>x[i]};
  }
  createBufferSource(){const n=new FakeNode();n.start=function(){output=this.buffer;};n.stop=function(){};return n;}
  createMediaElementSource(){return new FakeNode();}
  async resume(){this.state='running';} async suspend(){this.state='suspended';}
 }
 class FakeElement {
  play(){return Promise.resolve();}
  pause(){}
  load(){}
  removeAttribute(){}
 }
 window.AudioContext=Ctx;
 const v={window,performance:{now:()=>time},CustomEvent:class{},Audio:FakeElement,URL:{createObjectURL:()=> 'blob:mock',revokeObjectURL(){}}};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','audio.js'),'utf8'),v);
 return {audio:window.VoyagerAudio,sent,nativeMessage:m=>webMessage?.({data:m}),advance:t=>time+=t,receiver,media,filters,analysers,pcm:x=>raw=x,db:x=>spectrum=x,output:()=>output};
}
test('Silent fallback does not fabricate audio',()=>{
 const {audio}=load(false);const s=audio.sample();
 assert.equal(s.available,false);assert(s.bins.every(x=>x===0));assert.equal(s.kickLevel,undefined);
});
test('Host input clamps real stereo data, does not invent RMS, and expires old packets',()=>{
 const {audio,receiver,media,advance}=load(true);
 assert.equal(audio.sample().available,false,'registered callback without receipt is not live');
 media({title:'Magnetar',artist:'Pilot'});
 const signal=new Float32Array(128);signal[3]=.7;signal[68]=5;
 receiver(signal);
 const s=audio.sample();assert.equal(s.kind,'system');assert.equal(s.title,'Magnetar · Pilot');assert(s.bins[3]>.69&&s.bins[4]===1);
 assert.equal(s.kickLevel,undefined);assert.equal(s.rms,undefined);
 advance(900);assert.equal(audio.sample().available,false);
});
test('Built-in demo generates PCM and pause stops analysis',async()=>{
 const {audio,output,pcm}=load(false);await audio.demo();
 const samples=output().getChannelData(0);assert(samples.some(v=>v>.05));
 pcm(samples.subarray(0,8192));const s=audio.sample();assert(s.available);assert(s.rms>.01&&s.kickLevel>.001);
 await audio.toggle();assert.equal(audio.sample().available,false);assert.equal(audio.sample().kickLevel,undefined);
 await audio.toggle();assert.equal(audio.sample().kind,'demo');
});
test('Calibrated low-band envelope follows real low PCM, not merely any loud PCM',async()=>{
 const {audio,pcm,filters,analysers}=load(false);await audio.file({name:'fixture.wav'});
 assert.deepEqual(filters.map(f=>[f.type,f.frequency.value]),[['highpass',34],['highpass',34],['lowpass',145],['lowpass',145]]);
 assert.equal(analysers[0].smoothingTimeConstant,.08);
 assert.equal(analysers[1].fftSize,8192);assert.equal(analysers[2].fftSize,1024);
 pcm(tone(80,.45));const bass=audio.sample();
 pcm(tone(1000,.45));const mid=audio.sample();
 pcm(tone(9,.45));const dc=audio.sample();
 assert.equal(bass.kind,'file');assert.equal(bass.title,'fixture.wav');
 assert.ok(Math.abs(bass.rms-.45*.78/Math.sqrt(2))<.02,'full-band linear RMS');
 assert.ok(bass.kickLevel>.17&&bass.kickLevel<.25,'80 Hz survives the low-band filter');
 assert.ok(mid.kickLevel<.002&&dc.kickLevel<.006,'1000 Hz and 9 Hz are strongly rejected');
 assert.ok(mid.rms>.2&&dc.rms>.12,'rejection is specific to the low-band envelope');
});
test('Float dB spectrum preserves attack contrast and reports silence as zero',async()=>{
 const {audio,db}=load(false);await audio.file({name:'fixture.wav'});
 const reads=(dbValue)=>{const x=new Float32Array(1024).fill(-Infinity);x[4]=dbValue;db(x);return Math.max(...audio.sample().bins);};
 assert.equal(reads(-Infinity),0);
 assert.ok(reads(-61)>0&&reads(-61)<reads(-40));
 assert.ok(reads(-40)<reads(-18)&&reads(-18)<1);
 assert.equal(reads(4),1);
});
test('Logged FFT bins from low, mid and high tones route to different motion lanes',async()=>{
 const {MotionLanes}=require('../flight.js'), {audio,pcm,db}=load(false);
 await audio.file({name:'band-routing.wav'});
 function run(hz){
  pcm(tone(hz,.46));
  const spectrum=new Float32Array(1024).fill(-110), k=Math.round(hz*2048/rate);
  spectrum[k-1]=-35;spectrum[k]=-18;spectrum[k+1]=-35;db(spectrum);
  const lane=new MotionLanes();
  for(let i=0;i<90;i++)lane.update(1/60,audio.sample(),0);
  return lane;
 }
 const low=run(76), mid=run(746), high=run(3300); console.log(JSON.stringify({low,mid,high}));
 assert(low.bass>.3 && low.mid<.04 && low.treble<.04);
 assert(mid.mid>.10 && mid.bass<.01 && mid.treble<.01);
 assert(high.treble>.10 && high.bass<.01 && high.mid<.01);
});

test('Windows output is opt-in, carries only fresh band envelopes, and stops when choosing a file',async()=>{
 const {audio,sent,nativeMessage,advance}=load(false,true);
 const payload={type:'voyager-system',status:'active',rms:.08,kickLevel:.06,bands:Array(64).fill(.22)};
 nativeMessage(payload);
 assert.equal(audio.sample().available,false);
 assert.deepEqual(sent,[]);
 audio.toggleOutput();assert.equal(sent.at(-1),'signal-voyager:system-audio-on');
 assert.equal(audio.sample().available,false);
 nativeMessage(payload);
 const live=audio.sample();
 assert.equal(live.available,true);assert.equal(live.kind,'desktop');
 assert.equal(live.rms,.08);assert.equal(live.kickLevel,.06);
 assert(Math.abs(live.bins[31]-.22)<.001);
 advance(501);assert.equal(audio.sample().available,false);
 nativeMessage(payload);assert.equal(audio.sample().available,true);
 await audio.file({name:'example.wav'});
 assert.equal(sent.at(-1),'signal-voyager:system-audio-off');
 nativeMessage(payload);assert.equal(audio.sample().kind,'file');
 audio.toggleOutput();nativeMessage({type:'voyager-system',status:'off'});
 assert.equal(audio.state().desktop,false);assert.equal(audio.sample().available,false);
});
