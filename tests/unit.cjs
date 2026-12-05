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
 assert.equal(f.beats,0);assert(f.distance>50);assert.equal(f.scene,1);assert(f.transition<1);
});
test('Known 120 BPM bass pulses produce onsets, tempo and thrust',()=>{
 const f=new Flight();let max=1;
 for(let i=0;i<600;i++){
  const bins=Array.from({length:64},(_,k)=>.02+(k<9?.74:0)*Math.exp(-(i%30)/2));
  f.update(1/60,{available:true,bins,kind:'fixture'});max=Math.max(max,f.warp);
 }
 assert.equal(f.bpm,120);assert(f.beats>=16&&f.beats<=20);assert(max>1.4);assert.equal(f.scene,0);
});
test('Manual selection starts then completes transition',()=>{
 const f=new Flight();f.update(.016,{}, {scene:'rift'});
 assert.equal(f.scene,2);assert.equal(f.from,0);assert(f.transition<.01);
 for(let i=0;i<220;i++)f.update(1/60,{}, {scene:'rift'});
 assert.equal(f.transition,1);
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

test('Dwell can be extended and never cuts before the configured time',()=>{
 const f=new Flight();
 for(let i=0;i<89*60;i++)f.update(1/60,{}, {dwell:90});
 assert.equal(f.scene,0);
 for(let i=0;i<2*60;i++)f.update(1/60,{}, {dwell:90});
 assert.equal(f.scene,1);
});

test('The current atlas starts in Signal Matrix and never routes to a planet',()=>{
 const {order}=require('../flight.js');
 assert.equal(order[0],'matrix');
 assert.deepEqual([...order],['matrix','crystal','rift','gate','garden','nebula']);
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
