import {panelIn,reduced} from "./shell.mjs";
import {phases,phaseForMetric,filterJournal,journalStats,journalHref,readJournal} from "./journal.mjs";
const $=q=>document.querySelector(q);
const e=(tag,c="",text="")=>{const n=document.createElement(tag);n.className=c;if(text)n.textContent=text;return n;};
const add=(a,...children)=>{a.append(...children);return a;};
const button=(label,fn,c="")=>{const b=e("button",c,label);b.type="button";b.onclick=fn;return b;};
const input=$("#history-search"), feed=$("#feed"), axis=$("#axis-track");
const projectFilter=$("#project-filter"),kindFilter=$("#kind-filter");
const params=new URLSearchParams(location.search);
let phase=phaseForMetric(params.get("metric"));
const filtered=()=>!!(phase||input.value.trim()||projectFilter.value||kindFilter.value);
const num=new Intl.NumberFormat("zh-CN"), weekday=new Intl.DateTimeFormat("zh-CN",{weekday:"long",timeZone:"UTC"});
const phaseById=new Map(phases.map((p,i)=>[p.id,{...p,no:String(i+1).padStart(2,"0")}]));
let raw, calendar=[], calendarIndex=new Map(), days=[], rendered=[], active="", scheduled=0, jumpTarget="", jumpTimer=0, drag=false, renderTicket=0;
const topHeight=()=>document.querySelector(".studio-bar").getBoundingClientRect().height;
const nice=d=>d.slice(0,4)+" 年 "+Number(d.slice(5,7))+" 月 "+Number(d.slice(8))+" 日";
const tone=s=>/wiki/.test(s)?"violet":/core|assets|-data/.test(s)?"mint":/eelog|upload|dmg/.test(s)?"blue":/relic|item/.test(s)?"amber":"brass";
const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
 for(const row of entries)if(row.isIntersecting){row.target.classList.add("in-view");observer.unobserve(row.target);}
},{threshold:.05,rootMargin:"20px 0px 60px 0px"}):null;
if(observer&&!reduced.matches)document.body.classList.add("flow-motion");
const technical=/\b(?:[A-Za-z][A-Za-z.\d_-]*(?:\/\d+)?)(?: (?:Modules|Worker|ID|Schema|API|SIMD|Runtime Web|Sketch|Snap|Storage|Streams|Transitions|Priority|Hash|IPC|PROV))?\b/g;
function subject(title){
 const line=e("p");
 let offset=0;
 for(const match of title.matchAll(technical)){
  const token=match[0];
  if(token.length<2||!/[A-Z]/.test(token)&&!token.includes("-"))continue;
  line.append(title.slice(offset,match.index),e("code","",token));
  offset=match.index+token.length;
 }
 line.append(title.slice(offset));return line;
}
function record(g){
 const time=e("time","day-number",g.date.slice(8));time.dateTime=g.date;
 const readable=add(e("div","day-meta"),e("span","",g.date.slice(0,7).replace("-"," / ")),e("small","",weekday.format(new Date(g.date+"T00:00:00Z"))));
 const heading=add(e("div","flow-date"),time,readable,e("span","day-tally",g.entries.length+" 笔"));
 const story=e("div","day-story");
 const clustered=new Map();
 for(const r of g.entries){if(!clustered.has(r.phase))clustered.set(r.phase,[]);clustered.get(r.phase).push(r);}
 for(const [id,rows] of [...clustered].reverse()){
  const p=phaseById.get(id);
  if(p&&firstInPhase.get(id)===g.date&&(!filtered()||phase)){
   const badge=e("span","chapter-num",p.no);
   const copy=add(e("div","chapter-copy"),e("h3","",p.label),e("p","",p.desc));
   story.append(add(e("header","chapter-label"),badge,copy));
  }
  const cards=e("div","flow-cards");
  for(const r of rows){
   const meta=add(e("header","entry-meta"),e("h3","",r.project),e("small","commit-kind",r.kind));
   cards.append(add(e("article","flow-entry "+tone(r.project)),meta,subject(r.title)));
  }
  story.append(cards);
 }
 const section=add(e("section","flow-group"),heading,story);
 section.dataset.day=g.date;section.id="day-"+g.date;section.setAttribute("aria-label",nice(g.date));
 return section;
}
const firstInPhase=new Map();
function drawStory(counts){
 const nav=$("#story-map");
 if(!nav.childElementCount){
  for(const p of phaseById.values()){
   const b=button("",()=>{
    phase=phase?.id===p.id?undefined:p;
    mount();
   },"story-step");
   b.title=p.desc;
   b.dataset.phase=p.id;
   nav.append(add(b,e("span","",p.no),e("b","phase-long",p.label),e("b","phase-short",p.short),e("small")));
  }
 }
 for(const b of nav.children){
  const p=phaseById.get(b.dataset.phase), count=counts[p.metric];
  const selected=phase?.id===p.id;
  b.disabled=!count&&!selected;
  b.classList.remove("current");b.removeAttribute("aria-current");
  b.setAttribute("aria-pressed",String(selected));
  b.setAttribute("aria-label",p.no+" "+p.label+" "+num.format(count)+" 笔");
  b.querySelector("small").textContent=num.format(count)+" 笔";
 }
}
function resetFilters(){
 input.value=projectFilter.value=kindFilter.value="";
 phase=undefined;
}
function drawAxis(){
 $("#history-spine").hidden=!calendar.length;
 if(!calendar.length){$("#bar-date").textContent="";$("#reader-progress").style.transform="scaleX(0)";return;}
 $("#axis-date").min=calendar.at(-1);$("#axis-date").max=calendar[0];
 axis.setAttribute("aria-valuemax",String(calendar.length-1));
 const gap=Math.max(1,Math.ceil((calendar.length-1)*.08));
 const marks=[0];
 for(let i=1;i<calendar.length-gap;i++){
  if(calendar[i].slice(0,7)!==calendar[i+1].slice(0,7)&&i-marks.at(-1)>=gap)marks.push(i);
 }
 if(calendar.length>1)marks.push(calendar.length-1);
 $("#axis-labels").replaceChildren(...marks.map(i=>{
  const d=calendar[i],label=i===0||i===calendar.length-1?d.slice(5).replace("-"," / "):Number(d.slice(5,7))+" 月";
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
 const readingPhase=days[calendarIndex.get(d)]?.entries.at(-1)?.phase;
 for(const node of $("#story-map").children){
  const current=node.dataset.phase===readingPhase;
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
function toolbarHeight(){
 const bar=document.querySelector(".journal-toolbar");
 return getComputedStyle(bar).position==="sticky"?bar.getBoundingClientRect().height:0;
}
function syncPosition(){
 if(!rendered.length||jumpTarget)return;
 if(scrollY>30&&scrollY+innerHeight>=document.documentElement.scrollHeight-4){reflect(rendered.at(-1).dataset.day);return;}
 const edge=topHeight()+toolbarHeight()+40;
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
function mount(jumpToStart=false,initial=false){
 const check=++renderTicket;
 clearTimeout(debounce);debounce=0;
 window.clearTimeout(jumpTimer);jumpTarget="";
 const scope={project:projectFilter.value,kind:kindFilter.value,query:input.value.trim()};
 if(!initial)history.replaceState(null,"",journalHref({...scope,metric:phase?.metric}));
 $("#clear-history").hidden=!scope.query;
 $("#reset-journal").hidden=!filtered();
 const base=filterJournal(raw.entries,scope);
 drawStory(journalStats(base).counts);
 const rows=phase?filterJournal(base,{metric:phase.metric}):base;
 const stats=journalStats(rows),byDay=new Map();
 for(const r of rows){
  if(!byDay.has(r.date))byDay.set(r.date,[]);
  byDay.get(r.date).push(r);
 }
 calendar=[...byDay.keys()].sort().reverse();
 calendarIndex=new Map(calendar.map((d,i)=>[d,i]));
 days=calendar.map(date=>({date,entries:byDay.get(date)}));
 firstInPhase.clear();
 for(const g of days)for(const r of g.entries)if(!firstInPhase.has(r.phase))firstInPhase.set(r.phase,g.date);
 $("#timeline").textContent=phase?.label||"提交记录";
 $("#entry-count").textContent=num.format(stats.total);
 $("#count-label").textContent=filtered()?"笔匹配记录":"笔提交记录";
 $("#covered-days").textContent=stats.days+" 天";
 $("#rail-title").textContent=filtered()?"匹配日期":"连续时间轴";
 $("#rail-tally").textContent=stats.days+" 天";
 $("#span-text").textContent=!calendar.length?"暂无匹配记录":calendar.length===1?calendar[0]:calendar.at(-1)+" → "+calendar[0];
 $("#feed-count").textContent=(filtered()?"匹配 "+num.format(stats.total)+" 笔":stats.days+" 天")+" · "+stats.projects+" 个项目";
 drawAxis();
 observer?.disconnect();active="";
 const frag=document.createDocumentFragment();
 rendered=days.map(record);
 for(const n of rendered)frag.append(n);
 feed.setAttribute("aria-busy","true");feed.replaceChildren(frag);feed.setAttribute("aria-busy","false");
 if(!rendered.length){
  feed.append(e("div","empty","没有匹配的提交，请调整筛选条件。"));
  $("#feed-end").textContent="";
 }
 else{
  for(const n of rendered)observer?.observe(n);
  $("#feed-end").textContent=filtered()?"全部匹配结果已显示":"已到 "+days.at(-1).date;
  reflect(rendered[0].dataset.day);
 }
 if(jumpToStart)requestAnimationFrame(()=>{if(renderTicket!==check)return;scrollTo({top:Math.max(0,scrollY+$(".journal-stream").getBoundingClientRect().top-topHeight()-5),behavior:"instant"});panelIn(feed,true);});
}
function focusDate(d,instant=false){
 if(!d||!calendar.length)return;
 const next=calendarIndex.has(d)?d:calendar.find(date=>date<=d)||calendar.at(-1);
 $("#axis-date").value=next;
 const row=next&&document.getElementById("day-"+next);
 if(!row)return;
 jumpTarget=next;window.clearTimeout(jumpTimer);reflect(next);
 const pos=Math.max(0,scrollY+row.getBoundingClientRect().top-topHeight()-toolbarHeight()-10);
 const direct=instant||reduced.matches||Math.abs(scrollY-pos)>innerHeight*2;
 scrollTo({top:pos,behavior:direct?"instant":"smooth"});
 history.replaceState(null,"","#"+next);
 jumpTimer=window.setTimeout(()=>{
  if(jumpTarget!==next)return;
  const offset=topHeight()+toolbarHeight()+10;
  const resolved=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,scrollY+row.getBoundingClientRect().top-offset));
  if(Math.abs(scrollY-resolved)>1)scrollTo({top:resolved,behavior:"instant"});
  jumpTarget="";scheduleSync();
 },direct?85:690);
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
window.addEventListener("hashchange",()=>focusDate(location.hash.slice(1),true));
$("#latest").onclick=()=>{
 history.replaceState(null,"",location.pathname+location.search);
 scrollTo({top:0,behavior:reduced.matches||scrollY>innerHeight*2?"instant":"smooth"});
};
let debounce=0;
$("#reset-journal").onclick=()=>{resetFilters();mount(true);};
for(const filter of [projectFilter,kindFilter])filter.onchange=()=>mount(true);
input.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(()=>mount(true),100);});
$("#clear-history").onclick=()=>{input.value="";mount(true);input.focus();};
document.addEventListener("keydown",ev=>{if(ev.key==="/"&&!/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)){ev.preventDefault();input.focus();}});
async function init(){
 try{
  if(location.hostname==="127.0.0.1"){
   try{
    const board=await fetch("/api/board",{cache:"no-store"});
    if(board.ok&&board.headers.has("etag")){$("#refresh-history").hidden=false;$("#work-link").hidden=false;}
   }catch{}
  }
  raw=await readJournal();
  for(const [select,key] of [[projectFilter,"project"],[kindFilter,"kind"]]){
   const values=[...new Set(raw.entries.map(r=>r[key]))].sort((a,b)=>a.localeCompare(b,"zh-CN"));
   for(const v of values)select.append(new Option(v,v));
   if(values.includes(params.get(key)))select.value=params.get(key);
  }
  input.value=params.get("q")||"";
  mount(false,true);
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
