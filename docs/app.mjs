import {panelIn,positions,settle,setupShell,routeLabel} from "./shell.mjs";
import {journalHref} from "./journal.mjs";
import {mountGalaxy} from "./galaxy.mjs";
import {makeAtlas} from "./atlas.mjs";
import {startWork} from "./operations.mjs";
import {statuses,categories,priorities,taskStates,validate,safeLink} from "./schema.mjs";
const $=s=>document.querySelector(s), panel=$("#inspector"), editor=$("#editor-body");
const filters=["search","category","phase","sort"].map(x=>$("#"+x));
const node=(tag,classes,value)=>{
  const e=document.createElement(tag); if(classes)e.className=classes;
  if(value!==undefined)e.textContent=value;return e;
};
const append=(e,...items)=>{ e.append(...items.filter(Boolean));return e; };
const button=(label,action,classes="")=>{
  const b=node("button",classes,label);b.type="button";b.addEventListener("click",action);return b;
};
const option=(id,name)=>{const o=node("option","",name);o.value=id;return o;};
const pad=n=>String(n).padStart(2,"0");
const dateNow=()=>{const d=new Date();return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");};
const uid=()=>crypto.randomUUID();
let data, etag, editable=false, view="atlas", saving=false, draftReader=null, toast, selectedProject=null, workAPI=null, moving=null, undoing=null, liveItems=[];
function tell(message,error=false,action=null) {
  clearTimeout(toast);
  const n=$("#notice");n.replaceChildren(node("span","",message));if(action)n.append(button(action.label,action.run,"quiet toast-action"));n.classList.toggle("bad",error);n.classList.add("shown");
  toast=setTimeout(()=>n.classList.remove("shown"),action?10000:5600);
}
function download(d,name="ws-projects.json"){
  const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)+"\n"],{type:"application/json"}));
  const a=node("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
}
function find(id){return data.projects.find(p=>p.id===id);}
function chip(label,state=""){return node("span","chip "+state,label);}
const stateChip=p=>chip(statuses[p.status],p.status);
const relationText={live:"已建立",planned:"计划中"};
const projectLabel=p=>"#"+pad(p.number)+" · "+p.name;
function fillSelect(el,options){for(const [id,name] of Object.entries(options))el.append(option(id,name));}
fillSelect($("#category"),categories);fillSelect($("#phase"),statuses);
async function load(){
  try {
    let response;
    if(location.hostname==="127.0.0.1"){
      try {
        const probe=await fetch("/api/board",{cache:"no-store"});
        if(probe.ok && probe.headers.has("etag")){response=probe;editable=true;etag=probe.headers.get("etag");}
      } catch { /* Static preview fallback. */ }
    }
    if(!response) response=await fetch("./data/projects.json",{cache:"no-store"});
    if(!response.ok)throw new Error("HTTP "+response.status);
    data=validate(await response.json());
    $("#mode").textContent=editable?"本地编辑 · 可保存":"只读 · 仓库快照";
    $("#mode").classList.toggle("editing",editable);
    $("#export").hidden=false;$("#add-project").hidden=true;
    draw();
    $("#pulse").hidden=!editable;
    if(editable)workAPI=startWork({getProjects:()=>data.projects,notify:tell,onChange:paintPulse,editable});
    const loc=new URL(location.href);
    if(loc.searchParams.get("view")!=="work" && find(loc.searchParams.get("project")))showProject(loc.searchParams.get("project"));
    if(loc.searchParams.get("jump")==="1")showJump();
  }catch(e){
    $("#mode").textContent="加载失败";
    $("#result").textContent="无法读取项目数据："+e.message;
    $("#content").append(button("重新加载",()=>location.reload(),"primary"));
  }
}
async function persist(next,success,onFailure,keepProject=null){
  if(saving)return false;
  try{
    next.updated=dateNow();validate(next);
    const priorPositions=positions($("#desk"),"[data-project]","project");
    saving=true;
    const response=await fetch("/api/board",{method:"PUT",headers:{
      "Content-Type":"application/json","If-Match":etag,"X-WS-Editor":"1"
    },body:JSON.stringify(next)});
    const out=await response.json();
    if(!response.ok)throw new Error(out.error||"保存失败");
    etag=response.headers.get("etag");data=validate(out);
    draftReader=null;closePanel();draw();if(keepProject)showProject(keepProject,true);settle($("#desk"),"[data-project]","project",priorPositions,keepProject||"");if(success)tell(success);return true;
  }catch(e){tell(e.message,true);if(onFailure)onFailure(e.message);return false;}
  finally{saving=false;}
}
function shown(ignoreStatus=false){
  const [q,c,s,sort]=filters.map(e=>e.value);
  const tokens=q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rank={high:0,normal:1,low:2,"":3};
  return data.projects.filter(p=>{
    const corpus=[p.name,p.id,String(p.number),p.summary,p.focus,p.next,...p.tags,...liveItems.filter(x=>x.project===p.id).map(x=>x.title)].join(" ").toLowerCase();
    return (!c||p.category===c)&&(ignoreStatus||!s||p.status===s)&&tokens.every(t=>corpus.includes(t));
  }).sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="priority"?rank[a.priority]-rank[b.priority]||a.number-b.number:a.number-b.number);
}
function draw(){
  if(!data)return;

  $("#snapshot").textContent="当前日期 · "+new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
  const totals={active:0,planning:0,paused:0};
  const scope=shown(true);
  scope.forEach(p=>totals[p.status]++);drawSpine();
  $("#state-track").replaceChildren(...Object.entries(totals).filter(([,n])=>n>0).map(([status,n])=>{ const s=node("span","segment "+status);s.style.flexGrow=n;return s; }));
  const statStrip=$("#stats"), current=$("#phase").value;
  const slots=[["",scope.length===data.projects.length?"项目总数":"匹配项目",scope.length],...Object.entries(statuses).map(([s,l])=>[s,l,totals[s]])];
  for(const [i,[value,label,count]] of slots.entries()){
    let b=statStrip.querySelectorAll("button")[i];
    if(!b){
      b=button("",()=>{$("#phase").value=value;draw();},"stat "+value);
      b.append(node("span","stat-light"),node("strong","",""),node("span","stat-label",label),node("span","stat-arrow","↗"));
      statStrip.append(b);
    }
    b.querySelector("strong").textContent=pad(count);
    b.querySelector(".stat-label").textContent=label;
    b.setAttribute("aria-pressed",String(current===value));
    if(current===value)statStrip.dataset.active=String(i);
  }
  document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));
  const projects=shown(); document.body.dataset.view=view;
  $("#result").textContent=projects.length+" / "+data.projects.length+" 个项目";
  const chips=$("#active-filters");chips.replaceChildren();
  for(const [id,name] of [["search",""],["category","类型"],["phase","状态"],["sort","排序"]]){
    const f=$("#"+id);if(!f.value||(id==="sort"&&f.value==="number"))continue;
    const label=id==="search"?f.value:f.selectedOptions[0].textContent;
    const b=button((name?name+"："+label:label)+" ×",()=>{f.value=id==="sort"?"number":"";draw();f.focus();},"filter-token");b.setAttribute("aria-label","移除筛选："+label);chips.append(b);
  }
  $("#reset").disabled=!chips.childElementCount;
  const area=$("#content");area.replaceChildren();
  $("#directory-title").textContent=view==="atlas"?"项目图谱":"项目目录";
  if(view==="atlas"&&projects.length){
    area.append(makeAtlas({projects,all:data.projects,edges:data.relations,selected:selectedProject,open:showProject,clear:requestClose,present:presentMap,edit:editable?()=>editRelation():null}));
    return;
  }
  if(view==="relations"){area.append(relations(projects));return;}
  if(!projects.length){area.append(empty("没有符合条件的项目","试试清空筛选或缩短关键词。"));return;}
  if(view==="list"){area.append(listView(projects));return;}
  const lanes=node("div","lanes");const reserve=node("div","reserve");
  for(const [s,label] of Object.entries(statuses)){
    const set=projects.filter(p=>p.status===s);if($("#phase").value && !set.length)continue;
    const col=node("section","lane "+s);col.dataset.status=s;
    const title=append(node("div","lane-head"),node("span","dot"),node("h3","",label),node("span","lane-count",String(set.length)));
    col.append(title,...(set.length?set.map(card):[node("p","lane-empty","这里暂无项目")]));
    (s==="active"||$("#phase").value?lanes:reserve).append(col);
  }
  if(reserve.childElementCount)lanes.append(reserve);
  area.append(lanes);
}
function empty(title,body){
  return append(node("div","empty"),node("strong","",title),node("p","",body));
}
function card(p){
  const b=button("",()=>showProject(p.id),"card");b.dataset.project=p.id;b.dataset.category=p.category;
  b.setAttribute("aria-label","打开 "+projectLabel(p)); b.classList.toggle("chosen",selectedProject===p.id); b.setAttribute("aria-pressed",String(selectedProject===p.id));
  const rows=liveItems.filter(t=>t.project===p.id);const done=rows.filter(t=>t.state==="done").length;
  const symbols={site:"▦",tool:"◇",infra:"≋",knowledge:"≡"};
  const grip=null;
  if(grip){grip.title="拖动调整项目状态；也可进入详情操作";grip.setAttribute("aria-hidden","true");wireDrag(grip,b,p);}
  const leading=append(node("div","card-top"),node("span","glyph",symbols[p.category]),node("span","num","/"+pad(p.number)),node("span","category-label",categories[p.category]),p.priority?chip(priorities[p.priority],"priority"):null,grip||node("span","go","→"));
  return append(b,leading,node("strong","card-name",p.name),node("span","card-desc",p.summary||"暂无简介"),
    p.tags.length?append(node("span","tags"),...p.tags.map(t=>chip(t,"tag"))):null,
    p.focus?node("span","card-line","当前重点："+p.focus):null,
    rows.length?node("span","card-line","任务 "+done+"/"+rows.length):null);
}
function wireDrag(grip,card,p){
 let origin,target,ghost,ignore=false;
 grip.addEventListener("pointerdown",ev=>{
   if(ev.button!==0||!ev.isPrimary||saving)return;
   if(draftReader?.()){tell("先保存或关闭正在编辑的项目。",true);return;}
   origin=[ev.clientX,ev.clientY];target=null;ignore=false;
   grip.setPointerCapture(ev.pointerId);
 });
 grip.addEventListener("pointermove",ev=>{
   if(!origin)return;
   if(!moving&&Math.hypot(ev.clientX-origin[0],ev.clientY-origin[1])<7)return;
   if(!moving){
     moving=p.id;ignore=true;
     card.classList.add("dragging");document.body.classList.add("drag-on");
     ghost=node("div","drag-ghost",p.name);document.body.append(ghost);
   }
   ghost.style.left=ev.clientX+12+"px";ghost.style.top=ev.clientY+8+"px";
   const lane=document.elementFromPoint(ev.clientX,ev.clientY)?.closest(".lane");
   const next=lane?.dataset.status!==p.status?lane:null;
   if(next!==target){target?.classList.remove("drop-target");target=next;target?.classList.add("drop-target");}
 });
 const finish=(ev)=>{
   const next=ev.type==="pointerup"?target?.dataset.status:null;
   origin=null;
   if(grip.hasPointerCapture(ev.pointerId))grip.releasePointerCapture(ev.pointerId);
   target=null;ghost?.remove();ghost=null;finishDrag();
   if(next)moveProject(p.id,next);
 };
 grip.addEventListener("pointerup",finish);grip.addEventListener("pointercancel",finish);
   grip.addEventListener("lostpointercapture",ev=>{if(origin)finish(ev);});
 grip.addEventListener("click",ev=>{if(ignore){ev.preventDefault();ev.stopPropagation();ignore=false;}});
}
function drawSpine(){
 const region=$("#spine-projects"), query=$("#spine-query").value.trim().toLowerCase();
 if(!region||!data)return;
 const hit=data.projects.filter(p=>!query||[p.name,p.number,p.summary,...p.tags].join(" ").toLowerCase().includes(query));
 $("#spine-count").textContent=query?hit.length+"/"+data.projects.length:String(data.projects.length);
 const out=document.createDocumentFragment();
 for(const [status,label] of Object.entries(statuses)){
  const list=hit.filter(p=>p.status===status).sort((a,b)=>a.number-b.number);
  if(!list.length)continue;
  const group=node("section","spine-group "+status);
  group.setAttribute("aria-label",label);
  group.append(append(node("div","spine-group-title"),node("i","dot"),node("span","",label),node("small","",String(list.length))));
  for(const p of list){
   const active=p.id===selectedProject;
   const b=button("",()=>{
    if(document.body.dataset.route==="work"&&workAPI)workAPI.navigate(p.id);
    else showProject(p.id);
   },"spine-project "+(active?"selected":""));
   b.dataset.spineProject=p.id;b.setAttribute("aria-label","左栏打开 "+p.name);
   if(active)b.setAttribute("aria-current","true");
   const actionable=liveItems.filter(i=>i.project===p.id&&i.state!=="done").length;
   append(b,node("small","project-no",pad(p.number)),node("span","",p.name),actionable?node("small","spine-task-count",String(actionable)):node("i","spine-empty"));
   group.append(b);
  }
  out.append(group);
 }
 const scroll=region.scrollTop;
 region.replaceChildren(out);
 region.scrollTop=scroll;
 if(!hit.length)region.append(node("p","spine-empty-text","没有匹配的项目"));
}
$("#spine-query").addEventListener("input",drawSpine);
$("#spine-query").addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();$("#spine-projects button")?.click();}});
function finishDrag(){
 moving=null;document.body.classList.remove("drag-on");
 document.querySelectorAll(".dragging,.drop-target").forEach(e=>e.classList.remove("dragging","drop-target"));
}
async function moveProject(id,to){
 if(editable)return tell("开发状态由 Total-memory 项目登记维护。",true);
 if(saving||!editable)return;
 const p=find(id);if(!p||p.status===to)return;
 if(draftReader?.()){tell("先处理未保存的项目编辑。",true);return;}
 const from=p.status, show=selectedProject===id;
 const updated=structuredClone(data), target=updated.projects.find(x=>x.id===id);
 target.status=to;target.updated=dateNow();
 const previousFilter=$("#phase").value;
 if(previousFilter&&previousFilter!==to)$("#phase").value="";
 if(!await persist(updated,"",null,show?id:null)){if($("#phase").value===""&&previousFilter){$("#phase").value=previousFilter;draw();}return;}
 const revision=etag;
 undoing={id,from,to,revision};
 tell(p.name+" → "+statuses[to],false,{label:"撤销",run:async()=>{
  if(!undoing||undoing.revision!==etag||find(id)?.status!==to){tell("看板已更新；请直接改回需要的状态。",true);return;}
  const previous=structuredClone(data);const row=previous.projects.find(x=>x.id===id);row.status=from;row.updated=p.updated;
  await persist(previous,"已撤销状态更改",null,selectedProject===id?id:null);
  undoing=null;
 }});
}
let pulseSignature="";
function paintPulse(model){
 const zone=$("#pulse-body");
 if(!model){zone.replaceChildren(node("p","muted","正在读取工作台账。"));return;}
 liveItems=model.items;drawSpine();
 const jobs=model.items.filter(i=>i.state!=="done"&&find(i.project));
 const sig=JSON.stringify(model.items.map(i=>[i.id,i.kind,i.state,i.title,i.detail,i.next,i.evidence,i.updated,find(i.project)?.name]));
 if(pulseSignature===sig)return;
 pulseSignature=sig;
 if(view==="list"||view==="board")draw();
 if(selectedProject&&!draftReader&&!panel.hidden)showProject(selectedProject);
 const grid=node("div","pulse-grid");
 for(const [id,label,blank] of [["doing","进行中","暂无进行中事项"],["blocked","受阻","暂无受阻事项"],["review","待验收","暂无待验收事项"],["requirement","已知需求","暂无新需求"],["backlog","待开发","暂无待开发事项"],["plan","后续计划","暂无后续计划"],["task","待开始任务","暂无待开始任务"]]){
   const byKind=["requirement","backlog","plan","task"].includes(id);const items=jobs.filter(w=>byKind?w.state==="todo"&&w.kind===id:w.state===id).sort((a,b)=>b.updated.localeCompare(a.updated)||a.title.localeCompare(b.title,"zh"));
   if(!items.length&&!["requirement","backlog","plan"].includes(id))continue;
   const group=node("section","pulse-group");group.dataset.state=id;group.setAttribute("aria-label",label);
   const header=append(node("div","pulse-group-head"),node("i","state-tick "+id),node("h3","",label),node("b","",pad(items.length)));
   const list=node("div","pulse-jobs");
   for(const w of items.slice(0,5)){
     const b=button("",()=>workAPI?.navigate(w.project,w.id),"pulse-job");
     append(b,append(node("span","pulse-job-copy"),node("small","",find(w.project).name),node("strong","",w.title)),node("span","go","↗"));
     list.append(b);
   }
   if(!items.length)list.append(node("p","pulse-empty",blank));
   group.append(header,list);
   if(items.length)group.append(button("进入"+label+" ↗",()=>workAPI?.navigate("","",false,byKind?"todo":id,byKind?id:""),"pulse-all"));
   grid.append(group);
 }
 zone.replaceChildren(grid);
}
function projectHistory(p,latest=null){
  const holder=node("span","project-history","—");
  journalReady.then(summary=>{
    const date=summary?.latest.get(p.name);
    if(!date){
      if(!latest)holder.hidden=true;
      return;
    }
    const count=summary.byProject[p.name];
    if(latest){
      const time=node("time","",date);time.dateTime=date;
      latest.replaceChildren(time);
    }
    const a=node("a","",count+" 笔"+(latest?"":"提交记录")+" ↗");
    a.setAttribute("aria-label",p.name+" "+count+" 笔提交记录");
    a.href=journalHref({project:p.name});holder.replaceChildren(a);
  });
  return holder;
}
function listView(projects){
  const wrap=node("div","tablewrap"), table=node("table","project-table");
  const header=node("tr");for(const h of ["编号","项目 / 简介","类型","状态","提交记录",...(editable?["任务"]:[]),"最近记录"])header.append(node("th","",h));
  table.append(append(node("thead"),header));const body=node("tbody");
  for(const p of projects){
    const name=append(node("td"),button(p.name,()=>showProject(p.id),"text-button"),node("small","",p.summary));
    const rows=liveItems.filter(t=>t.project===p.id);const done=rows.filter(t=>t.state==="done").length;
    const state=append(node("td"),stateChip(p));
    const latest=node("td","recent","—");
    body.append(append(node("tr"),node("td","num","/"+pad(p.number)),name,
      node("td","project-category",categories[p.category]),state,append(node("td","history-cell"),projectHistory(p,latest)),
      editable?node("td","task-count",rows.length?done+"/"+rows.length:"—"):null,latest));
  }
  return append(wrap,append(table,body));
}
function relations(projects){
  const ids=new Set(projects.map(p=>p.id)), out=node("section","relations");
  const r=data.relations.filter(r=>ids.has(r.from)||ids.has(r.to));
  const internal=r.filter(x=>ids.has(x.from)&&ids.has(x.to)).length;
  const breakdown=internal===r.length?"":" · 筛选内 "+internal+" 条 · 外部关联 "+(r.length-internal)+" 条";
  out.append(append(node("div","relation-bar"),node("span","",r.length+" 条关系"+breakdown+" · 提供方 → 使用方"),editable?button("＋ 添加关系",()=>editRelation(),"primary"):null));
  if(!r.length)out.append(empty("没有记录到关系","关系来自台账，不自动推断依赖。"));
  for(const x of r){
    const from=find(x.from),to=find(x.to);
    out.append(append(node("article","relation "+x.state),
      button(from.name,()=>showProject(from.id),"text-button"),node("span","relation-arrow","→"),
      button(to.name,()=>showProject(to.id),"text-button"),chip(relationText[x.state],x.state==="live"?"active":"planning"),
      node("p","",x.label),editable?button("编辑",()=>editRelation(x),"quiet"):null));
  } return out;
}
function open(title,tag=""){
  draftReader=null;editor.replaceChildren();
  const h=node("h2","",title);h.id="dialog-title";h.tabIndex=-1;
  const close=button("关闭",()=>requestClose(),"quiet");close.setAttribute("aria-label","关闭详情");
  const top=append(node("div","dialog-head"),append(node("div"),node("div","kicker",tag),h),close);
  const body=node("div","dialog-content");editor.append(top,body);
  panel.hidden=false; $("#desk").classList.add("inspecting");
  editor.scrollTop=0;h.focus({preventScroll:true});panelIn(panel,matchMedia("(max-width: 900px)").matches); if(matchMedia("(max-width: 900px)").matches)panel.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  return body;
}
function closePanel(){
 const previous=selectedProject;selectedProject=null;panel.hidden=true;$("#desk").classList.remove("inspecting");editor.replaceChildren();
 if(document.body.dataset.route==="projects")routeLabel("项目总览");
 const url=new URL(location.href);if(url.searchParams.get("view")!=="work"&&url.searchParams.has("project")){url.searchParams.delete("project");history.replaceState(null,"",url);}
 return previous;
}
function requestClose(){
  if(saving)return;
  if(draftReader && draftReader() && !confirm("放弃未保存的修改？"))return;
  draftReader=null;const previous=closePanel();draw();
  if(previous)document.querySelector("[data-project='"+CSS.escape(previous)+"'],[data-atlas-project='"+CSS.escape(previous)+"']")?.focus({preventScroll:true});
}
window.addEventListener("beforeunload",e=>{if(draftReader?.()){e.preventDefault();e.returnValue="";}});
function showProject(id,restored=false){
  if(draftReader?.()&&!confirm("放弃当前未保存的项目修改？"))return;
  const p=find(id); if(!p)return; selectedProject=id;draw();
  const u=new URL(location.href);
  if(u.searchParams.get("view")!=="work"){u.searchParams.set("project",p.id);u.searchParams.delete("jump");history.replaceState(null,"",u);routeLabel(p.name);}
  const out=open(p.name,"项目 "+pad(p.number)+" / "+categories[p.category]);
  out.append(append(node("div","detail-meta"),stateChip(p),chip(priorities[p.priority]),p.updated?node("span","","资料更新 "+p.updated):null,projectHistory(p)));
  out.append(node("p","lead",p.summary||"暂无简介"));
  if(p.tags.length)out.append(append(node("div","tags"),...p.tags.map(t=>chip(t,"tag"))));
  out.append(append(node("section","detail-section"),node("h3","","当前重点"),node("p","",p.focus||"尚未填写"),
    node("h3","","下一步"),node("p","",p.next||"尚未填写")));
  const tasks=append(node("section","detail-section"),node("h3","","任务"));
  const shared=liveItems.filter(t=>t.project===p.id);if(!shared.length)tasks.append(node("p","muted","尚未录入任务。"));
  for(const t of shared)tasks.append(append(node("div","task-read"),chip(t.state==="review"?"待验收":taskStates[t.state],t.state==="done"?"active":t.state==="blocked"?"paused":""),node("span","",t.title),t.due?node("time","",t.due):null));
  if(editable)out.append(tasks);
  const rel=data.relations.filter(r=>r.from===p.id||r.to===p.id);
  const more=append(node("section","detail-section"),node("h3","","上下游与链接"));
  if(!rel.length&&!p.links.length)more.append(node("p","muted","尚未录入关系或链接。"));
  for(const r of rel)more.append(append(node("div","task-read"),chip(relationText[r.state],r.state==="planned"?"planning":"active"),button((r.from===p.id?"下游：":"上游：")+find(r.from===p.id?r.to:r.from).name,()=>showProject(r.from===p.id?r.to:r.from),"text-button"),node("span","muted",r.label)));
  for(const l of p.links){if(!safeLink(l.url))continue;const a=node("a","link",l.label+" ↗");a.href=l.url;a.target="_blank";a.rel="noopener noreferrer";more.append(a);}
  out.append(more);
  if(editable){
    if(workAPI)out.append(append(node("div","work-cross"),node("span","","内部任务和计划只在工作台账里维护。"),
      button("查看本项目工作项",()=>workAPI.navigate(p.id),"quiet"),button("＋ 记一项",()=>workAPI.navigate(p.id,"",true),"quiet")));
    out.prepend(node("p","muted","项目身份和开发状态由 Total-memory 登记维护。"));
    out.append(append(node("div","dialog-actions"),button("编辑项目",()=>editProject(p),"primary")));
  }
}
function field(label,value="",cfg={}){
  const wrap=node("label","field "+(cfg.wide?"wide":""));let input;
  if(cfg.options){input=node("select");fillSelect(input,cfg.options);}
  else if(cfg.multiline){input=node("textarea");input.rows=3;}
  else{input=node("input");input.type=cfg.type||"text";}
  if(cfg.required)input.required=true;if(cfg.max)input.maxLength=cfg.max;
  if(cfg.type==="number"){input.min="1";input.step="1";}
  input.value=value;wrap.append(node("span","",label),input);
  return {wrap,input};
}
function formError(out){const e=node("p","form-error");e.setAttribute("role","alert");e.hidden=true;out.append(e);return msg=>{e.hidden=false;e.textContent=msg;};}
function editProject(existing){
  const original=existing||{id:uid(),number:Math.max(0,...data.projects.map(p=>p.number))+1,name:"",category:"site",status:"active",summary:"",tags:[],priority:"",focus:"",next:"",updated:"",links:[],tasks:[]};
  const out=open(existing?"编辑 "+existing.name:"添加项目","本地编辑");
  out.append(node("p","publish-note","保存内容进入仓库；未来发布 Pages 时将公开。请勿填入私密信息。"));
  const form=node("form","form"), grid=node("div","fields"), v={};
  function put(key,label,cfg){const f=field(label,key==="tags"?original.tags.join("，"):original[key],cfg);v[key]=f.input;grid.append(f.wrap);}
  put("name","项目名称",{required:true,max:100});put("number","编号",{type:"number",required:true});
  put("status","开发状态",{options:statuses});v.status.disabled=v.name.disabled=true;put("category","类型",{options:categories});put("priority","优先级",{options:priorities});
  put("tags","标签（逗号分隔）",{max:460});put("summary","简短介绍",{multiline:true,wide:true,max:500});
  put("focus","当前重点",{multiline:true,wide:true,max:500});put("next","下一步",{multiline:true,wide:true,max:500});
  form.append(grid);
  const taskGrid=node("div","repeater"),linkGrid=node("div","repeater");
  const row=(dst,obj,kind)=>{
    const r=node("div","edit-row"),conf=kind==="task"
      ?[["title","任务名称",{max:180,required:true}],["state","任务状态",{options:taskStates}],["due","日期",{type:"date"}]]
      :[["label","链接名称",{max:80,required:true}],["url","链接地址",{type:"url",max:600,required:true}]];
    r.values=()=>Object.fromEntries(conf.map(([k])=>[k,r[k].value.trim()]));
    for(const [k,label,cfg] of conf){const f=field(label,obj[k],cfg);r[k]=f.input;r.append(f.wrap);}
    if(kind==="task")r.dataset.id=obj.id;
    r.append(button("移除",()=>r.remove(),"quiet danger"));dst.append(r);
  };
  for(const t of original.tasks)row(taskGrid,t,"task");
  for(const l of original.links)row(linkGrid,l,"link");
  form.append(
    append(node("div","edit-section"),append(node("div","relation-bar"),node("h3","","公开链接"),button("＋ 添加链接",()=>row(linkGrid,{label:"",url:""},"link"),"quiet")),linkGrid));
  function read(){
    const p={...original};
    for(const [k,e] of Object.entries(v))p[k]=k==="number"?Number(e.value):k==="tags"?[...new Set(e.value.split(/[，,]/).map(s=>s.trim()).filter(Boolean))]:e.value.trim();
    p.tasks=[...taskGrid.children].map(r=>({id:r.dataset.id,...r.values()}));
    p.links=[...linkGrid.children].map(r=>r.values());return p;
  }
  const candidate=()=>{const next=structuredClone(data), p={...read(),updated:dateNow()};if(existing)next.projects[next.projects.findIndex(x=>x.id===p.id)]=p;else next.projects.push(p);return next;};
  const base=JSON.stringify(read());draftReader=()=>JSON.stringify(read())!==base;
  const error=formError(form);
  const save=node("button","primary","保存到仓库");save.type="submit";
  form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;await persist(candidate(),"项目已保存",error,read().id);save.disabled=false;});
  const footer=append(node("div","dialog-actions"),
    button("导出草稿",()=>download(candidate(),"ws-projects-draft.json"),"quiet"),save);
  out.append(append(form,footer));
}
function editRelation(existing){
  if(draftReader?.()&&!confirm("放弃当前未保存的项目修改？"))return;
  const out=open(existing?"编辑关系":"新增关系","本地编辑");
  if(data.projects.length<2){out.append(empty("至少需要两个项目","先到看板添加项目。"));return;}
  const choices=Object.fromEntries([...data.projects].sort((a,b)=>a.number-b.number).map(p=>[p.id,projectLabel(p)]));
  const ids=Object.keys(choices), x=existing||{id:uid(),from:ids[0],to:ids[1],state:"planned",label:""};
  const form=node("form","form"), grid=node("div","fields");
  const from=field("提供方",x.from,{options:choices}),to=field("使用方",x.to,{options:choices}),state=field("状态",x.state,{options:relationText}),label=field("关系说明",x.label,{required:true,max:140,wide:true});
  form.append(append(grid,from.wrap,to.wrap,state.wrap,label.wrap));
  const current=()=>({...x,from:from.input.value,to:to.input.value,state:state.input.value,label:label.input.value.trim()});
  draftReader=()=>JSON.stringify(current())!==JSON.stringify(x);
  const error=formError(form), save=node("button","primary","保存关系");save.type="submit";
  const candidate=()=>{const next=structuredClone(data);if(existing)next.relations=next.relations.map(r=>r.id===x.id?current():r);else next.relations.push(current());return next;};
  form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;await persist(candidate(),"关系已保存",error);save.disabled=false;});
  form.append(append(node("div","dialog-actions"),existing?button("删除关系",()=>{if(!confirm("删除该关系？"))return;const next=structuredClone(data);next.relations=next.relations.filter(r=>r.id!==x.id);persist(next,"关系已删除",error);},"danger"):null,button("导出草稿",()=>download(candidate(),"ws-projects-draft.json"),"quiet"),save));
  out.append(form);
}
for(const f of filters)f.addEventListener(f.type==="search"?"input":"change",draw);
$("#reset").addEventListener("click",()=>{for(const f of filters)f.value=f.id==="sort"?"number":"";draw();$("#search").focus();});
$("#views").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(b){view=b.dataset.view;draw();}});
$("#export").addEventListener("click",()=>data&&download(data));
$("#add-project").addEventListener("click",()=>{if(draftReader?.()&&!confirm("放弃当前未保存的项目修改？"))return;$("#nav-projects").click();editProject();});
document.addEventListener("keydown",e=>{if(e.key==="/"&&panel.hidden&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)){e.preventDefault();$("#search").focus();}});
const jump=$("#jump-dialog"), jumpInput=$("#jump-input"), jumpResults=$("#jump-results");
let jumpIndex=0, previousFocus=null, jumpChoices=[];
function renderJump(){
 const query=jumpInput.value.trim().toLowerCase().replace(/^#/,"");
 const base=data?.projects.map(p=>({title:p.name,extra:projectLabel(p).split(" · ")[0]+" · "+statuses[p.status],keywords:[p.name,p.id,p.number,pad(p.number),p.summary,...p.tags].join(" ").toLowerCase(),run:()=>{ $("#nav-projects").click();showProject(p.id); }}))||[];
 const places=[{title:"开发进程",extra:"历史时间线",keywords:"开发进程 timeline history 历史",run:()=>location.assign("./progress.html")},...(editable?[{title:"工作台账",extra:"Total-memory",keywords:"工作台账 工作 任务 plan",run:()=>workAPI?.navigate()}]:[])];
 jumpChoices=[...places,...base].filter(x=>!query||query.split(/\s+/).every(k=>x.keywords.includes(k)));
 if(jumpIndex>=jumpChoices.length)jumpIndex=0;
 jumpResults.replaceChildren();
 if(!jumpChoices.length){jumpResults.append(node("p","empty","没有匹配结果"));return;}
 for(const [i,x] of jumpChoices.entries()){
  const b=button("",()=>doJump(i),"jump-row"+(i===jumpIndex?" current":""));b.tabIndex=-1;
  append(b,node("b","",x.title),node("span","",x.extra),node("span","go","↵"));jumpResults.append(b);
 }
 jumpResults.children[jumpIndex]?.scrollIntoView({block:"nearest"});
}
function doJump(i){const x=jumpChoices[i];if(!x)return;jump.close();x.run();}
function showJump(){ if(!data||jump.open)return;previousFocus=document.activeElement;jumpIndex=0;jumpInput.value="";jump.showModal();panelIn(jump,true);renderJump();jumpInput.focus();}
$("#jump").onclick=showJump;$("#jump-close").onclick=()=>jump.close();
jumpInput.oninput=()=>{jumpIndex=0;renderJump();};
jump.addEventListener("keydown",e=>{
 if(e.isComposing)return;
 if(["ArrowDown","ArrowUp"].includes(e.key)&&jumpChoices.length){e.preventDefault();jumpIndex=(jumpIndex+(e.key==="ArrowDown"?1:-1)+jumpChoices.length)%jumpChoices.length;renderJump();}
 if(e.key==="Enter"){e.preventDefault();doJump(jumpIndex);}
});
jump.addEventListener("close",()=>previousFocus?.focus());
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();showJump();}
 if(e.key==="Escape"&&!jump.open&&!panel.hidden&&document.body.dataset.route==="projects")requestClose();
});
const journalReady=setupShell();
load();

