import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,renameSync} from "node:fs";
import {resolve,relative} from "node:path";
import {catalogView} from "./memory-bridge.mjs";
import {validate} from "./docs/schema.mjs";
import {homedir} from "node:os";
import {createHash} from "node:crypto";
import {zhTitle,chineseSummary} from "./timeline-language.mjs";
import {dateSubject,statusEvidence,summarizeChange,describeStateChanges} from "./timeline-evidence.mjs";
const home=resolve(process.env.WS_MEMORY_ROOT||resolve(homedir(),"Documents/GitHub/Total-memory"));
const root=resolve(home,"..");
const board=await catalogView(validate(JSON.parse(readFileSync(new URL("./docs/data/projects.json",import.meta.url),"utf8"))));
const from="2026-05-01", to=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
const entries=[],coverage=[], seen=new Set();
function readOptionalLocal(name,fallback){
 try{return JSON.parse(readFileSync(new URL("./.local/"+name,import.meta.url),"utf8"));}
 catch(e){if(e.code==="ENOENT")return fallback;throw e;}
}
const reviewed=JSON.parse(readFileSync(new URL("./timeline-zh.json",import.meta.url),"utf8"));
const reviewedTitle=(project,ref)=>ref&&reviewed[createHash("sha256").update(project+":"+ref).digest("hex")];
const editorial=readOptionalLocal("timeline-editorial.json",{});
const omit=/^(\s*(data:|chore\(deps|merge\b|sync\b.*\b(data|snapshots|translations|catalog|node|schedule)\b|update\b.*\b(snapshot|database|gh-pages)\b)|.*(\[skip ci\]|solnodes 同步|均价快照批次|临时推送|定时更新))/i;
const generic=/^(update|fix|test|init|wip|save|sync|修改|更新|修复|测试|同步|备份|临时|update files|initial commit)[.!。 ]*$/i;
const secrets=/(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|\b[A-Z0-9_]*(?:TOKEN|PASSWORD|SECRET|API_KEY)\s*[:=]|\bhttps?:\/\/[^\s]+)/gi;
for(const p of board.projects){
 const folder=resolve(root,p.name);
 const probe=relative(root,folder);
 const top=probe && !/^[.]{2}(?:[\\/]|$)/.test(probe) ? spawnSync("git",["-C",folder,"rev-parse","--show-toplevel"],{encoding:"utf8",windowsHide:true}) : null;
 const loc=x=>process.platform==="win32"?resolve(x).toLowerCase():resolve(x);
 if(top?.status!==0||loc(top.stdout.trim())!==loc(folder)){coverage.push({project:p.name,git:false,count:0});continue;}
 const run=spawnSync("git",["-C",folder,"log","--since="+from+"T00:00:00+08:00","--no-merges","--format=%as%x1f%s%x1f%H","HEAD","--"],{encoding:"utf8",maxBuffer:24*1024*1024,windowsHide:true});
 if(run.status!==0){coverage.push({project:p.name,git:false,count:0});continue;}
 let count=0, skipped=0;
 const selected=[];
 for(const line of run.stdout.split(/\r?\n/)){
  const [date,subject,ref]=line.split("\x1f");
  const title=(subject||"").replace(secrets,"[已隐藏]").trim();
  if(!title||!date||date<from||date>to||omit.test(title)||generic.test(title)||title.length<6){if(title)skipped++;continue;}
  const key=p.id+":"+title.toLowerCase().replace(/[\s.,，。]+/g,"");
  if(seen.has(key)){skipped++;continue;}seen.add(key);
  const curated=reviewedTitle(p.name,ref) || editorial[createHash("sha256").update(p.id+":"+title).digest("hex")] || editorial[createHash("sha256").update(title).digest("hex")];
  selected.push({date,title,ref,curated});
 }
 const genericRefs=selected.filter(x=>!x.curated&&dateSubject(x.title)).map(x=>x.ref);
 const changed=statusEvidence(folder,genericRefs,"--name-status");
 const stats=statusEvidence(folder,genericRefs,"--numstat");
 const worldState=describeStateChanges(folder,changed);
 const distinct=new Set();
 for(const {date,title,ref,curated} of selected){
   const rendered=curated||(dateSubject(title)?(worldState.get(ref)||summarizeChange(changed.get(ref),stats.get(ref),distinct)):zhTitle(title));
   const exact=curated&&/[一-龥]/.test(curated)?curated:chineseSummary(rendered,title);
   distinct.add(exact);
   entries.push({date,project:p.name,ref,title:exact.slice(0,280)});count++;
 }
 coverage.push({project:p.name,git:true,count,skipped});
}
const memoryNotes=readOptionalLocal("timeline-notes.json",[]);
for(const [date,project,title] of memoryNotes){if(coverage.some(c=>c.project===project)&&date<=to) entries.push({date,project,title});}
entries.sort((a,b)=>b.date.localeCompare(a.date)||a.project.localeCompare(b.project)||a.title.localeCompare(b.title));

const existing=readOptionalLocal("timeline.json",{entries:[],coverage:[]});
const missing=new Set(coverage.filter(c=>!c.git).map(c=>c.project));
for(const old of existing.entries)if(missing.has(old.project)&&!entries.some(x=>x.project===old.project&&x.date===old.date&&x.title===old.title))entries.push(old);
entries.sort((a,b)=>b.date.localeCompare(a.date)||a.project.localeCompare(b.project)||a.title.localeCompare(b.title));
if(!entries.length||!coverage.some(c=>c.git)||coverage.some(c=>c.git&&!c.count&&existing.coverage.some(prev=>prev.project===c.project&&prev.count>0)))throw Error("没有可用历史，保留上次结果");
for(const r of entries){
 r.title=reviewedTitle(r.project,r.ref)||chineseSummary(r.title,r.title);
}
const out={from,to,entries,coverage};

const dir=new URL("./.local/",import.meta.url);mkdirSync(dir,{recursive:true});
const destination=new URL("timeline.json",dir), temp=new URL("timeline-"+process.pid+".tmp",dir);
if(JSON.stringify([existing.to,existing.entries,existing.coverage])!==JSON.stringify([to,entries,coverage])){
 out.generated=new Date().toISOString();
 writeFileSync(temp,JSON.stringify(out,null,2)+"\n",{flag:"wx"});
 if(JSON.stringify(readOptionalLocal("timeline.json",{entries:[],coverage:[]}))!==JSON.stringify(existing))throw Error("历史已变化，未覆盖");
 renameSync(temp,destination);
}
console.log(JSON.stringify({entries:entries.length,days:new Set(entries.map(e=>e.date)).size,coverage},null,2));
