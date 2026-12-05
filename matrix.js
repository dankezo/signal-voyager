/* Matrix // a traversable, double-sided procedural city, with no scene assets.
   The ray walks indexed X/Z cells and intersects exact 3D solids inside them. */
(function(root){
'use strict';
const glsl=`
vec4 mxBox(vec3 ro,vec3 ray,vec3 iv,vec3 c,vec3 b,float bevel){
  vec3 off=ro-c;
  vec3 a=(-b-off)*iv, z=(b-off)*iv;
  vec3 lo=min(a,z),hi=max(a,z);
  float enter=max(max(lo.x,lo.y),lo.z),exit=min(min(hi.x,hi.y),hi.z);
  if(exit<max(enter,.020)) return vec4(0.,0.,0.,1.e5);
  vec3 n=enter==lo.x?vec3(-sign(ray.x),0,0):enter==lo.y?vec3(0,-sign(ray.y),0):vec3(0,0,-sign(ray.z));
  // Chamfer the upper/lower long edges. Even the foreground highlights belong
  // to separate physical faces, rather than a texture border.
  for(int j=0;j<4;j++){
    vec2 s=vec2(j<2?-1.:1.,j%2==0?-1.:1.);
    vec3 p=vec3(s,0.);
    float edge=b.x+b.y-bevel, d=dot(ray,p), r=edge-dot(off,p);
    if(abs(d)<.00001){if(r<0.)return vec4(0.,0.,0.,1.e5);continue;}
    float t=r/d;
    if(d<0.&&t>enter){enter=t;n=p*.70710678;}
    if(d>0.)exit=min(exit,t);
  }
  if(enter<.02||enter>exit)return vec4(0.,0.,0.,1.e5);
  return vec4(n,enter);
}
float mxEnvelope(float dz){
  // One reconfiguration crest moves away from the viewer after each kick.
  float t=max(0.,beatAge);
  float center=3.4+t*46.;
  float k=max(clamp(kick,0.,1.),.70*clamp(pulse,0.,1.));
  float front=exp(-pow((dz-center)/(4.3+t*4.6),2.0));
  float follower=exp(-pow((dz-center+7.2)/(6.8+t*4.3),2.0))*.30;
  return (front+follower)*k*exp(-t*.63);
}
float mxCylinder(vec3 ro,vec3 ray,vec2 radius){
  vec2 o=ro.xy/radius,d=ray.xy/radius;
  float A=dot(d,d), B=dot(o,d);
  if(A<.000001)return 1.e5;
  return (-B+sqrt(max(0.,B*B-A*(dot(o,o)-1.))))/A;
}

vec2 mxMechanicalPanel(vec2 st,float token,float aa){
  vec2 tile=fract(st);
  float rail=1.-smoothstep(.018,.065+aa,min(abs(tile.x-.106),abs(tile.x-.89)));
  float trans=1.-smoothstep(.019,.060+aa,min(abs(tile.y-.103),abs(tile.y-.887)));
  // Physical rows of cooling fins; no letters, pseudo-code or HUD in world-space.
  float fin=pow(.5+.5*cos(tile.y*31.4159+token*.08),10.);
  float slot=smoothstep(.24,.32,tile.x)*(1.-smoothstep(.68,.76,tile.x))*
       smoothstep(.21,.26,tile.y)*(1.-smoothstep(.72,.77,tile.y));
  return vec2(fin*slot,max(rail,trans));
}

vec3 mxHousing(vec3 q,vec3 n,float d,float z0,float tierSeed){
  vec2 radii=vec2(17.9,10.7);
  float th=atan(q.y/radii.y,q.x/radii.x)/6.2831853;
  vec2 uv=vec2(th*24.98,q.z*.159);
  float gate=floor(uv.y);
  float rib=1.-smoothstep(.013,.057,abs(fract(uv.y+.15)-.15));
  float scale=.43+smoothstep(5.,74.,d);
  vec2 panel=mxMechanicalPanel(vec2(uv.x,uv.y),tierSeed+variant,.029*scale);
  float slots=pow(.5+.5*cos(th*125.6637+.23*sin(uv.y*.57)),8.);
  float saddle=step(.27,cos(th*25.1327));
  float mainRail=1.-smoothstep(.009,.037,abs(fract(th*4.0+.023)-.5));
  float chamber=mix(.24,1.,smoothstep(.05,.38,cos(q.z*.043+variant*.028+motionMid*.80)));
  float inlays=pow(.5+.5*cos(q.z*.107+th*12.5663),4.);
  float floorMask=smoothstep(-.27,-.11,-n.y), overhead=smoothstep(.12,.29,n.y);
  float surge=mxEnvelope(q.z-z0);
  float colorCode=h(vec3(floor(uv.x),floor(gate*.40),tierSeed));
  float vents=pow(.5+.5*cos(q.z*1.9+.22*sin(q.z*.34)),9.)*saddle;
  float xLight=.18+.21*cos(th*6.28318+.1)+.17*cos(th*12.56637-1.4);
  vec3 ink=vec3(.012,.017,.031)+vec3(.027,.047,.074)*xLight;
  vec3 mint=mix(vec3(.037,.53,.42),accent,.30);
  vec3 brass=vec3(.90,.36,.079);
  vec3 lamp=mix(mint,brass,step(.77,colorCode));
  float schedule=pow(.5+.5*cos(q.z*.193-th*37.699-seconds*.99),6.);
  float deep=exp(-d*.0085), detail=exp(-d*.028);
  vec3 steel=ink*(.39+.36*slots)+vec3(.022,.037,.061)*(1.-saddle)*(.4+.6*n.y*n.y);
  steel+=vec3(.046,.031,.022)*overhead*.36*(.63+.37*inlays);
  steel*=.84+.37*floorMask;
  steel+=lamp*(panel.x*.047+panel.y*.061+vents*.029)*detail;
  steel+=mix(mint,vec3(.16,.24,.78),.31)*(mainRail*.147+rib*(.063+chamber*.035))*deep;
  steel+=brass*inlays*overhead*chamber*(mainRail*.114+panel.y*.055)*deep;
  steel+=lamp*surge*(.20*panel.y+.37*mainRail+.13*rib+.052*schedule)*deep;
  return steel + mint*mainRail*schedule*.13*deep;
}

vec2 mxStation(vec2 xy, float id, float z, float w, float seed, float slot){
  // Rib stations have different job silhouettes. The aperture remains fixed
  // on the flight axis; the turbine vanes slide outward at the kick wave.
  vec2 e=xy/vec2(17.9,10.7);
  float r=length(e);
  float a=atan(e.y,e.x);
  float turn=.12*cos(id*.49)+.18*sin(seconds*.047+.32*id)+w*.16+motionMid*.115*sin(id*.81);
  float fold=a+turn;
  float rotor=sin(fold*(slot<.31?5.:8.)+r*(5.6+4.6*slot));
  float idle=pow(.5+.5*cos(a*3.+id*.66),3.);
  rotor+=.23*idle;
  float turbine=smoothstep(.08,.42,rotor);
  float aperture=.47+.22*seed+w*.14+motionBass*.090;
  float flange=1.-smoothstep(.898,.966,r);
  float arm=(.91-.095*turbine-r)*(.17+.21*slot);
  float v=r-aperture+arm;
  float shutter=step(.52,slot);
  vec2 f=spin(turn*.81)*xy;
  float spring=abs(f.y-(f.x>0.?1.:-1.)*(3.3-.092*f.x*f.x));
  float sideJaw=(1.-smoothstep(.17,.31,spring))*
     smoothstep(5.2+w*2.2,6.9+w*2.2,abs(f.x))*(1.-smoothstep(14.9,16.2,abs(f.x)));
  float lip=1.-smoothstep(.025,.082,abs(v-.027));
  float notch=pow(.5+.5*cos(fold*16.+seed*6.283),4.);
  float structure=smoothstep(0.,.019,v)*flange*(.24+.76*turbine);
  structure=mix(structure,sideJaw*.97,shutter);
  lip=max(lip*turbine*flange*(1.-shutter),sideJaw*.65*shutter);
  return vec2(structure,lip*(.73+.27*notch));
}

vec3 matrixLite(vec2 p,vec3 ray){
  // Original procedural safety renderer. Analytical shell and fewer stations.
  float z=mod(distance,16384.);
  vec3 ro=vec3(.12*sin(z*.041),0.,z);
  vec2 span=vec2(19.8,11.6);
  float wall=mxCylinder(ro,ray,span),far=185.;
  float end=min(wall,far);
  vec3 q=ro+ray*end;
  float angle=atan(q.y/span.y,q.x/span.x);
  float rail=pow(.5+.5*cos(angle*8.),25.);
  float crossRib=pow(.5+.5*cos(q.z*.38),14.);
  float wave=mxEnvelope(q.z-z);
  vec3 mint=mix(vec3(.11,.40,.48),accent,.35),bronze=vec3(.64,.24,.07);
  vec3 mist=vec3(.009,.019,.039)+mint*.093*exp(-length(p)*2.);
  vec3 c=mix(vec3(.018,.032,.054)+mint*(.14*rail+.089*crossRib+.35*rail*wave),mist,1.-exp(-end*.015));
  float cell=floor(z/19.);
  for(int i=0;i<9;i++){
     float station=(cell+float(i))*19.+13., t=(station-z)/ray.z;
     if(t<.7||t>end)continue;
     vec2 x=(ro.xy+ray.xy*t)/span;
     float a=atan(x.y,x.x),r=length(x),h=mxEnvelope(station-z);
     float vane=.52+.44*sin(a*5.0+r*13.+station*.053+motionMid*.85);
     float rim=1.-smoothstep(.017,.063,abs(r-.5-.17*vane-h*.14-motionBass*.08));
     vec3 light=mix(mint,bronze,pow(vane,3.));
     c+=light*rim*(.23+.68*h+motionSpark*.12)*exp(-t*.013);
     if(r>.70+.12*vane+h*.1){c=mix(c,light*.18+vec3(.020,.039,.049),.74*exp(-t*.012));break;}
  }
  return c;
}
vec3 matrixWorld(vec2 p,vec3 ray){
  float z=mod(distance,16384.);
  vec3 ro=vec3(.30*sin(z*.041),.16*cos(z*.049),z);
  vec2 span=vec2(17.9,10.7);
  float wall=mxCylinder(ro,ray,span);
  float far=285.;
  float best=min(far,wall);
  vec3 q=ro+ray*best;
  vec3 iv=vec3(ray.x<0.?-1.:1.,ray.y<0.?-1.:1.,1.)/max(abs(ray),vec3(.00001));
  float airy=exp(-length(p*vec2(.84,1.19))*2.46);
  float lens=exp(-length(p*vec2(.81,1.36))*5.25);
  float tunnelFog=1.-exp(-best*.007);
  vec3 signal=mix(vec3(.079,.20,.31),mix(accent,vec3(.055,.27,.32),.71),.43);
  vec3 mist=vec3(.006,.010,.027)+signal*(.055+.23*airy+.067*lens);
  vec3 color=mist+vec3(.011,.021,.058)*pow(.5+.5*cos(atan(p.y,p.x)*4.),3.)*.21;
  if(wall<far){
    vec3 shellN=normalize(vec3(-q.x/(span.x*span.x),-q.y/(span.y*span.y),0.));
    vec3 shell=mxHousing(q,shellN,best,z,variant);
    color=mix(shell,mist,tunnelFog*.85);
  }
  vec3 core=vec3(0.);

  // Eight continuous horizontal drive rails, seated between each curved shell panel.
  // The inner pair have long exposed damper shafts and larger moving bogies.
  for(int j=0;j<8;j++){
    float index=float(j);
    float a=index*.785398163+.232;
    vec2 direction=vec2(cos(a),sin(a));
    vec3 c=vec3(direction*span*mix(.70,.84,float(j%2)),z+100.);
    vec3 e=vec3(mix(1.23,1.86,float(j%2)),.233+.39*abs(direction.y),101.);
    vec4 v=mxBox(ro,ray,iv,c,e,.14);
    if(v.w<best){
      q=ro+ray*v.w;
      float crest=mxEnvelope(q.z-z);
      float railDepth=exp(-v.w*.018);
      float hatch=1.-smoothstep(.015,.081,abs(fract(q.z*.206+index*.14)-.5));
      float slide=pow(.5+.5*cos(q.z*.28-index*.66-seconds*1.72),14.);
      float trim=1.-smoothstep(.076,.16,abs(abs(q.x-c.x)-e.x*.77));
      vec3 pulseColor=mix(signal,vec3(1.,.44,.10),float(j%2)*.63);
      vec3 plate=mxHousing(q,v.xyz,v.w,z,index*.76);
      color=mix(plate,mist,1.-railDepth)+pulseColor*(hatch*.12+trim*(.077+.34*slide)+slide*crest*.47)*railDepth;
      best=v.w;
    }
  }

  // A single pass over depth stations. The next station is an order of
  // magnitude larger than the ship; spin-vanes and apertures replace voxel blocks.
  float cell=floor(z/17.8);
  for(int i=0;i<17;i++){
    if(i>=11&&tier==0)break;
    float id=cell+float(i);
    float seed=h(vec3(id,variant*.088,12.135));
    float slot=h(vec3(id,variant*.137,9.763));
    float depth=id*17.8+10.9+seed*.82;
    float t=(depth-z)/ray.z;
    if(t<1.1||t>best+1.55)continue;
    vec3 hit=ro+ray*t;
    float wave=mxEnvelope(depth-z);
    vec2 station=mxStation(hit.xy,id,depth,wave,seed,slot);
    float backT=(depth+2.3+.84*seed-z)/ray.z;
    vec2 offset=ro.xy+ray.xy*backT;
    vec2 back=mxStation(offset,id,depth,wave,seed,slot);
    float occ=station.x;
    float inside=exp(-t*.011);
    vec3 bladeInk=mix(vec3(.022,.039,.071),vec3(.103,.065,.041),seed);
    vec3 metal=vec3(.93,.42,.097);
    vec3 sync=mix(signal,metal,step(.70,slot)*.89);
    float theta=atan(hit.y/span.y,hit.x/span.x);
    float etched=pow(.5+.5*cos(theta*25.0+hit.x*.33+hit.y*.15+seed*.53),8.);
    float bladeFlute=pow(.5+.5*cos((hit.x+hit.y*.57)*1.34+slot*.20),12.);
    float relief=clamp(.45+.27*cos(theta-.74)+.09*sin(theta*4.9),.16,1.);
    float breaker=smoothstep(.45,.71,cos(hit.x*.89+hit.y*.39+id*1.27));
    vec3 metalPlate=bladeInk*(.62+relief)+sync*(.063*etched+.045*breaker+.029*bladeFlute);
    metalPlate+=sync*station.y*(.31+wave*1.06+.11*etched);
    metalPlate+=metal*(back.x*max(0.,1.-occ))*(.07+.42*wave+.04*etched);
    if(t<best){
      vec3 light=sync*(station.y*(.13+.29*wave)+back.y*.19)*inside;
      core+=light;
      if(occ>.38){
        color=mix(color,mix(metalPlate,mist,1.-inside),.80+.20*occ);
        break;
      }
      if(back.x>.72&&backT<best){
        color=mix(color,sync*.13+bladeInk*.66,inside*.66);
        break;
      }
    }
  }

  // Deep-space sightlines: faint suspended diagnostics and air currents,
  // not literal star sprites. All fade at the vanishing point.
  float lines=pow(.5+.5*cos(atan(p.y,p.x)*14.+.7*sin(z*.035)),14.);
  float opening=exp(-length(p*vec2(.81,1.53))*2.95);
  vec3 bloom=signal*lines*opening*(.031+.072*airy+motionSpark*.115);
  return color+core+bloom;
}
`;
root.VoyagerMatrix={glsl};
})(window);
