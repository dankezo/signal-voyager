(function(root){
'use strict';
const vertex=`#version 300 es
out vec2 uv;
void main(){ vec2 xy=2.*vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))-1.; uv=.5*xy+.5;gl_Position=vec4(xy,0.,1.); }`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform vec2 resolution;
uniform vec3 accent;
uniform float seconds,distance,kick,beatAge,motionBass,motionMid,motionSpark,treble,variation,pitch,contour,morph;
uniform vec4 oldA,newA,oldB,newB;
uniform vec4 topologyOld,topologyNew;
uniform float localBeat;
uniform vec4 secondaryMotion; // bass body, mid glint, high shards, note articulation
uniform vec4 secondaryPhase; // bass, mid, high radians; signed melodic contour
uniform vec4 phraseDesign;
uniform vec4 gesture; // bloom, fold, spin radians, signed zoom
uniform float diagonal,splitPhase;
uniform int tier;
const float PI=3.14159265358979;
float hash(vec3 h){ h=fract(h*.1031); h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z); }
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float lineAt(float x,float d){return exp2(-abs(x)*d);}
float glassPoly(vec2 q,vec2 size,float chip){
 q=abs(q)/size;
 return 1.-max(max(q.x,q.y),dot(q,vec2(.55, .55+chip*.46)));
}
float roof(vec2 q){
 return 1.-max(abs(q.y),max(abs(q.x)+.43*q.y,abs(q.x)*.74-.62*q.y));
}
float strut(vec2 p,vec2 a,vec2 b,float width){
 vec2 d=b-a, r=p-a;
 return width-length(r-d*clamp(dot(r,d)/dot(d,d),0.,1.));
}
float organelle(vec2 q,vec2 center,vec2 stretch,float wall){
 vec2 p=(q-center)/stretch;
 float radius=length(p)+.095*p.x*p.y;
 return max((wall-abs(radius-.77))*.83,(.21-length(p-vec2(.13,-.085)))*.52);
}
// Four different signed fields share coordinates; family changes move through their intersections.
float grammar(int family,vec2 q,vec3 k){
 if(family==0){
    float plate=mix(roof(q),glassPoly(q,vec2(1.),k.y),k.x);
    float cutDistance=abs(q.x*.60-q.y*.29+.15*(k.z-.5));
    return min(plate,max(cutDistance-(.010+.14*k.y),.46-abs(q.y)));
 }
 if(family==1){
    // Elliptical keystone ribs open onto black space.
    float w=.082+.105*k.y;
    vec2 a=vec2(q.x*.87,q.y+.11);
    float ribs=w-abs(length(vec2(a.x,a.y*.81))-(.76+.11*k.x));
    float web=w*.65-abs(length(vec2(a.x+.18,a.y*.91))-(.50+.12*k.z));
    float arch=max(ribs,web);
    return max(min(arch,a.y+.59),min(.085-abs(abs(a.x)-.76),.41-abs(a.y+.50)));
 }
 if(family==2){
    // Three nonconcentric shells with an offset seed at the heart of each.
    float big=organelle(q,vec2(.05,.05),vec2(.64+.20*k.x,.95),.095+.14*k.y);
    float left=organelle(q,vec2(-.62,.30-.41*k.z),vec2(.41,.50+.25*k.x),.091+.097*k.y);
    float right=organelle(q,vec2(.69,.23*k.z-.27),vec2(.36+.15*k.x,.56),.083+.08*k.y);
    return max(big,max(left,right));
 }
 // Articulated conductive tree with separate crown, root and offshoots.
 float width=.047+.075*k.y;
 vec2 fork=vec2(-.16+.34*k.z,.11), joint=vec2(.38,.29+.28*k.x);
 vec2 root=vec2(-.97,-.55+k.z*.22), crown=vec2(.96,.71+.17*k.z);
 float skeleton=max(strut(q,root,fork,width*1.38),strut(q,fork,joint,width));
 skeleton=max(skeleton,strut(q,joint,crown,width*.78));
 skeleton=max(skeleton,strut(q,fork,vec2(-.57,.85),width*.76));
 skeleton=max(skeleton,strut(q,joint,vec2(.69,-.76+.36*k.x),width*.70));
 skeleton=max(skeleton,strut(q,vec2(-.46,-.32),vec2(-.12,-.88),width*.54));
 return max(skeleton,max(.126-length(q-fork),.099-length(q-joint)));
}
vec3 blackglassInk(float deck, float bias){
 vec3 ocean=mix(vec3(.0015,.11,.24),vec3(.015,.76,.88),bias);
 vec3 iris=mix(vec3(.065,.004,.18),vec3(.61,.036,.67),bias);
 vec3 resin=mix(vec3(.20,.021,.002),vec3(1.,.42,.045),bias);
 return deck<.5?ocean:(deck<1.5?iris:resin);
}
float inkDeck(float seed,float seedB){
 float roll=fract(seed*.89+seedB*.36+variation*.49);
 return roll<.44?0.:(roll<.83?1.:2.);
}
// Broad parallax ribbons and narrow striations share a phase but not a palette.
vec3 blackglassSky(vec2 p,float z,float angle,float bloomGesture){
 vec2 q=rot(-.52)*p;
 float drift=z*.006+seconds*.041;
 float curl=.13*sin(q.x*3.1+drift)+.05*sin(q.x*8.2-drift*.8);
 float body=clamp(secondaryMotion.x,0.,1.);
 // A low sustained note stretches the curtain locally instead of moving the lens.
 float wave=sin(secondaryPhase.x-q.x*2.2+drift*.3);
 float waveFar=cos(secondaryPhase.x+q.x*1.68-drift*.4);
 float upper=q.y-(.32+.17*phraseDesign.x)-curl-.115*body*wave;
 float lower=(rot(.31)*p).y+(.42+.16*phraseDesign.x)+.11*sin(q.x*3.4+drift*.8)-.06*cos(q.x*8.4+drift*.6)+.092*body*waveFar;
 float cyan=lineAt(upper,8.-2.0*body)*(.23+.77*smoothstep(-.56,1.45,q.x));
 float pink=lineAt(lower,7.-1.4*body)*(.22+.78*smoothstep(.0,1.45,-q.x));
 float weave=.60+.40*cos(q.x*11.4+upper*45.+drift*1.8);
 float strands=lineAt(upper+.12*sin(q.x*1.7+drift*.53),29.)*(.32+.68*weave*weave);
 float violet=lineAt(lower-.085*cos(q.x*4.2+drift),28.)*(.48+.52*cos(q.x*15.1-lower*18.)*cos(q.x*15.1-lower*18.));
 float radius=length(p);
 float vanishing=exp2(-radius*5.4);
 float curtain=.5+.5*sin(4.*angle+drift*.9+radius*11.);
 vec3 c=vec3(.000055,.000072,.00022);
 c+=vec3(.002,.113,.18)*(cyan*.23+strands*.094)*(1.+bloomGesture*.39+.18*body*(.55+.45*wave));
 c+=mix(vec3(.085,.007,.192),vec3(.185,.043,.068),smoothstep(.31,.80,phraseDesign.w+.11*q.x))*(pink*.18+violet*.079)*(1.+.16*body*(.55+.45*waveFar));
 c+=vec3(.007,.026,.093)*vanishing*(.17+.14*curtain);
 // Two quiet currents with different motion in depth; neither comes from the beat.
 vec2 dust=(rot(.17)*p)*vec2(47.,34.)+vec2(.35*sin(seconds*.17)+seconds*.21,.10*z-seconds*.39);
 vec2 id=floor(dust),fr=fract(dust)-.5;
 float seed=hash(vec3(id,4.1));
 float grain=(1.-smoothstep(.004,.09,length(fr+vec2(.12,.13)*sin(seed*16.))))*step(.957,seed);
 c+=grain*mix(vec3(.009,.060,.10),vec3(.10,.009,.06),step(.4,fract(seed*75.)))*(.25+.75*max(pink,cyan));
 vec2 farDust=rot(-.34)*p*vec2(67.,50.)+vec2(-.085*seconds,.033*z+.11*seconds);
 float mote=hash(vec3(floor(farDust),9.17));
 vec2 crumb=fract(farDust)-vec2(.50,.50)+.25*vec2(sin(mote*99.),cos(mote*63.));
 float speck=step(.953,mote)*(1.-smoothstep(.001,.13,dot(crumb,crumb)*2.4));
 c+=vec3(.0006,.005,.009)*speck*(.35+.65*cyan);
 return c;
}
void main(){
 vec2 p=(uv*2.-1.)*vec2(resolution.x/resolution.y,1.);
 float zoom=clamp(gesture.w,-.30,.40), bend=clamp(gesture.y,0.,1.);
 float radiant=clamp(gesture.x,0.,1.);
 vec2 cam=p*vec2(.87,1.)/(1.+zoom);
 vec3 ray=normalize(vec3(cam+vec2(.023*sin(seconds*.11),.031),1.18));
 float angle=atan(ray.y,ray.x);
 float z=mod(distance,16384.);
 float cell=floor(z/9.25);
 vec4 phrase=clamp(phraseDesign,0.,1.);
 vec3 sky=blackglassSky(p,z,angle,radiant);
 vec3 glass=vec3(0.);float trans=1.;
 float diagLine=dot(p,vec2(.50,-.80));
 float diagonalFront=mix(-.85,.91,splitPhase);
 float splitStrength=diagonal*lineAt(diagLine-diagonalFront,4.8);
 float hi=smoothstep(.03,.68,secondaryMotion.z);
 float midGlint=smoothstep(.015,.79,secondaryMotion.y);
 float note=smoothstep(.018,.74,secondaryMotion.w);
 // Nine analytic slices on low tier; individual surfaces have two faces and a visible sidewall.
 for(int j=0;j<10;j++){
   if(tier==0&&j>=9)break;
   float i=cell+float(j), hz=hash(vec3(i,variation*13.1,3.19)), pd=i*9.25+8.35;
   float d=(pd-z)/ray.z;
   if(d<1.0||d>103.||trans<.021)continue;
   vec2 rd=ray.xy*d;
   float depth=clamp(d/95.,0.,1.), r=length(rd);
   float curl=.5+.5*sin(angle*3.+d*.055+hz*6.28);
   float lag=.43*depth+.17*curl+.105*smoothstep(2.,16.,r);
   float t=smoothstep(lag,lag+.24,morph);
   vec4 A=mix(oldA,newA,t), B=mix(oldB,newB,t);
   vec4 T=clamp(mix(topologyOld,topologyNew,t),0.,1.);
   float splitWave=splitStrength*lineAt(depth-(1.-splitPhase)*.88,4.8);
   float convoy=sin(i*.48-seconds*.94);
   float driftAlign=mix((hz-.5)*.66,.28*convoy,phrase.z);
   float twist=i*.109+driftAlign+.34*(A.x-.5)+gesture.z*(.87-.56*depth)+(.78*phrase.x-.39)*(1.-exp2(-r*.105));
   float steps=hz<.26?4.:(hz<.76?5.:7.);
   float w=2.*PI/steps;
   float idx=floor((angle-twist)/w+.5);
   vec2 v=rot(-twist-idx*w)*rd;
   float flank=sign(v.y);
   v.y=abs(v.y);
   v/=vec2(4.85,3.82)*(1.+A.z*.42+bend*.17);
   float sector=mod(idx,steps);
   float seamFade=1.-smoothstep(.935,1.,abs((angle-twist)/w-idx)*2.);
   float tile=hash(vec3(i,sector,2.7+variation));
   float orient=mix(-.67,.68,tile)+radiant*.34*flank;
   v.y+=.14*sin(v.x*1.42+hz*4.)+.17*bend*cos(v.x*1.63+hz*5.)+splitWave*flank*.48;
   float aperture=(phrase.x-.50)*1.26;
   vec2 center=vec2(1.18+.79*tile+.29*A.z+(.43+.67*(1.-depth))*radiant-.32*bend+aperture+.19*phrase.z*convoy,.50+.25*sin(hz*9.+sector)+.18*A.y+.25*radiant+.28*aperture);
   vec2 g=rot(orient+.28*(B.x-.5))* (v-center);
   float drift=.10+.115*B.z;
   vec2 sideshift=vec2(-drift,.10+tile*.10)*mix(.64,1.,1.-depth);
   vec2 lng=vec2(.86+.72*hz,.29+.39*tile)*(1.+radiant*.32);
   // Stable IDs stay out of the morph; tonal coordinates sweep through family space.
   float identity=hash(vec3(i*.71,sector*.51,8.31));
   float familyPhase=4.*identity+2.35*(T.x-.5)+.70*(T.z-.5)+.34*(A.x-.5);
   float familyR=fract(familyPhase);
   int family=int(mod(floor(familyPhase),4.));
   int nextFamily=(family+1)%4;
   float joinFamily=smoothstep(.33,.73,familyR);
   vec3 tuning=vec3(.29*hz+.71*T.y,clamp(.37*tile+.63*T.z+.67*(phrase.y-.5),0.,1.),.26*identity+.74*T.w);
   // Hollow structures get room for inner chambers rather than stay slit-like.
   vec2 size=lng*vec2(1.0+.19*(T.w-.5)+.32*(phrase.x-.5),(1.42+.89*T.y)*(1.12-.30*phrase.x+.09*phrase.y));
   vec2 normalizedG=g/size;
   vec2 rearG=(g-sideshift)/size;
   float front=-.48,back=-.48;
   if(max(abs(normalizedG.x),abs(normalizedG.y))<1.59){
     if(joinFamily<.999){
       front=grammar(family,normalizedG,tuning);
       back=grammar(family,rearG,tuning);
     }
     if(joinFamily>.001){
       float otherFront=grammar(nextFamily,normalizedG,tuning);
       float otherBack=grammar(nextFamily,rearG,tuning);
       if(joinFamily>.999){front=otherFront;back=otherBack;}
       else {front=mix(front,otherFront,joinFamily);back=mix(back,otherBack,joinFamily);}
     }
   }
   float lip=max(front,back);
   // Irregular small glass trapezoids between the primary blocks rather than repeat their silhouette.
   vec2 shardUV=vec2(v.x*.90+v.y*.35,v.y*1.25-v.x*.18)*vec2(1.35,1.87)+vec2(hz,sector*.09);
   vec2 shardId=floor(shardUV), shardQ=fract(shardUV)-.5;
   float bit=hash(vec3(shardId,i+4.));
   vec2 chipQ=rot(bit*5.4+tile)*shardQ;
   float chipForm=glassPoly(chipQ,vec2(.23+.14*bit,.065+.12*hz),.76)*.43;
   float capsule=(.105+.063*hz-length(chipQ*vec2(.75,1.30)))*1.6;
   float small=mix(chipForm,capsule,T.w);
   float interstice=.61-.51*phrase.y;
   small-=.36*(1.-smoothstep(interstice-.15,interstice+.13,bit));
   small-=(.15+.20*phrase.x)*(1.-smoothstep(.61,1.48+.65*phrase.x,v.x));
   if(v.x<.64||v.x>4.85||v.y>2.05)small=-.52;
   vec2 spar=fract(shardUV*2.77+tile)-.5;
   float pin=(.12-abs(spar.x)*1.43-abs(spar.y)*.84)*1.7;
   pin-=.19*(1.-smoothstep(interstice+.07,interstice+.31,bit));
   if(v.x<.85||v.x>5.55||v.y>2.0)pin=-.52;
   // Highs emit on isolated shard paths independent of geometry and depth occlusion.
   // At both ends they reach zero brightness before the advective path wraps.
   if(hi>.001&&bit>.71&&v.x>.73&&v.x<5.1&&v.y<2.04){
     float age=fract(secondaryPhase.z/(2.*PI)+bit*.913+hz*.616+sector*.114);
     float wake=smoothstep(.012,.20,age)*(1.-smoothstep(.44,.94,age));
     vec2 moving=chipQ-vec2((age-.51)*.44,(age-.24)*(.19+.19*bit));
     float dist=max(abs(moving.x)*.44+abs(moving.y),abs(moving.x)*.67);
     float glimmer=(1.-smoothstep(.021+.035*(1.-age),.084+.042*(1.-age),dist));
     vec3 dustInk=mix(vec3(.025,.44,.68),vec3(.83,.25,.032),step(.865,bit));
     glass+=trans*dustInk*(hi*wake*glimmer*.32*seamFade*smoothstep(2.,9.,d)*(1.-.68*depth));
   }
   float form=max(lip,max(small,pin));
   if(form<-.040)continue;
   float aa=.017+.025*depth;
   float opacity=smoothstep(-aa,aa,form)*smoothstep(1.1,6.9,d)*seamFade;
   float face=smoothstep(-aa,aa,front);
   float faceRim=lineAt(front,33.), backRim=lineAt(back,28.);
   float edge=max(faceRim*.77,backRim*.57);
   // Two triangular facet scales with a physically distinct tinted shadow side.
   vec2 diamond=vec2(g.x+g.y*.65,g.y-g.x*.31)*vec2(2.75+B.z*1.15,3.5+A.x*2.);
   vec2 tri=fract(diamond), gid=floor(diamond);
   float facetID=hash(vec3(gid,900.+step(1.,tri.x+tri.y)+tile));
   float riser=tri.x*.44+tri.y*.56;
   float join=min(min(min(tri.x,1.-tri.x),min(tri.y,1.-tri.y)),abs(tri.x+tri.y-1.));
   float crystal=(family==0?1.:0.)*(1.-joinFamily)+(nextFamily==0?1.:0.)*joinFamily;
   float seam=lineAt(join,36.)*crystal;
   float etch=lineAt(abs(fract((normalizedG.y+.38*normalizedG.x)*7.2+hz)-.5),24.)*(1.-crystal);
   float polish=pow(max(0.,cos(g.x*7.1-g.y*9.+hz*7.+seconds*.36)),10.);
   float deck=inkDeck(tile,hz);
   float warmEdge=step(.86,hash(vec3(i,sector,3.16)));
   vec3 body=blackglassInk(deck,.24+.49*facetID);
   vec3 glintInk=blackglassInk(mix(deck,2.,warmEdge),.84);
   float warmth=smoothstep(.49,.82,phrase.w+.17*sin(angle-.56)+.27*(depth-.50)+.16*(identity-.5));
   body=mix(body,blackglassInk(2.,.17+.47*facetID),warmth*.63);
   glintInk=mix(glintInk,vec3(.96,.53,.125),warmth*.42);
   float material=.29+.11*phrase.y+.29*crystal*facetID+.09*crystal*riser;
   vec3 c=body*mix(.13+.22*backRim,material,face);
   c+=glintInk*(edge*(.55+.22*radiant)+seam*face*.155+etch*face*.10+polish*face*.15);
   float conduit=step(.85,fract(identity*34.+sector*.37))*(1.-crystal*.58);
   c+=glintInk*localBeat*(.17*conduit*etch*max(0.,front)+.065*conduit*edge);
   if(small>lip)c=blackglassInk(inkDeck(bit+.24,tile),.56+.29*bit)*(.28+.36*lineAt(small,35.));
   if(pin>max(lip,small))c=blackglassInk(deck,.90)*(.32+.20*radiant+.72*localBeat*step(.79,bit));
   // Mid bands make one broad specular afterglow travel along a face, not across the camera.
   if(midGlint>.001&&face>.02){
     float wave=.5+.5*cos(normalizedG.y*5.8-normalizedG.x*3.7-secondaryPhase.y+hz*4.1-depth*3.8);
     float wash=smoothstep(.74,1.,wave)*(polish*.64+.36);
     c+=glintInk*face*midGlint*wash*(.045+.23*edge+.10*etch);
   }
   // Tonal articulation follows etched contours and holds direction until pitch turns.
   if(note>.001){
     float sweep=normalizedG.x*(4.9+.82*secondaryPhase.w)+normalizedG.y*(2.2+1.19*secondaryPhase.w);
     float head=.50+.50*cos(sweep-secondaryPhase.y+identity*5.1-depth*2.9);
     float echo=.50+.50*cos(sweep-secondaryPhase.y+identity*5.1-depth*2.9+.42);
     float current=smoothstep(.88,1.,head)+.30*smoothstep(.79,1.,echo);
     float trace=max(edge*.81,face*max(seam,etch)*.76);
     c+=mix(glintInk,vec3(.34,.76,.89),.32)*current*trace*note*.41;
   }
   c+=mix(glintInk,accent,.13)*splitWave*(.10+.20*edge);
   float alpha=opacity*(.43+.10*phrase.y+.29*(1.-depth));
   glass+=trans*c*alpha*(.70+.30*(1.-depth));
   trans*=1.-alpha*.87;
 }
 vec3 c=glass+trans*sky;
 c+=vec3(.015,.089,.13)*splitStrength*lineAt(diagLine,.9)*.078;

 frag=vec4(pow(max(vec3(0.),1.-exp(-c*1.36)),vec3(.49)),1.);
}`;
const composite=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform sampler2D frameImage;
uniform vec2 aspectScale;
uniform vec3 edgeColor;
uniform float flow,thrust,flightFx,spark;
float hash(float s){return fract(sin(s*123.516+5.)*15678.235);}
float streak(vec2 q){
 float a=atan(q.y,q.x)*90., id=floor(a), h=hash(id);
 float ratio=fract(h+flow*(.018+.039*h));
 float x=ratio*ratio*1.95-length(q);
 float tail=mix(.07,.25,thrust)*(.4+.7*ratio);
 return (1.-smoothstep(.05,.20,abs(fract(a)-.5)))*smoothstep(-.018,.014,x)*(1.-smoothstep(.02,tail,x))*h*h;
}
void main(){
 vec3 c=texture(frameImage,uv).rgb;
 c+=edgeColor*(.19+.28*thrust+.18*spark)*flightFx*streak((2.*uv-1.)*aspectScale);
 frag=vec4(min(c,1.),1.);
}`;
root.VoyagerUniverse={vertex,fragment,composite};
})(window);
