(function () {
'use strict';
var state={context:null, analyser:null, gains:null, node:null, media:null, element:null, url:null, system:null, systemAt:-Infinity, expectedSystem:false, systemTitle:'', title:'', mode:'none', paused:false, frequencies:null, waveAnalyser:null, fullWave:null, kickAnalyser:null, kickWave:null, spans:null};
var bins=new Float32Array(64);
function emit(error){window.dispatchEvent(new CustomEvent('voyager:audio',{detail:{title:state.title,mode:state.mode,paused:state.paused,error:error||''}}));}
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function rms(a){
 var sum=0;for(var i=0;i<a.length;i++)sum+=a[i]*a[i];return unit(Math.sqrt(sum/a.length));
}
function setup(){
 if(state.context)return state.context;
 var Ctx=window.AudioContext||window.webkitAudioContext;
 if(!Ctx)throw Error('Web Audio is not available.');
 var c=new Ctx();state.context=c;
 // Short FFT with almost no extra averaging so the flight detector sees onsets.
 var a=c.createAnalyser();a.fftSize=2048;a.smoothingTimeConstant=.08;
 var g=c.createGain();g.gain.value=.78;g.connect(a);a.connect(c.destination);state.gains=g;state.analyser=a;
 state.frequencies=new Float32Array(a.frequencyBinCount);
 var resolution=c.sampleRate/a.fftSize;
 state.detailSpans=[[45,165],[360,2150],[2850,11200]].map(function([lo,hi]){
  return [Math.max(1,Math.ceil(lo/resolution)),Math.min(a.frequencyBinCount,Math.floor(hi/resolution)+1)];
 });
 state.detailBands=new Float32Array(3);
 state.spans=Array.from({length:bins.length},function(_,i){
  var lo=Math.max(1,Math.min(a.frequencyBinCount-1,Math.floor(26*Math.pow(260,i/bins.length)/resolution)));
  var hi=Math.max(lo+1,Math.min(a.frequencyBinCount,Math.ceil(26*Math.pow(260,(i+1)/bins.length)/resolution)));
  return [lo,hi];
 });
 // Parallel sensing only; the four filters never color the audible signal.
 // AnalyserNode can measure its input without a connection to the output.
 var pitch=c.createAnalyser();pitch.fftSize=8192;pitch.smoothingTimeConstant=.25;
 g.connect(pitch);state.pitchAnalyser=pitch;state.pitchDb=new Float32Array(pitch.frequencyBinCount);
 state.pitchAt=-Infinity;state.tone=null;
 var low=c.createAnalyser();
 low.fftSize=Math.max(128,Math.min(4096,Math.pow(2,Math.round(Math.log2(c.sampleRate*.024)))));
 low.smoothingTimeConstant=0;
 state.kickAnalyser=low;state.kickWave=new Float32Array(low.fftSize);
 var wave=c.createAnalyser();wave.fftSize=low.fftSize;g.connect(wave);
 state.waveAnalyser=wave;state.fullWave=new Float32Array(wave.fftSize);
 var last=g;
 [['highpass',34],['highpass',34],['lowpass',145],['lowpass',145]].forEach(function(spec){
  var f=c.createBiquadFilter();
  f.type=spec[0];f.frequency.value=spec[1];f.Q.value=-3.0103; // Butterworth Q ~= 0.707 for these filter types.
  last.connect(f);last=f;
 });
 last.connect(low);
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
var desktop={selected:false,status:'off',at:-Infinity,bands:new Float32Array(64),rms:0,kick:0};
function outputBridge(){
 var w=window.chrome&&window.chrome.webview;
 return window.VoyagerNative===true&&w&&typeof w.postMessage==='function'?w:null;
}
function stopOutput(){
 if(!desktop.selected)return;
 desktop.selected=false;desktop.status='off';desktop.at=-Infinity;
 var w=outputBridge();if(w)w.postMessage('signal-voyager:system-audio-off');
}
function toggleOutput(){
 var w=outputBridge();if(!w)return;
 if(desktop.selected){stopOutput();fallback();return;}
 release();desktop.selected=true;desktop.status='starting';desktop.at=-Infinity;
 state.mode='desktop';desktop.tone=null;state.title='Windows output (local only)';state.paused=false;
 w.postMessage('signal-voyager:system-audio-on');emit();
}
function attachOutput(){
 var w=outputBridge();
 if(!w||typeof w.addEventListener!=='function')return;
 w.addEventListener('message',function(event){
  var e=event.data;if(!e||e.type!=='voyager-system'||!desktop.selected)return;
  if(e.status==='off'){desktop.selected=false;desktop.status='off';desktop.at=-Infinity;fallback();return;}
  var prev=desktop.status;desktop.status=e.status;
  if(e.status==='active'&&Array.isArray(e.bands)&&e.bands.length===64){
   for(var i=0;i<64;i++)desktop.bands[i]=unit(e.bands[i]);
   desktop.rms=unit(e.rms);desktop.kick=unit(e.kickLevel);desktop.at=performance.now();
   desktop.detailBands=Array.isArray(e.detailBands)&&e.detailBands.length===3 ? e.detailBands.map(unit) : null;
   const t=e.tone;
   desktop.tone=t&&Array.isArray(t.chroma)&&t.chroma.length===12&&Number.isFinite(t.pitch)?
    {pitch:t.pitch,confidence:unit(t.confidence),chroma:t.chroma.map(unit)}:null;
  }else{desktop.at=-Infinity;}
  if(prev!==desktop.status){
   state.title=e.status==='active'?'Windows output (local only)':
    e.status==='listening'?'Listening for Windows audio':
    e.status==='starting'?'Connecting to Windows audio':'Windows audio output unavailable';
   emit();
  }
 });
}
attachOutput();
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
   // A quick 127 -> 52 Hz pitch glide leaves a real low-band attack for the sensors.
   var kick=.52*Math.sin(tau*(52*q+(75/36)*(1-Math.exp(-q*36))))*Math.exp(-q*16)*Math.min(1,q*420);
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
  stopOutput();var c=setup();await c.resume();release();var start=c.createBufferSource();start.buffer=sound(c);start.loop=true;start.connect(state.gains);state.node=start;state.mode='demo';state.title='Beacon Loop · 95 BPM';state.paused=false;start.start();emit();
 }catch(e){fallback();emit(e.message);}
}
async function file(f){
 if(!f)return;
 try{
  stopOutput();var c=setup();await c.resume();release();
  var el=new Audio();state.element=el;el.loop=true;el.preload='auto';state.url=URL.createObjectURL(f);el.src=state.url;
  var media=c.createMediaElementSource(el);media.connect(state.gains);state.media=media;state.title=f.name;state.mode='file';state.paused=false;
  await el.play();emit();
 }catch(e){fallback();emit('This browser could not play the selected audio. Try a WAV or MP3 file.');}
}
async function toggle(){
 try{
  if(state.mode==='desktop'){toggleOutput();return;}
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
 if(state.mode==='desktop'&&desktop.status==='active'&&performance.now()-desktop.at<500){
  bins.set(desktop.bands);return {bins:bins,available:desktop.rms>.0002,kind:'desktop',title:state.title,rms:desktop.rms,kickLevel:desktop.kick,tone:desktop.tone,detailBands:desktop.detailBands};
 }
 if(state.mode==='system'&&state.system&&performance.now()-state.systemAt<750){
   for(var i=0;i<bins.length;i++)bins[i]=state.system[i];
   return {bins:bins,available:true,title:state.title,kind:state.mode};
 }
 if(state.analyser&&!state.paused&&(state.mode==='demo'||state.mode==='file')&&state.context.state==='running'){
  state.analyser.getFloatFrequencyData(state.frequencies);
  var a=state.frequencies, spans=state.spans;
  for(var m=0;m<bins.length;m++){
   var peak=-Infinity,span=spans[m];
   for(var p=span[0];p<span[1];p++)peak=Math.max(peak,a[p]);
   // Fixed reference, not automatic gain: an unchanged tone yields unchanged
   // readings, quiet material gets usable headroom, and a loud attack still rises.
   bins[m]=Math.pow(unit((peak+82)/74),1.28);
  }
  for(var i=0;i<3;i++){
   var sum=0,span=state.detailSpans[i];
   for(var j=span[0];j<span[1];j++)if(a[j]>-96)sum+=Math.pow(10,a[j]/10);
   // A sum across physical frequency bins, independent of display spectrum.
   state.detailBands[i]=unit(1.65*Math.sqrt(sum));
  }
  var now=performance.now();
  if(window.VoyagerHarmonics&&(now-state.pitchAt>85)){
   state.pitchAnalyser.getFloatFrequencyData(state.pitchDb);
   state.tone=window.VoyagerHarmonics.spectrum(state.pitchDb,state.context.sampleRate/8192);
   state.pitchAt=now;
  }
  state.waveAnalyser.getFloatTimeDomainData(state.fullWave);
  state.kickAnalyser.getFloatTimeDomainData(state.kickWave);
  return {bins:bins,available:true,title:state.title,kind:state.mode,
   rms:rms(state.fullWave),kickLevel:rms(state.kickWave),tone:state.tone,detailBands:state.detailBands};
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
window.VoyagerAudio={sample:sample,demo:demo,file:file,toggle:toggle,toggleOutput:toggleOutput,fallback:fallback,state:function(){return {title:state.title,mode:state.mode,paused:state.paused,wallpaper:state.expectedSystem,desktop:desktop.selected};}};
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
window.addEventListener('pagehide',function(){stopOutput();if(state.url) URL.revokeObjectURL(state.url);});
})();
