import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,renameSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {homedir} from "node:os";
import {pathToFileURL} from "node:url";
import {buildStory} from "./docs/story.mjs";
import {validate} from "./docs/schema.mjs";
import {validWork} from "./memory-bridge.mjs";

export function publicText(v){
 return v
  .replace(/\b(?:https?:\/\/|file:\/\/|codex:\/\/)[^\s)）"'，。]+/giu,"[链接省略]")
  .replace(/(?:[A-Z]:[\\/]|\\\\)[^\s)）"'，。]+/giu,"[路径省略]")
  .replace(/\/(?:home|Users|var|tmp)\/[^\s)）"'，。]+/gu,"[路径省略]")
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu,"[联系信息省略]")
  .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_.-]{18,})\b/gu,"[凭据省略]")
  .replace(/\b[a-f0-9]{12,64}\b/giu,"[标识省略]")
  .replace(/\b(?:bearer\s+\S+|(?:password|passwd|token|secret|api[_ -]?key)\s*[:=]\s*[^ ,，。)）]+)/giu,"[凭据省略]");
}
const safeTitle=(project,title)=>{
 if(project==="Ws-Web-core"&&/HKDF.*价格-key/i.test(title))return "完善价格档案的版本切换与静态交付回退。";
 if(/security: edge decrypt/i.test(title))return "完善站点读取发布数据的边缘交付与访问保护。";
 return publicText(title);
};
export function approvalHash(row){
 return createHash("sha256").update(JSON.stringify(row)).digest("hex");
}
export function exportView(log,work,projectIds,approved=[]){
 const allow=new Set(approved);
 log={...log,entries:log.entries.filter(x=>allow.has(approvalHash(x)))};
 work={...work,items:work.items.filter(x=>allow.has(approvalHash(x)))};
 const {groups}=buildStory(log.entries,log.from,log.to);
 const items=validWork(work,projectIds).items.map(({project,kind,state,title,detail,updated},i)=>({
  id:"public-"+String(i+1).padStart(4,"0"),project,kind,state,title:publicText(title),detail:publicText(detail),source:"",updated
 }));
 const entries=groups.slice().reverse().flatMap(g=>g.entries.map(({date,project,title,phase,metric,features,covered})=>({
  date,project,title:safeTitle(project,title),phase,metric,features,covered
 })));
 if(entries.reduce((s,x)=>s+x.covered,0)!==log.entries.length)throw Error("Archive coverage does not match source count.");
 return {timeline:{from:log.from,to:log.to,distributed:true,entries},items};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const read=url=>JSON.parse(readFileSync(url,"utf8").replace(/^\uFEFF/u,""));
 const mem=resolve(process.env.WS_MEMORY_ROOT||resolve(homedir(),"Documents/GitHub/Total-memory"));
 const board=validate(read(new URL("./docs/data/projects.json",import.meta.url)));
 const ids=new Set(board.projects.map(p=>p.id));
 const ledger=read(resolve(mem,"collaboration/ws-dashboard/work-items.json"));
 const log=read(new URL("./.local/timeline.json",import.meta.url));
 if(!process.argv.includes("--outbox")||!process.argv.includes("--manual-review"))throw Error("仅限 Roc 手动审核后导出到私有候选目录");
 const approved=read(new URL("./.local/approved-hashes.json",import.meta.url));
 if(!Array.isArray(approved)||!approved.length)throw Error("没有明确批准的记录");
 const {timeline,items}=exportView(log,ledger,ids,approved);
 if(!timeline.entries.length||!items.length)throw Error("审核记录不完整，保留现有快照");
 const published=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
 const outbox=process.argv.includes("--outbox");
 const folder=outbox?resolve(mem,"collaboration/ws-dashboard/public"):new URL("./docs/data/",import.meta.url);
 if(outbox)mkdirSync(folder,{recursive:true});
 for(const [name,value] of [["timeline",timeline],["work",{version:1,published,items}]]){
  const dest=outbox?resolve(folder,name+".json"):new URL(name+".json",folder);
  const temp=outbox?resolve(folder,"."+name+".tmp"):new URL("./.local/public-"+name+".tmp",import.meta.url);
  // Keep one record per line so a release review shows exactly which rows changed.
  const list=name==="timeline"?"entries":"items";
  const { [list]: rows,...summary }=value;
  const prefix=JSON.stringify(summary,null,2).slice(0,-2);
  writeFileSync(temp,prefix+',"'+list+'":[\n'+rows.map(row=>"  "+JSON.stringify(row)).join(",\n")+"\n]}\n");
  renameSync(temp,dest);
 }
 console.log(JSON.stringify({projects:ids.size,work:items.length,cards:timeline.entries.length,sourceEntries:log.entries.length}));
}
