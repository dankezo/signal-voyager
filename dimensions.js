/* Three texture-free worlds. Colors are linear; universe.js handles tone mapping. */
(function(root) {
  'use strict';
  const glsl = `
vec3 dimRiftSky(vec3 rd, float phase){
  vec2 q=vec2(atan(rd.x,rd.z),asin(clamp(rd.y,-1.,1.)));
  vec2 a=spin(-.38)*q;
  float wave=a.y+.12*sin(3.0*a.x+phase)+.043*sin(10.*a.x+phase*.37);
  float dust=fb(vec3(a*vec2(2.9,6.2),1.7+variant*.15));
  float band=exp(-abs(wave)*7.)*dust;
  float ridge=exp(-abs(wave+.13*(dust-.51))*21.)*pow(dust,2.);
  vec3 cyan=mix(vec3(.045,.43,.60),accent,.40);
  vec3 sky=starSky(q,vec3(.006,.010,.025));
  sky+=cyan*(band*.26+ridge*.38)*(1.+.13*energy);
  sky+=vec3(.50,.10,.43)*pow(1.-dust,2.)*exp(-abs(wave-.16)*4.7)*.36;
  return sky;
}

vec3 mirrorRift(vec2 p,vec3 ray){
  float z=mod(distance,9400.);
  vec3 ro=vec3(.18*sin(z*.034),.3,z);
  float angle=seconds*.045+variant*.07;
  vec3 bg=dimRiftSky(ray,angle);
  vec3 result=bg;
  float best=105.;
  // An actual plane hit and reflected view vector, not a mirrored screen-space copy.
  if(ray.y<-.019){
    float t=(-3.45-ro.y)/ray.y;
    if(t<100.){
      vec3 q=ro+ray*t;
      vec3 ref=reflect(ray,vec3(0,1,0));
      float u=length(q.xz*.21);
      float ripples=sin(q.z*1.51+sin(q.x*.63)*1.7)*sin(q.x*.72);
      ref.z+=.039*ripples;
      ref.x+=.018*sin(u+1.7*q.z);
      float fres=.23+.66*pow(1.-abs(ray.y),3.);
      vec2 seam=abs(fract(q.xz/vec2(7.4,10.2))-.5);
      float cut=smoothstep(.472,.495,max(seam.x,seam.y));
      vec3 reflected=dimRiftSky(normalize(ref),angle)*fres*vec3(.68,.80,.89);
      reflected+=vec3(.04,.13,.18)*cut*exp(-t*.026);
      result=mix(reflected,bg,1.-exp(-t*.022));
      best=t;
    }
  }

  // Flying parallel to the shard field reveals each reflective face from a different angle.
  float id0=floor((z-3.)/8.4);
  vec3 gain=vec3(.20,.60,.77);
  for(int i=0;i<14;i++){
    if(i>=10&&tier==0)break;
    float index=id0+float(i/2);
    float s=i%2==0?-1.:1.;
    float seed=h(vec3(index,s,variant+.5));
    float seed2=h(vec3(index+13.,s,variant-.8));
    float yaw=s*(.62+seed*.97);
    vec3 across=vec3(cos(yaw),0.,sin(yaw));
    vec3 up=normalize(vec3(-s*.17*(.43+seed),1.,.13*sin(index*.87)));
    vec3 n=normalize(cross(across,up));
    up=cross(n,across);
    vec3 center=vec3(s*(4.8+seed*3.4),.8+seed2*2.6,8.4*index+seed2*6.1);
    float denom=dot(ray,n);
    if(abs(denom)<.014)continue;
    float t=dot(center-ro,n)/denom;
    if(t<.14||t>=best)continue;
    vec3 d=ro+ray*t-center;
    vec2 uv=vec2(dot(d,across)/(1.45+seed*1.7),dot(d,up)/(3.3+seed2*3.8));
    uv.x+=.10*uv.y;
    vec2 a=abs(uv);
    float m=max(max(a.x,a.y),.72*(a.x+a.y));
    if(m>1.)continue;
    float fade=max(0.,1.-m);
    float rim=exp(-fade*22.);
    float glass=pow(1.-abs(denom),3.);
    vec3 reflected=reflect(ray,n);
    float wave=sin(uv.y*4.+uv.x*3.+seed*9.);
    reflected.xy=spin(.19+.037*wave)*reflected.xy;
    vec3 signal=dimRiftSky(normalize(reflected),angle+seed*.77);
    // Fine lithographic pattern, fixed to the glass so it cannot shimmer with distance.
    float seam=exp(-abs(uv.x*.45+uv.y*.30+.19)*33.);
    float dust=fb(vec3(uv*3.2,seed*7.));
    float caustic=exp(-abs(uv.y+.14+.10*sin(5.5*uv.x+seed*5.))*11.)*dust;
    vec3 edge=mix(gain,vec3(.66,.21,.52),seed2);
    vec3 surface=signal*vec3(.91,.90,1.)*(.63+glass*.38)
      +edge*(rim*.40+seam*.09+caustic*.15)+bg*(.10+rim*.10);
    result=mix(surface,bg,1.-exp(-t*.022));
    best=t;
  }
  return result+vec3(.040,.071,.117)*exp(-abs(p.y+.06)*10.)*.20;
}

vec3 gravityWell(vec2 p,vec3 ray){
  vec2 center=vec2(.34+.08*sin(seconds*.041+variant*.20),.31+.032*sin(seconds*.057));
  vec2 q=p-center;
  float r=max(.001,length(q));
  vec2 radial=q/r;
  float ang=atan(q.y,q.x);
  float jitter=.025*sin(seconds*.015+variant*.25);
  float eventHorizon=.280;
  // A stylized lens: offset the direction used to sample the background along the radial.
  float bend=.079/(r+.080);
  vec2 warped = center+q-radial*bend;
  vec3 bg=starSky(warped,vec3(.006,.008,.022));
  float veil=fb(vec3(warped*.95,1.2+variant*.018));
  bg+=vec3(.045,.038,.093)*veil*(.20+.37*exp(-r*.67));
  float aura = exp(-abs(r-.348)*4.7);
  bg+= vec3(.19,.071,.052)*aura*.36;
  vec3 outputColor=bg;

  // Front and back halves with different eclipses around the black silhouette.
  vec2 d=spin(.24+jitter)*q;
  float phi=atan(d.y*4.,d.x);
  float rad=length(vec2(d.x,d.y*4.));
  float band=smoothstep(.39,.45,rad)*(1.-smoothstep(.94,1.14,rad));
  vec2 spool=vec2(cos(phi-seconds*.031),sin(phi-seconds*.031));
  float colors=sin(phi*2.+rad*29.-seconds*.32+5.*noise3(vec3(rad*3.,spool*2.0)+variant*.09));
  float strings=.22+.39*pow(.5+.5*colors,2.);
  float dust=fb(vec3(rad*13.,spool*3.2)+variant*.11);
  float wake=exp(-abs(d.y)*13.)*.19;
  float doppler=.28+.72*smoothstep(-1.15,.47,d.x);
  vec3 core=mix(vec3(.87,.157,.045),vec3(1.,.69,.29),smoothstep(.31,.8,dust*.7+strings*.45));
  vec3 disk=core*(.30+strings+.30*dust)*doppler*(.85+.20*energy);
  outputColor+=disk*(band+wake*smoothstep(.23,.45,rad))*.95;

  float outerArc=.411 + .035*sin(ang*2.-.45)+.017*sin(ang+.21);
  float innerArc=.324+.017*sin(ang*2.+.5);
  float caustic=exp(-abs(r-outerArc)*40.);
  float inner=exp(-abs(r-innerArc)*56.);
  float arcMask=smoothstep(-.54,.91,sin(ang+.11));
  float streak=pow(.51+.49*sin(7.*ang-seconds*.31+.4*sin(22.*ang)),2.);
  vec3 laser=mix(vec3(1.,.28,.08),vec3(1.,.82,.44),.42+.31*sin(ang+.37));
  outputColor+=laser*(caustic*(.12+.54*arcMask)*(.68+.27*streak)+inner*.26)*(.93+.12*pulse);
  float front=smoothstep(-.054,-.006,-d.y);
  float shadow=1.-smoothstep(eventHorizon-.005,eventHorizon+.004,r);
  vec3 rimDark=vec3(.0016,.0011,.0035)+disk*band*front*.18;
  outputColor=mix(outputColor,rimDark,shadow);
  outputColor+=laser*exp(-abs(r-eventHorizon-.007)*125.)*(.12+.25*arcMask);
  return outputColor;
}

float dimGateFrames(vec2 p,float scale){
  // The aperture boundary recursively repeats in the stone, not in screen pixels.
  vec2 q=p;float field=0.,weight=.77;
  for(int i=0;i<3;i++){
    q=abs(fract(q*.5+.5)*2.-1.);
    float arm=min(abs(q.x-q.y),min(abs(q.x-.50),abs(q.y-.50)));
    field+=exp(-arm*(16.+scale*.022))*weight;
    q=(q-.47)*5.3*spin(.31);
    weight*=.45;
  }
  return field;
}

float dimGateSide(vec2 q){
  // Sharp rotated-square chamfer.
  vec2 a=abs(q);
  return max(max(a.x,a.y),.696*(a.x+a.y));
}

vec3 fractalGate(vec2 p,vec3 ray){
  float z=mod(distance,9900.);
  vec3 ro=vec3(sin(z*.075)*.62,.18,z);
  vec3 sky=starSky(p,vec3(.011,.007,.030));
  float rays=(.43+.57*pow(.5+.5*cos(6.*atan(p.y,p.x)+.35*cos(seconds*.10)),3.));
  vec3 skyline=mix(vec3(.30,.065,.33),mix(vec3(.04,.34,.49),accent,.32),.44);
  sky+=skyline*exp(-length(p-vec2(.04,.09))*3.0)*rays*.34;
  vec3 result=sky;
  vec3 volume=vec3(0.);
  float id0=floor((z-.7)/11.);
  for(int i=0;i<11;i++){
    if(i>=7&&tier==0)break;
    float index=id0+float(i);
    float seed=h(vec3(index,variant+.2,16.));
    float depth=11.*index+1.;
    float t=(depth-z)/ray.z;
    if(t<.7||t>107.)continue;
    float turn=.19*sin(index*.64+variant*.18);
    vec2 center=vec2(.58*sin(depth*.075),.24*cos(index*.69));
    vec2 local=spin(turn)*(ro.xy+ray.xy*t-center);
    float aperture=3.38+seed*1.08;
    float gate=dimGateSide(local);
    float outer=aperture+1.04+seed*.53;
    float distInner=gate-aperture;
    float m=abs(distInner);
    float fog=exp(-t*.021);
    vec3 brass=mix(vec3(.67,.40,.14),vec3(.86,.62,.33),seed);
    vec3 plasma=mix(vec3(.24,.49,.70),accent,.43);
    float glow=exp(-m*5.7);
    volume+=(brass*glow*.068+plasma*exp(-abs(gate-aperture+.21)*23.)*.18)*fog;
    if(gate>aperture&&gate<outer){
      float trim=exp(-abs(distInner-.09)*28.)+exp(-abs(gate-outer+.14)*25.);
      float fracture=dimGateFrames(local*.37,t);
      float tessel=mod(floor((atan(local.y,local.x)+PI)*2.55),3.);
      float normalLight=.66+.22*local.y/max(1.,gate)+.12*cos(tessel*1.26);
      vec3 stone=vec3(.049,.029,.068)*normalLight+brass*fracture*.20;
      stone+=brass*trim*.51+plasma*glow*.17;
      result=mix(stone,sky,1.-fog);
      break;
    }
    // Detached ornament satellites, drawn on a second plane with genuine perspective.
    float localAngle=atan(local.y,local.x);
    vec2 jewel=vec2(cos(localAngle*4.)*.11,sin(localAngle*4.)*.29);
    float crown=dimGateSide(spin(.73)*(local+jewel))-(outer+.52);
    float spike=exp(-abs(crown)*29.)*pow(.5+.5*cos(8.*localAngle),10.);
    volume+=brass*spike*.27*fog;
    // Menger-like balconies: separate solids, carved repeatedly outside the portal mouth.
    for(int arm=0;arm<2;arm++){
      float side=arm==0?-1.:1.;
      float hang=side*(.44+.22*sin(index*.73+side));
      vec2 wing=spin(hang)*(local-vec2(side*(outer+2.15),.8*sin(index*.48+side)));
      float stoneSide=max(abs(wing.x)*.65,abs(wing.y)*.24);
      if(stoneSide<.88&&i<8){
        vec2 cut=abs(fract(wing*vec2(.48,.28)+.5)-.5);
        float cavity=max(cut.x,cut.y*.72);
        float small=dimGateFrames(wing*.83,t);
        float panel=smoothstep(.12,.156,cavity);
        float lip=exp(-abs(stoneSide-.86)*22.)*.2;
        vec3 wall=vec3(.020,.012,.033)+brass*(lip+.102*small)*panel;
        result=mix(wall,result,.67+.29*(1.-fog));
      }
    }
    float thin=exp(-abs(gate-aperture+.46)*25.)*
      pow(.5+.5*sin(16.*localAngle+.67*index),6.);
    volume+=plasma*thin*.22*fog;
  }
  return result+volume;
}
`;
  root.VoyagerDimensions={glsl};
})(window);
