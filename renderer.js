const VEIL_V=`#version 300 es
precision highp float;
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec3 color; layout(location=3) in float emissive;
uniform mat4 model,viewProjection;
out vec3 n,p,c;out float e;
void main(){vec4 w=model*vec4(position,1.);p=w.xyz;n=mat3(model)*normal;c=color;e=emissive;gl_Position=viewProjection*w;}`;
const VEIL_F=`#version 300 es
precision highp float;
in vec3 n,p,c;in float e;out vec4 frag;
uniform vec3 eye,accent,ambiance;uniform float thrust;
void main(){
 vec3 N=normalize(n); if(!gl_FrontFacing)N=-N;
 vec3 V=normalize(eye-p),L=normalize(vec3(-.68,.83,-.4)),B=normalize(vec3(.65,-.25,.57));
 float diff=max(dot(N,L),0.), rim=pow(1.-max(dot(N,V),0.),2.7);
 float spec=pow(max(dot(N,normalize(L+V)),0.),mix(25.,90.,max(c.r,c.g)));
 float bounce=max(dot(N,B),0.);
 vec3 base=pow(c,vec3(1.54));
 vec3 body=base*(vec3(.21,.24,.30)+.99*diff*vec3(1.,.96,.86)+ .49*bounce*ambiance);
 body+=spec*.36*mix(vec3(1.,.88,.70),accent,.24)+rim*(ambiance*.12+.115*accent);
 vec3 emit=pow(mix(c,accent,smoothstep(.20,.90,e)*.48),vec3(1.25))*(1.15+1.4*thrust)*e;
 vec3 power=body+emit;
 frag=vec4(pow(1.-exp(-power*1.6),vec3(.4545)),1.);
}`;
const JET_V=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;layout(location=1) in vec2 data;
uniform mat4 model,viewProjection;uniform float dpr;
out float strength;out float hue;
void main(){strength=data.x;hue=data.y;vec4 c=viewProjection*model*vec4(position,1.);gl_Position=c;gl_PointSize=clamp(dpr*(18.+38.*strength)/max(.60,c.w/10.),1.5,68.);}`;
const JET_F=`#version 300 es
precision highp float;
in float strength,hue;uniform vec3 accent;
out vec4 frag;
void main(){vec2 p=(gl_PointCoord-.5)*2.;float r=dot(p,p);float a=(exp(-r*14.)*.64+exp(-r*5.5)*.16)*strength*max(0.,1.-r);vec3 tint=mix(accent,vec3(.47,.70,1.),hue);frag=vec4(tint,a);}`;
(function(){
  'use strict';
  const canvas=document.getElementById('flight-canvas');
  const display=window.VoyagerUI?.settings || {};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let settings={scene:'auto',accent:[.38,.85,.80],variant:9,sensitivity:1,quality:'auto',trails:true,
    inspect:false,paused:false,reduced:reduced.matches,...display};
  const event=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
  window.addEventListener('voyager:settings',e=>{settings={...settings,...e.detail};drawOnce=true;});
  reduced.addEventListener?.('change',e=>{settings.reduced=e.matches;});
  const f=new window.VoyagerFlight.Flight(), rig=new window.VoyagerFlight.ChaseCamera();
  let drawOnce=true,hostFPS=0;
  if(typeof window.wallpaperRegisterAudioListener==='function'){
    const previous=window.wallpaperPropertyListener||{}, prior=previous.applyGeneralProperties;
    window.wallpaperPropertyListener={...previous,applyGeneralProperties(props){
      if(Number.isFinite(props?.fps)&&props.fps>0)hostFPS=Math.max(12,props.fps);
      if(typeof prior==='function')prior.call(previous,props);
    }};
  }
  const camera={turn:0,tilt:0,drag:null};
  function onpointer(e) {
    if(!settings.inspect) return;
    camera.drag=[e.clientX,e.clientY];
    canvas.setPointerCapture?.(e.pointerId);
  }
  canvas.addEventListener('pointerdown',onpointer);
  canvas.addEventListener('pointermove',e=>{
    if(!camera.drag) return;
    camera.turn+=(e.clientX-camera.drag[0])*.009;
    camera.tilt=Math.min(.94,Math.max(-.55,camera.tilt+(camera.drag[1]-e.clientY)*.008));
    camera.drag=[e.clientX,e.clientY];drawOnce=true;
  });
  for(const k of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(k,()=>{camera.drag=null;});
  const canvasError=document.createElement('div');
  canvasError.setAttribute('role','alert');canvasError.hidden=true;
  canvasError.style.cssText='position:fixed;z-index:10;inset:auto 15% 20%;padding:1em;background:#101c30;color:white;font:15px system-ui';
  canvas.after(canvasError);
  let raf=0, context=null;
  function init(){
    if(raf)cancelAnimationFrame(raf);
    let gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true,powerPreference:'default'});
    if(!gl){canvasError.hidden=false;canvasError.textContent='Signal Voyager needs WebGL 2 and hardware acceleration to draw the 3D ship.';return;}
    canvasError.hidden=true;
    context=gl;
    function program(v,f){
      function make(type,txt){
        const s=gl.createShader(type);gl.shaderSource(s,txt);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const log=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(log);}
        return s;
      }
      const vs=make(gl.VERTEX_SHADER,v),fs=make(gl.FRAGMENT_SHADER,f),p=gl.createProgram();
      gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
      gl.deleteShader(vs);gl.deleteShader(fs);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const u={};
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
        const a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name);
      }
      return {p,u};
    }
    let sky,ship,jet,composite;
    try {
      sky=program(VoyagerUniverse.vertex,VoyagerUniverse.fragment);
      ship=program(VEIL_V,VEIL_F);jet=program(JET_V,JET_F);
      composite=program(VoyagerUniverse.vertex,'#version 300 es\nprecision highp float;in vec2 uv;out vec4 frag;uniform sampler2D frameImage;void main(){frag=texture(frameImage,uv); }');
    } catch(e){canvasError.hidden=false;canvasError.textContent='The GPU could not compile the scene shader.';console.error(e);return;}
    const blank=gl.createVertexArray();
    const shipVao=gl.createVertexArray(), shipBuffer=gl.createBuffer();
    gl.bindVertexArray(shipVao);gl.bindBuffer(gl.ARRAY_BUFFER,shipBuffer);
    for(const [i,n,offset] of [[0,3,0],[1,3,12],[2,3,24],[3,1,36]]){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,offset);
    }
    const jetVao=gl.createVertexArray(),jetBuffer=gl.createBuffer();
    gl.bindVertexArray(jetVao);gl.bindBuffer(gl.ARRAY_BUFFER,jetBuffer);
    for(const [i,n,o] of [[0,3,0],[1,2,12]]){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,20,o);
    }
    const frame=gl.createFramebuffer(),color=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,color);
    for(const pname of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,pname,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    let m=null,variant=-1, sw=0,sh=0, scale=.57, fps=60,fpsClock=0, frames=0, budget=1.6;
    let last=0, lastBroadcast=-1, lastShipPos=[0,0,0];
    const jetsData=new Float32Array(30*2*5);
    const mtx=(a,b)=>{const out=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      out[j*4+i]=a[i]*b[j*4]+a[4+i]*b[j*4+1]+a[8+i]*b[j*4+2]+a[12+i]*b[j*4+3];
    }return out;};
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const minus=(a,b)=>a.map((x,i)=>x-b[i]);
    const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    function view(eye,target){
      const z=norm(minus(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
      return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
    }
    function perspective(fov,aspect){const p=1/Math.tan(fov*.5),n=.1,b=180;
      return new Float32Array([p/aspect,0,0,0,0,p,0,0,0,0,(b+n)/(n-b),-1,0,0,2*b*n/(n-b),0]);}
    function transform(yaw,roll,pitch,pos){
      const sy=Math.sin(yaw),cy=Math.cos(yaw),sz=Math.sin(roll),cz=Math.cos(roll),sx=Math.sin(pitch),cx=Math.cos(pitch);
      const a=[cy,0,-sy,0,0,1,0,0,sy,0,cy,0,pos[0],pos[1],pos[2],1];
      const b=[cz,sz,0,0,-sz,cz,0,0,0,0,1,0,0,0,0,1];
      const c=[1,0,0,0,0,cx,sx,0,0,-sx,cx,0,0,0,0,1];
      return mtx(a,mtx(b,c));
    }
    function resize(which){
      const dpr=Math.min(devicePixelRatio||1,1.55);
      const width=Math.max(2,canvas.clientWidth), height=Math.max(2,canvas.clientHeight);
      const d=Math.min(dpr,2048/width,1360/height);
      const w=Math.round(width*d),h=Math.round(height*d);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const cap=which===2?1520:which===0?650:900;
      const factor=Math.min(scale,cap/w,cap/h);
      const ww=Math.max(2,Math.ceil(w*factor)),hh=Math.max(2,Math.ceil(h*factor));
      if(sw!==ww||sh!==hh){
        sw=ww;sh=hh;gl.bindTexture(gl.TEXTURE_2D,color);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,sw,sh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      }
      return {w,h,d};
    }
    function shipMesh(seed){
      m=VoyagerShip.make(seed);variant=seed;
      gl.bindBuffer(gl.ARRAY_BUFFER,shipBuffer);gl.bufferData(gl.ARRAY_BUFFER,m.data,gl.STATIC_DRAW);
    }
    function render(ms){
      raf=requestAnimationFrame(render);
      const secs=ms*.001, rawDt=last?secs-last:1/60;
      if(last&&hostFPS&&rawDt<.96/hostFPS&&!drawOnce) return;
      last=secs;
      if(document.hidden&&!drawOnce) return;
      const paused=!!settings.paused;
      if(paused&&!drawOnce)return;
      drawOnce=false;
      const isLow=settings.quality==='low', high=settings.quality==='high';
      if(!paused){
        fpsClock+=rawDt;frames++;
        if(fpsClock>=1.15){
          fps=frames/fpsClock;fpsClock=0;frames=0;
          if(!high&&!isLow&&secs>budget){
            if(fps<42)scale=Math.max(.33,scale-.065);
            else if(fps>56)scale=Math.min(.70,scale+.016);
            budget=secs+2.0;
          }
        }
      }
      if(high) scale=.89;
      else if(isLow)scale=.48;
      else scale=Math.min(.70,scale);
      const tier=high?2:isLow||scale<.54?0:1, {w,h,d}=resize(tier);
      const audio=window.VoyagerAudio?.sample(secs)||{available:false,bins:[]};
      f.update(paused?0:rawDt,audio,settings);
      const aspect=w/h, accent=settings.accent||[.38,.85,.8], optVariant=Math.max(0,Math.min(999,Number(settings.variant??9)));
      if(optVariant!==variant)shipMesh(optVariant);
      const thrust=Math.min(1,f.pulse*.75+f.bass*.5+f.energy*.19);
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.viewport(0,0,sw,sh);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      gl.useProgram(sky.p);gl.bindVertexArray(blank);
      gl.uniform2f(sky.u.resolution,sw,sh);
      for(const [k,x] of Object.entries({seconds:f.t,distance:f.distance,drive:f.warp,pulse:f.pulse,beatAge:Math.min(99,f.t-f.lastBeat),phraseAge:Math.min(99,f.t-f.downbeat),strike:f.strike,arc:f.arc,energy:f.energy,mid:f.mid,treble:f.high,variantKey:optVariant+f.journey*127,originKey:optVariant+f.fromJourney*127,transition:f.transition}))
        if(sky.u[k])gl.uniform1f(sky.u[k],x);
      gl.uniform3fv(sky.u.accent,accent);
      for(const [k,x] of Object.entries({sector:f.scene,originSector:f.from,tier}))gl.uniform1i(sky.u[k],x);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);
      gl.useProgram(composite.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);
      gl.uniform1i(composite.u.frameImage,0);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
      const travel=f.phase, portrait=aspect<.86;
      const chase=rig.update(f,paused?1/48:rawDt,{inspect:settings.inspect,portrait,
        reduced:settings.reduced,turn:camera.turn,tilt:camera.tilt,dragging:!!camera.drag});
      const {eye,aim,body:pos,blend}=chase;
      const vp=mtx(perspective(portrait?.93:.76,aspect),view(eye,aim));
      lastShipPos=pos;
      const model=transform(chase.yaw,chase.roll,chase.pitch,pos);
      const inspect=!!settings.inspect;
      gl.useProgram(ship.p);gl.bindVertexArray(shipVao);
      gl.uniformMatrix4fv(ship.u.model,false,model);gl.uniformMatrix4fv(ship.u.viewProjection,false,vp);
      gl.uniform3fv(ship.u.eye,eye);gl.uniform3fv(ship.u.accent,accent);gl.uniform1f(ship.u.thrust,.12+thrust);
      const light=[[.29,.48,.56],[.50,.26,.56],[.54,.49,.39],[.25,.51,.67],[.58,.27,.34],[.48,.33,.65],[.29,.41,.81]];
      const fade=f.transition*f.transition*(3-2*f.transition);
      const a=light[f.from]||light[0],b=light[f.scene]||light[0];
      gl.uniform3fv(ship.u.ambiance,a.map((x,i)=>x+(b[i]-x)*fade));
      gl.drawArrays(gl.TRIANGLES,0,m.triangles*3);
      if(settings.trails!==false&&blend<.995){
        let count=0,total=tier===0?15:29;const stream=3.55+thrust*6.8;
        for(const j of m.jets){
          for(let i=0;i<total;i++){
            const u=(i/total+.42*f.distance/stream)%1, phase=i*17.69+f.t*.72;
            const spread=.018+.39*u*u;
            const strength=(1-blend)*(1-u)**1.75*(.32+thrust*.56)*(.75+.25*Math.sin(phase));
            const off=count*5;
            jetsData.set([j[0]+Math.cos(phase)*spread+.17*u*Math.sin(travel*.67-u*4.5),
              j[1]+Math.sin(phase)*spread,j[2]-.12-u*stream,strength,.36*u],off);count++;
          }
        }
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
        gl.useProgram(jet.p);gl.bindVertexArray(jetVao);gl.bindBuffer(gl.ARRAY_BUFFER,jetBuffer);gl.bufferData(gl.ARRAY_BUFFER,jetsData.subarray(0,count*5),gl.DYNAMIC_DRAW);
        gl.uniformMatrix4fv(jet.u.model,false,model);gl.uniformMatrix4fv(jet.u.viewProjection,false,vp);
        gl.uniform3fv(jet.u.accent,accent);gl.uniform1f(jet.u.dpr,d);
        gl.drawArrays(gl.POINTS,0,count);gl.depthMask(true);gl.disable(gl.BLEND);
      }
      if(secs-lastBroadcast>.119){
        lastBroadcast=secs;
        event('voyager:telemetry',{scene:VoyagerFlight.order[f.scene],phase:f.phase,transition:f.transition,
          energy:f.energy,bass:f.bass,mid:f.mid,high:f.high,onset:f.onset,speed:f.warp,fps,triangles:m.triangles,
          bins:audio.bins,bpm:f.bpm,title:audio.title||'',source:audio.kind||'',available:audio.available,
          quality:settings.quality,drawScale:scale,paused,inspect,ready:true});
      }
      window.Voyager={rendered:true,triangles:m.triangles,parts:m.chunks,sector:f.scene,fromSector:f.from,
        seconds:f.t,distance:f.distance,beats:f.beats,drive:f.warp,thrust,scale,sceneResolution:[sw,sh],canvasResolution:[w,h],
        camera:eye,shipPosition:lastShipPos,inspect};
    }
    raf=requestAnimationFrame(render);
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);
    canvasError.hidden=false;canvasError.textContent='Recovering the graphics context…';});
  canvas.addEventListener('webglcontextrestored',init);
  window.addEventListener('resize',()=>{drawOnce=true;});
  init();
})();

