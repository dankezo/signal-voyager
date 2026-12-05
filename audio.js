(function () {
'use strict';
var state={context:null, analyser:null, gains:null, node:null, media:null, element:null, url:null, system:null, systemAt:0, expectedSystem:false, systemTitle:'', title:'', mode:'none', paused:false, frequencies:null};
var bins=new Float32Array(64);
function emit(error){window.dispatchEvent(new CustomEvent('voyager:audio',{detail:{title:state.title,mode:state.mode,paused:state.paused,error:error||''}}));}
function setup(){
 if(state.context)return state.context;
 var Ctx=window.AudioContext||window.webkitAudioContext;
 if(!Ctx)throw Error('Web Audio is not available.');
 var c=new Ctx();state.context=c;
 var a=c.createAnalyser(); a.fftSize=2048; a.smoothingTimeConstant=.6; a.minDecibels=-83; a.maxDecibels=-19;
 var g=c.createGain();g.gain.value=.78;g.connect(a);a.connect(c.destination);state.gains=g;state.analyser=a;
 state.frequencies=new Uint8Array(a.frequencyBinCount);
 return c;
}
function release(){
 if(state.node){try{state.node.stop();}catch(_){}try{state.node.disconnect();}catch(_){} state.node=null;}
 if(state.element){state.element.pause();state.element.removeAttribute('src');state.element.load();state.element=null;}
 if(state.media){try{state.media.disconnect();}catch(_){}state.media=null;}
 if(state.url){URL.revokeObjectURL(state.url);state.url=null;}
}
function fallback(){
 release();state.mode=state.expectedSystem?'system':'none';state.title=state.expectedSystem?(state.systemTitle||'System audio'):'';state.paused=false;bins.fill(0);emit();
}
var clip=null;
function sound(c){
 if(clip&&clip.sampleRate===c.sampleRate)return clip;
 var rate=c.sampleRate, bpm=95, beat=60/bpm, n=Math.ceil(rate*beat*16), tau=2*Math.PI;
 clip=c.createBuffer(2,n,rate);
 var chord=[[45,52,55,59],[41,48,52,55],[48,55,59,62],[43,50,53,57]];
 var left=clip.getChannelData(0),right=clip.getChannelData(1);
 var hz=function(m){return 440*Math.pow(2,(m-69)/12);};
 var notes=chord.map(function(c){return c.map(hz);});
 var noise=7;
 for(var i=0;i<n;i++){
   var t=i/rate, b=t/beat, step=Math.floor(b), index=Math.floor(step/4)%4, q=t-step*beat, eighth=t-Math.floor(b*2)*beat*.5, bar=t-index*4*beat;
   var kick=.45*Math.sin(tau*(44*q+11*(1-Math.exp(-q*26))))*Math.exp(-q*15);
   var root=notes[index][0], side=1-Math.exp(-q*16);
   var bass=.14*Math.sin(tau*root*.5*t)*(.64+side*.36)*(1-Math.exp(-bar*12))*Math.min(1,(4*beat-bar)*16);
   var pad=0;
   for(var j=0;j<4;j++)pad+=(Math.sin(tau*notes[index][j]*t)+.2*Math.sin(tau*notes[index][j]*2.006*t))*.028;
   pad*=Math.min(1,bar*3,(4*beat-bar)*3)*(.45+side*.55);
   var m=notes[index][(Math.floor(b*2)+index)%4]*2;
   var ping=.09*(Math.sin(tau*m*eighth)+.24*Math.sin(tau*m*2.01*eighth))*Math.exp(-eighth*13)*Math.min(1,eighth*160);
   noise=(1664525*noise+1013904223)>>>0;
   var hush=(noise/4294967296-.5)*(step%2?.1:.045)*Math.exp(-eighth*45)*Math.min(1,eighth*400);
   var fade=Math.min(1,t*80,(n-i)*80/rate);
   left[i]=fade*(kick+bass+pad+ping+hush);
   right[i]=fade*(kick+bass+pad*.97+ping*.92-hush*.35);
 }
 return clip;
}
async function demo(){
 try{
  var c=setup();await c.resume();release();var start=c.createBufferSource();start.buffer=sound(c);start.loop=true;start.connect(state.gains);state.node=start;state.mode='demo';state.title='Beacon Loop · 95 BPM';state.paused=false;start.start();emit();
 }catch(e){fallback();emit(e.message);}
}
async function file(f){
 if(!f)return;
 try{
  var c=setup();await c.resume();release();
  var el=new Audio();state.element=el;el.loop=true;el.preload='auto';state.url=URL.createObjectURL(f);el.src=state.url;
  var media=c.createMediaElementSource(el);media.connect(state.gains);state.media=media;state.title=f.name;state.mode='file';state.paused=false;
  await el.play();emit();
 }catch(e){fallback();emit('This browser could not play the selected audio. Try a WAV or MP3 file.');}
}
async function toggle(){
 try{
  if(state.mode==='file'&&state.element){
   if(state.paused){await state.context.resume();await state.element.play();state.paused=false;}
   else{state.element.pause();state.paused=true;}
  }else if(state.mode==='demo'&&state.context){
   if(state.paused)await state.context.resume();else await state.context.suspend();
   state.paused=!state.paused;
  }else return;
  emit();
 }catch(e){emit(e.message);}
}
function sample(){
 bins.fill(0);
 if(state.mode==='system'&&state.system&&performance.now()-state.systemAt<750){
   for(var i=0;i<bins.length;i++)bins[i]=state.system[i];
   return {bins:bins,available:true,title:state.title,kind:state.mode};
 }
 if(state.analyser&&!state.paused&&(state.mode==='demo'||state.mode==='file')&&state.context.state==='running'){
  state.analyser.getByteFrequencyData(state.frequencies);
  var a=state.frequencies, resolution=state.context.sampleRate/state.analyser.fftSize;
  for(var m=0;m<bins.length;m++){
   var lo=Math.max(1,Math.floor(26*Math.pow(260,m/bins.length)/resolution));
   var hi=Math.max(lo+1,Math.min(a.length,Math.ceil(26*Math.pow(260,(m+1)/bins.length)/resolution)));
   var peak=0;for(var p=lo;p<hi;p++)peak=Math.max(peak,a[p]||0);
   bins[m]=peak/255;
  }
  return {bins:bins,available:true,title:state.title,kind:state.mode};
 }
 return {bins:bins,available:false,title:state.title,kind:state.mode};
}
function register(){
 if(typeof window.wallpaperRegisterAudioListener!=='function')return;
 try{
  state.expectedSystem=true;state.mode='system';state.title='System audio';state.system=new Float32Array(64);
  window.wallpaperRegisterAudioListener(function(samples){
   if(!samples||samples.length<128)return;
   for(var i=0;i<64;i++)state.system[i]=Math.max(0,Math.min(1,Math.max(samples[i]||0,samples[i+64]||0)));
   state.systemAt=performance.now();
  });
  emit();
 }catch(_){state.expectedSystem=false;state.mode='none';state.title='';}
}
window.VoyagerAudio={sample:sample,demo:demo,file:file,toggle:toggle,fallback:fallback,state:function(){return {title:state.title,mode:state.mode,paused:state.paused,wallpaper:state.expectedSystem};}};
register();
if(state.expectedSystem&&typeof window.wallpaperRegisterMediaPropertiesListener==='function'){
 try{
  window.wallpaperRegisterMediaPropertiesListener(function(e){
   var title=typeof (e&&e.title)==='string'?e.title.trim().slice(0,120):'';
   var artist=typeof (e&&e.artist)==='string'?e.artist.trim().slice(0,100):'';
   state.systemTitle=title ? title+(artist?' · '+artist:'') : '';
   if(state.mode==='system'){state.title=state.systemTitle||'System audio';emit();}
  });
 }catch(_){}
}
window.addEventListener('pagehide',function(){if(state.url) URL.revokeObjectURL(state.url);});
})();
