// Deterministic, single-pass planetary illustration. Motion is composited in CSS.
export function mountGalaxy(root){
 if(!root)return;
 const canvas=document.createElement("canvas");
 canvas.width=1920;canvas.height=680;
 const c=canvas.getContext("2d");
 if(!c)return;
 root.replaceChildren(canvas);
 c.scale(2,2);c.translate(480,170);
 let seed=15483;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const tau=2*Math.PI;
 function glow(x,y,r,color,ratio=1){
  c.save();c.translate(x,y);c.scale(1,ratio);
  const g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color);g.addColorStop(1,"transparent");
  c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore();
 }
 c.globalCompositeOperation="lighter";
 glow(-52,-15,270,"#0069bb",.59);
 glow(129,13,278,"#422574",.45);
 for(let i=0;i<1350;i++){
  const x=rand()*960-480,y=rand()*340-170,r=rand()**8*1.3+.28;
  c.fillStyle=rand()>.45?"#99caffad":"#ffdaae99";c.fillRect(x,y,r,r);
  if(r>1.52)glow(x,y,6,"#91cdff7a");
 }
 c.rotate(-.195);
 function orbit(front){
  c.save();c.scale(1,.155);
  for(let i=0;i<180;i++){
   const r=134+rand()**2*155;
   c.beginPath();c.arc(0,0,r,front?0:Math.PI,front?Math.PI:tau);
   c.lineWidth=rand()*2+.5;c.strokeStyle=r<162?"#aceaff24":r<198?"#69baff11":"#ffb87d15";c.stroke();
  }
  for(const r of [126,165,205,229,295,380]){
   c.beginPath();c.arc(0,0,r,front?0:Math.PI,front?Math.PI:tau);
   c.lineWidth=2.3;c.strokeStyle=r===229?"#ffd3a4ce":"#94dbff85";c.stroke();
  }
  c.restore();
  for(let i=0;i<3800;i++){
   const a=rand()*Math.PI+(front?0:Math.PI),r=132+rand()**2*145;
   c.fillStyle=i%3?"#9adeff78":"#ffe2b984";
   c.fillRect(Math.cos(a)*r,Math.sin(a)*r*.155+rand()*2,rand()*1.8,.55);
  }
 }
 orbit(false);
 c.globalCompositeOperation="source-over";
 const R=101;
 c.beginPath();c.arc(0,0,R,0,tau);
 const sphere=c.createRadialGradient(28,32,10,0,0,R);
 for(const [t,color] of [[0,"#040a19"],[.66,"#09162c"],[.91,"#133157"],[.985,"#317cbc"],[1,"#a4eaff"]])sphere.addColorStop(t,color);
 c.fillStyle=sphere;c.fill();
 c.save();c.clip();
 for(let i=0;i<2700;i++){
  const y=rand()*210-105;
  c.beginPath();c.moveTo(-110,y);c.quadraticCurveTo(0,y+27+rand()*4,110,y);
  c.strokeStyle=i%4?"#52b8ff0b":"#00172d20";c.lineWidth=rand()*1.3;c.stroke();
 }
 const shade=c.createLinearGradient(-74,-72,45,48);
 shade.addColorStop(0,"#c5faffaa");shade.addColorStop(.26,"#2773b637");shade.addColorStop(.7,"#02091cd9");shade.addColorStop(1,"#040923e8");
 c.fillStyle=shade;c.fillRect(-110,-110,220,220);c.restore();
 c.globalCompositeOperation="lighter";orbit(true);
 glow(-81,-61,68,"#82caff");glow(-81,-61,145,"#83cdff",.028);
 glow(-81,-61,26,"#fff5ce");glow(211,12,74,"#ff945a",.05);
 for(const [x,y] of [[-310,34],[211,12],[123,-42],[-159,-30]]){
  glow(x,y,10,"#ffa285");glow(x,y,3,"#ffffff");
 }
}
