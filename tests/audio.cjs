const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
function load(host){
 let time=1, output, audio, receiver, media;
 const window={dispatchEvent(){},addEventListener(){}};
 if(host){
  window.wallpaperRegisterAudioListener=f=>receiver=f;
  window.wallpaperRegisterMediaPropertiesListener=f=>media=f;
 }
 class Ctx{
  constructor(){this.sampleRate=12000;this.state='suspended';}
  createAnalyser(){return {frequencyBinCount:1024,connect(){},getByteFrequencyData(a){a.fill(100);}};}
  createGain(){return {gain:{},connect(){}};}
  createBuffer(_,n,sampleRate){
   const x=[new Float32Array(n),new Float32Array(n)];return {sampleRate,getChannelData:i=>x[i]};
  }
  createBufferSource(){return {connect(){},start(){output=this.buffer;},stop(){},disconnect(){}};}
  async resume(){this.state='running';} async suspend(){this.state='suspended';}
 }
 window.AudioContext=Ctx;
 const v={window,performance:{now:()=>time},CustomEvent:class{}};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','audio.js'),'utf8'),v);
 return {audio:window.VoyagerAudio,advance:t=>time+=t,receiver,media,output:()=>output};
}
test('Silent fallback does not fabricate audio',()=>{
 const {audio}=load(false);assert.equal(audio.sample().available,false);assert(audio.sample().bins.every(x=>x===0));
});
test('Host input clamps real stereo data and expires old packets',()=>{
 const {audio,receiver,media,advance}=load(true);
 media({title:'Magnetar',artist:'Pilot'});
 const signal=new Float32Array(128);signal[3]=.7;signal[68]=5;
 receiver(signal);
 const s=audio.sample();assert.equal(s.kind,'system');assert.equal(s.title,'Magnetar · Pilot');assert(s.bins[3]>.69&&s.bins[4]===1);
 advance(900);assert.equal(audio.sample().available,false);
});
test('Built-in demo generates PCM and pause stops analysis',async()=>{
 const {audio,output}=load(false);await audio.demo();
 const samples=output().getChannelData(0);assert(samples.some(v=>v>.05));assert(audio.sample().available);
 await audio.toggle();assert.equal(audio.sample().available,false);
});
