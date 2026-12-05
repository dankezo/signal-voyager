/* Run app renderer against a recording WebGL interface, then replay on OpenGL ES 3. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const movie=process.argv[3]==='movie', movieFPS=60;
const dims=movie?[960,600]:(process.argv[3]==='portrait'?[390,844]:[1280,800]);
const mode=process.argv[2]||'matrix',inspect=process.argv[3]==='inspect';
const vals={
 VERTEX_SHADER:35633,FRAGMENT_SHADER:35632,COMPILE_STATUS:35713,LINK_STATUS:35714,ACTIVE_UNIFORMS:35718,
 ARRAY_BUFFER:34962,FLOAT:5126,TEXTURE_2D:3553,TEXTURE_MIN_FILTER:10241,TEXTURE_MAG_FILTER:10240,LINEAR:9729,TEXTURE_WRAP_S:10242,TEXTURE_WRAP_T:10243,CLAMP_TO_EDGE:33071,
 FRAMEBUFFER:36160,COLOR_ATTACHMENT0:36064,STATIC_DRAW:35044,DYNAMIC_DRAW:35048,RGBA8:32856,RGBA:6408,UNSIGNED_BYTE:5121,DEPTH_TEST:2929,BLEND:3042,TRIANGLES:4,
 TEXTURE1:33985,TEXTURE0:33984,DEPTH_BUFFER_BIT:256,SRC_ALPHA:770,ONE:1,POINTS:0
};
const actualAudio=process.env.VOYAGER_PCM_TRACE?JSON.parse(fs.readFileSync(process.env.VOYAGER_PCM_TRACE,'utf8')):null;
let sampleCursor=0, mediaTime=0;
let pending,log=[],frames=[],events=[],cb={},id=0,tick=0;
const wrap = obj=>{
 if (obj===null) return null;
 if (ArrayBuffer.isView(obj)) return [...obj];
 if (obj && obj.__id) return {id:obj.__id};
 return obj;
};
const source=new Map(), programs=new Map();
const gl=new Proxy(vals,{get(o,k){
 if(k in o)return o[k];
 return (...args)=>{
   if(k==='getExtension')return {COMPLETION_STATUS_KHR:37297};
   if(k==='getShaderParameter')return true;
   if(k==='getProgramParameter')return args[1]===o.ACTIVE_UNIFORMS?programs.get(args[0].__id).uniforms.length:true;
   if(k==='getActiveUniform')return {name:programs.get(args[0].__id).uniforms[args[1]]};
   if(k==='getUniformLocation'){const n={__id:++id};log.push([k,[...args.map(wrap),wrap(n)]]);return n;}
   if(k.startsWith('create')){
      const n={__id:++id};log.push([k,[...args.map(wrap),wrap(n)]]);
      if(k==='createProgram')programs.set(n.__id,{shader:[],uniforms:[]});
      return n;
   }
   if(k==='shaderSource')source.set(args[0].__id,args[1]);
   if(k==='attachShader')programs.get(args[0].__id).shader.push(args[1].__id);
   if(k==='linkProgram'){
     const p=programs.get(args[0].__id);const all=p.shader.map(x=>source.get(x)).join('\n');
     for(const [,group] of all.matchAll(/uniform\s+\w+\s+([^;]+);/g))
       for(const name of group.split(',').map(q=>q.trim()))if(!p.uniforms.includes(name))p.uniforms.push(name);
   }
   log.push([k,args.map(wrap)]);
 };
}});
const window={VoyagerUI:{settings:{scene:mode,quality:'auto',inspect,variant:9}},VoyagerAudio:{
 sample(){if(actualAudio){while(sampleCursor+1<actualAudio.length&&actualAudio[sampleCursor+1].t<=mediaTime)sampleCursor++;return mediaTime<actualAudio[0].t?{available:false,bins:[]}:actualAudio[sampleCursor];}if(!movie&&process.argv[3]!=='beat')return {available:false,bins:[]};
 const t=(tick-2)/(movie?movieFPS:60), tap=Math.exp(-30*((t%0.5+0.5)%0.5));
 return {available:true,kind:'cinematic-fixture',kickLevel:tap*.93,bins:Array.from({length:64},(_,i)=>.02+tap*(i<9?.85:i<28?.15:.07))};}},
 addEventListener(k,f){cb[k]=f;},dispatchEvent(e){events.push(e.detail);}};
const canvas={clientWidth:dims[0],clientHeight:dims[1],getContext(){return gl},addEventListener(k,f){cb[k]=f;},after(){}};
const context=vm.createContext({window,document:{getElementById(){return canvas},createElement(){return {setAttribute(){},style:{}}}},matchMedia(){return {matches:false};},
 requestAnimationFrame(f){pending=f;return ++tick;},cancelAnimationFrame(){},devicePixelRatio:1,console,CustomEvent:class{constructor(name,options){this.name=name;this.detail=options.detail;}}});
for(const name of ['flight','ship','dimensions','anomaly','matrix','universe','renderer']){
  let txt=fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8');
  vm.runInContext(txt+'\n'+(name==='renderer'?'':'this.Voyager'+name[0].toUpperCase()+name.slice(1)+'=window.Voyager'+name[0].toUpperCase()+name.slice(1)+';'),context,{filename:name+'.js'});
}
const init=log;
for(let i=0;i<=(movie?599:251);i++){
 log=[];
 if(((movie&&!actualAudio)||process.argv[3]==='transition')&&i===137)cb['voyager:settings']({detail:{scene:'rift'}});
 if(movie&&actualAudio&&process.env.VOYAGER_CAPTURE_SWITCH&&i===314)cb['voyager:settings']({detail:{scene:process.env.VOYAGER_CAPTURE_SWITCH}});
 if(movie&&!actualAudio&&i===326)cb['voyager:settings']({detail:{scene:'gate'}});
 if(movie&&!actualAudio&&i===464)cb['voyager:settings']({detail:{scene:'garden'}});
 mediaTime=i/(movie?movieFPS:60);
 pending(mediaTime*1000);
 if(movie||[0,1,251].includes(i))frames.push(log);
 else frames.push(log.filter(([k])=>/^(create|shaderSource|compileShader|attachShader|linkProgram|deleteShader|getUniformLocation|texImage2D|bindTexture|activeTexture)$/.test(k)||k.startsWith('create')));
}
if(!window.Voyager?.rendered)throw Error('Renderer not active');
console.log(JSON.stringify({init,frames:movie?frames:frames.flat(),movie:movie,movieFPS,
 meta:{mode,inspect,events:events.slice(-3),...window.Voyager}}));

