import {switchSurface,panelIn,positions,settle,routeLabel} from "./shell.mjs";
const kinds={task:"当前任务",backlog:"待开发",plan:"后续计划",requirement:"已知需求"};
const states={todo:"待开始",doing:"进行中",blocked:"受阻",review:"待验收",done:"已完成"};
const el=(tag,c="",v="")=>{const e=document.createElement(tag);e.className=c;if(v)e.textContent=v;return e;};
function add(p,...els){p.append(...els);return p;}
const btn=(v,fn,c="")=>{const b=el("button",c,v);b.type="button";b.onclick=fn;return b;};
const day=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
export function startWork({getProjects,notify,onChange,editable=true}){
 const page=document.querySelector("#work-page"), projectsPage=document.querySelector("#projects-page");
 const tab=document.querySelector("#nav-work"), ptab=document.querySelector("#nav-projects"), dot=document.querySelector("#work-dot");
 const choose=(label,options,all)=>{const s=el("select");s.setAttribute("aria-label",label);if(all){const o=el("option","",all);o.value="";s.append(o);}for(const [k,v] of Object.entries(options)){const o=el("option","",v);o.value=k;s.append(o);}return s;};
 const content=el("div","work-list"), edit=el("aside","work-edit"), state=el("span","sync-state","正在连接 Total-memory");
 edit.hidden=true;
 let model, etag, waiting=false, failed=false, draft=false, changing=false, dismissEditor=null, focusedId="";
 const projectOptions=()=>Object.fromEntries(getProjects().map(p=>[p.id,p.name]));
 const kind={value:""},st={value:""},pj=choose("所属项目",projectOptions(),"全部项目");
 const search=el("input");search.type="search";search.placeholder="搜索标题、内容或证据";search.setAttribute("aria-label","搜索工作台账");
 const panel=add(el("div","work-layout"),content,edit);
 const counts=el("div","work-counts");
 const lanes=el("div","kind-tabs");
 const addNew=btn("＋ 新建工作项",()=>editItem(undefined,pj.value), "primary"); addNew.disabled=true;addNew.hidden=!editable;
 page.append(add(el("div","work-banner"),add(el("div"),el("div","kicker",editable?"本机协作":"公开快照 · 只读"),el("h1","","工作台账"),el("p","","分类数字为未完成数，可按项目和状态筛选。")),add(el("div","work-actions"),state,btn("刷新",()=>sync(true),"quiet"),addNew)),lanes,counts,add(el("div","filters work-filters"),add(el("label","search"),el("span","","⌕"),search),pj),panel);
 tab.hidden=false;
 function switchView(show,animated=true){
  const swap=()=>{
   projectsPage.hidden=show;page.hidden=!show;document.body.dataset.route=show?"work":"projects";
   const yes=show?tab:ptab,no=show?ptab:tab;yes.setAttribute("aria-current","page");no.removeAttribute("aria-current");
   const u=new URL(location.href);if(show){u.searchParams.set("view","work");if(pj.value)u.searchParams.set("project",pj.value);else u.searchParams.delete("project");u.searchParams.delete("jump");}else{u.searchParams.delete("view");u.searchParams.delete("project");}
   history.replaceState(null,"",u);routeLabel(show?"工作台账":"项目总览");window.scrollTo({top:0,behavior:"instant"});
  };
  if(page.hidden===show&&animated)switchSurface(swap);else swap();
  if(show)sync();
 }
 tab.onclick=()=>switchView(true);
 ptab.onclick=()=>switchView(false);
 function navigate(project="",itemId="",create=false,filterState="",filterKind=""){
  if((itemId||create)&&draft&&!confirm("放弃当前未保存的工作项？"))return;
  if(itemId||create)draft=false;
  pj.value=project;search.value="";st.value=filterState;kind.value=filterKind;switchView(true);draw();
  if(editable&&itemId&&model?.items.some(i=>i.id===itemId)) editItem(model.items.find(i=>i.id===itemId));
  else if(editable&&create)editItem(undefined,project);
  else if(!editable&&itemId){
   focusedId=itemId;draw();
   content.querySelector("[data-work-id='"+CSS.escape(itemId)+"']")?.scrollIntoView({block:"nearest"});
  }
 }
 for(const x of [search,pj])x.addEventListener(x===search?"input":"change",()=>{
   if(x===pj&&!page.hidden){const u=new URL(location.href);if(pj.value)u.searchParams.set("project",pj.value);else u.searchParams.delete("project");history.replaceState(null,"",u);}
   draw();
 });
 async function sync(force=false){
  if(waiting||changing)return;waiting=true; const startingTag=etag;
  try{
   const r=await fetch(editable?"/api/work":"./data/work.json",{cache:"no-store",headers:editable&&!force&&etag?{"If-None-Match":etag}:{}});
   if(r.status===304||startingTag!==etag||changing)return;
   if(!r.ok)throw new Error("台账未连接");
   const result=await r.json();
   if(result.version!==1||!Array.isArray(result.items)) throw new Error("台账格式错误");
   if(startingTag!==etag||changing)return;
   const prior=etag;model=result;etag=r.headers.get("etag");failed=false;
   if(draft&&prior&&etag!==prior)state.textContent="检测到外部改动 · 草稿尚未覆盖";
   else state.textContent=editable?"已连接 · 与本机台账同步":"公开快照"+(result.published?" · "+result.published:"");
   state.classList.add("connected");addNew.disabled=false;draw();onChange?.(model);
  }catch(e){failed=true;state.textContent="连接失败 · "+e.message;state.classList.remove("connected");if(!model)draw();}
  finally{waiting=false;}
 }
 function draw(){
  if(!model){content.replaceChildren(el("p","empty",failed?(editable?"还没读到本机 Total-memory。确认文件存在后点刷新。":"暂时无法加载公开工作项，稍后可刷新重试。"):"正在读取台账…"));return;}
  const is=(i)=>getProjects().some(p=>p.id===i.project), total=model.items.filter(is);
  dot.textContent=String(total.filter(i=>i.state!=="done").length);
  const name=projectOptions(), query=search.value.trim().toLowerCase();
  lanes.replaceChildren(...[["","全部"],["requirement","已知需求"],["backlog","待开发"],["plan","后续计划"],["task","执行任务"]].map(([id,label])=>{
   const rows=total.filter(i=>(!id||id===i.kind)&&(!pj.value||pj.value===i.project)&&i.state!=="done");
   const button=btn("",()=>{kind.value=id;st.value="";draw();lanes.querySelector('[aria-pressed="true"]').focus({preventScroll:true});},"kind-tab");
   button.dataset.kind=id;button.setAttribute("aria-pressed",String(kind.value===id));
   button.title="未完成 "+rows.length+" 项";
   return add(button,el("span","",label),el("b","",String(rows.length)));
  }));
  counts.replaceChildren(...Object.entries(states).map(([k,v])=>{
    const b=btn(v+"  "+total.filter(i=>i.state===k&&(!kind.value||kind.value===i.kind)&&(!pj.value||pj.value===i.project)).length,()=>{st.value=st.value===k?"":k;draw();},"work-count "+k);
    b.setAttribute("aria-pressed",String(st.value===k));return b;
  }));
  const rows=total.filter(i=>(!kind.value||i.kind===kind.value)&&(!st.value||i.state===st.value)&&(!pj.value||i.project===pj.value)&&(!query||[name[i.project],i.title,i.detail,i.source,i.next,i.evidence].join(" ").toLowerCase().includes(query))).sort((a,b)=>["blocked","doing","review","todo","done"].indexOf(a.state)-["blocked","doing","review","todo","done"].indexOf(b.state)||b.updated.localeCompare(a.updated));
  content.replaceChildren(el("div","result",rows.length+" / "+total.length+" 条工作项"));
  if(!rows.length)content.append(el("p","empty","没有符合条件的工作项"));
  for(const i of rows){
   const badge=el("span","chip "+(i.state==="blocked"?"paused":i.state==="done"?"active":i.state==="doing"?"planning":""),states[i.state]);
   const r=editable?btn("",()=>editItem(i),"work-row "+i.state):el("article","work-row "+i.state);
   add(r,add(el("div","work-row-text"),el("small","",name[i.project]+" / "+kinds[i.kind]),el("strong","",i.title),el("span","muted",i.detail),el("span","next-step",i.next&&"下一步  "+i.next),el("span","muted",i.evidence&&"依据  "+i.evidence)),add(el("span","work-side"),badge,el("small","",i.updated)));
   const steps={todo:["开始","doing"],doing:["送验","review"],review:["验收","done"],blocked:["恢复","doing"],done:["重开","todo"]};
   const [verb,next]=steps[i.state];
   const quick=btn(verb,()=>advance(i,next),"work-quick");
   quick.setAttribute("aria-label",verb+"："+i.title);
   const row=add(el("div","queue-row"+(editable?"":" readonly-row")),r);if(editable)row.append(quick);
   row.classList.toggle("work-target",i.id===focusedId);row.dataset.workId=i.id;content.append(row);
  }
 }
 async function advance(i,next){
  if(changing||!model)return;
  if(draft){notify("先保存或关闭当前编辑的工作项。",true);return;}
  changing=true;
  async function write(value,token){
   const r=await fetch("/api/work",{method:"PUT",headers:{"Content-Type":"application/json","If-Match":token,"X-WS-Editor":"1"},body:JSON.stringify(value)});
   const result=await r.json();
   if(!r.ok)throw new Error(result.error);
   const was=positions(content,"[data-work-id]","workId");model=result;etag=r.headers.get("etag");draw();settle(content,"[data-work-id]","workId",was,i.id);onChange?.(model);
  }
  try{
   const candidate={version:1,items:model.items.map(x=>x.id===i.id?{...x,state:next,updated:day()}:x)};
   await write(candidate,etag);const rev=etag;
   notify("工作项 → "+states[next],false,{label:"撤销",run:async()=>{
    if(etag!==rev||draft||changing){notify("台账已变化，请在工作项中改回状态。",true);return;}
    changing=true;try{await write({version:1,items:model.items.map(x=>x.id===i.id?{...x,state:i.state,updated:i.updated}:x)},rev);notify("已撤销工作项状态");}catch(e){notify(e.message,true);}finally{changing=false;sync();}
   }});
  }catch(e){notify(e.message,true);}finally{changing=false;sync();}
 }
 function editItem(previous,defaultProject=""){
  if(!model||changing)return;
  if(draft&&!confirm("放弃尚未保存的工作项修改？"))return;
  const projectNames=projectOptions();const prior=model;const version=etag;
  const i=previous||{id:crypto.randomUUID(),project:Object.hasOwn(projectNames,defaultProject)?defaultProject:Object.keys(projectNames)[0],kind:kind.value||"requirement",state:"todo",title:"",detail:"",source:"",updated:day()};
  edit.hidden=false;panel.classList.add("with-edit");draft=false;
  const form=el("form","form"), fields=el("div","fields");
  const field=(name,key,type,choices)=>{
   const f=el("label","field "+(key==="project"||key==="kind"||key==="state"?"":"wide"));
   const input=choices?choose(name,choices):el(type);
   if(!choices)input.maxLength=key==="title"?180:key==="detail"?2000:["next","evidence"].includes(key)?500:230;
   input.value=i[key]??"";if(previous&&key==="project")input.disabled=true;if(key==="title")input.required=true;
   fields.append(add(f,el("span","",name),input));
   return input;
  };
  const v={project:field("所属项目","project",null,projectNames),kind:field("类型","kind",null,kinds),state:field("状态","state",null,states),title:field("标题","title","input"),detail:field("目标与进展","detail","textarea"),next:field("下一步","next","textarea"),evidence:field("实现版本与验收证据","evidence","textarea"),source:field("证据或长计划入口","source","input")};
  const close=()=>{if(changing)return;if(draft&&!confirm("放弃尚未保存的工作项修改？"))return;draft=false;edit.hidden=true;panel.classList.remove("with-edit");};
  dismissEditor=close;
  const failure=el("p","form-error");failure.setAttribute("role","alert");
  const save=el("button","primary","保存到 Total-memory");save.type="submit";
  let inFlight=false;
  const put=async(candidate,verb)=>{
   if(inFlight||changing)return;inFlight=true;changing=true;save.disabled=true;failure.textContent="";
   try{
    const r=await fetch("/api/work",{method:"PUT",headers:{"Content-Type":"application/json","If-Match":version,"X-WS-Editor":"1"},body:JSON.stringify(candidate)});
    const result=await r.json();if(!r.ok)throw new Error(result.error);
    model=result;etag=r.headers.get("etag");draft=false;edit.hidden=true;panel.classList.remove("with-edit");draw();onChange?.(model);notify(verb);
   }catch(e){failure.textContent=e.message;}
   finally{inFlight=false;changing=false;save.disabled=false;sync();}
  };
  form.oninput=()=>{draft=true;};
  form.onsubmit=e=>{
   e.preventDefault();const updated={...i,...Object.fromEntries(Object.entries(v).map(([key,val])=>[key,val.value.trim()])),updated:day()};
   const items=previous?prior.items.map(item=>item.id===i.id?updated:item):[updated,...prior.items];
   put({version:1,items},"已更新 Total-memory");
  };
  const remove=previous?btn("删除工作项",()=>{if(confirm("从 Total-memory 删除这条工作项？"))put({version:1,items:prior.items.filter(x=>x.id!==i.id)},"已删除工作项");},"danger"):el("span");
  edit.replaceChildren(add(el("div","edit-heading"),el("h2","",previous?"编辑工作项":"新建工作项"),btn("关闭",close,"quiet")),add(form,fields,failure,add(el("div","dialog-actions"),remove,save)));
  v.title.focus({preventScroll:true});panelIn(edit,matchMedia("(max-width: 900px)").matches);if(matchMedia("(max-width: 900px)").matches)edit.scrollIntoView({block:"nearest",behavior:"smooth"});
 }
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!page.hidden&&!edit.hidden&&!document.querySelector("#jump-dialog")?.open){e.preventDefault();dismissEditor?.();}});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync();});
 window.addEventListener("beforeunload",e=>{if(draft){e.preventDefault();e.returnValue="";}});
 if(editable)setInterval(()=>{if(!document.hidden)sync();},5000);
 const u=new URL(location.href);
 if(u.searchParams.get("view")==="work"){pj.value=u.searchParams.get("project")||"";switchView(true,false);}
 sync();
 return {navigate};
}
