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

vec3 dimCurtains(vec3 ro,vec3 rd,float maxT){
  // Intersect layered aurora sheets. Their folds are anchored to world depth,
  // so a nearby curtain crosses the view faster than a far one.
  float cell=floor((ro.z-1.)/12.);
  vec3 light=vec3(0.);
  for(int i=0;i<7;i++){
    if(tier==0&&i>=5)break;
    float id=cell+float(i), zz=12.*id+8.;
    float t=(zz-ro.z)/rd.z;
    if(t<1.||t>maxT)continue;
    vec3 q=ro+rd*t;
    float seed=h(vec3(id,variant*.13,35.));
    float x=q.x+2.2*sin(id*.67+seconds*.034);
    float lift=1.0+1.1*sin(x*.39-id*.93)+.47*sin(x*.91+id*1.27);
    float plume=q.y-lift-.18*x;
    float fold=.25+.75*pow(.5+.5*sin(x*.69+id*.75+.8*sin(x*.42-id)),3.);
    float sheer=exp(-abs(plume)*.79)*fold;
    float fine=exp(-abs(plume+.33*sin(x*1.4+id))*2.3)*(.31+.69*fold);
    float strand=sin(3.*x+.4*sin(1.26*x)+id*4.1);
    fine*=mix(.96,.53+.47*strand,(1.-smoothstep(8.,40.,t)));
    vec3 hue=mix(vec3(.12,.49,.58),vec3(.50,.17,.66),(.5+.5*sin(x*.22+seed*5.)));
    light+=(hue*sheer*.13+(hue+vec3(.05,.23,.14))*fine*.058)*exp(-t*.023);
  }
  return light;
}

float dimFracture(vec2 uv,float seed){
  // Three fracture directions with folded branchlets, evaluated in shard space.
  vec2 q=spin(seed*4.9)*uv;
  float base=abs(q.x+.11*sin(4.8*q.y+seed*5.)-.17);
  float fork=abs(abs(q.y+.16)-(.38*abs(q.x+.28)+.10))+.20*step(.45,abs(q.x));
  vec2 w=vec2(abs(q.x-.32),q.y);
  float leaf=abs(w.x*.51+w.y*.68+.22+.045*sin(q.x*14.));
  return exp(-base*38.)+.68*exp(-fork*45.)+.44*exp(-leaf*55.);
}

