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
uniform int tier;
const float PI=3.14159265358979;
float hash(vec3 h){ h=fract(h*.1031); h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z); }
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 tint(float h){return .52+.47*cos(6.2831853*(h+vec3(.07,.38,.67)));}
float shape(vec2 p){p=abs(p);return max(max(p.x,p.y),.72*(p.x+p.y));}
float bloom(float x,float s){return exp(-abs(x)*s);}
void main(){
 vec2 p=(uv*2.-1.)*vec2(resolution.x/resolution.y,1.);
 vec3 ray=normalize(vec3(p*vec2(.85,1.)+vec2(.014*sin(seconds*.13),.036),1.12));
 float a=atan(ray.y,ray.x);
 float z=mod(distance,16384.);
 float cell=floor(z/9.25);
 float radius=length(p);
 float cameraHue=.57+.18*variation;
 vec3 backdrop=vec3(.003,.004,.016)+tint(cameraHue+a*.018)*(.014+.031*exp(-radius*2.4));
 vec3 glass=vec3(0.);float trans=1.;
 // Plane positions are immutable in the one world. One evidence field reweaves them.
 for(int j=0;j<11;j++){
   if(tier==0&&j>=9)break;
   float i=cell+float(j), hz=hash(vec3(i,variation*13.1,3.19)), pd=i*9.25+8.35;
   float d=(pd-z)/ray.z;
   if(d<1.0||d>103.||trans<.017)continue;
   float r2=length(ray.xy*d), depth=clamp(d/92.,0.,1.);
   float curl=.5+.5*sin(a*4.+d*.08+hz*6.28);
   // A front reaches the inner facets, then outer facets, then deeper planes.
   float lag=.45*depth+.17*curl+.13*smoothstep(2.,15.,r2);
   float u=clamp((morph-lag)/.245,0.,1.);
   float dissolve=4.*u*(1.-u);
   float t=u*u*(3.-2.*u);
   vec4 A=mix(oldA,newA,t),B=mix(oldB,newB,t);
   float crest=(pd-z-(2.8+beatAge*41.))/6.;
   float pressure=exp(-crest*crest)*exp(-beatAge*.78)*kick;
   float twist=.096*i+(.22+.75*hz)*(A.x-.5)+motionMid*(hz-.50)*.31+contour*.115+dissolve*(hz-.5)*.53;
   // Each plane uses two coupled reflection families, with a third micro lattice.
   // The relative bias, convergence and facet face planes are functions of the tonal vector.
   float steps=5.+floor(hz*4.);
   float w=2.*PI/steps, idx=floor((a-twist)/w+.5);
   vec2 v=rot(-twist-idx*w)*(ray.xy*d);
   v.y=abs(v.y);
   float grow=1.+A.z*.61+motionBass*.38+pressure*.46;
   v/=vec2(4.5,3.6)*grow;
   float spinBias=.28*(2.*A.y-1.)+.13*clamp((pitch-62.)/28.,-1.,1.);
   v=rot(spinBias+(hz-.5)*.22)*v;
   float tile=hash(vec3(i,idx,2.+variation));
   float sway=sin(v.x*(1.9+B.z)+hz*7.1)*(.07+.23*A.w);
   v.y+=sway+dissolve*.17*sin(v.x*4.3+i*.63);
   vec2 leaf=v-vec2(.91+.48*A.z,.33+.15*A.y);
   leaf=rot(.21+.64*(B.x-.5))*leaf;
   vec2 pane=abs(leaf)/vec2(.75+.49*A.w,.23+.23*B.z);
   float bevel=1.-max(max(pane.x,pane.y),pane.x*(.58+B.y*.52)+pane.y*(.54+.52*B.y));
   float cut=abs(sin(v.x*(4.4+B.z*3.)+v.y*(4.9+A.x*5.)+hz*3.2));
   bevel-=smoothstep(.86,.99,cut)*(.10+.16*dissolve)*(1.-smoothstep(.05,.36,bevel));
   vec2 fold=vec2(v.x*.73+v.y*.42,v.y*1.9-v.x*(.22+B.x*.35));
   vec2 gv=fold*vec2(2.4,1.20)+vec2(hz,tile);
   vec2 id=floor(gv), q=fract(gv)-.5;
   float kind=hash(vec3(id,i+tile));
   float med=(1.-shape(rot(.77+B.x*.48)*q/vec2(.24+.25*B.w,.15+.11*A.w)))*.43;
   if(v.x<.43||v.x>4.6||v.y>1.35||kind<.28)med=-.5;
   vec2 g2=fold*vec2(5.8+B.y*3.,5.4)+vec2(hz*8.,tile*3.);
   float micro=hash(vec3(floor(g2),i+4.));
   float chips=(1.-shape((fract(g2)-.5)/(.09+.14*micro)))*.17;
   if(micro<.71||v.x<.27||v.x>4.8||v.y>1.19)chips=-.5;
   float m=max(bevel,max(med,chips));
   if(m<-.052)continue;
   float aa=.021+.016*depth;
   float mask=smoothstep(-aa,aa,m)*smoothstep(1.1,6.6,d);
   vec2 facet=vec2(leaf.x+leaf.y*.61,leaf.y-leaf.x*.30)*vec2(3.8+B.z*3.5,5.0+A.x*2.);
   vec2 frac=fract(facet);
   float edge=min(min(frac.x,1.-frac.x),min(min(frac.y,1.-frac.y),abs(frac.x+frac.y-1.)));
   float trace=1.-smoothstep(.018,.09,edge);
   float stamp=hash(vec3(floor(facet),i*.11+step(1.,frac.x+frac.y)));
   float highlight=bloom(m,.12+18.*(1.-B.w))*.13+.22*trace;
   float hue=cameraHue+.61*(A.x-.50)+.34*(A.y-.50)+stamp*.16+tile*.11+.40*depth;
   float glint=pow(max(0.,.50+.50*cos((leaf.x+leaf.y)*11.+hz*4.+seconds*.4+p.y*2.)),9.);
   float crack=bloom(cut-.89,28.)*dissolve;
   vec3 c=tint(hue)*(.08+.22*stamp+highlight+glint*.18);
   c+=mix(accent,tint(hue+.26),.55)*(.32*pressure+.55*crack+.18*motionSpark+.11*treble)*(highlight+.25);
   float alpha=mask*(.30+.39*(1.-depth));
   if(med>bevel)c*=1.20; if(chips>med&&chips>bevel)c*=1.38;
   glass+=trans*c*alpha*(.52+.48*exp(-depth*1.6));
   trans*=1.-alpha*.78;
 }
 vec3 c=glass+trans*backdrop;
 c+=tint(cameraHue+.23)*(.014+.025*motionSpark)*bloom(radius-.22,4.0);
 frag=vec4(pow(max(vec3(0.),1.-exp(-c*1.71)),vec3(.454545)),1.);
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
