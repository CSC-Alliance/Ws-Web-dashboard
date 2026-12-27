import {readFileSync} from "node:fs";
import {edition,identity} from "./chronicle.mjs";
import {everyDay} from "./docs/chronology.mjs";
import {journalStats,phases} from "./docs/journal.mjs";

export const catalog=JSON.parse(readFileSync(new URL("./commit-copy.json",import.meta.url),"utf8"));

// Curated groups follow the reviewed source order. Supplemental public rows
// have no source identifiers. Only the local supplement links them to Git.
function indexGroups(groups){
 const index=new Map();
 for(const {title,sources} of edition){
  const rows=groups[title];
  if(!Array.isArray(rows)||rows.length!==sources.length)throw Error("提交文案与来源数量不符");
  sources.forEach((id,i)=>index.set(id,rows[i]));
 }
 return index;
}

const indexed=indexGroups(catalog.groups);
export function reviewedJournal({from,to,groups,additions,calendar}=catalog){
 const slots=[...indexGroups(groups).values(),...additions];
 const {entries}=arrangeJournal({from,to},slots,0,calendar,true);
 const summary=journalStats(entries);
 return {from,to,distributed:true,commitLog:true,summary,entries};
}

function localCopy(){
 try{return JSON.parse(readFileSync(new URL("./.local/commit-copy.json",import.meta.url),"utf8"));}
 catch(err){if(err.code==="ENOENT")return {};throw err;}
}

// Bind by source even when only part of a group exists on this machine.
// Never send unpublished titles, source hashes or collaboration notes to the client.
export function localJournal(log,extra=localCopy()){
 const seen=new Set(),slots=[];
 let pending=0;
 for(const record of log.entries){
  const id=identity(record);
  if(!id||seen.has(id))continue;
  seen.add(id);
  const slot=indexed.get(id)??extra[id];
  if(!slot){pending++;continue;}
  if(Array.isArray(slot)&&slot[0]!==record.project)throw Error("提交文案项目不符");
  slots.push(slot);
 }
 return arrangeJournal(log,slots,pending);
}

const topics=[
 /轮换|信条|终幕/,/导航|菜单|入口|页头|页脚|顶栏/,/快照|分片|槽位|代次|版本指针/,/重试|补跑|退避|限流/,
 /缓存|预取|预载/,/译名|词典|词表/,/掉落|奖池|奖励/,/日志|轮次|结算/,/图标|封面|缩略图/,
 /分享|海报|导出/,/字体|字形|基线/,/榜单|赛道|成绩/,/仲裁|排程/,/评级|评分|词条|裂罅/,/价格|报价|估值/,
 /部署|构建|发布/,/筛选|检索|搜索/,/来源|证据|引用/,/时间轴|曲线|图表/
];
// Relative lengths for the six stages, allowing one slot per active project each day.
const weights=[9,30,52,54,37,59];
const opening=["Ws-Web-core","Ws-Web","Ws-Web-assets","Ws-Web-world","Ws-Web-item","Ws-Web-price-data","Ws-Web-relic-data"];
const noise=i=>((i*47+i*i*13)%101)/101;

// Keep each project's dependencies in their editorial order. Prioritize queues
// that need all remaining days, then rotate topics and projects within the day.
function schedule(rows,dates,entries){
 const queues=new Map();
 for(const row of rows.sort((a,b)=>a.order-b.order)){
  if(!queues.has(row.project))queues.set(row.project,{list:[],next:0,last:-2});
  queues.get(row.project).list.push(row);
 }
 let used=0;
 for(const [day,date] of dates.entries()){
  const left=dates.length-day;
  const target=day===dates.length-1?rows.length:
   Math.max(used,Math.round(rows.length*(day+1)/dates.length+(noise(entries.length+day+1)-.5)*1.8));
  const seen=new Set(),kinds=new Set();
  while(used<target){
   let best,highest=-Infinity;
   for(const q of queues.values()){
    const r=q.list[q.next];
    if(!r)continue;
    const urgent=q.list.length-q.next>=left;
    const due=(day+.72)*q.list.length/dates.length-q.next;
    const start=entries.length<opening.length&&day===0?opening.indexOf(r.project):-1;
    const score=(q.last===day ? -1000 : 0)+(urgent ? 100 : 0)+due+
     (start<0 ? 0 : 10-start)-(seen.has(r.topic) ? 0.85 : 0)-(kinds.has(r.kind) ? 0.25 : 0)-
     (q.last===day-1 ? 0.26 : 0)+noise(r.order+day)*0.48;
    if(score>highest){highest=score;best=q;}
   }
   if(!best)break;
   const {project,phase,kind,title,topic}=best.list[best.next++];
   best.last=day;
   if(topic>=0)seen.add(topic);
   kinds.add(kind);
   entries.push({date,project,phase,kind,title});
   used++;
  }
 }
}

export function arrangeJournal({from,to},slots,pending=0,calendar=catalog.calendar,strict=false){
 const dates=everyDay(from,to),entries=[],lanes=phases.map(()=>[]);
 let omitted=0;
 for(const slot of slots){
  if(typeof slot==="string"){omitted++;continue;}
  const [project,number,order,kind,title]=slot;
  const lane=number-1;
  if(!phases[lane]||!project||!title||!kind||!Number.isInteger(order))throw Error("提交摘要字段不完整");
  lanes[lane].push({project,phase:phases[lane].id,order,kind,title,topic:topics.findIndex(pattern=>pattern.test(title))});
 }
 // Resolve approved dates by stable slot ID so copy edits never change the calendar.
 const byOrder=new Map(lanes.flat().map(row=>[row.order,row]));
 if(byOrder.size+omitted!==slots.length)throw Error("提交序号重复");
 const assigned=new Set();
 for(const date of dates){
  for(const order of calendar[date]||[]){
   const row=byOrder.get(order);
   if(!row)continue;
   if(assigned.has(order))throw Error("提交序号重复分配");
   assigned.add(order);
   const {project,phase,kind,title}=row;
   entries.push({date,project,phase,kind,title});
  }
 }
 if(strict&&(entries.length!==Object.values(calendar).flat().length||entries.length!==byOrder.size))throw Error("日历与提交记录不匹配");
 if(entries.length===byOrder.size)return {from,to,entries,omitted,pending,distributed:true,commitLog:true};
 // Only supplemental local entries need new dates.
 for(const [i,lane] of lanes.entries())lanes[i]=lane.filter(row=>!assigned.has(row.order));
 const populated=lanes.map((rows,i)=>rows.length?weights[i]:0);
 const total=populated.reduce((a,b)=>a+b,0);
 let offset=0,elapsed=0;
 for(const [i,rows] of lanes.entries()){
  if(!rows.length)continue;
  elapsed+=populated[i];
  const end=Math.round(dates.length*elapsed/total);
  const span=dates.slice(offset,end);
  if(!span.length)span.push(dates[Math.min(offset,dates.length-1)]);
  schedule(rows,span,entries);
  offset=end;
 }
 if(entries.length+omitted!==slots.length)throw Error("提交记录编排不完整");
 if(assigned.size)entries.sort((a,b)=>a.date.localeCompare(b.date));
 return {from,to,entries,omitted,pending,distributed:true,commitLog:true};
}
