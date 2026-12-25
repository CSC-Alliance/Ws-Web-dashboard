const NS="http://www.w3.org/2000/svg";
const sectors=[
 ["foundation","数据底座","采集 · 整理 · 发布",p=>p.category==="infra"],
 ["consumer","消费站","查询 · 地图 · 世界状态",p=>p.category==="site"&&p.id!=="ws-web"],
 ["tools","工具与知识","录入 · 复盘 · 资料",p=>p.category==="tool"||p.category==="knowledge"],
 ["main","主站","榜单 · 成绩 · 入口",p=>p.id==="ws-web"]
];
const status={active:"开发中",paused:"暂停主动开发",planning:"规划中"};
const h=(tag,c,text)=>{const e=document.createElement(tag);e.className=c;if(text!=null)e.textContent=text;return e;};
const svg=(tag,attrs)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
function btn(label,c,fn){const b=h("button",c,label);b.type="button";b.onclick=fn;return b;}
export function traceLinks(edges,id){
 const active=edges.filter(x=>x.state==="live"), nodes=new Set([id]), links=new Set();
 for(const [key,other] of [["from","to"],["to","from"]]){
  const visited=new Set([id]), stack=[id];
  while(stack.length){
   const x=stack.pop();
   for(const edge of active)if(edge[key]===x){
    links.add(edge.id);nodes.add(edge[other]);
    if(!visited.has(edge[other])){visited.add(edge[other]);stack.push(edge[other]);}
   }
  }
 }
 return {nodes,links};
}
const symbols={
 core:"M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3",
 assets:"M3 7l9-5 9 5-9 5z M3 12l9 5 9-5M3 17l9 5 9-5",
 item:"M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10",
 relic:"M2 9l5-6h10l5 6-10 12z M2 9h20M12 21L8 9l4-6 4 6z",
 map:"M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15M15 6v15",
 price:"M3 3v17h18M6 14l5-5 4 3 6-8M16 4h5v5",
 world:"M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
 wiki:"M12 6Q8 2 2 4v15q6-2 10 2 4-4 10-2V4q-6-2-10 2v15",
 upload:"M12 16V3M6 9l6-6 6 6M3 14v7h18v-7",
 eelog:"M2 12h5l3-9 4 18 3-9h5",
 profile:"M7 8a5 5 0 1 0 10 0 5 5 0 1 0-10 0M3 21q1-7 9-7t9 7",
 dmg:"M2 4l12 9 6-6 2 2-7 7 4 4-2 2-4-4-3 3-2-2 3-3z",
 verifyeelog:"M12 2l9 4v6q-1 7-9 10-8-3-9-10V6z M7 12l4 4 6-7",
 wetrade:"M3 8h17l-4-4M21 16H4l4 4",
 "3d-tilesets":"M2 10l10-7 10 7-10 7z M2 15l10 7 10-7 M12 3v14",
 "ws-web":"M3 20h18M6 16V9h4v7M10 16V4h4v12M14 16v-5h4v5",
 data:"M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6 M4 12a8 3 0 0 0 16 0"
};
function glyph(id){
 const icon=svg("svg",{class:"node-glyph",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-linejoin":"round","stroke-linecap":"round","stroke-width":1.7,"aria-hidden":true});
 icon.append(svg("path",{d:symbols[id.replace(/^ws-web-/,"")]||symbols.data}));return icon;
}
export function makeAtlas({projects,all,edges,selected,open,clear,edit,present}){
 const panel=h("section","atlas");panel.setAttribute("aria-label","WS 项目星区图谱");
 const board=h("div","atlas-board"), wires=svg("svg",{class:"atlas-wires","aria-hidden":"true"}),defs=svg("defs",{});
 for(const k of ["normal","hot","planned"]){
  const m=svg("marker",{id:"atlas-"+k,viewBox:"0 0 10 10",refX:"8",refY:"5",markerWidth:"6",markerHeight:"6",orient:"auto"});
  m.append(svg("path",{d:"M 0 1 L 9 5 L 0 9",class:"marker-"+k}));defs.append(m);
 }
 wires.append(defs);board.append(wires);
 const ids=new Set(projects.map(p=>p.id));
 const visible=edges.filter(x=>ids.has(x.from)&&ids.has(x.to));
 const connected=selected?traceLinks(visible,selected):null;
 const plans=selected?visible.filter(x=>x.state==="planned"&&(x.from===selected||x.to===selected)):[];
 const projected=new Set(plans.flatMap(x=>[x.from,x.to]));
 const elements=new Map(), focus=all.find(p=>p.id===selected);
 const short={"ws-web":"WFSpeed 主站","ws-web-item":"物品与掉落","ws-web-assets":"资产与数据公库","ws-web-core":"生产与编排","ws-web-wiki":"双语知识库","ws-web-upload":"榜单维护","ws-web-relic":"遗物查询","ws-web-price":"价格走势","ws-web-world":"世界状态","ws-web-map":"开放地图","ws-web-eelog":"日志复盘","ws-web-3d-tilesets":"三维地图","ws-web-price-data":"行情生产","ws-web-relic-data":"遗物数据","ws-web-dmg":"伤害计算","wetrade":"桌面交易","ws-web-verifyeelog":"日志核验","ws-web-profile":"玩家档案"};
 const strip=h("div","atlas-legend"), key=h("div","atlas-key"), actions=h("div","atlas-actions");
 for(const [cls,label] of [["live","已有关系"],["planned","规划关系"]])key.append(h("span","legend-"+cls,label));
 const live=visible.filter(x=>x.state==="live").length;
 actions.append(h("span","atlas-wire-count",(focus?connected.links.size:live)+" 条实线 · "+(focus?plans.length:visible.length-live)+" 条规划"));
 if(focus)actions.append(btn("清除聚焦","atlas-reset",clear));
 if(present)actions.append(btn("⛶ 图谱演示","present-map",present));
 if(edit)actions.append(btn("＋ 关系","atlas-reset",edit));
 strip.append(key,actions);panel.append(strip,board);
 for(const [i,[id,name,caption,check]] of sectors.entries()){
  const slice=projects.filter(check), region=h("section","atlas-zone sector-"+id);
  const top=h("header","sector-title"), intro=h("div","sector-copy"), cards=h("div","sector-nodes");
  intro.append(h("h3","",name),h("p","",caption));
  top.append(h("span","sector-number","0"+(i+1)),intro,h("span","sector-count",String(slice.length).padStart(2,"0")));
  region.append(top,cards);
  if(!slice.length)cards.append(h("p","sector-empty","筛选后无项目"));
  for(const p of slice){
   const b=btn(null,"atlas-node",()=>open(p.id));b.dataset.atlasProject=p.id;b.dataset.state=p.status;
   b.setAttribute("aria-label","打开 "+p.name+" · "+status[p.status]);b.setAttribute("aria-pressed",String(selected===p.id));
   if(selected===p.id)b.classList.add("picked");
   else if(connected?.nodes.has(p.id))b.classList.add("neighbor");
   else if(connected&&projected.has(p.id))b.classList.add("projected");
   else if(connected)b.classList.add("receded");
   const title=h("span","atlas-name"), flags=h("span","atlas-node-flags");
   title.append(h("strong","",p.name),h("small","",short[p.id]||p.summary||"暂无简介"));
   flags.append(h("span","atlas-status",status[p.status]));
   b.append(glyph(p.id),title,flags);cards.append(b);elements.set(p.id,b);
  }
  board.append(region);
 }
 const foot=h("div","atlas-caption");
 foot.append(h("span","",focus?(ids.has(selected)?focus.name+" · 沿箭头查看上下游":"所选项目不在当前筛选内"):"箭头由提供方指向使用方；图中只画已登记的关系。"));
 if(visible.length){
  const details=h("details","atlas-links"),rows=h("ul","atlas-link-list");
  for(const rel of (focus?visible.filter(r=>connected.links.has(r.id)||plans.includes(r)):visible)){
   const a=all.find(x=>x.id===rel.from),b=all.find(x=>x.id===rel.to),row=h("li","");
   row.append(btn(a.name,"atlas-edge-project",()=>open(a.id)),h("span","",rel.state==="planned"?" ···→ ":" → "),btn(b.name,"atlas-edge-project",()=>open(b.id)),h("p","",rel.label));rows.append(row);
  }
  if(!rows.childElementCount)rows.append(h("li","","当前项目没有已登记的关系。"));
  details.append(h("summary","","查看关系明细"),rows);foot.append(details);
 }
 panel.append(foot);
 const resize=new ResizeObserver(reflow);resize.observe(board);
 const cleanup=new MutationObserver(()=>{if(!board.isConnected){resize.disconnect();cleanup.disconnect();}});
 queueMicrotask(()=>{if(panel.parentNode)cleanup.observe(panel.parentNode,{childList:true});});
 let trace;
 function reflow(){
  trace?.abort();trace=new AbortController();
  if(!board.isConnected)return;
  const box=board.getBoundingClientRect();wires.setAttribute("viewBox","0 0 "+box.width+" "+box.height);
  while(wires.children.length>1)wires.lastElementChild.remove();
  if(box.width<600)return;
  for(const [i,e] of visible.entries()){
   const a=elements.get(e.from).getBoundingClientRect(),b=elements.get(e.to).getBoundingClientRect();
   const side=b.left>=a.right?1:b.right<=a.left?-1:0;
   const x=(side<0?a.left:a.right)-box.left,X=(side>0?b.left:b.right)-box.left;
   const y=a.top+a.height/2-box.top,Y=b.top+b.height/2-box.top;
   const m=side?x+(X-x)*(.32+i%4*.12):Math.min(box.width-5,Math.max(x,X)+12+i%4*4);
   const kind=e.state==="planned"?"planned":connected?.links.has(e.id)?"hot":"normal";
   const dim=connected&&!connected.links.has(e.id)&&!plans.includes(e);
   const path=svg("path",{d:"M "+x+" "+y+" C "+m+" "+y+" "+m+" "+Y+" "+X+" "+Y,class:"atlas-edge "+kind+(dim?" faded":""),"data-edge":e.id,"marker-end":"url(#atlas-"+kind+")"});
   wires.append(path);
   if(!dim&&kind!=="planned"){
    const pulse=svg("path",{d:path.getAttribute("d"),class:"edge-pulse",pathLength:100});
    pulse.style.animationDelay=-(i*.61)+"s";
    wires.append(pulse);
   }
   for(const id of [e.from,e.to]){
    const node=elements.get(id);
    const highlight=()=>path.classList.toggle("tracing",node.matches(":hover,:focus-visible"));
    for(const event of ["pointerenter","pointerleave","focus","blur"])node.addEventListener(event,highlight,{signal:trace.signal});
   }
  }
 }
 return panel;
}
