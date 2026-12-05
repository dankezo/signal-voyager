/* Spectral evidence -> musical events -> continuous flight. No UI/GL dependency. */
(function(root){
  'use strict';
  const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,Number.isFinite(x)?x:lo));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,dt,tau)=>lerp(a,b,1-Math.exp(-dt/tau));
  const median=arr=>{if(!arr.length)return 0;const s=arr.slice().sort((x,y)=>x-y);return s[s.length>>1];};
  const order=['crystal','nebula','orbit'];
  class Flight {
    constructor(){
      this.t=0;this.distance=0;this.phase=0;this.warp=1;this.pulse=0;
      this.bass=0;this.mid=0;this.high=0;this.energy=0;
      this.floor=.016;this.env=.0;this.previous=null;this.fluxMean=.01;this.deviation=.012;
      this.beats=0;this.lastBeat=-99;this.periods=[];this.bpm=0;
      this.age=0;this.lastCue=0;this.lastCueBeat=0;this.section=0;this.sectionSlow=0;
      this.scene=0;this.from=0;this.transition=1;this.mode='auto';this.available=false;
      this.kind='idle';this.history=[];this.onset=false;
    }
    update(dt,source={},settings={}){
      dt=clamp(dt,0,.085);this.t+=dt;this.age+=dt;
      const bins=source.bins||[], n=bins.length;
      const requested=order.indexOf(settings.scene);
      if(requested>=0&&requested!==this.scene)this.change(requested);
      if((settings.scene||'auto')!==this.mode){this.mode=settings.scene||'auto';this.lastCue=this.t;this.lastCueBeat=this.beats;}
      const active=!!source.available&&n>=8;
      if(active!==this.available || (source.kind||'idle')!==this.kind) {
        this.previous=null;this.env=0;this.floor=.016;this.fluxMean=.01;this.deviation=.012;
        this.available=active;this.kind=source.kind||'idle';
        this.age=0; this.lastBeat=-99; this.periods=[];this.bpm=0;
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
      this.onset=active&&this.age>.25&&this.t-this.lastBeat>.245&&raw>.038&&
        flux>Math.max(.005,(this.fluxMean+2.5*this.deviation)/sensitivity)&&bassFlux>.008&&low>mid*.6;
      if(this.onset){
        const gap=this.t-this.lastBeat;
        if(gap>.26&&gap<.93){this.periods.push(gap);if(this.periods.length>9)this.periods.shift();}
        if(this.periods.length>=4) this.bpm=Math.round(60/median(this.periods));
        this.lastBeat=this.t;
        this.beats++;
        this.pulse=clamp(.45+3.6*flux+1.4*bassFlux,.43,1);
        this.history.push([this.t,this.pulse]);if(this.history.length>32)this.history.shift();
      }
      const dev=Math.abs(flux-this.fluxMean);
      this.fluxMean=smooth(this.fluxMean,Math.min(.045,flux),dt,1.1);
      this.deviation=smooth(this.deviation,Math.min(.035,dev),dt,1.7);
      this.pulse*=Math.exp(-dt*4.6);
      const since=this.t-this.lastCue, bars=this.beats-this.lastCueBeat;
      const newPhrase=active&&since>15&&bars>=12&&this.onset&&
        (Math.abs(this.section-this.sectionSlow)>.15||since>34);
      const idleJourney=since>31&&(!active||this.energy<.10);
      const longLeg=since>48&&active&&this.energy>.15;
      if(requested<0 && (newPhrase||idleJourney||longLeg)) this.change((this.scene+1)%3);
      this.transition=Math.min(1,this.transition+dt/3.25);
      const reduced=!!settings.reduced, inspect=!!settings.inspect;
      const speedTarget=1 + this.bass*.80+this.energy*.22+this.pulse*(reduced?.20:1.40);
      this.warp=smooth(this.warp,speedTarget,dt,speedTarget>this.warp?.125:.69);
      this.distance+=dt*this.warp*(reduced?1.11:2.78)*(inspect?.16:1);
      this.phase+=dt*(.48+.44*this.mid)*this.warp;
      return this;
    }
    change(to){
      if(to===this.scene) return;
      this.from=this.scene;this.scene=to;this.transition=0;this.lastCue=this.t;this.lastCueBeat=this.beats;
    }
  }
  const api={Flight,order,clamp,smooth};
  if(typeof module!=='undefined')module.exports=api;if(root)root.VoyagerFlight=api;
})(typeof window!=='undefined'?window:null);
