/* Original procedural world generator: no texture assets. */
(function(root){'use strict';
const vertex=`#version 300 es
out vec2 uv;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform vec2 resolution;
uniform float seconds,distance,drive,pulse,beatAge,phraseAge,strike,arc,energy,mid,treble,variantKey,originKey,transition;
float variant;
uniform int tier,alternateView;
uniform vec2 portalCenter;
uniform float portalAmount;
uniform vec3 accent;
const float PI=3.14159265359;
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float h(vec3 p){p=fract(p*.3183099+vec3(.103,.113,.137));p+=dot(p,p.yzx+19.19);return fract(p.x*p.y*p.z);}
float h2(vec2 p){return h(vec3(p,9.));}
float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fb(vec3 p){
 float m=.57*noise3(p);p=p*2.05+vec3(7.3,1.,-.4);
 m+=.29*noise3(p);p=p*2.04+vec3(-1.2,9.,3.);return m+.14*noise3(p);
}
vec3 tonemap(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float stars(vec2 p,float scale,float seed){
  vec2 g=p*scale;vec2 id=floor(g);vec2 k=fract(g)-.5;
  float r=h2(id+seed),a=h2(id+seed+128.3);
  k-=(vec2(h2(id+7.1),h2(id-9.0))-.5)*.59;
  float size=mix(.023,.13,pow(a,3.4));
  return exp(-dot(k,k)/(size*size))*smoothstep(.72,.997,r)*(.58+.42*sin(seconds*(.5+2.*a)+r*86.));
}
vec3 starSky(vec2 p,vec3 base){
  float s=stars(p+vec2(.018*sin(seconds*.04),.0),108.,variant*.17);
  float a=stars(p*spin(.12),52.,variant*.17+7.);
  float b=stars(p*spin(-.17),196.,variant*.17+12.);
  return base + vec3(.76,.86,1.)*(s*.33+b*.21)+vec3(.98,.74,.49)*a*.52;
}
float box(vec3 x,vec3 b){vec3 q=abs(x)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float oct(vec3 p,float s){p=abs(p);return (p.x+p.y+p.z-s)*.57735027;}
vec2 path(float z){return vec2(sin(z*.065)*1.30,sin(z*.091+1.2)*.22);}
vec2 worldCrystal(vec3 p){
  p.xy-=path(p.z);float lane=(p.x<0.)?-1.:1.;
  float cell=floor((p.z+4.7)/9.4);
  vec3 q=vec3(abs(p.x),p.y,mod(p.z+4.7,9.4)-4.7);
  float seed=h(vec3(cell,lane,variant)),seed2=h(vec3(cell+2.,lane,variant+18.));
  vec3 b=q-vec3(4.7+seed*1.9,-1.4+.65*seed2,0.);
  b.xy=spin(.23+seed*.41)*b.xy;b.xz=spin(.2+seed2*.42)*b.xz;
  float tower=oct(vec3(b.x*.86,b.y*.42,b.z*.68),2.24+seed*.91);
  float trench=box(vec3(q.x-6.5,p.y+4.15+sin(p.z*.13)*.19,q.z),vec3(3.8,.62,4.56));
  vec3 sl=q-vec3(7.85+seed2*1.7,-.33,2.);
  sl.yz=spin(.27)*sl.yz;
  float stone=min(tower,min(trench,oct(vec3(sl.x,sl.y*.34,sl.z*.67),1.56+seed2*.78)));
  float halo=abs(length(p.xy*vec2(.92,1.17))-4.95)-.034;
  float hoop=max(halo,abs(q.z-3.2)-.051);
  return hoop<stone?vec2(hoop,2.):vec2(stone,1.);
}
vec3 crystal(vec2 p,vec3 rd){
  float z=mod(distance,1880.); vec3 ro=vec3(path(z)+vec2(0.,.11),z);
  vec3 bg=starSky(p,vec3(.008,.014,.031));
  bg+=exp(-length(p-vec2(.04,.06))*4.1)*mix(vec3(.027,.105,.133),accent*.13,.22);
  float d=0.,m=0.,haze=0.; vec3 pos=ro;
  int limit=tier==0?35:(tier==2?72:52);
  for(int i=0;i<72;i++){
    if (i>=limit) break;
    pos=ro+rd*d;vec2 w=worldCrystal(pos);
    haze+=exp(-abs(w.x)*13.)*.012*exp(-d*.031);
    if(w.x<.016){m=w.y;break;}
    d+=max(.028,min(4.45,w.x*.83));
    if(d>87.)break;
  }
  if(m>1.5){
    vec3 light=mix(vec3(.05,.60,.64),accent,.58)*(1.6+.55*pulse);
    bg=mix(light,bg,1.-exp(-d*.027));
  }else if(m>0.){
    float e=.025;float here=worldCrystal(pos).x;
    vec3 n=normalize(vec3(worldCrystal(pos+vec3(e,0,0)).x-here,worldCrystal(pos+vec3(0,e,0)).x-here,worldCrystal(pos+vec3(0,0,e)).x-here));
    vec3 l=normalize(vec3(.34,.76,.27));
    float sun=max(0.,dot(l,n)),rim=pow(1.-abs(dot(n,rd)),3.);
    float spec=pow(max(0.,dot(l,reflect(rd,n))),37.);
    float band=sin(pos.y*4.0+pos.z*.48+sin(pos.x*3.)*.31);
    float vein=pow(.5+.5*band,16.)*(.14+.26*rim);
    float rare=pow(.5+.5*sin(pos.z*1.1+3.1*pos.y),48.)*.28;
    vec3 rock=mix(vec3(.029,.070,.098),vec3(.22,.36,.45),smoothstep(.18,.84,noise3(pos*.46+variant)));
    vec3 lit=rock*(.31+sun*.92)+(.22*rim+vein)*mix(accent,vec3(.18,.58,.73),.44);
    lit+=vec3(.83,.61,.31)*(rare*.69+spec*.55);
    bg=mix(lit,bg,1.-exp(-d*.033));
  }
  return bg+haze*accent*.47;
}
vec3 nebula(vec2 p,vec3 ray){
  vec3 c=starSky(p,vec3(.009,.008,.031))+vec3(.028,.014,.040)*exp(-length(p)*3.);
  vec3 eye=vec3(0.,0.,mod(distance,520.));
  float trans=1.;vec3 orb=vec3(0.);
  int n=tier==0?13:(tier==2?35:23);
  float stepSize=34./float(n);
  for(int i=0;i<35;i++){
    if(i>=n||trans<.035)break;
    float t=(float(i)+.36)*stepSize+2.;vec3 q=eye+ray*t;
    q.x+=sin(q.z*.114+variant)*2.3;
    q.y+=sin(q.z*.155-1.8)*2.1+1.32;
    float shell=length(q.xy*vec2(.72,1.27));
    float wisps=fb(q*vec3(.43,.40,.19)+vec3(0.,.17*seconds,variant*.37));
    float density=clamp((wisps-.46+mid*.055)*2.26,0.,.5);
    density*=smoothstep(1.1,4.7,shell)*(1.-smoothstep(7.8,12.7,shell));
    float alpha=1.-exp(-density*stepSize*.46);
    vec3 hot=vec3(.61,.13,.23), cyan=mix(vec3(.16,.37,.65),accent,.24);
    vec3 col=mix(cyan,hot,smoothstep(.32,.72,noise3(q*.157)));
    col*=.48+2.*pow(wisps,2.)+.24*pulse;
    orb+=trans*alpha*col;trans*=1.-alpha;
  }
  return c*trans+orb;
}
vec3 orbit(vec2 p){
  vec3 bg=starSky(p,vec3(.004,.010,.027));
  vec2 center=vec2(.42+sin(seconds*.03+variant*.13)*.15,.12+sin(seconds*.038)*.038);
  vec2 q=p-center;float rr=.465;
  float r=length(q), r2=dot(q,q);
  float limb=exp(-max(0.,r-rr)*54.)*.16;bg+=vec3(.085,.36,.66)*limb;
  vec2 ruv=spin(.27)*q;vec2 disk=ruv/vec2(1.,.27);float ring=length(disk);
  float ringShape=smoothstep(.58,.61,ring)*(1.-smoothstep(1.08,1.105,ring));
  float ridges=.31+.45*noise3(vec3(ring*41.,0.,variant))+.21*sin(ring*99.);
  float cleared=1.-.9*exp(-pow((ring-.81)*100.,2.));
  vec3 rings=mix(vec3(.34,.25,.17),vec3(.81,.62,.39),.61+.32*sin(ring*31.));
  rings*=.24+.72*smoothstep(-.79,.36,ruv.x);float rrAlpha=ringShape*cleared*ridges;
  bg=mix(bg,rings,rrAlpha);
  if(r<rr){
    vec3 n=vec3(q/rr,sqrt(1.-r2/(rr*rr)));
    float illum=max(0.,dot(n,normalize(vec3(-.72,.59,.28))));
    float ridge=fb(n*vec3(8.,3.4,7.6)+vec3(variant,.04*seconds,0.));
    float clouds=.48+.43*sin((n.y+ridge*.19)*33.+variant*.77);
    vec3 sphere=mix(vec3(.10,.23,.34),vec3(.59,.37,.245),.38+.36*clouds)*(.02+pow(illum,.55)*.95);
    sphere+=pow(1.-n.z,3.)*vec3(.22,.59,.79)*(.16+.6*illum);
    bg=ruv.y>0.?sphere:mix(sphere,bg,rrAlpha*smoothstep(-.009,.009,-ruv.y));
  }
  return bg+vec3(.034,.037,.060)*exp(-length(p-vec2(-.51,.37))*2.);
}
${root.VoyagerDimensions?.glsl || ''}
${root.VoyagerAnomaly?.glsl || ''}
vec3 worldRender(vec2 p,vec3 ray){
  #if VOYAGER_WORLD == 0
    return crystal(p,ray);
  #elif VOYAGER_WORLD == 1
    return nebula(p,ray);
  #elif VOYAGER_WORLD == 2
    return orbit(p);
  #elif VOYAGER_WORLD == 3
    return mirrorRift(p,ray);
  #elif VOYAGER_WORLD == 4
    return gravityWell(p,ray);
  #elif VOYAGER_WORLD == 5
    return fractalGate(p,ray);
  #else
    return phaseGarden(p,ray);
  #endif
}
void main(){
  variant=variantKey;
  vec2 p=uv*2.-1.;p.x*=resolution.x/max(1.,resolution.y);
  vec2 o=p;
  p=spin(sin(seconds*.128)*.047+sin(seconds*.19)*arc*.018)*p;
  float ringTravel=beatAge*1.19;
  vec2 wake=p-vec2(-.08,.11);
  float impulse=exp(-pow((length(wake)-ringTravel)*11.,2.))*exp(-beatAge*2.75)*pulse;
  p+=normalize(wake+vec2(.0001))*impulse*(tier==0?.037:.074);
  if(alternateView!=0){
    p=spin(.09+portalAmount*.17)*(p-portalCenter)*(1.16+.21*arc)+portalCenter*.43;
  }
  vec3 ray=normalize(vec3(p.x+.055*sin(seconds*.16),p.y+.031,alternateView==0?1.51:1.58));
  vec3 color=worldRender(p,ray);
  color+=mix(vec3(.31,.62,.88),accent,.52)*impulse*.16;
  float angle=atan(p.y,p.x),radius=length(p),cell=angle*127.;
  float lane=h2(vec2(floor(cell),variant));
  float dart=fract(radius*(.29+lane*.26)-distance*(.025+.022*lane)+lane);
  float line=smoothstep(.85,.985,1.-abs(fract(cell)-.5)*2.)*smoothstep(.90,.95,dart)*(1.-smoothstep(.96,.999,dart));
  color+=accent*line*pow(lane,5.)*smoothstep(.34,1.5,radius)*(.17+.22*treble);
  
  color*=1.-.43*smoothstep(.53,1.33,length(o*vec2(.73,.95)));
  color+=vec3(h(vec3(gl_FragCoord.xy,variant))-.49)*.006;
  frag=vec4(pow(tonemap(max(color,0.)),vec3(.4545)),1.);
}`;
const fragmentFor=id=>fragment.replace('#version 300 es','#version 300 es\n#define VOYAGER_WORLD '+id);
const composite=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform sampler2D frameImage,alternateImage;
uniform vec2 aspectScale,door;
uniform vec3 edgeColor;
uniform float stage,age,key,weight,strike,flow,thrust,detail,flightFx;
uniform vec2 texel;
uniform int blendMode;
float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
vec3 prism(float t){return .47+.46*cos(6.2831853*(vec3(.01,.20,.45)+t));}
float streaks(vec2 p,float mult,float id,float hard){
 vec2 v=p-vec2(.025,.10);float a=atan(v.y,v.x), r=length(v);
 float k=a*mult;float lane=floor(k);
 float key=hash(vec2(lane,id));
 float radius=length(aspectScale);
 float step=fract(.20*key+flow*(.011+.017*key)+hash(vec2(lane,17.+id)));
 float zr=mix(.10,1.47,step*step*step);
 float near=smoothstep(.10,.29,zr)*(1.-smoothstep(1.18,radius*1.12,zr));
 float width=mix(.050,.16,key);
 float thick=exp(-pow((fract(k)-.50-width*(key-.5))/width,2.));
 float tail=(.052+.21*thrust)*(zr*.76+.22)*mix(.56,1.25,key)*hard;
 float f=zr-r;
 float core=smoothstep(-.013,.005,f)*(1.-smoothstep(.008,tail,f));
 return core*near*thick*pow(key,2.8);
}
void main(){
 vec3 c=texture(frameImage,uv).rgb;
 if(detail>.1){
   vec3 edges=.5*(texture(frameImage,uv+texel*.7).rgb+texture(frameImage,uv-texel*.7).rgb);
   c+=clamp(c-edges,vec3(-.11),vec3(.13))*.52;
 }
 vec2 p=(uv*2.-1.)*aspectScale;
 if(blendMode==1){
   float w=length(p*.70)+.19*noise(p*2.+key*.071)-.11*p.y;
   w+=.05*sin(6.*atan(p.y,p.x)+stage*2.3);
   float edge=stage*2.28-.43;
   float slice=smoothstep(-.045,.045,w-edge);
   if(slice>.002)c=mix(c,texture(alternateImage,uv).rgb,slice);
   c+=edgeColor*exp(-abs(w-edge)*27.)*.19*sin(stage*3.14159);
 }else if(blendMode==2){
   vec2 q=p-door;float a=atan(q.y,q.x);
   float wrinkle=.058*cos(5.*a+age*.28)+.027*sin(11.*a-age*.476)+.015*cos(23.*a+age*.151);
   float d=length(q*vec2(.93,1.17))-(.04+weight*(.46+.21*strike))*(1.+wrinkle);
   if(d<.014)c=mix(c,texture(alternateImage,uv).rgb*(.87+.11*weight),1.-smoothstep(-.014,.014,d));
   float fringe=weight*exp(-abs(d)*40.)*(.55+.45*pow(.5+.5*cos(a*17.+age*1.7),2.));
   c+=prism(.27*sin(a*1.7+age*.38)+.25)*fringe*(.22+.19*strike);
   c+=edgeColor*weight*exp(-abs(d-.067)*19.)*.079;
   float cut=exp(-abs(d)*91.)*weight*(.49+.40*pow(.5+.5*sin(a*21.+age*.73),6.));
   c+=mix(vec3(.48,.37,.27),edgeColor,.57)*cut*.32;
 }
 if(flightFx>.001){
   float mot=streaks(p,65.,5.3,1.)*.40+streaks(p*vec2(.92,1.13),47.,10.1,.58)*.36;
   mot*=flightFx*(.77+.49*thrust);
   c+=mix(vec3(.53,.73,.92),edgeColor,.42)*mot;
 }
 frag=vec4(clamp(c,0.,1.),1.);
}`;
root.VoyagerUniverse={vertex,fragmentFor,composite};
})(window);