vec3 mirrorRift(vec2 p,vec3 ray){
  float z=mod(distance,9400.);
  vec3 ro=vec3(.18*sin(z*.034),.3,z);
  float angle=seconds*.045+variant*.07;
  vec3 bg=dimRiftSky(ray,angle);
  vec3 result=bg;
  float best=105.;
  if(ray.y<-.019){
    float t=(-3.45-ro.y)/ray.y;
    if(t<100.){
      vec3 q=ro+ray*t;
      vec3 ref=reflect(ray,vec3(0,1,0));
      float u=length(q.xz*.21);
      float ripples=sin(q.z*1.51+sin(q.x*.63)*1.7)*sin(q.x*.72);
      ref.z+=.086*ripples;
      ref.x+=.031*sin(u+1.7*q.z);
      float fres=.19+.73*pow(1.-abs(ray.y),4.);
      vec3 reflected=dimRiftSky(normalize(ref),angle)*fres*vec3(.49,.58,.85);
      float foam=pow(.5+.5*sin(q.z*.63+.7*sin(q.x*.5)),12.);
      float dusk=.3+.7*noise3(vec3(q.xz*.112,12.));
      reflected+=vec3(.03,.19,.26)*foam*dusk*exp(-t*.06)*.63;
      result=mix(reflected,bg,1.-exp(-t*.019));
      best=t;
    }
  }

  float id0=floor((z-3.)/8.4);
  float glassDepth=best, glassBack=best;
  vec4 glassData=vec4(0.);
  vec3 glassNormal=vec3(0.);
  float coverage=0.;
  for(int i=0;i<18;i++){
    if(i>=12&&tier==0)break;
    float index=id0+float(i/3);
    float lane=float(i%3);
    float side=lane==0.?-1.:1.;
    if(lane==2.)side=sin(index*2.3)<0.?-1.:1.;
    float seed=h(vec3(index,side,lane+variant+.5));
    float seed2=h(vec3(index+13.,side,lane+variant-.8));
    float edge=lane<2.?1.:1.33;
    float yaw=side*(.24+seed*1.30);
    float lean=.42*sin(index*1.37+lane+variant*.1);
    vec3 across=normalize(vec3(cos(yaw),lean*.42,sin(yaw)));
    vec3 up=normalize(vec3(-side*.39*(.43+seed),1.,lean));
    vec3 n=normalize(cross(across,up));
    up=cross(n,across);
    vec3 center=vec3(side*edge*(4.9+seed*3.25),1.45+seed2*4.2,8.4*index+seed2*6.1);
    if(lane==2.)center.y-=3.4;
    float denom=dot(ray,n);
    if(abs(denom)<.013)continue;
    float t=dot(center-ro,n)/denom;
    if(t<.4||t>=glassBack)continue;
    vec3 d=ro+ray*t-center;
    vec2 uv=vec2(dot(d,across)/(2.3+seed*1.63),dot(d,up)/(3.+seed2*4.9));
    uv=spin(lean*.55)*uv;
    vec2 a=abs(uv);
    float m=max(max(a.x*.79,a.y),mix(.62,.83,seed2)*(a.x+a.y));
    m+=.04*sin(uv.y*10.+uv.x*3.+seed*9.);
    float soft=.013+.008*(t*.04);
    float weight=1.-smoothstep(1.-soft,1.+soft,m);
    if(weight<.01)continue;
    if(t<glassDepth){
      glassBack=glassDepth;glassDepth=t;
      glassNormal=n;glassData=vec4(uv,m,seed2);
      coverage=weight;
    } else glassBack=t;
  }
  vec3 nearCurtains=dimCurtains(ro,ray,glassDepth);
  vec3 farCurtains=dimCurtains(ro,ray,min(best,glassBack));
  if(glassDepth<best){
    vec2 uv=glassData.xy;
    float seed=glassData.w;
    float rim=exp(-max(0.,1.-glassData.z)*24.);
    float c=dot(ray,glassNormal);
    float glass=pow(1.-abs(c),3.);
    vec3 reflected=reflect(ray,glassNormal);
    float lane=sin(uv.y*4.+uv.x*3.+seed*9.);
    reflected.xy=spin(.10+.085*lane)*reflected.xy;
    vec3 signal=dimRiftSky(normalize(reflected),angle+seed*.77);
    float veins=dimFracture(uv,seed);
    float shine=exp(-abs(uv.y-.06+.23*sin(3.5*uv.x+seed*6.))*5.3);
    float seam=exp(-abs(uv.x*.45+uv.y*.30+.19)*13.);
    vec3 edge=mix(vec3(.13,.55,.72),vec3(.74,.32,.61),seed);
    vec3 split=mix(edge,vec3(.65,.75,.48),.41+.35*sin(uv.x*5.+uv.y*2.+seed*3.));
    float pale=.3+.7*fb(vec3(uv*2.15,seed*13.));
    vec3 surface=signal*vec3(.86,.91,1.)*(.75+glass*.65)
      +split*(rim*.13+veins*.20+shine*seam*pale*.39);
    if(glassBack<best)surface+=edge*exp(-(glassBack-glassDepth)*.09)*.05;
    float fog=exp(-glassDepth*.018);
    result=mix(result+farCurtains*.66,surface+result*.52,coverage*fog*(.59+glass*.29));
  } else nearCurtains=farCurtains;
  return result+nearCurtains*.73;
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
  float logRadius=log(max(.095,r));
  float whirl=3.*ang+logRadius*(7.2+2.3*energy)-seconds*.28;
  vec2 swirl=spin(.13+1.06*logRadius)*q;
  float sheet=exp(-abs(swirl.y)*8.)*.55;
  float filaments=pow(.5+.5*sin(whirl),4.)*.61+pow(.5+.5*sin(2.*whirl+.77),12.)*.15;
  float coldWake=smoothstep(.32,.53,r)*(1.-smoothstep(1.01,1.79,r))*filaments;
  vec3 interference=vec3(.18,.22,.63)*coldWake*(sheet+.39*veil);
  interference+=vec3(.49,.14,.29)*coldWake*sheet*.28;
  bg+=interference;
  vec3 outputColor=bg;

  // Front and back halves with different eclipses around the black silhouette.
  vec2 d=spin(.24+jitter)*q;
  float phi=atan(d.y*4.,d.x);
  vec2 thickD=vec2(d.x,d.y+.043*sin(d.x*3.1));
  float rad=length(vec2(thickD.x,thickD.y*4.));
  float rimRad=length(vec2(thickD.x,(thickD.y-.045)*3.6));
  float band=smoothstep(.39,.45,rad)*(1.-smoothstep(.94,1.14,rad));
  vec2 spool=vec2(cos(phi-seconds*.031),sin(phi-seconds*.031));
  float colors=sin(phi*2.+rad*29.-seconds*.32+5.*noise3(vec3(rad*3.,spool*2.0)+variant*.09));
  float strings=.22+.39*pow(.5+.5*colors,2.);
  float dust=fb(vec3(rad*13.,spool*3.2)+variant*.11);
  float wake=exp(-abs(d.y)*13.)*.19;
  float doppler=.28+.72*smoothstep(-1.15,.47,d.x);
  vec3 core=mix(vec3(.87,.157,.045),vec3(1.,.69,.29),smoothstep(.31,.8,dust*.7+strings*.45));
  vec3 disk=core*(.30+strings+.30*dust)*doppler*(.85+.20*energy);
  float sheetCloud=smoothstep(.38,.47,rimRad)*(1.-smoothstep(.86,1.17,rimRad))*(.24+.76*strings);
  vec3 mist=vec3(.24,.08,.32)*sheetCloud*dust;
  outputColor+=disk*(band+wake*smoothstep(.23,.45,rad))*.95+mist*.31;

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
  float foreground=front*band;
  float nearSheet=exp(-abs(d.y+.105-.07*sin(d.x*3.))*15.)*sheetCloud;
  float depthCut=smoothstep(.06,.72,foreground);
  outputColor=mix(outputColor,outputColor*.61+disk*.59,shadow*depthCut);
  outputColor+=disk*nearSheet*(.25+front*.36);
  outputColor+=laser*pow(.5+.5*sin(whirl*2.),9.)*exp(-abs(r-.38)*16.)*(1.-shadow)*.11;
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

float dimLancet(vec2 p,vec2 ext){
  // Two cathedral buttresses bridge to a pointed double-slope vault.
  float roof=ext.y-.63*abs(p.x)-.125*p.x*p.x;
  return max(abs(p.x)-ext.x,max(p.y-roof,-p.y-ext.y*.66));
}

vec3 fractalGate(vec2 p,vec3 ray){
  float z=mod(distance,9900.);
  vec3 ro=vec3(sin(z*.069)*.47,.14,z);
  vec3 sky=starSky(p,vec3(.006,.004,.025));
  float axis=atan(p.y+0.10,p.x), radial=length(p+vec2(-.07,.15));
  float shaft=pow(.5+.5*cos(axis*5.-radial*4.+variant*.08),5.);
  float fold=fb(vec3(p*2.4,1.2+variant*.15));
  vec3 hue=mix(vec3(.43,.14,.29),mix(vec3(.09,.24,.55),accent,.23),fold);
  sky+=hue*(exp(-radial*2.4)*(.25+shaft*.35)+pow(fold,3.)*.13);
  vec3 result=sky, volume=vec3(0.);
  float id0=floor((z-.7)/14.);
  for(int i=0;i<10;i++){
    if(i>=7&&tier==0)break;
    float index=id0+float(i);
    float seed=h(vec3(index,variant+.2,16.));
    float seed2=h(vec3(index,variant+.2,31.));
    float depth=14.*index+1.+seed*.88;
    float t=(depth-z)/ray.z;
    if(t<.7||t>125.)continue;
    float twist=.060*sin(index*.45+variant*.18);
    vec2 center=vec2(.50*sin(depth*.069),.24*cos(index*.59));
    vec2 local=spin(twist)*(ro.xy+ray.xy*t-center);
    float nave=3.18+seed*.49;
    float upper=6.5+seed2*1.7;
    float arch=dimLancet(local,vec2(nave,upper));
    float arch2=dimLancet(local-vec2(0.,.30),vec2(nave+.67,upper+1.45));
    float arch3=dimLancet(local-vec2(0.,.59),vec2(nave+1.27,upper+2.34));
    float fog=exp(-t*.018);
    vec3 warm=mix(vec3(.43,.22,.10),vec3(.82,.51,.23),seed2);
    vec3 blue=mix(vec3(.32,.40,.76),accent,.27);
    float rim=exp(-abs(arch)*10.);
    float edge=exp(-abs(arch2)*12.);
    volume+=(warm*rim*.18+blue*edge*.12)*fog;

    // Multiple separately spaced planes give the columns/Rose windows parallax.
    vec2 col=local-vec2(sign(local.x)*(nave+1.9),-.47);
    float sideCase=max(abs(col.x)-1.06,abs(col.y)-7.1);
    float groove=.65+.35*cos(col.x*12.);
    float block=.66+.34*sin(col.y*.42+seed2*11.);
    float crenel=exp(-abs(abs(col.x)-.89)*13.);
    float insetGlass=exp(-abs(col.x*1.4)*3.5)*smoothstep(-1.2,1.5,col.y)*.58;
    float petal=pow(.5+.5*sin(col.y*3.7+1.4*sin(col.x*11.)),4.);
    float flower=dimGateFrames(col*.39,t);
    bool wall=(arch>0.&&arch3<0.)||sideCase<0.;
    if(wall){
      float grain=fb(vec3(local*.27,.07*index+variant*.015));
      float seam=exp(-abs(arch2+.14)*22.);
      float chamfer=exp(-abs(arch-.25)*7.);
      vec3 sandstone=mix(vec3(.044,.020,.042),vec3(.16,.089,.082),grain*block)*(.74+.26*groove);
      vec3 tracery=warm*(seam*.33+chamfer*.14+crenel*.121+flower*.086);
      vec3 wedged=blue*insetGlass*(petal*.38+flower*.18);
      float masonry=sideCase<0.?groove*block*.032:0.;
      result=mix(sky,sandstone+tracery+wedged+warm*masonry,fog);
      break;
    }

    // A shadowed, filigreed oculus and floating glass ribs above the flight path.
    vec2 window=local-vec2(0.,3.35+seed*.65);
    float radius=length(window*vec2(1.,1.27));
    float theta=atan(window.y,window.x);
    float lens=1.-smoothstep(1.87,2.19,radius);
    float spokes=pow(.5+.5*cos(theta*9.+1.23*sin(3.*theta)),4.);
    float rayLines=sin(radius*4.60-theta*3.+index*.77);
    float rayLines2=sin(radius*7.75+theta*5.-index*.92);
    float interfer=pow(.50+.50*rayLines*rayLines2,4.);
    float glass=pow(.5+.5*sin(theta*4.+index),2.);
    vec3 stained=mix(vec3(.51,.20,.24),blue,glass);
    volume+=stained*lens*fog*(.023+.17*interfer*spokes);
    float oculus=exp(-abs(radius-(1.88+.088*cos(9.*theta)))*15.)*.22;
    volume+=warm*oculus*fog*.67;
    // Flying buttresses are broken into two courses instead of closing into a repeated hoop.
    float spring=local.y-(upper*.44-.082*local.x*local.x);
    float archRib=exp(-abs(spring)*10.)*smoothstep(nave*.86,nave*1.12,abs(local.x));
    archRib*=1.-smoothstep(nave+1.4,nave+2.8,abs(local.x));
    volume+=warm*archRib*fog*.19;
  }
  return result+volume;
}
`;
  root.VoyagerDimensions={glsl};
})(window);
