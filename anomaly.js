/* Phase Garden: folded caustic field and time-delayed shockfront. Original GLSL. */
(function(root){
'use strict';
root.VoyagerAnomaly={glsl:`
vec3 sgWarp(vec3 x){
 float z=x.z, curl=.24*sin(z*.19)+.16*cos(z*.137+variant*.19);
 x.xy=spin(curl)*x.xy;
 x.x+=sin(z*.29+seconds*.12)*1.15;
 x.y+=cos(z*.22-seconds*.09)*.91;
 return x;
}
vec3 sgPrism(float t){
 return .47+.46*cos(6.2831853*(vec3(.01,.20,.45)+t));
}
float sgFold(vec2 x){
 float a=atan(x.y,x.x),r=length(x);
 float lobes=6.5+.5*cos(floor(variant)*.59);
 return r-(3.7+.61*cos(lobes*a)+.28*sin(2.*lobes*a));
}
float sgSpike(float x,float sharp){ return exp(-abs(x)*sharp); }
vec3 phaseGarden(vec2 screen,vec3 ray){
 vec3 bg=starSky(screen,vec3(.008,.006,.027));
 float base=distance*.73;
 float drift=seconds*.104;
 vec3 accum=vec3(0.); float pass=1.;
 int layers=tier==0?13:(tier==2?26:20);
 float gap=2.45;
 float z0=ceil((base+1.4)/gap)*gap;
 float cue=exp(-min(phraseAge,7.)*.83)*strike;
 for(int i=0;i<26;i++){
  if(i>=layers||pass<.018)break;
  float z=z0+float(i)*gap,t=(z-base)/max(.25,ray.z);
  vec3 w=sgWarp(vec3(ray.xy*t,z));
  float id=floor(z/gap),seed=h(vec3(id,variant,29.));
  vec2 q=w.xy*spin(.35*seed+drift+z*.092);
  float r=length(q);
  if(r>14.)continue;
  float a=atan(q.y,q.x);
  float localWave=sgSpike(phraseAge-(z-base)*.095+.09*sin(a*7.+id),5.)*strike;
  float shear=.28*sin(q.y*.91+id)+.32*cos(q.x*.7-z*.17)+localWave*.31*cos(8.*a);
  float petal=sgFold(q)+shear;
  float offset=.22*sin(a*13.+id*.40)+.12*sin(r*2.1-z*.32);
  float darkGlass=smoothstep(-.25,-.05,petal)*(1.-smoothstep(.10,.68,petal));
  float crest=sgSpike(petal+offset,17.-clamp(t*.12,0.,8.));
  float threads=sgSpike(sin(r*1.93+2.6*sin(a*3.0+z*.14)+z*.23),12.);
  threads*=sgSpike(petal-1.0,1.65);
  float filament=pow(.5+.5*cos(9.*a+z*.14+drift),8.);
  float shards=sgSpike(petal+1.0+.23*sin(a*4.-z*.65),15.)*filament;
  vec3 prism=sgPrism(seed*.39+sin(a*1.85+z*.17)*.12+localWave*.18+z*.011);
  prism=mix(prism,mix(vec3(.16,.66,.83),accent,.37),.23);
  float veil=darkGlass*(.06+.16*noise3(w*.38+seed));
  float glow=(.14*crest+.057*shards+.11*threads)*(1.0+.57*localWave+.12*cue);
  accum+=pass*prism*glow*exp(-t*.043);
  accum+=pass*veil*prism*.18;
  pass*=1.-min(.30,veil+crest*.065);
 }
 // Behind the sliced lattice: depth-weighted silk and faint arc light.
 float silk=fb(vec3(screen*2.19,drift+variant*.14));
 float sheet=exp(-abs(screen.y-.19*sin(screen.x*2.8+drift))*3.9);
 vec3 atmosphere=mix(vec3(.021,.005,.072),vec3(.045,.10,.24),silk)*sheet;
 return bg*pass+atmosphere+accum;
}
float anomalyContour(vec2 p,float expansion,float twist){
 float a=atan(p.y,p.x),r=length(p*vec2(.93,1.17));
 float wrinkle=(.058*cos(5.*a+twist)+.027*sin(11.*a-twist*1.7)+.015*cos(23.*a+twist*.54));
 return r-expansion*(1.+wrinkle);
}
`};
})(window);