// The decorative field follows the pointer only while the hero is in use.
const orbitHero=document.querySelector(".hero");
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const fine=matchMedia("(pointer: fine)");
if(orbitHero){
 const field=orbitHero.querySelector(".universe");
 mountGalaxy(field.querySelector("[data-galaxy]"));
 let frame=0,x=0,y=0;
 orbitHero.addEventListener("pointermove",e=>{
   if(motion.matches||!fine.matches)return;
   const b=orbitHero.getBoundingClientRect();
   x=((e.clientX-b.left)/b.width-.5)*18;
   y=((e.clientY-b.top)/b.height-.5)*10;
   if(frame)return;
   frame=requestAnimationFrame(()=>{frame=0;field.style.setProperty("--px",x+"px");field.style.setProperty("--py",y+"px");});
 });
 orbitHero.addEventListener("pointerleave",()=>{
   cancelAnimationFrame(frame);frame=0;field.style.removeProperty("--px");field.style.removeProperty("--py");
 });
 const observer=new IntersectionObserver(rows=>{
   for(const row of rows)field.classList.toggle("orbit-awake",row.isIntersecting);
 });
 observer.observe(orbitHero);
}

// Use a separate, read-only projection. Never clone editor content or work items.
function presentMap(){
 const dialog=node("dialog","map-show");
 dialog.setAttribute("aria-label","项目图谱演示");
 const header=node("div","show-sky"), sky=node("div","journal-orbit");
 sky.setAttribute("aria-hidden","true");mountGalaxy(sky);
 const close=button("退出演示  ×",()=>dialog.close(),"quiet");
 header.append(sky,node("h2","","WS 系列项目"),close);
 const holder=node("div","show-map");
 function project(id=""){
  const atlas=makeAtlas({projects:data.projects,all:data.projects,edges:data.relations,selected:id,
   open:project,clear:()=>project()});
  holder.replaceChildren(atlas);
  if(id)Array.from(atlas.querySelectorAll(".atlas-node")).find(b=>b.dataset.atlasProject===id)?.focus({preventScroll:true});
  else close.focus({preventScroll:true});
 }
 dialog.append(header,holder);document.body.append(dialog);
 dialog.addEventListener("close",()=>{holder.replaceChildren();dialog.remove();},{once:true});
 dialog.showModal();project();
}
