/* Sphère 3D animée de Clipia (même principe que l'app : points répartis sur une sphère, anneaux, halo) */
(function(){
  const COUL={calme:[150,130,255],scan:[80,210,255],action:[194,107,255],attention:[255,190,110]};
  function Sphere(cv,opt){
    opt=opt||{};const cx=cv.getContext('2d');const NP=opt.points||900,P=[];
    const g=Math.PI*(3-Math.sqrt(5));for(let i=0;i<NP;i++){const y=1-2*(i+.5)/NP,r=Math.sqrt(1-y*y),t=g*i;P.push([Math.cos(t)*r,y,Math.sin(t)*r,Math.random()])}
    const S={rot:0,tx:.25,vx:0,vy:0,ty:0,amp:0,vit:.55,mode:'calme',coul:[150,130,255]};let W=0,H=0;
    function dim(){const d=Math.min(devicePixelRatio||1,2);const b=cv.getBoundingClientRect();W=b.width;H=b.height;cv.width=W*d;cv.height=H*d;cx.setTransform(d,0,0,d,0,0)}
    new ResizeObserver(dim).observe(cv);dim();
    let drag=null;cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY}});addEventListener('pointerup',()=>drag=null);
    cv.addEventListener('pointermove',e=>{if(!drag)return;S.vx+=(e.clientX-drag.x)*.0002;S.vy+=(e.clientY-drag.y)*.0002;drag={x:e.clientX,y:e.clientY}});
    function frame(t){
      if(!W){requestAnimationFrame(frame);return}
      const m=S.mode,c=COUL[m]||COUL.calme;for(let i=0;i<3;i++)S.coul[i]+=(c[i]-S.coul[i])*.05;
      const vit=m==='scan'?2.8:m==='action'?2:m==='attention'?1:.55;S.vit+=(vit-S.vit)*.04;
      const amp=m==='scan'?.04*Math.sin(t/180):m==='action'?.06*Math.abs(Math.sin(t/240)):.015*Math.sin(t/1200);S.amp+=(amp-S.amp)*.15;
      S.rot+=.004*S.vit;S.tx+=S.vy;S.ty+=S.vx;S.vx*=.94;S.vy*=.94;S.tx+=(.25-S.tx)*.01;
      const base=Math.min(W,H)*.34*(1+S.amp),X=W/2,Y=H/2;cx.clearRect(0,0,W,H);
      const [r,gg,b]=S.coul.map(Math.round);
      const RH=base*1.9,gr=cx.createRadialGradient(X,Y,base*.15,X,Y,RH);gr.addColorStop(0,`rgba(${r},${gg},${b},.26)`);gr.addColorStop(.45,`rgba(${r},${gg},${b},.07)`);gr.addColorStop(1,`rgba(${r},${gg},${b},0)`);cx.fillStyle=gr;cx.beginPath();cx.arc(X,Y,RH,0,6.283);cx.fill();
      const ca=Math.cos(S.rot+S.ty),sa=Math.sin(S.rot+S.ty),cb=Math.cos(S.tx),sb=Math.sin(S.tx),out=[];
      for(let i=0;i<NP;i++){const p=P[i],w=1+S.amp*1.4*Math.sin(t/260+p[0]*5+p[1]*4),x0=p[0]*w,y0=p[1]*w,z0=p[2]*w,x=x0*ca+z0*sa,z=-x0*sa+z0*ca;out.push([x,y0*cb-z*sb,y0*sb+z*cb,p[3]])}
      out.sort((a,b)=>a[2]-b[2]);
      for(const p of out){const f=1/(1.9-p[2]*.62),l=(p[2]+1)/2,s=(1.2+p[3]*1.8)*f*(base/110)*(.6+l*.8);cx.fillStyle=`rgba(${Math.min(255,r+Math.round(l*60))},${Math.min(255,gg+Math.round(l*50))},${Math.min(255,b+20)},${.18+l*.8})`;cx.beginPath();cx.arc(X+p[0]*base*f*1.08,Y+p[1]*base*f*1.08,Math.max(.5,s),0,6.283);cx.fill()}
      [[.34,.5,1],[.22,-.9,-1],[.42,1.7,1]].forEach((q,k)=>{cx.save();cx.translate(X,Y);cx.rotate(S.rot*q[2]*.8+q[1]);cx.scale(1,q[0]);cx.strokeStyle=`rgba(${r},${gg},${b},${.3-k*.05})`;cx.lineWidth=1.3;cx.setLineDash([2,7]);cx.beginPath();cx.arc(0,0,base*(1.32+k*.08),0,6.283);cx.stroke();cx.restore()});
      cx.setLineDash([]);
      if(m==='scan'||m==='action'){cx.strokeStyle=`rgba(${r},${gg},${b},.35)`;cx.lineWidth=2;for(let k=0;k<3;k++){const ph=((t/900)+k/3)%1;cx.globalAlpha=1-ph;cx.beginPath();cx.arc(X,Y,base*(1.1+ph*.9),0,6.283);cx.stroke()}cx.globalAlpha=1}
      if(m==='scan'){const a=(t/600)%6.283;cx.strokeStyle=`rgba(${r},${gg},${b},.8)`;cx.lineWidth=3;cx.beginPath();cx.arc(X,Y,base*1.5,a,a+.9);cx.stroke()}
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame);
    return {mode:m=>{S.mode=m}};
  }
  window.Sphere=Sphere;
})();
