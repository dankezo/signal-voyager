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



float mxPrismEdge(vec2 a,vec2 b,vec2 p){
  vec2 d=b-a,q=p-a;return d.x*q.y-d.y*q.x;
}
vec3 mxPrismTriangle(vec2 p,vec2 a,vec2 b,vec2 c){
  float inv=1./max(.0001,mxPrismEdge(a,b,c));
  return vec3(mxPrismEdge(b,c,p),mxPrismEdge(c,a,p),mxPrismEdge(a,b,p))*inv;
}
vec3 mxPrismHue(float h){
  return .48+.43*cos(6.2831853*(h+vec3(.03,.35,.67)));
}
float mxPrismGem(vec2 q,vec2 size){
  q=abs(q/size);return 1.-max(max(q.x,q.y),.71*(q.x+q.y));
}
vec3 matrixLite(vec2 p,vec3 ray){
  // Projected optical brocade: flat analytic intersections at nine depths.
  // Macro leaves/gems, differently sized cutwork and veined glass, no ray march.
  float style=mod(floor(variant+.5),3.);
  bool glassLeaf=style<.5, emberGlass=style>.5&&style<1.5;
  float z=mod(distance,9400.);
  float slice=floor(z/12.);
  float bass=clamp(motionBass,0.,1.), spark=clamp(motionSpark,0.,1.);
  float centerDark=exp(-dot(p*vec2(.70,1.05),p*vec2(.70,1.05))*1.10);
  vec3 nearTint=glassLeaf?vec3(.37,.12,.55):emberGlass?vec3(.61,.22,.08):vec3(.10,.37,.60);
  vec3 deepTint=glassLeaf?vec3(.065,.43,.62):emberGlass?vec3(.16,.26,.56):vec3(.51,.16,.42);
  vec3 ember=glassLeaf?vec3(.71,.32,.26):emberGlass?vec3(.84,.43,.115):vec3(.29,.59,.35);
  float vel=.024*sin(seconds*.36)+.020*motionMid;
  float az=atan(ray.y,ray.x);
  float beams=pow(max(0.,.5+.5*cos(az*7.+2.3*length(p)+vel*8.)),6.);
  vec3 background=vec3(.007,.008,.022)+mix(nearTint,deepTint,centerDark)*(.023+.054*beams+.045*centerDark);
  vec3 color=vec3(0.); float trans=1.;
  float period=glassLeaf?1.04719755:emberGlass?1.25663706:.78539816;
  for(int i=0;i<9;i++){
    float index=slice+float(i);
    float n=h(vec3(index,variant*.17+12.,4.2));
    float plane=index*12.+10.2;
    float d=(plane-z)/ray.z;
    if(d<1.8||d>109.)continue;
    float crest=(plane-z-(2.5+beatAge*39.))/7.;
    float wave=exp(-crest*crest)*exp(-beatAge*.68)*max(kick*.95,bass*.42);
    float turn=.137*index+vel+.19*n+motionMid*.075*(.5-n)+.20*wave;
    float which=floor((az-turn)/period+.5);
    vec2 u=spin(-turn-which*period)*(ray.xy*d/vec2(4.45,3.9));
    float fold=step(0.,u.y);u.y=abs(u.y);
    u.y*=1.18+(.32+style*.08)*n;
    u.x-=.19*wave;
    float shard=h(vec3(which,index,variant*.21+5.1));
    float span=.65+(.49+shard*.18)/(1.+d*.046);
    float taper=.83+n*.38;
    float fadeLead=smoothstep(2.0,5.6,d);
    vec2 b=vec2((glassLeaf?2.08:1.61)*taper,.083+(fold-.5)*.068);
    vec2 c=vec2((glassLeaf?1.19:1.04)*taper,span*(.71+shard*.30));
    vec3 bary=mxPrismTriangle(u,vec2(.25+.13*n,.024),b,c);
    float mainB=min(bary.x,min(bary.y,bary.z));
    // Lateral cuts break up the broad blade silhouette, leaving leaded joints.
    float crossCut=floor(u.x*(glassLeaf?3.3:4.1)+n*.64);
    float notch=smoothstep(.70,.98,fract(u.x*2.61+u.y*2.4+n*.94));
    mainB-=notch*max(0.,.072-mainB*.20);
    float jewel=h(vec3(which,floor(u.x*.92),index+.64));
    vec2 j=vec2(fract(u.x*.88+n*.64)-.5,
          u.y-(.28+.25*jewel)-u.x*(glassLeaf?.17:.081));
    j=spin((emberGlass?-.44:.63)+.16*(shard-.5)+.04*wave)*j;
    float mosaic=mxPrismGem(j,vec2(.124+.09*jewel,.101+.072*n));
    mosaic*=smoothstep(.30,.55,u.x);
    if(jewel<.26||u.x<.52||u.x>3.15+n*.81)mosaic=-1.;
    vec2 g=vec2(u.x*5.4,u.y*4.45)+vec2(n*4.71,shard*2.21);
    vec2 gg=fract(g)-.5;
    float chip=h(vec3(floor(g),index+5.9));
    float fleck=mxPrismGem(gg,vec2(.075+.13*chip,.061+.14*n))*step(.54,chip);
    if(chip<.72||u.x<.39||u.x>4.8||u.y>.48+u.x*.15)fleck=-1.;
    float tileBody=max(mainB,max(mosaic*.15,fleck*.11));
    if(tileBody<-.014)continue;
    bool cutGlass=mainB>=max(mosaic*.15,fleck*.11);
    bool inlay=mosaic>=fleck;
    float feather=.007+.007*min(1.,d*.015);
    float cover=smoothstep(-feather,feather,tileBody)*fadeLead;
    float lead=1.-smoothstep(.012,.044,max(0.,tileBody));
    float reflected=min(abs(bary.x-bary.y),min(abs(bary.y-bary.z),abs(bary.z-bary.x)));
    vec2 il=vec2(bary.x-bary.y,bary.y-bary.z);
    vec2 field=il*vec2(glassLeaf?4.0:5.1,glassLeaf?2.38:3.45)+vec2(n*.79,fold*.31);
    vec2 f=fract(field);
    float id=h(vec3(floor(field),crossCut*.41+index));
    float triangle=step(1.,f.x+f.y);
    float join=min(min(f.x,1.-f.x),min(abs(f.x+f.y-1.),min(f.y,1.-f.y)));
    float filigree=(1.-smoothstep(.014,.052,join))*(cutGlass?1.:.36);
    float leafBank=clamp(.27+.37*id+triangle*.23+fold*.13,.03,.97);
    float facet=cutGlass?leafBank:inlay?.28+.55*jewel:.51+.37*chip;
    float reflectivity=cutGlass?.50+.50*cos(dot(bary,vec3(2.,-3.,7.))+index*.44+motionMid):
      .53+.47*cos((j.x+j.y)*6.0+shard*5.);
    float spec=pow(max(0.,reflectivity),4.0)*(.2+.75*facet);
    float throat=exp(-d*.022);
    float distanceHue=smoothstep(3.,60.,d);
    vec3 glass=mix(nearTint,deepTint,distanceHue);
    float hv=glassLeaf?.78:emberGlass?.03:.50;
    vec3 spectral=mxPrismHue(hv+shard*.16+n*.10+id*.20+(fold-.5)*.12+facet*.16);
    vec3 cut=mix(glass,spectral,cutGlass?.34+.19*wave:.57+.16*wave);
    if(emberGlass&&!cutGlass)cut=mix(cut,ember,.40+.22*jewel);
    vec3 edge=mix(glass,spectral,.45+.10*reflectivity);
    float crack=cutGlass?1.-smoothstep(.005,.035,reflected):0.;
    float fine=filigree*(.074+spark*.09)*throat;
    vec3 reflectedLight=glass*(.24+facet*.64)+cut*(spec*.69+.13+id*.15);
    reflectedLight+=edge*(lead*(.27+.28*wave)+crack*.10+fine);
    reflectedLight+=ember*pow(.5+.5*cos(f.y*8.+index*.42),8.)*.053;
    float tileStrength=cutGlass?.99:inlay?.74:.51;
    float opacity=min(.70,cover*tileStrength*(.32+.22*facet+.17*lead)*(.55+.45*throat));
    color+=trans*(reflectedLight*opacity*(.70+.35*throat)+edge*lead*cover*.054*tileStrength);
    trans*=1.-opacity;
    if(trans<.055)break;
  }
  float mote=stars(p*vec2(1.03,.89),72.,variant*.18+38.);
  return color+background*trans+deepTint*(mote*.12+(1.-trans)*.028);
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
