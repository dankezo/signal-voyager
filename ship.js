/* Signal Voyager // VEIL-09. Original procedural lofts and extrusions. */
(function (root) {
  'use strict';
  const mat = {
    scoria: [0.085,0.11,0.145], graphite: [0.24,0.30,0.34],
    pearl: [0.76,0.79,0.73], grey: [0.48,0.55,0.55],
    titanium: [0.31,0.37,0.42], canopy: [0.04,0.145,0.19],
    solar: [0.91,0.36,0.12], pale: [0.74,0.50,0.25],
    mint: [0.25,0.92,0.76], cool: [0.31,0.67,0.97]
  };
  const TAU = Math.PI * 2;
  const sub = (a,b) => a.map((x,k)=>x-b[k]);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = a => { const l=Math.hypot(...a)||1; return a.map(x=>x/l); };
  function make(seed=9) {
    const vertices=[], chunks={}, jets=[];
    let current='';
    const part=n=>{current=n;chunks[n] ||= 0;};
    function tri(a,b,c,m,em=0,aim){
      let n=unit(cross(sub(b,a),sub(c,a)));
      if (aim && n.reduce((s,x,i)=>s+x*aim[i],0)<0) { [b,c]=[c,b]; n=n.map(x=>-x); }
      if(n.every(x=>x===0)) return;
      for(const p of [a,b,c]) vertices.push(...p,...n,...mat[m],em);
      chunks[current]++;
    }
    function quad(a,b,c,d,m,em=0,aim){
      tri(a,b,c,m,em,aim); tri(a,c,d,m,em,aim);
    }
    const avg=p=>[0,1,2].map(i=>p.reduce((s,e)=>s+e[i],0)/p.length);
    // Rings are sorted by longitudinal position. Each edge can choose a panel material.
    function loft(rings, sides, skin, cx=0,cy=0, axisScale=[1,1],caps=true) {
      const out=rings.map(([z,rx,ry,dy=0])=>Array.from({length:sides},(_,i)=>{
        const theta=(i+0.5)*TAU/sides;
        return [cx+Math.cos(theta)*rx*axisScale[0],cy+dy+Math.sin(theta)*ry*axisScale[1],z];
      }));
      for(let k=0;k<out.length-1;k++) for(let j=0;j<sides;j++){
        const q=(j+1)%sides, a=out[k][j],b=out[k][q],c=out[k+1][q],d=out[k+1][j];
        const mid=avg([a,b,c,d]), attr=skin(k,j,mid);
        quad(a,b,c,d,typeof attr==='string'?attr:attr[0],typeof attr==='string'?0:attr[1],[mid[0]-cx,mid[1]-cy-(rings[k][3]||0),0]);
      }
      for (const [k, normal] of (caps?[[0,-1],[out.length-1,1]]:[])) {
        const ring=out[k], m=avg(ring);
        ring.forEach((a,j)=>tri(m,a,ring[(j+1)%sides],'scoria',0,[0,0,normal]));
      }
    }
    // Upper/lower skin and a metal bevel. Polygon is convex in XZ.
    function plate(points, y, thickness, face, edge='graphite', em=0, tilt=0) {
      const top=points.map(([x,z])=>[x,y+Math.abs(x)*tilt+thickness*.5,z]);
      const bot=points.map(([x,z])=>[x,y+Math.abs(x)*tilt-thickness*.5,z]);
      const m=avg(top), b=avg(bot);
      top.forEach((a,i)=>{
        const j=(i+1)%top.length, s=avg([top[j],a]);
        tri(m,a,top[j],face,em,[0,1,0]);
        tri(b,bot[i],bot[j],edge,0,[0,-1,0]);
        quad(a,top[j],bot[j],bot[i],edge,em*.2,[s[0]-m[0],0,s[2]-m[2]]);
      });
    }
    function stripe(x,z,w,l,y,material='solar',e=0) {
      plate([[x-w,z-l],[x+w,z-l],[x+w,z+l],[x-w,z+l]],y,.012,material,material,e);
    }
    part('Primary hull');
    loft([[-2.7,.59,.29],[-2.3,.80,.39],[-1.45,.97,.43],[-.10,.86,.39],[1.12,.61,.30],[2.23,.33,.17],[3.44,.036,.033,-.061]], 14,
      (k,j,p)=>p[1]<-.06?'graphite':(j===1||j===5)?'titanium':(k>3?'grey':'pearl'));
    part('Ventral keel');
    loft([[-2.28,.30,.11],[-1.68,.48,.19],[.14,.48,.26],[1.48,.28,.13],[2.50,.022,.025]],10,
      (k,j)=>j<5?'scoria':'titanium',0,-.23);
    part('Canopy and collar');
    loft([[-1.38,.21,.04],[-.97,.42,.12],[-.22,.42,.23],[.42,.29,.17],[1.05,.04,.018]], 12,
      (_k,j)=>j<6?['canopy',.025]:'scoria',0,.33);
    loft([[-1.70,.12,.04],[-1.41,.29,.06],[-1.23,.23,.05]],10,()=> 'titanium',0,.35);
    for(const side of [-1,1]){
      const pts=arr=>arr.map(([x,z])=>[side*x,z]);
      part('Butterfly wing frames');
      plate(pts([[.66,.98],[1.50,.56],[3.65,-1.14],[3.42,-1.89],[1.7,-1.97],[.55,-1.54]]),-.005,.152,'pearl','graphite',0,.057);
      plate(pts([[1.59,.30],[3.66,-1.14],[3.47,-1.56],[2.18,-1.30]]),.094,.025,'graphite','titanium',0,.050);
      plate(pts([[1.75,-1.57],[3.44,-1.63],[3.41,-1.86],[1.69,-1.85]]),.083,.020,'grey','titanium',0,.057);
      plate(pts([[2.85,-.69],[3.66,-1.14],[3.53,-1.33],[2.71,-.93]]),.107,.018,'solar','solar',.035,.057);
      plate(pts([[3.44,-1.17],[3.80,-1.26],[3.70,-1.54],[3.49,-1.61]]),.15,.024,'mint','grey',.75,.053);
      part('Twin drive nacelles');
      const x=side*1.38;
      loft([[-2.81,.31,.25],[-2.39,.43,.34],[-1.62,.45,.37],[-.52,.38,.29],[.48,.24,.20],[.84,.05,.05]],12,
        (k,j)=>k===0?'titanium':j<6?'grey':'scoria',x,.05);
      loft([[-3.06,.287,.23],[-2.97,.365,.29],[-2.72,.365,.29]],14,
        (k,j)=>k===0? (j%3?'titanium':'grey'):'scoria',x,.05,[1,1],false);
      // Recessed turbine: amber pilot ring, teal charged plasma core, radial lattice.
      for(let i=0;i<18;i++){
        const a=TAU*i/18,b=TAU*(i+1)/18;
        const pt=(r,t,z)=>[x+.96*r*Math.cos(t),.05+.77*r*Math.sin(t),z];
        quad(pt(.275,a,-3.075),pt(.275,b,-3.075),pt(.231,b,-3.082),pt(.231,a,-3.082),
          i%3?'pale':'solar',i%3?.24:.66,[0,0,-1]);
        quad(pt(.224,a,-3.079),pt(.224,b,-3.079),pt(.171,b,-3.05),pt(.171,a,-3.05),
          i%2?'cool':'mint',i%2?.62:1.0,[0,0,-1]);
        tri([x,.05,-3.041],pt(.170,a,-3.053),pt(.170,b,-3.053),
          i%3?'mint':'cool',1,[0,0,-1]);
      }
      jets.push([x,.05,-3.085]);
      part('Trim, vents and fins');
      for(let i=0;i<6;i++){
        const z=-1.55+i*.19;
        stripe(side*1.40,z,.19,.043,.419-.035*(i/6),'scoria');
        if(i%2===0) stripe(side*1.40,z+.051,.15,.009,.424-.035*(i/6),'solar',.15);
      }
      const fin=[ [side*.93,.31,-2.26],[side*1.03,1.04,-1.96],[side*.94,.32,-.73] ];
      const back=fin.map(([x,y,z])=>[x+side*.054,y,z]);
      tri(...fin,'graphite',0,[-side,0,0]); tri(...back,'grey',0,[side,0,0]);
      for(let i=0;i<3;i++) quad(fin[i],fin[(i+1)%3],back[(i+1)%3],back[i],'titanium',0);
      const y=.313;
      for(let i=0;i<3;i++){
        const x=side*(2.02+i*.10), z=-1.44+i*.075;
        stripe(x,z,.021,.09,y+.052*(x*side-2),'pale');
      }
      const which=(seed*17+side*13)&7;
      if(which>1) stripe(side*.57,-1.73,.034,.29,.386,'solar',.057);
    }
    part('Dorsal emissives');
    for(let row=0;row<3;row++) for(let col=-2;col<=2;col++){
      const y=-.12+row*.094,x=col*.15,z=-2.703;
      const co=row===1?'pale':'titanium';
      quad([x-.055,y-.019,z],[x+.055,y-.019,z],[x+.055,y+.019,z],[x-.055,y+.019,z],co,row===1?.37:.05,[0,0,-1]);
    }
    stripe(0,-1.94,.076,.28,.395,'mint',.79);
    stripe(0,1.27,.025,.25,.287,'solar',.14);
    const bounds={ x:[-3.80,3.80], y:[-.55,1.04], z:[-3.085,3.44] };
    return {data:new Float32Array(vertices),stride:10,jets,chunks,bounds,triangles:vertices.length/30};
  }
  const api={make};
  if(typeof module!=='undefined') module.exports=api;
  if(root) root.VoyagerShip=api;
})(typeof window!=='undefined'?window:null);
