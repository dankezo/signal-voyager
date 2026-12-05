(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var key='signal-voyager.v1';
function read(k,f){try{var v=localStorage.getItem(key+'.'+k);return v?JSON.parse(v):f;}catch(_){return f;}}
function put(k,v){try{localStorage.setItem(key+'.'+k,JSON.stringify(v));return true;}catch(_){return false;}}
function enumVal(value,choices,fallback){return choices.indexOf(value)!==-1?value:fallback;}
function number(value,lo,hi,fallback){return typeof value==='number'&&Number.isFinite(value)?Math.max(lo,Math.min(value,hi)):fallback;}
function flag(value,fallback){return typeof value==='boolean'?value:fallback;}
function validColor(value){return typeof value==='string'&&/^#[a-f\d]{6}$/i.test(value);}
var incoming=read('settings',{});if(!incoming||typeof incoming!=='object')incoming={};
var prefs={
 scene:enumVal(incoming.scene,['auto','matrix','crystal','nebula','rift','gate','garden'],'auto'),
 color:validColor(incoming.color)?incoming.color:'#84ffe0',
 variant:Math.round(number(incoming.variant,0,19,0)),
 dwell:Math.round(number(incoming.dwell,20,240,20)/5)*5,
 sensitivity:number(incoming.sensitivity,.35,2.2,1),
 quality:enumVal(incoming.quality,['auto','low','high'],'auto'),
 trails:flag(incoming.trails,true),
 clock:flag(incoming.clock,false),
 title:flag(incoming.title,true),
 spectrum:flag(incoming.spectrum,true),
 calendar:flag(incoming.calendar,true),
 dock:flag(incoming.dock,true)
};
var state={scene:prefs.scene,accent:[.52,1,.88],variant:prefs.variant,dwell:prefs.dwell,sensitivity:prefs.sensitivity,quality:prefs.quality,trails:prefs.trails,inspect:false,paused:false};
var scenic=false, drawer=null;
var status=$('status');
var audio=window.VoyagerAudio;
var sceneNames={matrix:['Prism Cathedral','M–01','Kaleidoscopic architecture · Flight telemetry'],auto:['Deep field','AUTO','Autonomous route · Flight telemetry'],crystal:['Crystal fields','C–01','Crystalline belt · Flight telemetry'],nebula:['Nebula passage','N–02','Diffuse gas region · Flight telemetry'],rift:['Mirror rift','R–04','Prismatic fracture · Flight telemetry'],gate:['Fractal gate','F–06','Recursive architecture · Flight telemetry'],garden:['Phase garden','P–07','Folded caustics · Flight telemetry']};
var formatTime=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'});
var formatDay=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'});
var formatWeek=new Intl.DateTimeFormat(undefined,{weekday:'narrow'});
function sync(){
 var rgb=[parseInt(prefs.color.slice(1,3),16),parseInt(prefs.color.slice(3,5),16),parseInt(prefs.color.slice(5,7),16)];
 state.scene=prefs.scene;state.accent=rgb.map(function(x){return x/255;});state.variant=prefs.variant;
 state.dwell=prefs.dwell;state.sensitivity=prefs.sensitivity;state.quality=prefs.quality;state.trails=prefs.trails;
 document.documentElement.style.setProperty('--accent',prefs.color);
 document.documentElement.style.setProperty('--accent-rgb',rgb.join(','));
 $('dwell-value').textContent=Math.floor(prefs.dwell/60)+':'+String(prefs.dwell%60).padStart(2,'0');
 $('variant-value').textContent=String(prefs.variant+1).padStart(2,'0');
 $('sensitivity-value').textContent=prefs.sensitivity.toFixed(2)+'×';
 $('top-clock').hidden=!prefs.clock;$('track-title').hidden=!prefs.title;
 $('website-dock').hidden=!prefs.dock||!links?.length;
 $('spectrum-row').hidden=!prefs.spectrum;$('calendar-widget').hidden=!prefs.calendar;
 $('inspect').setAttribute('aria-pressed',String(state.inspect));
 $('inspect').textContent=state.inspect?'Return to flight':'Inspect ship';
 $('paused-setting').checked=state.paused;
 put('settings',prefs);
 window.dispatchEvent(new CustomEvent('voyager:settings',{detail:Object.assign({},state,{accent:state.accent.slice()})}));
}
window.VoyagerUI={settings:state};
function bind(id,keyName,parser,event){
 var input=$(id);
 if(input.type==='checkbox')input.checked=prefs[keyName];
 else input.value=prefs[keyName];
 input.addEventListener(event||'change',function(){prefs[keyName]=parser(input);sync();});
}
bind('scene-setting','scene',function(e){return enumVal(e.value,['auto','matrix','crystal','nebula','rift','gate','garden'],'auto');});
bind('dwell-setting','dwell',function(e){return number(e.valueAsNumber,20,240,20);},'input');
bind('accent-setting','color',function(e){return validColor(e.value)?e.value:prefs.color;},'input');
bind('variant-setting','variant',function(e){return number(e.valueAsNumber,0,19,0);},'input');
bind('sensitivity-setting','sensitivity',function(e){return number(e.valueAsNumber,.35,2.2,1);},'input');
bind('quality-setting','quality',function(e){return enumVal(e.value,['auto','low','high'],'auto');});
[['clock','clock'],['title','title'],['spectrum','spectrum'],['calendar','calendar'],['dock','dock'],['trails','trails']].forEach(function(x){bind(x[0]+'-setting',x[1],function(e){return e.checked;});});
$('paused-setting').addEventListener('change',function(e){state.paused=e.currentTarget.checked;sync();});
function show(which){
 drawer=which;
 ['settings','widgets'].forEach(function(k){
  var active=k===which;$(k).hidden=!active;
  $(k+'-button').setAttribute('aria-expanded',String(active));
 });
 if(which)$('close-'+which).focus({preventScroll:true});
}
function close(){
 var prev=drawer;show(null);if(prev)$(prev+'-button').focus({preventScroll:true});
}
['settings','widgets'].forEach(function(k){
 $(k+'-button').addEventListener('click',function(){if(drawer===k)close();else show(k);});
 $('close-'+k).addEventListener('click',close);
});
function setScenic(value,focus){
 scenic=!!value;
 if(scenic){if(editing)toggleEdit(false,false);show(null);}
 document.body.classList.toggle('scenic',scenic);
 $('scenic').setAttribute('aria-pressed',String(scenic));
 $('return-cockpit').hidden=!scenic;
 if(!scenic)paintLayout();
 if(focus)(scenic?$('return-cockpit'):$('scenic')).focus({preventScroll:true});
}
window.VoyagerUI.setScenic=function(value){setScenic(value,false);};
window.VoyagerUI.getScenic=function(){return scenic;};
function inspect(){
 state.inspect=!state.inspect;sync();
}
$('scenic').addEventListener('click',function(){setScenic(!scenic,true);});
$('return-cockpit').addEventListener('click',function(){setScenic(false,true);});
$('inspect').addEventListener('click',inspect);
window.addEventListener('keydown',function(e){
 if(e.key==='Escape'){if(gesture){e.preventDefault();endGesture(false);return;}if(drawer){e.preventDefault();close();return;}if(editing){e.preventDefault();toggleEdit(false,true);return;}}
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName||'')||e.target.isContentEditable)return;
 var pressed=e.key.toLowerCase();
 if(pressed==='h'){e.preventDefault();setScenic(!scenic,true);}
 else if(pressed==='i'){e.preventDefault();inspect();}
});
var layoutSpec={
 clock:{x:0,y:.05,w:176,h:88,minW:134,minH:68,maxW:310,maxH:175},
 calendar:{x:0,y:.43,w:228,h:165,minW:156,minH:105,maxW:360,maxH:320},
 signal:{x:1,y:.53,w:218,h:96,minW:148,minH:73,maxW:360,maxH:240}
};
var editing=false,gesture=null,layoutFrame=0;
var layoutKeys=Object.keys(layoutSpec),layout={};
var savedLayout=read('desktop-layout',{})||{};
var layoutTools=$('layout-tools'),layoutFeedback=$('layout-feedback');
var mast=document.querySelector('.mast'),command=document.querySelector('.command');
var widgetControls=Array.prototype.slice.call(document.querySelectorAll('[data-widget-toggle]'));
function defaultRect(name,visible){
 var s=layoutSpec[name];return {show:!!visible,x:s.x,y:s.y,w:s.w,h:s.h};
}
function loadRect(name){
 var raw=savedLayout[name],s=layoutSpec[name]; if(!raw||typeof raw!=='object')return defaultRect(name,false);
 return {show:flag(raw.show,false),x:number(raw.x,0,1,s.x),y:number(raw.y,0,1,s.y),
  w:number(raw.w,s.minW,s.maxW,s.w),h:number(raw.h,s.minH,s.maxH,s.h)};
}
layoutKeys.forEach(function(name){
 var s=layoutSpec[name];
 s.panel=$('float-'+name);
 s.move=s.panel.querySelector('[data-move]');
 s.resize=s.panel.querySelector('[data-resize]');
 layout[name]=loadRect(name);
});
function within(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
function layoutBounds(){
 var w=window.innerWidth||document.documentElement.clientWidth;
 var h=window.innerHeight||document.documentElement.clientHeight;
 var safeTop=Math.max(10,Math.min(h*.44,mast.getBoundingClientRect().bottom+9));
 var safeBottom=Math.max(safeTop+28,Math.min(h-8,command.getBoundingClientRect().top-9));
 return {left:10,top:safeTop,right:Math.max(38,w-10),bottom:safeBottom};
}
function rectFor(name,b){
 var v=layout[name],s=layoutSpec[name],spaceW=b.right-b.left,spaceH=b.bottom-b.top;
 var w=within(v.w,Math.min(s.minW,spaceW),Math.min(s.maxW,spaceW));
 var h=within(v.h,Math.min(s.minH,spaceH),Math.min(s.maxH,spaceH));
 return {x:b.left+v.x*(spaceW-w),y:b.top+v.y*(spaceH-h),w:w,h:h};
}
function paintRect(name,r,b){
 var p=layoutSpec[name].panel;
 p.style.left=Math.round(r.x)+'px';p.style.top=Math.round(r.y)+'px';
 p.style.width=Math.round(r.w)+'px';p.style.height=Math.round(r.h)+'px';
 p.classList.toggle('widget-right',b.right-r.x-r.w<3);
 p.classList.toggle('widget-bottom',b.bottom-r.y-r.h<3);
}
function paintLayout(){
 if(scenic)return;
 var b=layoutBounds();
 layoutKeys.forEach(function(name){
  var s=layoutSpec[name], v=layout[name];
  s.panel.hidden=!v.show;s.move.hidden=!editing;s.resize.hidden=!editing;
  if(v.show)paintRect(name,rectFor(name,b),b);
 });
 widgetControls.forEach(function(btn){btn.setAttribute('aria-pressed',String(layout[btn.dataset.widgetToggle].show));});
}
function queueLayout(){
 if(layoutFrame)return;
 layoutFrame=window.requestAnimationFrame(function(){layoutFrame=0;paintLayout();});
}
function rememberLayout(){
 var ok=put('desktop-layout',layout);
 layoutFeedback.textContent=ok?'':'Storage is unavailable. These changes last for this session only.';
 return ok;
}
function focusLayout(){
 var choice=widgetControls.find(function(btn){return !layout[btn.dataset.widgetToggle].show;})||widgetControls[0];
 if(choice)choice.focus({preventScroll:true});
}
function toggleEdit(value,focus){
 if(!value&&gesture)endGesture(false);
 editing=!!value;
 document.body.classList.toggle('layout-editing',editing);
 $('edit-layout').setAttribute('aria-pressed',String(editing));
 $('edit-layout').setAttribute('aria-label',editing?'Lock layout':'Edit layout');
 $('edit-layout').querySelector('span').textContent=editing?'Lock layout':'Edit layout';
 layoutTools.hidden=!editing;
 if(editing){show(null);layoutFeedback.textContent='';}
 else{status.textContent=rememberLayout()?'Widget layout locked and saved.':'Widget layout locked for this session.';}
 paintLayout();
 if(focus){if(editing)focusLayout();else $('edit-layout').focus({preventScroll:true});}
}
$('edit-layout').addEventListener('click',function(){toggleEdit(!editing,true);});
$('open-layout').addEventListener('click',function(){toggleEdit(true,true);});
$('lock-layout').addEventListener('click',function(){toggleEdit(false,true);});
$('reset-layout').addEventListener('click',function(){
 if(gesture)endGesture(false);
 layoutKeys.forEach(function(name){layout[name]=defaultRect(name,layout[name].show);});
 rememberLayout();paintLayout();status.textContent='Widget positions reset.';
});
widgetControls.forEach(function(btn){
 btn.addEventListener('click',function(){
  var name=btn.dataset.widgetToggle;layout[name].show=!layout[name].show;rememberLayout();paintLayout();
  status.textContent=btn.textContent+(layout[name].show?' shown.':' hidden.');
 });
});
function withDelta(g,dx,dy){
 var b=g.bounds,r=g.start,s=layoutSpec[g.name];
 if(g.kind==='move')return {x:within(r.x+dx,b.left,b.right-r.w),y:within(r.y+dy,b.top,b.bottom-r.h),w:r.w,h:r.h};
 var right=r.x+r.w,bottom=r.y+r.h;
 var limitW=g.fromRight?right-b.left:b.right-r.x,limitH=g.fromBottom?bottom-b.top:b.bottom-r.y;
 var w=within(r.w+(g.fromRight?-dx:dx),Math.min(s.minW,limitW),Math.min(s.maxW,limitW));
 var h=within(r.h+(g.fromBottom?-dy:dy),Math.min(s.minH,limitH),Math.min(s.maxH,limitH));
 return {x:g.fromRight?right-w:r.x,y:g.fromBottom?bottom-h:r.y,w:w,h:h};
}
function storeRect(name,r,b,snap,resize){
 var v=layout[name],s=layoutSpec[name];
 if(snap){
  var threshold=15;
  if(r.x-b.left<threshold)r.x=b.left;else if(b.right-r.x-r.w<threshold)r.x=b.right-r.w;
  if(r.y-b.top<threshold)r.y=b.top;else if(b.bottom-r.y-r.h<threshold)r.y=b.bottom-r.h;
 }
 var rangeX=b.right-b.left-r.w,rangeY=b.bottom-b.top-r.h;
 if(rangeX>0)v.x=within((r.x-b.left)/rangeX,0,1);
 if(rangeY>0)v.y=within((r.y-b.top)/rangeY,0,1);
 if(resize){v.w=within(r.w,s.minW,s.maxW);v.h=within(r.h,s.minH,s.maxH);}
 rememberLayout();paintLayout();
}
function draft(name,kind){
 var b=layoutBounds(),r=rectFor(name,b);
 return {name:name,kind:kind,bounds:b,start:r,rect:r,
  fromRight:b.right-r.x-r.w<3,fromBottom:b.bottom-r.y-r.h<3};
}
function startGesture(e,name,kind){
 if(!editing||gesture||e.button!==0)return;
 var active=draft(name,kind);
 active.id=e.pointerId;active.target=e.currentTarget;active.clientX=e.clientX;active.clientY=e.clientY;
 try{active.target.setPointerCapture(e.pointerId);}catch(_){return;}
 gesture=active;layoutSpec[name].panel.classList.add('widget-active');e.preventDefault();
}
function updateGesture(e){
 var g=gesture;if(!g||g.id!==e.pointerId)return;
 g.rect=withDelta(g,e.clientX-g.clientX,e.clientY-g.clientY);
 paintRect(g.name,g.rect,g.bounds);
}
function endGesture(commit,e){
 var g=gesture;if(!g||(e&&g.id!==e.pointerId))return;
 if(commit&&e)updateGesture(e);
 gesture=null;layoutSpec[g.name].panel.classList.remove('widget-active');
 try{if(g.target.hasPointerCapture(g.id))g.target.releasePointerCapture(g.id);}catch(_){}
 var moved=g.rect.x!==g.start.x||g.rect.y!==g.start.y||g.rect.w!==g.start.w||g.rect.h!==g.start.h;
 if(commit&&moved)storeRect(g.name,g.rect,g.bounds,g.kind==='move',g.kind==='resize');
 else paintLayout();
}
function keyboardWidget(e,name,kind){
 if(!editing)return;
 var direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(!direction)return;
 e.preventDefault();e.stopPropagation();
 var g=draft(name,kind),step=e.shiftKey?24:6,r=withDelta(g,direction[0]*step,direction[1]*step);
 storeRect(name,r,g.bounds,false,kind==='resize');
 if(kind==='resize')status.textContent='Widget size '+Math.round(r.w)+' by '+Math.round(r.h)+' pixels.';
}
layoutKeys.forEach(function(name){
 var s=layoutSpec[name];
 [[s.move,'move'],[s.resize,'resize']].forEach(function(control){
  var button=control[0],kind=control[1];
  button.addEventListener('pointerdown',function(e){startGesture(e,name,kind);});
  button.addEventListener('pointermove',updateGesture);
  button.addEventListener('pointerup',function(e){endGesture(true,e);});
  button.addEventListener('pointercancel',function(e){endGesture(false,e);});
  button.addEventListener('lostpointercapture',function(e){endGesture(false,e);});
  button.addEventListener('keydown',function(e){keyboardWidget(e,name,kind);});
 });
});
window.addEventListener('blur',function(){if(gesture)endGesture(false);});
window.addEventListener('resize',function(){if(gesture)endGesture(false);queueLayout();});
function nativeBridge(){
 var host=window.chrome&&window.chrome.webview;
 return window.VoyagerNative===true&&host&&typeof host.postMessage==='function'?host:null;
}
function refreshNative(){
 var host=nativeBridge(), output=$('system-output');
 $('native-tools').hidden=!host;
 if(output){
  output.hidden=!host;
  output.setAttribute('aria-pressed',String(!!window.VoyagerAudio?.state().desktop));
 }
}
$('system-output')?.addEventListener('click',()=>{window.VoyagerAudio?.toggleOutput();refreshNative();});
window.addEventListener('voyager:audio',refreshNative);
$('live-wallpaper')?.addEventListener('click',function(){
 var bridge=nativeBridge();if(bridge)bridge.postMessage('signal-voyager:live-wallpaper');
});
$('desktop-wallpaper').addEventListener('click',function(){
 var bridge=nativeBridge();if(bridge)bridge.postMessage('signal-voyager:desktop-wallpaper');
});
window.addEventListener('voyager:native',refreshNative);
window.addEventListener('pageshow',refreshNative);
refreshNative();

function drawWeek(week,d){
 var stamp=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();
 if(week.dataset.date===stamp)return;
 week.dataset.date=stamp;week.replaceChildren();
 for(var x=0;x<7;x++){
  var day=new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay()+x);
  var title=document.createElement('small');title.textContent=formatWeek.format(day);
  var label=document.createElement('span');label.title=formatDay.format(day);label.append(title,document.createTextNode(String(day.getDate())));
  if(day.getDate()===d.getDate())label.className='today';week.append(label);
 }
}
function clock(){
 var d=new Date(),time=formatTime.format(d),day=formatDay.format(d),iso=d.toISOString();
 var localDay=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 $('clock-value').dateTime=iso;$('clock-value').textContent=time;
 $('floating-time').dateTime=iso;$('floating-time').textContent=time;$('floating-date').textContent=day;
 $('calendar-date').dateTime=localDay;$('calendar-date').textContent=day;
 $('floating-calendar-date').dateTime=localDay;$('floating-calendar-date').textContent=day;
 drawWeek($('calendar-week'),d);drawWeek($('floating-week'),d);
}
clock();window.setInterval(clock,5000);
var note=read('note','');
var noteInputs=[$('note'),$('floating-note')];
noteInputs.forEach(function(input){
 if(typeof note==='string')input.value=note.slice(0,1000);
 input.addEventListener('input',function(e){
  var value=e.target.value.slice(0,1000);
  if(!put('note',value))status.textContent='Note changes last for this session only.';
  noteInputs.forEach(function(other){if(other!==input)other.value=value;});
 });
});
function safeURL(value){
 try{var u=new URL(value);if(!['https:','http:'].includes(u.protocol)||!u.hostname||u.username||u.password)return null;return u;}catch(_){return null;}
}
var stored=read('links',[]);
var links=Array.isArray(stored)?stored.filter(function(v){return typeof v==='string'&&v.length<=512&&safeURL(v);}).slice(0,6):[];
function drawLinks(){
 var list=$('links'),dock=$('website-dock');list.replaceChildren();dock.replaceChildren();dock.hidden=!prefs.dock||!links.length;
 links.forEach(function(url,i){
  var parsed=safeURL(url), li=document.createElement('li'), a=document.createElement('a'), b=document.createElement('button');
  a.href=parsed.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=parsed.hostname+(parsed.pathname!=='/'?parsed.pathname:'');a.title=parsed.href;
  b.type='button';b.textContent='×';b.className='close';b.setAttribute('aria-label','Remove '+parsed.hostname);b.addEventListener('click',function(){links.splice(i,1);put('links',links);drawLinks();});
  li.append(a,b);list.append(li);
  var pin=a.cloneNode(false);pin.textContent=parsed.hostname;dock.append(pin);
 });
}
drawLinks();
$('link-form').addEventListener('submit',function(e){
 e.preventDefault();var input=$('link-url'),url=safeURL(input.value.trim()),error=$('link-error');
 if(!url){error.textContent='Use an HTTP or HTTPS website URL.';return;}
 if(links.length>=6){error.textContent='Remove an existing shortcut before adding another.';return;}
 if(links.indexOf(url.href)!==-1){error.textContent='That website is already on your dock.';return;}
 links.push(url.href);input.value='';error.textContent='';put('links',links);drawLinks();
});
var pauseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14m6-14v14"/></svg>';
var playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 12 7-12 7z"/></svg>';
function audioStatus(data){
 data=data||{};
 var title=data.error||data.title||'Listening for a source';
 $('track-title').textContent=title;$('floating-track').textContent=title;$('floating-track').title=title;
 var play=$('audio-pause');
 play.disabled=data.mode!=='demo'&&data.mode!=='file';play.innerHTML=data.paused?playIcon:pauseIcon;
 var action=data.paused?'Resume audio':'Pause audio';play.title=action;play.setAttribute('aria-label',action);
 $('demo').setAttribute('aria-pressed',String(data.mode==='demo'&&!data.paused));
 status.textContent=data.error||data.title||'No audio source';
}
window.addEventListener('voyager:audio',function(e){audioStatus(e.detail);});
$('demo').addEventListener('click',function(){if(audio){var s=audio.state();if(s.mode==='demo')audio.toggle();else audio.demo();}});
$('choose').addEventListener('click',function(){$('audio-file').click();});
$('audio-file').addEventListener('change',function(e){var f=e.target.files[0];e.target.value='';if(f&&audio)audio.file(f);});
$('audio-pause').addEventListener('click',function(){if(audio)audio.toggle();});
if(audio)audioStatus(audio.state());
var plots=[$('spectrum'),$('floating-spectrum')].map(function(plot){return {plot:plot,ctx:plot.getContext('2d')};});
function paint(bins){
 if(!bins||scenic)return;
 for(var i=0;i<plots.length;i++){
  if(i===0&&!prefs.spectrum||i===1&&!layout.signal.show)continue;
  paintPlot(plots[i],bins);
 }
}
function paintPlot(chart,bins){
 var plot=chart.plot,ctx=chart.ctx;if(!ctx)return;
 var w=plot.clientWidth,h=plot.clientHeight;if(!(w&&h))return;
 var px=Math.min(2,window.devicePixelRatio||1);
 if(plot.width!==Math.round(w*px)||plot.height!==Math.round(h*px)){plot.width=Math.round(w*px);plot.height=Math.round(h*px);}
 ctx.setTransform(px,0,0,px,0,0);
 ctx.clearRect(0,0,w,h);var count=Math.min(48,Math.max(12,Math.floor(w/6))),unit=w/count;
 ctx.fillStyle='rgba('+state.accent.map(function(x){return Math.round(x*255);}).join(',')+',.83)';
 for(var i=0;i<count;i++){
  var b=Math.floor(i*bins.length/count), j=Math.max(b+1,Math.floor((i+1)*bins.length/count)),v=0;
  for(;b<j;b++)v=Math.max(v,Math.max(0,Math.min(1,Number(bins[b])||0)));
  var height=Math.max(1,Math.round(Math.pow(v,1.45)*(h-1)));
  ctx.fillRect(Math.floor(i*unit),h-height,Math.max(1,Math.floor(unit-2)),height);
 }
}
function phaseText(v){return String(v||'Cruise').replace(/[_-]/g,' ').replace(/^./,function(c){return c.toUpperCase();});}
window.addEventListener('voyager:telemetry',function(e){
 var d=e.detail||{};
 var data=sceneNames[d.scene]||sceneNames.auto;
 $('scene-name').textContent=data[0];$('sector-code').textContent=data[1];$('scene-caption').textContent=data[2];
 $('phase').textContent=d.paused?'Flight paused':state.inspect?'Ship inspection · drag to orbit':(typeof d.transition==='number'&&d.transition<.97?'Sector transition':(d.bpm>0?'Cruise · '+d.bpm+' detected BPM':(typeof d.phase==='string'?phaseText(d.phase):'Cruise')));
 $('fps').textContent=typeof d.fps==='number'&&Number.isFinite(d.fps)?String(Math.round(d.fps)):'—';
 $('speed').textContent=typeof d.speed==='number'&&Number.isFinite(d.speed)?d.speed.toFixed(2)+'×':'—';
 var policy=(typeof d.quality==='string'&&d.quality)?' · '+d.quality+' quality':'';
 var geometry=typeof d.triangles==='number'&&Number.isFinite(d.triangles)?' · '+Math.round(d.triangles).toLocaleString()+' drawn triangles':'';
 $('runtime-info').textContent='Browser render'+policy+geometry+(d.paused?' · paused':'');
 var beacon=$('kick-beacon'); if(beacon) beacon.style.opacity=String(.13+.87*Math.min(1,d.kick||0));
 var source=audio?audio.state():null, live=source&&!source.paused&&(source.mode==='file'||source.mode==='demo'||((source.mode==='system'||source.mode==='desktop')&&audio.sample().available));
 var stream=$('input-status');stream.textContent=live?'LIVE':'STANDBY';stream.classList.toggle('live',Boolean(live));
 paint(d.bins||(audio?audio.sample().bins:null));
});
sync();
paintLayout();
})();
