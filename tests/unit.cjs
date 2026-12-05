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
test('Known 120 BPM bass pulses produce onsets, tempo and local thrust, not topology',()=>{
 const f=new Flight();let max=1;
 for(let i=0;i<600;i++){
  const bins=Array.from({length:64},(_,k)=>.02+(k<9?.74:0)*Math.exp(-(i%30)/2));
  f.update(1/60,{available:true,bins,kind:'fixture'});max=Math.max(max,f.gesture.drive);
 }
 assert.equal(f.bpm,120);assert(f.beats>=16&&f.beats<=20);assert(max>.18);assert.equal(f.field.changes,0);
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
test('Three minutes of an unpitched beat moves the engines but never transforms the field',()=>{
 const {Choreography,ChaseCamera}=require('../flight.js');
 const g=new Choreography(),calm=new ChaseCamera(),driven=new ChaseCamera();
 let max=0; const zero=[0,0,0,0,0];
 for(let i=0;i<60*180;i++){
  const t=i/60,hit=i%30===0;
  g.update(1/60,{onset:hit,period:.5,strength:.85,field:{progress:1,changes:0}});
  assert.deepEqual([g.bloom,g.fold,g.spin,g.zoom,g.diagonal],zero);
  assert.deepEqual(driven.update({t,kick:hit?1:0,warp:2+g.localBeat,arc:g.drive,distance:20*t},1/60).eye,
   calm.update({t,kick:0,warp:1,arc:0,distance:4*t},1/60).eye);
  max=Math.max(max,g.localBeat);
 }
 assert.equal(g.hitCount,360);assert.equal(g.accentCount,0);assert(max>.39);
 console.log(JSON.stringify({seconds:180,localOnsets:g.hitCount,structuralEvents:g.accentCount,maxLocalLight:max}));
});
test('One tonal gesture is independent of beat and follows a bounded path',()=>{
 const {Choreography}=require('../flight.js'), a=new Choreography(), b=new Choreography(), r=new Choreography();
 const ranges=Array.from({length:5},()=>[1,-1]);let weakest=0,peak=0,last=0;
 let d=0;
 for(let i=0;i<=360;i++){
  const field={changes:1,direction:-1,evidence:.84,progress:i/360};
  a.update(1/120,{field,onset:i%60===0,period:.5,strength:.8});
  b.update(1/120,{field,onset:false});
  r.update(1/120,{field,onset:false},{reduced:true});
  const k=['bloom','fold','spin','zoom','diagonal'];
  for(let j=0;j<k.length;j++){
   const v=a[k[j]],span=ranges[j];assert.equal(v,b[k[j]]);span[0]=Math.min(span[0],v);span[1]=Math.max(span[1],v);
  }
  weakest=Math.max(weakest,Math.abs(r.spin));peak=Math.max(peak,Math.abs(a.spin));
  assert(a.splitPhase>=last);last=a.splitPhase;
 }
 assert(ranges[0][1]>.42 && ranges[1][1]>.30 && ranges[2][0]<-.31);
 assert(ranges[3][0]<-.10 && ranges[3][1]>.10 && ranges[4][1]>.38);
 assert(weakest<peak*.4);
 console.log(JSON.stringify({geometry:ranges,beatToGeometry:0,reducedRotation:weakest}));
});
test('Hold evidence ignores short wrong pitches and session seeds generate diverse geometry',()=>{
 const {HarmonicField,grammar}=require('../harmonics.js');
 const s=n=>({available:true,tone:{pitch:n,chroma:Array.from({length:12},(_,i)=>i===n%12?.72:i===(n+7)%12?.28:0),confidence:1}});
 const a=new HarmonicField(34),b=new HarmonicField(35);
 for(let i=0;i<360;i++){a.update(1/60,s(52),{},{});b.update(1/60,s(52),{},{});}
 assert.equal(a.changes,1);assert.notDeepEqual(a.topologyNew,b.topologyNew);
 const fixed=a.topologyNew.slice();
 for(let group=0;group<24;group++){
  for(let i=0;i<10;i++)a.update(1/60,s(68),{},{});
  for(let i=0;i<42;i++)a.update(1/60,s(52),{},{});
 }
 assert.equal(a.changes,1);assert.deepEqual(a.topologyNew,fixed);
 for(let i=0;i<180;i++)a.update(1/60,s(64),{},{});
 assert.equal(a.changes,2);assert.notDeepEqual(a.topologyNew,fixed);
 const variants=Array.from({length:256},(_,i)=>grammar(i,s(59).tone.chroma,59).v.map(x=>x.toFixed(3)).join(','));
 assert.equal(new Set(variants).size,256);
});
