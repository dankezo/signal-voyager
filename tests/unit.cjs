const assert=require('node:assert/strict'),{test}=require('node:test');
const {make}=require('../ship.js'),{Flight}=require('../flight.js');
test('Ship is a deterministic, volumetric original mesh',()=>{
 const s=make(9);assert(s.triangles>1500);assert.equal(s.data.length,s.triangles*30);assert.equal(s.jets.length,2);
 for(let i=0;i<s.data.length;i+=10){
  assert([...s.data.subarray(i,i+10)].every(Number.isFinite));assert(Math.abs(Math.hypot(...s.data.subarray(i+3,i+6))-1)<1e-6);
 }
 for(let k=0;k<3;k++){const v=[];for(let i=k;i<s.data.length;i+=10)v.push(s.data[i]);assert(Math.max(...v)-Math.min(...v)>[6,1,6][k]);}
 assert.deepEqual(make(9).data,s.data);assert.notDeepEqual(make(4).data,s.data);
});
test('Silence coasts without fabricated beats',()=>{
 const f=new Flight();for(let i=0;i<21*60;i++)f.update(1/60);
 assert.equal(f.beats,0);assert(f.distance>50);assert.equal(f.field.changes,0);
});
test('Known 120 BPM bass pulses produce onsets, tempo and thrust',()=>{
 const f=new Flight();let max=1;
 for(let i=0;i<600;i++){
  const bins=Array.from({length:64},(_,k)=>.02+(k<9?.74:0)*Math.exp(-(i%30)/2));
  f.update(1/60,{available:true,bins,kind:'fixture'});max=Math.max(max,f.warp);
 }
 assert.equal(f.bpm,120);assert(f.beats>=16&&f.beats<=20);assert(max>1.4);assert.equal(f.field.changes,0);
});
test('Rear chase is critically damped and ignores impulsive kick zoom',()=>{
 const {ChaseCamera,spring}=require('../flight');
 const rig=new ChaseCamera();let old,maxStep=0,maxBank=0;
 for(let i=0;i<600;i++){
  const pulse=i%30===0?1:0;
  const c=rig.update({distance:i*.06,warp:1.1+2*pulse,pulse},1/60);
  assert(c.eye[2]<-14,'camera stays behind the engine axis');
  if(old)maxStep=Math.max(maxStep,Math.hypot(...c.eye.map((n,k)=>n-old.eye[k])));
  maxBank=Math.max(maxBank,Math.abs(c.roll));
  old=c;
 }
 assert(maxStep<.025,'kick cannot snap camera');
 assert(maxBank<.114,'bank is restrained');
 const a={value:0,velocity:0},b={value:0,velocity:0};
 for(let i=0;i<30;i++)spring(a,1,1/60,.4);
 for(let i=0;i<60;i++)spring(b,1,1/120,.4);
 assert(Math.abs(a.value-b.value)<1e-10,'smoothing matches elapsed time rather than frame count');
});

const {MotionLanes}=require('../flight.js');
test('Motion layers respond separately to bass, mid, treble and kick',()=>{
 const band=(l,r)=>({available:true,bins:Array.from({length:64},(_,i)=>i>=l&&i<r?.83:0)});
 const run=(source)=>{const lanes=new MotionLanes();for(let i=0;i<80;i++)lanes.update(1/60,source,0);return lanes;};
 const b=run(band(4,15));assert(b.bass>.50);assert.equal(b.mid+b.treble+b.spark+b.kick,0);
 const m=run(band(24,42));assert(m.mid>.60);assert.equal(m.bass+m.treble+m.spark+m.kick,0);
 const s=run(band(51,61));assert(s.treble>.60);assert.equal(s.bass+s.mid+s.spark+s.kick,0);
 const lanes=run(band(0,0));lanes.update(1/60,band(51,61),0);
 assert(lanes.spark>.75);assert.equal(lanes.bass+lanes.mid+lanes.kick,0);
 const sparkle=lanes.spark;lanes.update(.12,band(51,61),0);assert(lanes.spark<sparkle);
 const k=run(band(0,0));k.update(1/60,band(0,0),.8);
 assert.equal(k.kick,.8);assert.equal(k.bass+k.mid+k.treble+k.spark,0);
});

