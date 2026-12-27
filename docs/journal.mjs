// URL keys remain stable for links saved from the overview.
export const phases=[
 {id:"foundation",metric:"foundation",label:"系统架构与边界",short:"系统架构",desc:"划分主站、数据服务和工具站的职责，定义模块边界、事件结构与任务依赖。"},
 {id:"data",metric:"data",label:"数据建模与采集",short:"数据建模",desc:"用稳定标识关联物品、译名和掉落来源，按服区与版本保留世界事件和市场行情。"},
 {id:"product",metric:"features",label:"核心功能开发",short:"核心功能",desc:"基于共享索引实现物品反查、遗物估值和赛道检索，从任务日志还原战斗时间线。"},
 {id:"experience",metric:"ui",label:"交互与渲染性能",short:"交互体验",desc:"按可见区域渲染长列表和图表，保留跨页筛选条件，适配键盘、触控和窄屏布局。"},
 {id:"delivery",metric:"delivery",label:"构建与持续交付",short:"持续交付",desc:"按依赖关系构建各站产物，先校验分片再切换版本，保留可回退的发布清单。"},
 {id:"quality",metric:"quality",label:"质量与可靠性",short:"质量保障",desc:"回放历史样本验证计算结果，通过链路追踪定位采集故障，演练多站点切换与恢复。"}
];

const phaseById=new Map(phases.map(p=>[p.id,p]));
export const phaseForMetric=key=>phases.find(p=>p.metric===key||p.id===key);

export function journalStats(entries){
 const counts=Object.fromEntries(phases.map(p=>[p.metric,0]));
 const days=new Set(),projects=new Map();
 for(const row of entries){
  const phase=phaseById.get(row.phase);
  if(!phase)throw Error("无效的工程阶段");
  counts[phase.metric]++;
  days.add(row.date);
  projects.set(row.project,(projects.get(row.project)||0)+1);
 }
 return {total:entries.length,days:days.size,projects:projects.size,counts,byProject:Object.fromEntries(projects)};
}

export function latestByProject(entries){
 const latest=new Map();
 for(const {project,date} of entries){
  if(!latest.has(project)||date>latest.get(project))latest.set(project,date);
 }
 return latest;
}

export function filterJournal(entries,{metric="",project="",kind="",query=""}={}){
 const phase=phaseForMetric(metric);
 const tokens=query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
 return entries.filter(row=>(!metric||row.phase===phase?.id)&&
  (!project||row.project===project)&&(!kind||row.kind===kind)&&
  tokens.every(t=>(row.project+" "+row.kind+" "+row.title).toLowerCase().includes(t)));
}

export function journalHref({metric,project,kind,query}={}){
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries({metric,project,kind,q:query}))if(value)params.set(key,value);
 return "./progress.html"+(params.size?"?"+params:"");
}

export async function readJournal(){
 let r;
 if(location.hostname==="127.0.0.1"){
  try{
   const api=await fetch("/api/timeline?view=commits",{cache:"no-store"});
   if(api.ok&&api.headers.get("content-type")?.includes("application/json"))r=api;
  }catch{}
 }
 r??=await fetch("./data/timeline.json",{cache:"no-store"});
 if(!r.ok)throw Error("HTTP "+r.status);
 const {commitLog,entries,from,to}=await r.json();
 if(!commitLog||!Array.isArray(entries)||!entries.length)throw Error("暂无提交记录");
 return {from,to,entries,summary:journalStats(entries)};
}
