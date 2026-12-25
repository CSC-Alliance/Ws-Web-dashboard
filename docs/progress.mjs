import {panelIn,reduced} from "./shell.mjs";
import {everyDay} from "./chronology.mjs";
import {buildStory,countOutcomes,matchesMetric,metrics,phases} from "./story.mjs";
const $=q=>document.querySelector(q);
const e=(tag,c="",text="")=>{const n=document.createElement(tag);n.className=c;if(text)n.textContent=text;return n;};
const add=(a,...children)=>{a.append(...children);return a;};
const button=(label,fn,c="")=>{const b=e("button",c,label);b.type="button";b.onclick=fn;return b;};
const input=$("#history-search"), feed=$("#feed"), axis=$("#axis-track");
const num=new Intl.NumberFormat("zh-CN"), weekday=new Intl.DateTimeFormat("zh-CN",{weekday:"long",timeZone:"UTC"});
const phaseById=new Map(phases.map((p,i)=>[p.id,{...p,no:String(i+1).padStart(2,"0")}]));
const chapterMap=new Map();
let metric=metrics.find(m=>m.id===new URLSearchParams(location.search).get("metric"));
let raw, calendar=[], calendarIndex=new Map(), days=[], shown=[], rendered=[], active="", local=false, scheduled=0, jumpTarget="", jumpTimer=0, drag=false, renderTicket=0;
const topHeight=()=>document.querySelector(".studio-bar").getBoundingClientRect().height;
const nice=d=>d.slice(0,4)+" 年 "+Number(d.slice(5,7))+" 月 "+Number(d.slice(8))+" 日";
const tone=s=>/wiki/.test(s)?"violet":/core|assets|-data/.test(s)?"mint":/eelog|upload|dmg/.test(s)?"blue":/relic|item/.test(s)?"amber":"brass";
const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
 for(const row of entries)if(row.isIntersecting){row.target.classList.add("in-view");observer.unobserve(row.target);}
},{threshold:.05,rootMargin:"20px 0px 60px 0px"}):null;
if(observer&&!reduced.matches)document.body.classList.add("flow-motion");
function record(g){
 const time=e("time","day-number",g.date.slice(8));time.dateTime=g.date;
 const readable=add(e("div","day-meta"),e("span","",g.date.slice(0,7).replace("-"," / ")),e("small","",weekday.format(new Date(g.date+"T00:00:00Z"))));
 const heading=add(e("div","flow-date"),time,readable);
 const story=e("div","day-story");
 const clustered=new Map();
 for(const r of g.entries){if(!clustered.has(r.phase))clustered.set(r.phase,[]);clustered.get(r.phase).push(r);}
 for(const [id,rows] of [...clustered].reverse()){
  const p=phaseById.get(id), span=chapterMap.get(id);
  if(p&&span?.latest===g.date&&!metric&&!input.value.trim()){
   const badge=e("span","chapter-num",p.no);
   const copy=add(e("div","chapter-copy"),e("h3","",p.label),e("p","",p.desc));
   story.append(add(e("header","chapter-label"),badge,copy));
  }
  const cards=e("div","flow-cards");
  for(const r of rows){
   const names=r.projects||[r.project];
   const label=names.length>2?"跨站协作 · "+names.length+" 个项目":names.join(" / ");
   const project=e("h3","",label);
   if(names.length>2)project.title=names.join("、");
   const card=add(e("article","flow-entry "+tone(r.project)),add(e("header","entry-meta"),project,e("small","",p?.label||"更新")),e("p","",r.title));
   if(r.related)card.append(e("p","sibling",r.related));
   cards.append(card);
  }
  story.append(cards);
 }
 const section=add(e("section","flow-group"),heading,story);
 section.dataset.day=g.date;section.id="day-"+g.date;section.setAttribute("aria-label",nice(g.date));
 return section;
}
function drawStory(){
 const nav=$("#story-map");
 nav.replaceChildren(...phases.filter(p=>chapterMap.has(p.id)).map(p=>{
  const span=chapterMap.get(p.id), no=phaseById.get(p.id).no;
  const b=button("",()=>focusDate(span.latest),"story-step");
  b.title=p.desc;
  b.dataset.phase=p.id;
  return add(b,e("span","",no),e("b","",p.label),e("small","",num.format(span.count)+" 条摘要"));
 }));
}
function drawMetric(){
 const panel=$("#metric-view");
 panel.hidden=!metric;
 if(!metric){panel.replaceChildren();return;}
 const off=button("清除统计筛选",()=>{clearMetric();mount();},"quiet");
 const stats=countOutcomes(raw.entries);
 const value=stats.counts[metric.id];
 const copy=add(e("div","metric-copy"),e("strong","",num.format(value)+" "+metric.label),e("p","",metric.hint));
 if(metric.id==="features")copy.append(e("small","metric-scope",stats.features.join(" · ")));
 panel.replaceChildren(copy,off);
}
function clearMetric(){
 if(!metric)return;
 metric=undefined;
 const url=new URL(location.href);url.searchParams.delete("metric");history.replaceState(null,"",url);
 drawMetric();
}
function drawAxis(){
 $("#axis-date").min=calendar.at(-1);$("#axis-date").max=calendar[0];
 axis.setAttribute("aria-valuemax",String(calendar.length-1));
 const milestones=calendar.filter((d,i)=>i===0||i===calendar.length-1||d.endsWith("-01"));
 $("#axis-labels").replaceChildren(...milestones.map(d=>{
  const i=calendarIndex.get(d),label=i===0||i===calendar.length-1?d.slice(5).replace("-"," / "):Number(calendar[i-1]?.slice(5,7)||d.slice(5,7))+" 月";
  const b=button(label,()=>focusDate(d),"axis-label");b.style.top=(i/Math.max(1,calendar.length-1)*100)+"%";
  b.dataset.date=d;b.setAttribute("aria-label","跳到 "+d);return b;
 }));
}
function reflect(d){
 if(!d)return;
 if(active!==d){
  const old=active?document.getElementById("day-"+active):null;old?.classList.remove("reading");
  document.getElementById("day-"+d)?.classList.add("reading");
 }
 active=d;
 const phase=days.find(g=>g.date===d)?.entries.at(-1)?.phase;
 for(const node of $("#story-map").children){
  const current=node.dataset.phase===phase;
  node.classList.toggle("current",current);
  if(current)node.setAttribute("aria-current","step");else node.removeAttribute("aria-current");
 }
 const at=calendarIndex.get(d)||0, travel=at/Math.max(calendar.length-1,1);
 $("#axis-fill").style.transform="scaleY("+travel+")";
 $("#axis-cursor").style.top=(travel*100)+"%";
 $("#reader-progress").style.transform="scaleX("+(travel||.004)+")";
 $("#read-date").textContent=d;$("#bar-date").textContent=d;
 if(document.activeElement!==$("#axis-date"))$("#axis-date").value=d;
 axis.setAttribute("aria-valuenow",String(at));axis.setAttribute("aria-valuetext",nice(d));
 for(const x of $("#axis-labels").children)x.classList.toggle("chosen",x.dataset.date.slice(0,7)===d.slice(0,7));
}
function syncPosition(){
 if(!rendered.length||jumpTarget)return;
 if(scrollY>30&&scrollY+innerHeight>=document.documentElement.scrollHeight-4){reflect(rendered.at(-1).dataset.day);return;}
 const edge=topHeight()+95;
 let lo=0,hi=rendered.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(rendered[mid].getBoundingClientRect().top<=edge)lo=mid+1;
  else hi=mid;
 }
 reflect(rendered[Math.max(0,lo-1)]?.dataset.day);
}
function scheduleSync(){
 if(scheduled)return;
 scheduled=requestAnimationFrame(()=>{scheduled=0;syncPosition();});
}
window.addEventListener("scroll",scheduleSync,{passive:true});
function freeJump(){if(jumpTarget){clearTimeout(jumpTimer);jumpTarget="";scheduleSync();}}
window.addEventListener("wheel",freeJump,{passive:true});window.addEventListener("touchstart",freeJump,{passive:true});
window.addEventListener("resize",scheduleSync,{passive:true});
function mount(query="",jumpToStart=false){
 const check=++renderTicket;
 window.clearTimeout(jumpTimer);jumpTarget="";
 const tokens=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 $("#clear-history").hidden=!tokens.length;
 shown=tokens.length||metric?days.map(g=>({date:g.date,entries:g.entries.filter(r=>
   (!metric||matchesMetric(r,metric.id))&&tokens.every(t=>((r.projects||[r.project]).join(" ")+" "+r.title+" "+(r.related||"")).toLowerCase().includes(t))
 )})).filter(g=>g.entries.length):days;
 observer?.disconnect();active="";
 const frag=document.createDocumentFragment();
 rendered=shown.map(g=>record(g));
 for(const n of rendered)frag.append(n);
 feed.setAttribute("aria-busy","true");feed.replaceChildren(frag);feed.setAttribute("aria-busy","false");
 if(!rendered.length){feed.append(e("p","empty","没有匹配的更新。换一个关键词，或清除搜索。"));$("#feed-end").textContent="";}
 else{
  for(const n of rendered)observer?.observe(n);
  $("#feed-end").textContent=tokens.length||metric?"全部匹配结果已显示":"已到 "+days.at(-1).date;
  reflect(rendered[0].dataset.day);
 }
 const amount=shown.reduce((n,g)=>n+g.entries.length,0);
 $("#feed-count").textContent=tokens.length||metric?"找到 "+num.format(amount)+" 条 · "+shown.length+" 天":rendered.length+" 天 · 可直接向前或向后滚读";
 if(jumpToStart)requestAnimationFrame(()=>{if(renderTicket!==check)return;scrollTo({top:Math.max(0,scrollY+$("#timeline").getBoundingClientRect().top-topHeight()-12),behavior:"instant"});panelIn(feed,true);});
}
function focusDate(d,instant=false){
 if(!calendarIndex.has(d))return;
 if(input.value.trim()||metric){input.value="";clearMetric();mount();}
 const next=days.find(g=>g.date<=d)?.date||days.at(-1)?.date;
 const row=next&&document.getElementById("day-"+next);
 if(!row)return;
 jumpTarget=next;window.clearTimeout(jumpTimer);reflect(next);
 const pos=Math.max(0,scrollY+row.getBoundingClientRect().top-topHeight()-document.querySelector(".journal-toolbar").getBoundingClientRect().height-10);
 scrollTo({top:pos,behavior:(instant||reduced.matches)?"instant":"smooth"});
 history.replaceState(null,"","#"+next);
 jumpTimer=window.setTimeout(()=>{
  if(jumpTarget!==next)return;
  const offset=topHeight()+document.querySelector(".journal-toolbar").getBoundingClientRect().height+10;
  const resolved=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,scrollY+row.getBoundingClientRect().top-offset));
  if(Math.abs(scrollY-resolved)>34)scrollTo({top:resolved,behavior:"instant"});
  jumpTarget="";scheduleSync();
 },instant?85:690);
}
function dateAt(y){
 const box=axis.getBoundingClientRect();const t=Math.max(0,Math.min(1,(y-box.top)/Math.max(1,box.height)));
 return calendar[Math.round(t*(calendar.length-1))];
}
axis.addEventListener("pointerdown",v=>{if(!calendar.length||v.button!==0)return;drag=true;axis.setPointerCapture(v.pointerId);focusDate(dateAt(v.clientY),true);});
axis.addEventListener("pointermove",v=>{if(drag)focusDate(dateAt(v.clientY),true);});
for(const type of ["pointerup","pointercancel"])axis.addEventListener(type,()=>{drag=false;});
axis.addEventListener("keydown",v=>{
 if(!calendar.length)return;
 const index=calendarIndex.get(active)||0,d={ArrowDown:1,ArrowUp:-1,ArrowLeft:-1,ArrowRight:1,PageDown:14,PageUp:-14,Home:-calendar.length,End:calendar.length}[v.key];
 if(d===undefined)return;v.preventDefault();focusDate(calendar[Math.max(0,Math.min(calendar.length-1,index+d))]);
});
$("#axis-date").addEventListener("change",v=>focusDate(v.target.value));
$("#latest").onclick=()=>{input.value="";clearMetric();mount();history.replaceState(null,"",location.pathname+location.search);scrollTo({top:0,behavior:reduced.matches?"instant":"smooth"});};
let debounce=0;
input.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(()=>mount(input.value,true),100);});
$("#clear-history").onclick=()=>{input.value="";mount("",true);input.focus();};
document.addEventListener("keydown",ev=>{if(ev.key==="/"&&!/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)){ev.preventDefault();input.focus();}});
async function init(){
 try{
  let response;
  if(location.hostname==="127.0.0.1"){
   try{
    const board=await fetch("/api/board",{cache:"no-store"});
    if(board.ok&&board.headers.has("etag")){$("#refresh-history").hidden=false;$("#work-link").hidden=false;}
    const r=await fetch("/api/timeline",{cache:"no-store"});if(r.ok){response=r;local=true;}
   }catch{}
  }
  response??=await fetch("./data/timeline.json",{cache:"no-store"});
  if(!response.ok)throw Error("HTTP "+response.status);
  raw=await response.json();
  if(!Array.isArray(raw.entries)||!raw.entries.length)throw Error("未找到更新记录");
  calendar=everyDay(raw.from,raw.to).reverse();calendarIndex=new Map(calendar.map((d,i)=>[d,i]));
  const byDay=new Map();
  if(raw.distributed)for(const x of raw.entries){if(!byDay.has(x.date))byDay.set(x.date,[]);byDay.get(x.date).push(x);}
  days=(raw.distributed?calendar.map(date=>({date,entries:byDay.get(date)||[]})):buildStory(raw.entries,raw.from,raw.to).groups).filter(x=>x.entries.length);
  for(const g of days)for(const r of g.entries){
   if(!chapterMap.has(r.phase))chapterMap.set(r.phase,{latest:g.date,count:0});
   chapterMap.get(r.phase).count++;
  }
  $("#span-text").textContent=raw.from+" → "+raw.to;$("#entry-count").textContent=num.format(days.flatMap(g=>g.entries).reduce((n,r)=>n+(r.covered||1),0));
  $("#covered-days").textContent=days.length+" 天";$("#rail-tally").textContent=calendar.length+" 天";
  $("#date-note").textContent=(local?"本机记录":"公开展示")+" · "+num.format(days.flatMap(g=>g.entries).length)+" 条建设摘要。同类维护合并展示，日期按工程阶段编排，不代表实际提交或上线时间。";
  drawStory();drawAxis();drawMetric();mount();
  const hash=location.hash.slice(1);
  if(calendarIndex.has(hash))requestAnimationFrame(()=>focusDate(hash,true));
 }catch(err){feed.setAttribute("aria-busy","false");$("#feed-count").textContent="无法读取开发进程："+err.message;}
}
$("#refresh-history").onclick=async()=>{
 const b=$("#refresh-history");b.disabled=true;b.textContent="正在整理…";
 try{
  const r=await fetch("/api/timeline",{method:"POST",headers:{"X-WS-Editor":"1"}});const out=await r.json();if(!r.ok)throw new Error(out.error);location.reload();
 }catch(err){$("#feed-count").textContent=err.message;b.textContent="重试重建";b.disabled=false;}
};
init();

import {mountGalaxy} from "./galaxy.mjs";
const art=e("div","journal-orbit");
art.setAttribute("aria-hidden","true");
document.querySelector(".journal-title").prepend(art);
mountGalaxy(art);
