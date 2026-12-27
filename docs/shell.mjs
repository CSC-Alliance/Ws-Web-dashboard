import {phases,journalHref,readJournal,latestByProject} from "./journal.mjs";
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
  const {summary,entries}=await readJournal();
  const {total,projects,days,counts}=summary;
  document.querySelector("#eng-scope").textContent=projects+" 个项目 · "+days+" 天";
  const tile=(label,value,phase)=>{
   const a=document.createElement("a");
   a.href=journalHref({metric:phase?.metric});
   a.className="eng-metric";
   a.title=phase?.desc||"查看全部提交记录";
   a.setAttribute("aria-label",(phase?.label||"全部提交记录")+" "+number.format(value)+" 笔");
   const figure=document.createElement("b");figure.textContent=number.format(value);
   const name=document.createElement("span");name.textContent=label;
   if(phase){
    a.dataset.phase=phase.id;
    a.style.setProperty("--share",100*value/total+"%");
   }
   a.append(figure,name);return a;
  };
  host.replaceChildren(tile("笔提交记录",total),...phases.map(p=>tile(p.short,counts[p.metric],p)));
  return {...summary,latest:latestByProject(entries)};
 }catch{
  host.textContent="暂无可统计的开发记录";
 }
}
export function routeLabel(text){
 const n=document.querySelector("#bar-title");if(n)n.textContent=text;
}
