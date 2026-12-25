export const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let liveTransition=null;
export function switchSurface(update){
 liveTransition?.cancel();
 update();
 if(reduced.matches)return;
 const pane=document.querySelector("#work-page:not([hidden]),#projects-page:not([hidden])");
 if(!pane?.animate)return;
 liveTransition=pane.animate([{opacity:.38,transform:"translateY(16px)"},{opacity:1,transform:"none"}],{duration:340,easing:"cubic-bezier(.17,.87,.25,1)"});
}
export function panelIn(el, small=false){
 if(reduced.matches||!el.animate)return;
 el.getAnimations().forEach(a=>a.cancel());
 el.animate([{opacity:.28,transform:small?"translateY(14px)":"translateX(28px) scale(.99)"},{opacity:1,transform:"none"}],
  {duration:350,easing:"cubic-bezier(.17,.87,.25,1)"});
}
export function positions(scope,selector,attr){
 if(reduced.matches||!scope)return new Map();
 return new Map([...scope.querySelectorAll(selector)].map(el=>[el.dataset[attr],el.getBoundingClientRect()]));
}
export function settle(scope,selector,attr,before,spot=""){
 if(reduced.matches||!scope)return;
 for(const el of scope.querySelectorAll(selector)){
  const old=before.get(el.dataset[attr]),now=el.getBoundingClientRect();
  if(!old)continue;
  const x=old.left-now.left,y=old.top-now.top;
  if(Math.abs(x)+Math.abs(y)>1)el.animate([{transform:"translate("+x+"px,"+y+"px) scale(.98)",opacity:.72},{transform:"none",opacity:1}],{duration:440,easing:"cubic-bezier(.18,.85,.3,1)"});
  if(el.dataset[attr]===spot)el.classList.add("settled");
 }
}
const number=new Intl.NumberFormat("zh-CN");
export async function setupShell(){
 const host=document.querySelector("#eng-metrics");if(!host)return;
 const panel=host.closest(".engineering-stats"), rail=panel.parentElement, mq=matchMedia("(max-width:760px)");
 const place=()=>mq.matches?document.querySelector("#main").prepend(panel):rail.insertBefore(panel,rail.querySelector(".project-index"));
 mq.addEventListener("change",place);place();
 try{
  const {metrics,countOutcomes}=await import("./story.mjs");
  let stats, scope="公开快照";
  if(location.hostname==="127.0.0.1"){
   try{const r=await fetch("/api/timeline?summary=1",{cache:"no-store"});if(r.ok){stats=await r.json();scope="本地档案";}}catch{}
  }
  if(!stats){
   const r=await fetch("./data/timeline.json",{cache:"no-store"});if(!r.ok)throw Error();
   stats=countOutcomes((await r.json()).entries);
  }
  document.querySelector("#eng-scope").textContent=scope;
  const definitions=document.querySelector("#eng-definitions");
  for(const m of metrics){
   const li=document.createElement("li");li.textContent=m.label+"："+m.hint;definitions.append(li);
  }
  host.replaceChildren(...metrics.map(m=>{
   const a=document.createElement("a");
   a.href="./progress.html?metric="+m.id;
   a.className="eng-metric";
   a.title=m.hint;
   const figure=document.createElement("b");figure.textContent=number.format(stats.counts[m.id]);
   const label=document.createElement("span");label.textContent=m.label;
   a.append(figure,label);return a;
  }));
 }catch{
  host.textContent="暂无可统计的开发记录";
 }
}
export function routeLabel(text){
 const n=document.querySelector("#bar-title");if(n)n.textContent=text;
}