test('Pitch evidence reweaves differently over an identical rhythmic bed',()=>{
 const {spectrum}=require('../harmonics.js');
 const rate=48000,N=8192,res=rate/N;
 const extract=(notes)=>{
  const wave=Float64Array.from({length:N},(_,i)=>(.5-.5*Math.cos(i*Math.PI*2/(N-1)))*
   notes.reduce((v,n,j)=>v+(.28-j*.035)*Math.sin(2*Math.PI*440*Math.pow(2,(n-69)/12)*i/rate),0));
  const db=new Float32Array(N/2).fill(-110);
  for(let b=14;b<=410;b++){
   const a=2*Math.PI*b/N;
   let zr=0,zi=0,c=1,s=0,cr=Math.cos(a),si=Math.sin(a);
   for(let i=0;i<N;i++){zr+=wave[i]*c;zi+=wave[i]*s;const cc=c*cr-s*si;s=c*si+s*cr;c=cc;}
   db[b]=20*Math.log10(Math.max(1e-12,Math.hypot(zr,zi)*4/N));
  }
  return spectrum(db,res);
 };
 const first=extract([57,60,64]),second=extract([62,66,69]);
 assert(Math.abs(first.pitch-57)<.16);assert(Math.abs(second.pitch-62)<.16);
 assert(first.chroma[9]>.30 && second.chroma[2]>.30);
 const one=new Flight(),two=new Flight();
 function run(f,tone,start,length){for(let i=start;i<start+length;i++){
  const tap=.70*Math.exp(-(i%30)/2);
  const bins=Array.from({length:64},(_,n)=>.02+(n<9?tap:0));
  f.update(1/60,{available:true,bins,tone,kind:'chord-fixture'});
 }}
 run(one,first,0,60*13);run(two,first,0,60*13);
 assert.deepEqual(one.field.to,two.field.to);assert.equal(one.field.changes,1);
 const stable=one.field.current.slice();
 run(one,first,60*13,60*29);run(two,second,60*13,60*29);
 assert.equal(one.beats,two.beats);
 assert.equal(one.field.changes,1,'same pitch and beat must never select a timed scene');
 assert.equal(two.field.changes,2);
 assert.deepEqual(one.field.current,stable);assert.notDeepEqual(two.field.current,stable);
 const synth={start:first.pitch,target:second.pitch,heldChanges:one.field.changes,movingChanges:two.field.changes,matchingOnsets:one.beats};
 console.log(JSON.stringify(synth));
});
test('A 120 BPM motif drives separate eased, bounded gestures rather than camera shake',()=>{
 const {Choreography,ChaseCamera}=require('../flight.js');
 const g=new Choreography(), calm=new ChaseCamera(), driven=new ChaseCamera();
 let last=[0,0,0,0,0],largestFrameDelta=0;
 let minZoom=1,maxZoom=-1,biggestTwist=0,biggestDiagonal=0,burstMax=0,foldMax=0;
 for(let i=0;i<480;i++){
  const t=i/120,hit=i%60===0;
  g.update(1/120,{onset:hit,period:.5,strength:.85,harmony:t<1.95?1:2});
  const values=[g.bloom,g.fold,g.spin,g.zoom,g.diagonal];
  largestFrameDelta=Math.max(largestFrameDelta,...values.map((x,j)=>Math.abs(x-last[j])));last=values;
  minZoom=Math.min(minZoom,g.zoom);maxZoom=Math.max(maxZoom,g.zoom);
  biggestTwist=Math.max(biggestTwist,Math.abs(g.spin));biggestDiagonal=Math.max(biggestDiagonal,g.diagonal);
  burstMax=Math.max(burstMax,g.bloom);foldMax=Math.max(foldMax,g.fold);
  assert.deepEqual(driven.update({t,kick:hit?1:0,warp:2+g.zoom,arc:g.bloom,distance:20*t},1/120).eye,
   calm.update({t,kick:0,warp:1,arc:0,distance:4*t},1/120).eye);
 }
 assert(g.accentCount>=2&&g.hitCount===8);
 assert(minZoom<-.09&&maxZoom>.15&&biggestTwist>.21&&biggestDiagonal>.30);
 assert(burstMax>.38&&foldMax>.38&&largestFrameDelta<.15);
 console.log(JSON.stringify({minZoom,maxZoom,biggestTwist,biggestDiagonal,burstMax,foldMax,largestFrameDelta,cameraPulseDelta:0}));
 for(let i=0;i<360;i++)g.update(1/120,{onset:false,harmony:2});
 assert.deepEqual([g.bloom,g.fold,g.spin,g.zoom,g.diagonal],[0,0,0,0,0]);
});
test('Reduced motion lowers geometry travel without fabricating accents',()=>{
 const {Choreography}=require('../flight.js'), normal=new Choreography(), reduced=new Choreography();
 let maxA=0,maxB=0;
 for(let i=0;i<180;i++){
  const e={onset:i===0,period:.58,strength:1,harmony:0};
  normal.update(1/60,e);reduced.update(1/60,e,{reduced:true});
  maxA=Math.max(maxA,Math.abs(normal.spin));maxB=Math.max(maxB,Math.abs(reduced.spin));
 }
 assert.equal(reduced.accentCount,1);assert(maxB<maxA*.52);
});
