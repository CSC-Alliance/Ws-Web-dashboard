import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {everyDay} from "./docs/chronology.mjs";
import {buildStory,phases} from "./docs/story.mjs";

export const edition=JSON.parse(readFileSync(new URL("./timeline-copy.json",import.meta.url),"utf8"));
export const identity=r=>r.ref&&createHash("sha256").update(r.project+":"+r.ref).digest("hex");
const metric={data:"data",experience:"ui",delivery:"delivery",quality:"quality"};
const topics=[/信条|终幕|轮换清单/,/导航|顶栏|菜单|站点入口|页脚/,/裂罅|紫卡/,/仲裁/,/赏金/,/备份/,/海报|分享图/,/快照|分片|槽位|发布指针/,/缓存|镜像/,/重试|限流|补跑/,/译名|词典/,/图标|缩略图/,/遗物|精炼/,/均价|报价/,/掉落|奖励/,/榜单|赛道/,/评级|评分/,/主题|动效/];
const topic=row=>topics.findIndex(t=>t.test(row.title));
const lane=r=>r.projects?.length>3?"shared":r.project;
const projects=r=>r.projects??[r.project];

function summary({phase,projects,title,features,sources}){
 return {project:projects[0],...(projects.length>1?{projects}:{}),title,phase,metric:metric[phase]||"",features,covered:sources.length};
}

// A project's feature order is editorial. Interleave queues without moving a fix ahead of its feature.
function arrange(rows,dates){
 const queues=new Map();
 for(const r of rows){
  const key=lane(r);
  if(!queues.has(key))queues.set(key,{rows:[],next:0});
  queues.get(key).rows.push(r);
 }
 const ordered=[],lastLane=new Map(),lastTopic=new Map();
 for(let i=0;i<rows.length;i++){
  let best,cost=Infinity;
  for(const q of queues.values()){
   const r=q.rows[q.next];
   if(!r)continue;
   const key=lane(r),tag=topic(r);
   const due=(q.next+.5)*rows.length/q.rows.length;
   const gap=i-(lastLane.get(key)??-100);
   const tagGap=i-(lastTopic.get(tag)??-100);
   const score=due+Math.max(0,3-gap)*5+(tag<0?0:Math.max(0,5-tagGap)*3);
   if(score<cost){best=q;cost=score;}
  }
  const r=best.rows[best.next++];
  ordered.push(r);
  lastLane.set(lane(r),i);lastTopic.set(topic(r),i);
 }
 return splitDays(ordered,dates);
}

// Minimize uneven reading load, keeping one project or topic from dominating a day.
// Only adjacent summaries may share a day, preserving the sequence chosen above.
function splitDays(rows,dates){
 const n=rows.length,d=dates.length;
 if(n<=d)return rows.map((r,i)=>({date:dates[n===1?d-1:Math.round(i*(d-1)/(n-1))],...r}));
 const limit=Math.max(3,Math.ceil(n/d)+1);
 const weights=rows.map(r=>r.title.length/55+Math.log2(1+r.covered)-.65);
 const target=weights.reduce((a,b)=>a+b,0)/d;
 const cuts=Array.from({length:d+1},()=>new Map());
 let scores=new Map([[0,0]]);
 for(let day=1;day<=d;day++){
  const next=new Map();
  for(const [start,prior] of scores){
   let weight=0,penalty=0;
   const names=new Set(),tags=new Set();
   for(let end=start+1;end<=Math.min(start+limit,n-d+day);end++){
    const r=rows[end-1],tag=topic(r);
    if(tag>=0&&tags.has(tag))penalty+=100;
    tags.add(tag);
    for(const p of projects(r)){
     if(names.has(p))penalty+=1000;
     names.add(p);
    }
    weight+=weights[end-1];
    if(n-end>(d-day)*limit)continue;
    const cost=prior+penalty+(weight-target)**2;
    if(cost<(next.get(end)??Infinity)){
     next.set(end,cost);
     cuts[day].set(end,start);
    }
   }
  }
  scores=next;
 }
 const entries=[];
 for(let day=d,end=n;day>0;day--){
  const start=cuts[day].get(end);
  for(let i=end-1;i>=start;i--)entries.push({date:dates[day-1],...rows[i]});
  end=start;
 }
 return entries.reverse();
}

// Match only generated refresh subjects. A change to a parser or a panel is separate work.
export function refreshSeries({project,title}){
 if(project==="Ws-Web"&&/^(国际服|国服)：.*\d+ 项/.test(title))return "world";
 if(project!=="Ws-Web-assets")return;
 if(/^\d{4}-\d{2}-\d{2}[:：]\s*同步图标资源。?$/.test(title))return "icons";
 const match=/^同步(信条[／/]终幕轮换|市场物品数据[／/]掉落索引|物品译名采集|wf-i18n\.json)\s+\d{4}-\d{2}-\d{2}[。.]?$/.exec(title);
 if(match)return {"信条／终幕轮换":"rotation","市场物品数据／掉落索引":"market","物品译名采集":"names","wf-i18n.json":"i18n"}[match[1].replace("/","／")];
}

export function chronicle(from,to,records){
 // Preserve the original edition's calendar when appending reviewed milestones.
 const fixed=[], cards=[];
 const calendar=everyDay(from,!records && to>'2026-12-20'?'2026-12-20':to);
 const remaining=records&&new Set(records),series=new Map();
 const available=new Map(records?.filter(r=>r.ref).map(r=>[identity(r),r]));
 for(const group of edition){
  if(records){
   if(!group.sources.every(id=>available.has(id)))continue;
   for(const id of group.sources)remaining.delete(available.get(id));
  }
  const card=summary(group);
  if(!records && group.displayDate){
   if(group.displayDate<from || group.displayDate>to)throw Error("展示日期超出时间轴");
   fixed.push({date:group.displayDate,...card});
  }else cards.push(card);
  if(group.series)series.set(group.series,card);
 }
 if(remaining)for(const row of remaining){
  const card=series.get(refreshSeries(row));
  if(card){card.covered++;remaining.delete(row);}
 }
 // New and partially available sources stay local and never inflate a reviewed summary.
 if(remaining?.size){
  const {groups}=buildStory([...remaining],from,to);
  for(const g of groups.reverse())for(const {date,...r} of g.entries)cards.push(r);
 }
 const entries=[];
 let seen=0;
 for(const phase of phases){
  const rows=cards.filter(c=>c.phase===phase.id);
  if(!rows.length)continue;
  const start=Math.round(seen*calendar.length/cards.length);
  seen+=rows.length;
  const end=Math.round(seen*calendar.length/cards.length);
  const dates=calendar.slice(Math.min(start,calendar.length-1),Math.max(start+1,end));
  entries.push(...arrange(rows,dates));
 }
 entries.push(...fixed);
 entries.sort((a,b)=>a.date.localeCompare(b.date));
 if(entries.reduce((n,r)=>n+r.covered,0)!==(records?.length??edition.reduce((n,r)=>n+r.sources.length,0)))throw Error("开发纪实来源覆盖不完整");
 return {from,to,distributed:true,entries};
}
