/* Spectral evidence -> musical events -> continuous flight. No UI/GL dependency. */
(function(root){
  'use strict';
  const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,Number.isFinite(x)?x:lo));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,dt,tau)=>lerp(a,b,1-Math.exp(-dt/tau));
  const median=arr=>{if(!arr.length)return 0;const s=arr.slice().sort((x,y)=>x-y);return s[s.length>>1];};
  const HarmonicField=(root?.VoyagerHarmonics||require('./harmonics.js')).HarmonicField;
  // Local-audio motion lanes. These are bands/envelopes, not isolated instruments.
  class MotionLanes {
    constructor(){this.kick=0;this.bass=0;this.mid=0;this.treble=0;this.spark=0;this.highPrior=null;}
    update(dt,source,kick){
      const bins=source.available?(source.bins||[]):[];
      const sumBand=(lo,hi)=>{
        const a=Math.floor(lo*bins.length),b=Math.ceil(hi*bins.length);
        let energy=0;for(let i=a;i<b;i++)energy+=clamp(bins[i])**2;
        return Math.sqrt(energy/Math.max(1,b-a));
      };
      const low=sumBand(.025,.30),middle=sumBand(.31,.73),upper=sumBand(.74,.992);
      const lowSignal=Number.isFinite(source.kickLevel)&&source.available?
        Math.max(low*.68,clamp(source.kickLevel*2.4)):low;
      const transient=this.highPrior===null?0:Math.max(0,upper-this.highPrior);
      this.highPrior=source.available?upper:null;
      this.kick=clamp(kick);
      this.bass=smooth(this.bass,lowSignal,dt,.54);
      this.mid=smooth(this.mid,middle,dt,.33);
      this.treble=smooth(this.treble,upper,dt,.135);
      this.spark=Math.max(this.spark*Math.exp(-dt*8),clamp(transient*3.85));
      return this;
    }
  }
  // Choreography samples musical events, never raw per-frame FFT bins.
  const ease=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10);};
  const envelope=(age,delay,attack,hold,release)=>{
    const t=age-delay;if(t<=0)return 0;
    if(t<attack)return ease(t/attack);
    if(t<attack+hold)return 1;
    return 1-ease((t-attack-hold)/release);
  };
  class Choreography{
    constructor(){
      this.t=0;this.local=[];this.lastBeat=-99;
      this.bloom=0;this.fold=0;this.spin=0;this.zoom=0;this.diagonal=0;this.splitPhase=0;
      this.drive=0;this.localBeat=0;this.hitCount=0;this.accentCount=0;this.gain=1;
    }
    update(dt,cue,settings={}){
      if(!dt)return this;
      this.t+=dt;
      const beatPeriod=clamp(cue.period||.58,.39,.9);
      if(cue.onset&&this.t-this.lastBeat>.23){
        this.lastBeat=this.t;this.hitCount++;
        this.local.push({at:this.t,scale:beatPeriod/.58,amount:clamp(.49+.47*(cue.strength||0))});
      }
      this.local=this.local.filter(e=>this.t-e.at<.96*e.scale);
      let jet=0,light=0;
      for(const e of this.local){
        const t=(this.t-e.at)/e.scale;
        jet+=e.amount*envelope(t,0,.10,.016,.28);
        light+=e.amount*envelope(t,.022,.105,.026,.32);
      }
      const scaleGain=settings.reduced?.24:clamp(settings.motionGain??1,.08,1.35);
      this.gain=smooth(this.gain,scaleGain,dt,.3);
      this.drive=.72*Math.tanh(jet);this.localBeat=.68*Math.tanh(light);
      // Stationary tempo cannot schedule a composition event. Big gestures use
      // only tonal progress and a bounded, chosen-once tonal direction.
      const h=cue.field||{}, t=clamp(h.progress??1);
      const g=this.gain*(h.evidence||0),dir=h.direction||1;
      this.accentCount=h.changes||0;
      this.bloom=g*.60*envelope(t,.26,.23,.015,.48);
      this.fold=g*.47*envelope(t,0,.24,.018,.34);
      this.spin=g*dir*.47*envelope(t,.04,.50,.013,.44);
      this.zoom=g*(.155*envelope(t,.24,.24,.02,.46)-.17*envelope(t,0,.14,.015,.21));
      this.diagonal=g*.48*envelope(t,.29,.23,.025,.42);
      this.splitPhase=ease((t-.28)/.68);
      return this;
    }
  }
  // Counterpoint uses measured frequency windows and running local floors,
  // not a grid. Short attacks, sustained notes and high air get separate clocks.
  class Counterpoint{
    constructor(){
      this.t=0;this.initialized=false;this.bass=0;this.mid=0;this.high=0;this.note=0;
      this.phase=[0,0,0,0];this.pitch=null;this.reference=null;this.pending=null;this.held=0;this.pitchHold=0;
      this.bands=[.006,.006,.006];this.fast=[0,0,0];this.last=[-10,-10];this.shots=[null,null,null];
      this.counts=[0,0,0];this.noteContour=0;this.ranges=[.008,.004,.0025];
    }
    update(dt,source,rhythm){
      if(!dt)return this;
      this.t+=dt;
      const ok=!!source?.available;
      let bands=source?.detailBands;
      const broad=bands?.length!==3;
      if(broad){
        const bins=source?.bins||[];
        const energy=(lo,hi)=>{let s=0,i=Math.floor(lo*bins.length),n=Math.floor(hi*bins.length);for(let j=i;j<n;j++)s+=clamp(bins[j])**2;return .14*Math.sqrt(s/Math.max(1,n-i));};
        bands=[energy(.07,.29),energy(.48,.80),energy(.85,1)];
      }
      bands=ok?bands:[0,0,0];
      const specs=[[.045,.34,.03,.16],[.022,.28,.024,.20]];
      for(let i=0;i<3;i++){
        const x=clamp(bands[i]);
        this.bands[i]=smooth(this.bands[i],x,dt,x>this.bands[i]?1.25:.52);
        const prev=this.fast[i];this.fast[i]=smooth(prev,x,dt,x>prev?.043:.115);
        if(i&&ok&&this.initialized){
          const d=this.fast[i]-prev, delta=this.fast[i]-this.bands[i], k=i-1;
          const other=this.fast[i===1?2:1], specificity=x/Math.max(.006,other+x);
          const threshold=Math.max(this.ranges[i],.29*this.bands[i]);
          const bleed=i===1&&rhythm?.kick>.58&&x<this.fast[0]*.16;
          if(!bleed && specificity>.30 && delta>threshold && d>Math.max(.00075,threshold*.085) && this.t-this.last[k]>specs[k][3]){
            this.last[k]=this.t;this.counts[k]++;
            this.shots[k]={at:this.t,weight:clamp(.31+delta/(.013+this.bands[i]*2.2),.31,.95)};
          }
        }
      }
      this.initialized=ok;
      const pitch=source?.tone;
      const hasPitch=ok&&pitch?.confidence>.34&&Number.isFinite(pitch.pitch);
      this.pitchHold=hasPitch?this.pitchHold+dt:Math.max(0,this.pitchHold-dt*4);
      if(hasPitch&&this.pitchHold>.04){
        const p=clamp(pitch.pitch,35,97);
        this.pitch=this.pitch===null?p:smooth(this.pitch,p,dt,.104);
        if(this.reference===null)this.reference=this.pitch;
        const step=this.pitch-this.reference;
        if(Math.abs(step)>1.52){
          if(this.pending===null||Math.abs(this.pitch-this.pending)>1.15){this.pending=this.pitch;this.held=0;}
          else if((this.held+=dt)>.09){
            this.reference=this.pitch;this.noteContour=clamp(step/8,-1,1);
            this.shots[2]={at:this.t,weight:clamp(.33+Math.abs(step)*.066,.33,.87)};
            this.counts[2]++;this.pending=null;this.held=0;
          }
        }else{this.pending=null;this.held=0;}
      }else{this.pending=null;this.held=0;if(this.pitchHold===0){this.pitch=this.reference=null;}}
      const pump=(i,attack,hold,rel)=>this.shots[i]?this.shots[i].weight*envelope(this.t-this.shots[i].at,0,attack,hold,rel):0;
      this.bass=smooth(this.bass,clamp(this.bands[0]*7.1),dt,.55);
      this.mid=smooth(this.mid,pump(0,.055,.028,.36),dt,.057);
      this.high=smooth(this.high,pump(1,.028,.022,.26),dt,.035);
      this.note=smooth(this.note,pump(2,.14,.10,.60),dt,.10);
      const tau=2*Math.PI;
      this.phase[0]=(this.phase[0]+dt*(.33+.69*this.bass))%tau;
      this.phase[1]=(this.phase[1]+dt*(.28+1.55*this.mid+1.13*this.note))%tau;
      this.phase[2]=(this.phase[2]+dt*(.43+2.73*this.high))%tau;
      this.noteContour*=Math.exp(-dt*1.45);
      this.phase[3]=smooth(this.phase[3],this.noteContour,dt,.20);
      return this;
    }
  }
  // Continuous arrangement with no beat counter and no fixed scene time.
  class PhraseDesign{
    constructor(){
      this.motion=[.72,.21,.18,.53];this.trip=this.motion.slice();
      this.density=0;this.memory=.052;this.lastEnergy=0;this.change=0;
      this.flow=0;this.silence=0;this.reg=.38;this.prior=[0,0,0];
    }
    update(dt,source,cp,field){
      if(!dt)return this;
      const ok=!!source?.available,e=source?.detailBands?.length===3?source.detailBands:cp.bands;
      const lo=ok?clamp(e[0]):0,mid=ok?clamp(e[1]):0,hi=ok?clamp(e[2]):0;
      const level=clamp(Math.hypot(lo,mid,hi)*4.9), total=lo+mid+hi;
      const relative=clamp(level/Math.max(.115,this.memory*1.38));
      this.memory=smooth(this.memory,level,dt,13.5);
      const bright=total>.003?clamp((hi*1.3+mid*.53)/total):.24;
      const attacks=cp.counts.reduce((n,v,i)=>n+Math.max(0,v-this.prior[i])*[1,.85,.55][i],0);
      for(let i=0;i<3;i++)this.prior[i]=cp.counts[i];
      this.density=this.density*Math.exp(-dt/.94)+attacks;
      const flux=clamp(this.density/3);
      this.flow=smooth(this.flow,clamp(.52*flux+.32*relative+.15*Math.abs(cp.phase[3])),dt,.69);
      this.change=smooth(this.change,clamp(Math.abs(level-this.lastEnergy)/Math.max(.012,dt*2.7)),dt,.92);
      this.lastEnergy=level;
      this.silence=smooth(this.silence,1-clamp(level*4.8),dt,.85);
      this.reg=smooth(this.reg,field.detected?clamp((field.note-50)/34):.38,dt,1.8);
      const tension=clamp((.46*relative+.29*bright+.33*flux+.12*this.change)*(1-.75*this.silence));
      const open=clamp(.83-tension*.64+.14*this.silence-.10*this.change);
      const momentum=clamp(.14+.70*this.flow+.10*(relative-.5)-.19*this.silence);
      const warmth=clamp(.81-.53*bright-.28*this.reg+.11*clamp(lo/Math.max(.028,total)));
      const target=[open,tension,momentum,warmth];
      for(let i=0;i<4;i++){
        this.trip[i]=smooth(this.trip[i],target[i],dt,[1.10,.63,.79,1.25][i]);
        this.motion[i]=smooth(this.motion[i],this.trip[i],dt,[.53,.45,.65,.82][i]);
      }
      return this;
    }
  }
  class Flight {
    constructor(seed){
      this.t=0;this.distance=0;this.phase=0;this.warp=1.26;this.pulse=0;this.downbeat=-99;this.strike=0;this.arc=.0;
      this.bass=0;this.driveBass=0;this.stageEnergy=0;this.mid=0;this.high=0;this.energy=0;
      this.floor=.016;this.env=.0;this.previous=null;this.fluxMean=.01;this.deviation=.012;
      this.beats=0;this.lastBeat=-99;this.periods=[];this.bpm=0;
      this.age=0;this.lastCue=0;this.lastCueBeat=0;this.section=0;this.sectionSlow=0;this.kick=0;this.kickFast=0;this.kickSlow=0;this.kickNoise=.018;this.kickPrior=null;
      this.field=new HarmonicField(seed);this.available=false;
      this.counterpoint=new Counterpoint();this.arrangement=new PhraseDesign();this.gesture=new Choreography();this.toneRegister=58;this.kind='idle';this.history=[];this.onset=false;this.layers=new MotionLanes();
    }
    update(dt,source={},settings={}){
      dt=clamp(dt,0,.085);this.t+=dt;this.age+=dt;
      const bins=source.bins||[], n=bins.length;
      const active=!!source.available&&n>=8;
      if(active!==this.available || (source.kind||'idle')!==this.kind) {
        this.previous=null;this.env=0;this.floor=.016;this.fluxMean=.01;this.deviation=.012;
        this.available=active;this.kind=source.kind||'idle';
        this.age=0; this.kickPrior=null;this.kickFast=0;this.kickSlow=0;this.kickNoise=.018;this.lastBeat=-99; this.periods=[];this.bpm=0;
      }
      const band=(a,b)=>{
        const start=Math.min(n-1,Math.floor(a*n)),end=Math.min(n,Math.max(start+1,Math.round(b*n)));
        let sum=0,max=0;for(let i=start;i<end&&i>=0;i++){let v=clamp(bins[i]);sum+=v*v;max=Math.max(max,v);}
        return end<=start?0:.78*Math.sqrt(sum/(end-start))+.22*max;
      };
      let low=active?band(.012,.19):0, mid=active?band(.19,.60):0, high=active?band(.60,.99):0;
      const raw=.50*low+.33*mid+.17*high;
      this.env=smooth(this.env,raw,dt,raw>this.env?.30:3.4);
      this.floor=smooth(this.floor,raw,dt,raw<this.floor?.75:14);
      const normal=Math.max(.21,this.env*.72);
      const rawLevel=clamp((raw-.018)/normal);
      const compress=x=>clamp(x/(normal+.21));
      this.bass=smooth(this.bass,compress(low),dt,low>this.bass?.055:.24);
      this.mid=smooth(this.mid,compress(mid),dt,.26);
      this.high=smooth(this.high,compress(high),dt,.145);
      this.energy=smooth(this.energy,rawLevel,dt,.55);
      this.section=smooth(this.section,rawLevel,dt,1.9);
      this.sectionSlow=smooth(this.sectionSlow,rawLevel,dt,8.7);
      let flux=0, bassFlux=0;
      if(active && this.previous && this.previous.length===n){
        let normalizer=0;
        for(let i=0;i<n;i++){
          const rise=Math.max(0,clamp(bins[i])-this.previous[i]);
          const w=i<n*.19?2.35:i<n*.62?1.0:.42;
          flux+=rise*w; normalizer+=w;
          if(i<n*.19)bassFlux+=rise;
        }
        flux/=normalizer; bassFlux/=Math.max(1,Math.ceil(n*.19));
      }
      if(active){
        if(!this.previous||this.previous.length!==n) this.previous=new Float32Array(n);
        for(let i=0;i<n;i++) this.previous[i]=clamp(bins[i]);
      }
      const sensitivity=clamp(settings.sensitivity??1,.35,2.2);
      const explicitKick=active&&Number.isFinite(source.kickLevel);
      const signal=explicitKick?clamp(source.kickLevel):low;
      const delta=this.kickPrior===null?0:Math.max(0,signal-this.kickPrior);
      this.kickPrior=signal;
      this.kickFast=smooth(this.kickFast,signal,dt,signal>this.kickFast?.022:.090);
      this.kickSlow=smooth(this.kickSlow,signal,dt,.49);
      const edge=Math.max(0,this.kickFast-this.kickSlow);
      const floor=Math.max(.012,this.kickNoise*2.65/sensitivity);
      const dedicated=explicitKick&&signal>Math.max(.043,this.kickSlow*.86)&&edge>floor&&delta>.012/sensitivity&&
        signal>this.kickSlow*1.12+.015;
      const spectral=flux>Math.max(.005,(this.fluxMean+2.15*this.deviation)/sensitivity)&&
        bassFlux>.008&&low>mid*.56;
      // A steady bass bed, snare-only transients and stale frames do not keep retriggering.
      this.onset=active&&this.age>.38&&this.t-this.lastBeat>.220&&raw>.031&&
        (dedicated||spectral&&(!explicitKick||edge>floor*.38||delta>.013));
      this.kickNoise=smooth(this.kickNoise,Math.min(.080,edge),dt,edge>this.kickNoise?2.7:1.16);
      if(this.onset){
        const gap=this.t-this.lastBeat;
        if(gap>.26&&gap<.93){this.periods.push(gap);if(this.periods.length>9)this.periods.shift();}
        if(this.periods.length>=4) this.bpm=Math.round(60/median(this.periods));
        this.lastBeat=this.t;
        this.beats++;
        this.kick=clamp(.64+3.4*delta+2.3*bassFlux+.58*edge,.62,1.0);
        if(this.beats%4===1||this.t-this.downbeat>3.8){this.downbeat=this.t;this.strike=clamp(.42+3.1*flux+1.5*bassFlux,.44,1); }
        this.pulse=clamp(.45+3.6*flux+1.4*bassFlux,.43,1);
        this.history.push([this.t,this.pulse]);if(this.history.length>32)this.history.shift();
      }
      const dev=Math.abs(flux-this.fluxMean);
      this.fluxMean=smooth(this.fluxMean,Math.min(.045,flux),dt,1.1);
      this.deviation=smooth(this.deviation,Math.min(.035,dev),dt,1.7);
      this.pulse*=Math.exp(-dt*4.6);
      this.kick*=Math.exp(-dt*7.6);
      this.layers.update(dt,source,this.kick);
      this.counterpoint.update(dt,source,this.layers);
      this.field.update(dt,source,this.layers,settings);
      this.arrangement.update(dt,source,this.counterpoint,this.field);
      this.gesture.update(dt,{onset:this.onset,field:this.field,period:median(this.periods),strength:Math.min(1,this.kick+.14*this.energy)},settings);
      this.toneRegister=smooth(this.toneRegister,this.field.note,dt,.95);
      const reduced=!!settings.reduced, inspect=!!settings.inspect;
      this.driveBass=smooth(this.driveBass,this.bass,dt,.44);
      this.arc=smooth(this.arc,.55*this.mid+.35*this.energy+.10*this.high,dt,.62);
      this.stageEnergy=smooth(this.stageEnergy,.58*this.driveBass+.42*this.energy,dt,1.4);
      const speedTarget=1.26+this.stageEnergy*.59;
      this.warp=smooth(this.warp,speedTarget,dt,speedTarget>this.warp?1.15:1.65);
      this.distance+=dt*this.warp*(reduced?1.11:4.10)*(inspect?.16:1);
      this.phase+=dt*(.48+.44*this.mid)*this.warp;
      return this;
    }
  }
  // Closed-form critical damping: one step has the same elapsed-time trajectory
  // as several smaller steps if the target is unchanged. No overshoot or kick-driven camera zoom.
  function spring(state,target,dt,halfLife){
    const w=1.67835/halfLife, off=state.value-target, j=state.velocity+w*off;
    const decay=Math.exp(-w*dt);
    state.value=target+(off+j*dt)*decay;
    state.velocity=(state.velocity-w*j*dt)*decay;
    return state.value;
  }
  class ChaseCamera{
    constructor(){
      this.modes={value:0,velocity:0};this.side={value:0,velocity:0};
      this.rise={value:0,velocity:0};this.inertia={value:0,velocity:0};this.orbit=.44;this.inspect=false;this.az={value:.10,velocity:0};
    }
    update(f,dt,opt={}){
      dt=clamp(dt,0,.085);
      if(opt.inspect&&!this.inspect)this.orbit=.44;
      this.inspect=!!opt.inspect;
      const blend=clamp(spring(this.modes,this.inspect?1:0,dt,.46));
      if(this.inspect&&!(opt.dragging||opt.reduced)) this.orbit+=dt*.32;
      const motion=opt.reduced?0:1, travel=(f.t||0)*3.4;
      const bearing=.08*Math.sin(travel*.036);
      const side=spring(this.side,bearing*motion,dt,.52);
      const rise=spring(this.rise,Math.sin(travel*.041+.4)*.021*motion,dt,.49);
      const inertia=spring(this.inertia,0,dt,.52);
      const desired=this.inspect?this.orbit+(opt.turn||0):.10+side*.11;
      const near=Math.atan2(Math.sin(desired-this.az.value),Math.cos(desired-this.az.value));
      const angle=spring(this.az,this.az.value+near,dt,this.inspect?.33:.43);
      const radius=lerp(opt.portrait?25.5:19.45,opt.portrait?19.8:15.,blend);
      const body=[side*(1-blend),rise*(1-blend),inertia*(1-blend)];
      const pitch=lerp(.268,.30+clamp(opt.tilt||0,-.55,.94)*.58,blend);
      const eye=[Math.sin(angle)*radius+body[0]*.73,radius*pitch+body[1]*.64,
        -Math.cos(angle)*radius+body[2]*.70];
      const aim=[body[0],lerp(opt.portrait?2.8:2.63,.23,blend)+body[1],lerp(1.36,0,blend)+body[2]];
      return {eye,aim,body,blend,pitch:Math.cos(travel*.065)*.008*motion*(1-blend),
        yaw:(-.022+side*.10)*(1-blend),roll:(side*.053+Math.sin(travel*.060)*.008*motion)*(1-blend)};
    }
  }
  const api={Flight,Counterpoint,PhraseDesign,Choreography,MotionLanes,ChaseCamera,clamp,smooth,spring};
  if(typeof module!=='undefined')module.exports=api;if(root)root.VoyagerFlight=api;
})(typeof window!=='undefined'?window:null);
