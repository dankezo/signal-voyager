(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var key='signal-voyager.v1';
function read(k,f){try{var v=localStorage.getItem(key+'.'+k);return v?JSON.parse(v):f;}catch(_){return f;}}
function put(k,v){try{localStorage.setItem(key+'.'+k,JSON.stringify(v));}catch(_){}}
function enumVal(value,choices,fallback){return choices.indexOf(value)!==-1?value:fallback;}
function number(value,lo,hi,fallback){return typeof value==='number'&&Number.isFinite(value)?Math.max(lo,Math.min(value,hi)):fallback;}
function flag(value,fallback){return typeof value==='boolean'?value:fallback;}
function validColor(value){return typeof value==='string'&&/^#[a-f\d]{6}$/i.test(value);}
var incoming=read('settings',{});if(!incoming||typeof incoming!=='object')incoming={};
var prefs={
 scene:enumVal(incoming.scene,['auto','crystal','nebula','orbit','rift','well','gate','garden'],'auto'),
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
var sceneNames={auto:['Deep field','AUTO','Autonomous route · Flight telemetry'],crystal:['Crystal fields','C–01','Crystalline belt · Flight telemetry'],nebula:['Nebula passage','N–02','Diffuse gas region · Flight telemetry'],orbit:['Orbital drift','O–03','Planetary approach · Flight telemetry'],rift:['Mirror rift','R–04','Prismatic fracture · Flight telemetry'],well:['Gravity well','G–05','Lensed accretion · Flight telemetry'],gate:['Fractal gate','F–06','Recursive architecture · Flight telemetry'],garden:['Phase garden','P–07','Folded caustics · Flight telemetry']};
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
bind('scene-setting','scene',function(e){return enumVal(e.value,['auto','crystal','nebula','orbit','rift','well','gate','garden'],'auto');});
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
function setScenic(value){
 scenic=value;
 if(scenic)show(null);
 document.body.classList.toggle('scenic',scenic);
 $('scenic').setAttribute('aria-pressed',String(scenic));
 $('return-cockpit').hidden=!scenic;
 if(scenic)$('return-cockpit').focus({preventScroll:true});
 else $('scenic').focus({preventScroll:true});
}
function inspect(){
 state.inspect=!state.inspect;sync();
}
$('scenic').addEventListener('click',function(){setScenic(!scenic);});
$('return-cockpit').addEventListener('click',function(){setScenic(false);});
$('inspect').addEventListener('click',inspect);
window.addEventListener('keydown',function(e){
 if(e.key==='Escape'&&drawer){e.preventDefault();close();return;}
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName||'')||e.target.isContentEditable)return;
 var pressed=e.key.toLowerCase();
 if(pressed==='h'){e.preventDefault();setScenic(!scenic);}
 else if(pressed==='i'){e.preventDefault();inspect();}
});
function clock(){
 var d=new Date();
 $('clock-value').dateTime=d.toISOString();$('clock-value').textContent=formatTime.format(d);
 var cal=$('calendar-date');cal.dateTime=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');cal.textContent=formatDay.format(d);
 var week=$('calendar-week');var stamp=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();if(week.dataset.date===stamp)return;week.dataset.date=stamp;
 week.replaceChildren();
 for(var x=0;x<7;x++){
  var day=new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay()+x);
  var title=document.createElement('small');title.textContent=formatWeek.format(day);
  var label=document.createElement('span');label.title=formatDay.format(day);label.append(title,document.createTextNode(String(day.getDate())));
  if(day.getDate()===d.getDate())label.className='today';week.append(label);
 }
}
clock();window.setInterval(clock,5000);
var note=read('note','');
if(typeof note==='string')$('note').value=note.slice(0,1000);
$('note').addEventListener('input',function(e){put('note',e.target.value.slice(0,1000));});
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
 $('track-title').textContent=data.error||data.title||'Listening for a source';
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
var plot=$('spectrum'), ctx=plot.getContext('2d');
function paint(bins){
 if(!ctx||!bins||prefs.spectrum===false||scenic)return;
 var w=plot.clientWidth,h=plot.clientHeight;if(!(w&&h))return;
 var px=Math.min(2,window.devicePixelRatio||1);
 if(plot.width!==Math.round(w*px)||plot.height!==Math.round(h*px)){plot.width=Math.round(w*px);plot.height=Math.round(h*px);}
 ctx.setTransform(px,0,0,px,0,0);
 ctx.clearRect(0,0,w,h);var unit=w/24;
 ctx.fillStyle='rgba('+state.accent.map(function(x){return Math.round(x*255);}).join(',')+',.83)';
 for(var i=0;i<24;i++){
  var b=Math.floor(i*bins.length/24), j=Math.max(b+1,Math.floor((i+1)*bins.length/24)),v=0;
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
 var source=audio?audio.state():null, live=source&&!source.paused&&(source.mode==='file'||source.mode==='demo'||(source.mode==='system'&&audio.sample().available));
 var stream=$('input-status');stream.textContent=live?'LIVE':'STANDBY';stream.classList.toggle('live',Boolean(live));
 paint(d.bins||(audio?audio.sample().bins:null));
});
sync();
})();
