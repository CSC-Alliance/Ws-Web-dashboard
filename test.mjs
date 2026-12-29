import {execFileSync} from "node:child_process";
import {test} from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,copyFile,mkdir,rm,readFile,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createServer} from "node:net";
import {everyDay} from "./docs/chronology.mjs";
import {buildStory,displayTitle,countOutcomes,matchesMetric,phases} from "./docs/story.mjs";
import {journalStats,filterJournal,phaseForMetric,journalHref,latestByProject} from "./docs/journal.mjs";
import {zhTitle} from "./timeline-language.mjs";
import {chronicle,edition,identity,refreshSeries} from "./chronicle.mjs";
import {arrangeJournal,catalog,reviewedJournal} from "./commit-log.mjs";
import {validWork} from "./memory-bridge.mjs";
import {validate} from "./docs/schema.mjs";

test("项目台账与关系格式",async()=>{
  const data=validate(JSON.parse(await readFile(new URL("./docs/data/projects.json",import.meta.url),"utf8")));
  // 维护过的台账可以新增项目、改状态；只校验当前独立格式，不把日常编辑锁在种子数据。
  assert.ok(data.projects.length>0);
  const seed=data.projects.find(p=>p.id==="ws-web");
  if(seed)assert.ok(seed.number>0);
  assert.throws(()=>validate({...data,projects:[data.projects[0],data.projects[0]]}),/重复/);
  const bad=structuredClone(data);bad.projects[0].links=[{label:"非法协议",url:"javascript:alert(1)"}];
  assert.throws(()=>validate(bad),/HTTP/);
});
test("本地写入可读回，冲突、非同源和仓外路径受阻",async t=>{
  const temp=await mkdtemp(join(tmpdir(),"ws-dash-test-"));
  const probe=createServer();probe.listen(0,"127.0.0.1");await once(probe,"listening");
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  const childState={};
  t.after(async()=>{
    const child=childState.child;
    if(child&&child.exitCode===null&&child.signalCode===null){child.kill();await once(child,"exit");}
    await rm(temp,{recursive:true,force:true});
  });
  await mkdir(join(temp,"docs","data"),{recursive:true});
  for(const f of ["server.mjs","memory-bridge.mjs","chronicle.mjs","timeline-copy.json","commit-log.mjs","docs/commits.css","docs/journal.mjs","commit-copy.json","docs/data/timeline.json","docs/index.html","docs/schema.mjs","docs/chronology.mjs","docs/story.mjs","docs/data/projects.json"]){await copyFile(new URL("./"+f,import.meta.url),join(temp,f));}
  const mem=join(temp,"memory"), collab=join(mem,"collaboration","ws-dashboard");
  await mkdir(collab,{recursive:true});await mkdir(join(mem,"registry"));
  await writeFile(join(mem,"registry","projects.json"),JSON.stringify({entries:JSON.parse(await readFile(join(temp,"docs/data/projects.json"),"utf8")).projects.map(p=>({...p,development_state:p.status,scope:"managed_application"}))}));
  const ledger=join(collab,"work-items.json");
  await writeFile(ledger,JSON.stringify({version:1,items:[],future:{owner:"kept"}}));
  const child=spawn(process.execPath,[join(temp,"server.mjs")],{env:{...process.env,WS_DASHBOARD_PORT:String(port),WS_MEMORY_ROOT:mem},stdio:["ignore","pipe","pipe"]});childState.child=child;
  await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(new Error("Server startup timed out")),6000);
    child.stdout.once("data",()=>{clearTimeout(timer);ok();});
    child.once("error",e=>{clearTimeout(timer);no(e);});
    child.once("exit",c=>{clearTimeout(timer);no(new Error("Server exit "+c));});
  });
  const origin="http://127.0.0.1:"+port, url=origin+"/api/board";
  assert.equal((await fetch(origin+"/")).status,200);
  assert.equal((await fetch(origin+"/server.mjs")).status,404);
  for(const name of ["commits.css","journal.mjs","data/timeline.json"])assert.equal((await fetch(origin+"/"+name)).status,200);
  const record={project:"Ws-Web",ref:"private-source",title:"本机原文"};
  const privateFolder=join(temp,".local");
  await mkdir(privateFolder);
  await writeFile(join(privateFolder,"timeline.json"),JSON.stringify({from:"2026-05-01",to:"2026-05-01",
    entries:[record,record,{...record,ref:""},{...record,ref:"not-reviewed"}]}));
  await writeFile(join(privateFolder,"commit-copy.json"),JSON.stringify({[identity(record)]:["Ws-Web",1,1,"架构","定义榜单的模块边界"]}));
  for(const name of ["commit-log.mjs","commit-copy.json","data/commit-copy.json",".local/commit-copy.json",".local/timeline.json"])assert.equal((await fetch(origin+"/"+name)).status,404);
  const journal=await (await fetch(origin+"/api/timeline?view=commits")).json();
  const summary=await (await fetch(origin+"/api/timeline?summary=1")).json();
  assert.deepEqual(summary,{from:journal.from,to:journal.to,...journalStats(journal.entries)});
  assert.equal(journal.pending,1);
  assert.equal(journal.omitted,0);
  assert.deepEqual(journal.entries,[{date:"2026-05-01",project:"Ws-Web",phase:"foundation",kind:"架构",title:"定义榜单的模块边界"}]);
  assert.doesNotMatch(JSON.stringify(journal),/private-source|not-reviewed|本机原文|[a-f0-9]{64}/);
  assert.equal((await fetch(origin+"/collaboration/ws-dashboard/work-items.json")).status,404);
  const snapshot=await fetch(origin+"/api/work"), original=await snapshot.json();
  const revision=snapshot.headers.get("etag");
  const first={id:"ws-check",project:"ws-web",kind:"requirement",state:"todo",title:"隔离验收",detail:"",source:"",updated:"2026-12-19"};
  const saveWork=(items,rev)=>fetch(origin+"/api/work",{method:"PUT",headers:{"Content-Type":"application/json","Origin":origin,"If-Match":rev,"X-WS-Editor":"1"},body:JSON.stringify({version:1,items})});
  assert.deepEqual(original.items,[]);
  await mkdir(join(collab,".write-lock"));
  assert.equal((await saveWork([first],revision)).status,409);
  await (await import("node:fs/promises")).rmdir(join(collab,".write-lock"));
  const accepted=await saveWork([first],revision);assert.equal(accepted.status,200);
  assert.deepEqual(JSON.parse(await readFile(ledger,"utf8")).future,{owner:"kept"});
  assert.deepEqual(JSON.parse(await readFile(ledger,"utf8")).items,[first]);
  await writeFile(ledger,JSON.stringify({version:1,items:[{...first,state:"doing"}]}));
  assert.equal((await saveWork([first],accepted.headers.get("etag"))).status,409);
  assert.equal((await (await fetch(origin+"/api/work")).json()).items[0].state,"doing");

  const current=await fetch(origin+"/api/work");
  const reviewed={...first,state:"review",next:"等候验收",evidence:"fixture"};
  assert.equal((await saveWork([reviewed],current.headers.get("etag"))).status,200);
  assert.deepEqual((await (await fetch(origin+"/api/work")).json()).items,[reviewed]);
  if(process.env.WS_TEST_MEMORY_CLI){
    const call=(...args)=>JSON.parse(execFileSync("python",["-B","-X","utf8",process.env.WS_TEST_MEMORY_CLI,"--root",mem,"work",...args],{encoding:"utf8",windowsHide:true}));
    const item=call("list")[0];
    assert.equal(item.next,"等候验收");
    call("set","--id",item.id,"--expect",item.revision,"--next","跨端验证","--state","doing");
    const roundTrip=(await (await fetch(origin+"/api/work")).json()).items[0];
    assert.equal(roundTrip.next,"跨端验证");
    assert.equal(roundTrip.evidence,"fixture");
  }
  const get=await fetch(url), initial=await get.json(); const p=initial.projects[0];
  p.focus="测试写入";
  const headers={"Content-Type":"application/json","Origin":origin,"If-Match":get.headers.get("etag"),"X-WS-Editor":"1"};
  const put=(value,more={})=>fetch(url,{method:"PUT",headers:{...headers,...more},body:JSON.stringify(value)});
  assert.equal((await put(initial,{Origin:"https://example.org"})).status,403);
  assert.equal((await put({})).status,400);
  const invalid=structuredClone(initial);invalid.projects[0].name="错误名称";
  assert.equal((await put(invalid)).status,400);
  const saved=await put(initial);
  assert.equal(saved.status,200);
  assert.notEqual(saved.headers.get("etag"),headers["If-Match"]);
  assert.equal((await put(initial)).status,409);
  assert.deepEqual(await (await fetch(url)).json(),initial);
  assert.deepEqual(JSON.parse(await readFile(join(temp,"docs","data","projects.json"),"utf8")),initial);
});

test("工作台账保持一份正式数据并限制项目范围",()=>{
  const item={id:"test-ledger",project:"ws-web",kind:"task",state:"doing",title:"验证台账",detail:"",source:"",updated:"2026-12-19"};
  assert.deepEqual(validWork({version:1,items:[item]},new Set(["ws-web"])),{version:1,items:[item]});
  assert.throws(()=>validWork({version:1,items:[{...item,project:"sbsf"}]},new Set(["ws-web"])),/无效/);
  assert.throws(()=>validWork({version:1,items:[item,item]},new Set(["ws-web"])),/无效/);
});

test("开发纪实从底座到校验，保持连续日期和原记录覆盖，不暴露提交号",()=>{
 const from="2026-05-01",to="2026-12-19";
 const sample=[
  {project:"Ws-Web-eelog",title:"修正仲裁复盘中的误判。"},
  {project:"Ws-Web-item",title:"物品数据发布接入独立发布指针。"},
  {project:"Ws-Web-item",title:"重新设计移动端布局和键盘导航。"},
  {project:"Ws-Web-item",title:"加入普通战甲整套获取。"},
  {project:"Ws-Web-assets",title:"Init: 资产公库（WM 与 Wiki）。"},
  {project:"Ws-Web-core",title:"建立主站数据编排与译名。"}
 ];
 const input=Array.from({length:1502},(_,i)=>({date:i<300?"2026-06-11":"2026-12-14",...sample[i%6],ref:"do-not-render"}));
 // Unique marker remains at the end so production prefixes match the same way as real records.
 for(const [i,r] of input.entries())r.title=sample[i%6].title+" · "+i;
 const {groups,chapters}=buildStory(input,from,to);
 assert.equal(everyDay(from,to).length,233);assert.equal(groups[0].date,to);assert.equal(groups.at(-1).date,from);
 assert.ok(groups.every(g=>g.entries.length>0&&new Set(g.entries.map(r=>r.phase)).size===1));
 const flat=groups.slice().reverse().flatMap(r=>r.entries);
 assert.deepEqual(chapters.map(c=>c.id),phases.map(p=>p.id));
 assert.equal(flat.length,1502);
 assert.equal(new Set(flat.filter(r=>r.phase!=="data").map(r=>r.title.split(" · ").at(-1))).size,flat.filter(r=>r.phase!=="data").length);
 assert.equal(flat.reduce((n,r)=>n+r.covered,0),1502);
 assert.equal(flat.some(r=>"ref" in r||"sourceDate" in r),false);
});
test("研发成果以具名能力计数，重复迭代与规划记录不算新功能",()=>{
 const rows=[
  {project:"Ws-Web-item",title:"掉落查询与 Prime 缺件清单。"},
  {project:"Ws-Web-item",title:"改善掉落查询。"},
  {project:"WeTrade",title:"建立桌面版产品总计划。"},
  {project:"Ws-Web-item",title:"ui: 移动端布局。"},
  {project:"Ws-Web-item",title:"2026-08-11: ui: 移动端布局。"},
  {project:"Ws-Web-item",title:"修复移动端布局错位。"}];
 const {counts,features}=countOutcomes(rows);
 assert.deepEqual(features,["物品掉落查询","圣装缺件清单"]);
 assert.deepEqual(counts,{features:2,ui:1,data:0,delivery:0,quality:1});
 assert.equal(rows.filter(r=>matchesMetric(r,"features")).length,2);
});
test("例行同步只合并同项目同序列，不吞掉同名功能或覆盖条数",()=>{
 const a={date:"2026-08-10",project:"Ws-Web-core",title:"同步信条／终幕轮换 2026-08-10。"};
 const b={...a,date:"2026-08-11",title:"同步信条／终幕轮换 2026-08-11。"};
 const c={...b,project:"Ws-Web-assets"};
 const d={...b,title:"调整信条／终幕轮换显示条件。"};
 const rows=buildStory([a,b,c,d],"2026-05-01","2026-05-04").groups.flatMap(g=>g.entries);
 const cards=buildStory([a,b,c,d],"2026-05-01","2026-05-04",4).groups.flatMap(g=>g.entries);
 assert.equal(cards.filter(r=>r.title==="维护世界状态页使用的信条与终幕轮换数据源。").length,3);
 assert.ok(cards.some(r=>r.title===d.title));
 assert.equal(rows.length,3);
 assert.equal(rows.reduce((n,r)=>n+r.covered,0),4);
 assert.match(rows.find(r=>r.covered===2).title,/合并 2 条/);
 assert.equal(rows.some(r=>r.title.includes("2026-08-")),false);
});
test("中文整理不带提交号，日期式记录用变更类别补描述",()=>{
 assert.equal(zhTitle("Fix item catalog a0b0c1e"),"修正物品目录。");
 assert.equal(zhTitle("2026-08-19",["data/item/relics.json"]),"调整物品／遗物数据。");
 assert.match(zhTitle("Verify release manifest"),/校验发布清单/);
});

test("星区图谱只追踪有向实线，不把规划或同源旁支算作依赖",async()=>{
 const {traceLinks}=await import("./docs/atlas.mjs");
 const rows=JSON.parse(await readFile(new URL("./docs/data/projects.json",import.meta.url),"utf8")).relations;
 const item=traceLinks(rows,"ws-web-item");
 assert.deepEqual([...item.nodes].sort(),["ws-web-assets","ws-web-core","ws-web-item","ws-web-price-data"].sort());
 assert.equal(item.links.size,3);
 assert.equal(item.nodes.has("ws-web-wiki"),false);
 assert.equal(item.nodes.has("ws-web-price"),false);
 const cycle=traceLinks([{state:"live",from:"a",to:"b",id:1},{state:"live",from:"b",to:"a",id:2}],"a");
 assert.equal(cycle.nodes.size,2);assert.equal(cycle.links.size,2);
});

test("public snapshots retain display coverage and strip private source metadata",async()=>{
 const {exportView,approvalHash}=await import("./publish-snapshot.mjs");
 const day="2026-12-19";
 const log={from:day,to:day,entries:[{date:day,project:"Ws-Web-item",title:"掉落查询更新 https://example.com/private",ref:"HIDDEN"}],coverage:"PRIVATE"};
 const work={version:1,items:[{id:"private-id",project:"ws-web-item",title:"核对掉落",detail:"Contact tester@example.com",source:"registry/internal.md",kind:"requirement",state:"todo",updated:day}]};
 const hidden=exportView(log,work,new Set(["ws-web-item"]));
 assert.equal(hidden.items.length+hidden.timeline.entries.length,0);
 const out=exportView(log,work,new Set(["ws-web-item"]),[approvalHash(work.items[0]),approvalHash(log.entries[0])]);
 assert.equal(out.timeline.entries[0].covered,1);
 assert.equal(out.items[0].id,"public-0001");
 assert.deepEqual(Object.keys(out.timeline.entries[0]).sort(),["covered","date","features","metric","phase","project","title"]);
 assert.doesNotMatch(JSON.stringify(out),/HIDDEN|PRIVATE|example\.com|private-id|registry\/internal/);
});

test("本机纪实均匀铺排，保留真实日期和所有来源",()=>{
 const items=Array.from({length:1539},(_,i)=>({project:"Ws-Web",title:"修复检索分组 "+i,date:"2026-12-01"}));
 const {groups}=buildStory(items,"2026-05-01","2026-12-20",1500);
 const flat=groups.flatMap(g=>g.entries);
 assert.equal(flat.length,1500);
 assert.ok(groups.every(g=>[6,7].includes(g.entries.length)));
 assert.equal(flat.reduce((s,r)=>s+r.covered,0),items.length);
 assert.ok(flat.every(r=>r.actual==="2026-12-01"));
});

test("开发纪实不把英文提交原句直接当成概括",async()=>{
 const {chineseSummary}=await import("./timeline-language.mjs");
 const reviewed=JSON.parse(await readFile(new URL("./timeline-zh.json",import.meta.url),"utf8"));
 for(const title of [...Object.values(reviewed),chineseSummary("Fix stale cache","Fix stale cache"),chineseSummary("Unclassified","Unclassified")]){
   assert.match(title,/[一-龥]/);
 }
});

const outcomeArchive=()=>chronicle(catalog.from,edition.map(r=>r.displayDate).filter(Boolean).sort().at(-1));
test("工程摘要全页去重，逐条文案与已审核分组一致",()=>{
 const {entries}=outcomeArchive();

 const seen=new Map(), published=new Set();
 for(const row of entries){
  for(const text of [row.title,row.related].filter(Boolean)){
   const key=text.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu,"");
   assert.ok(!seen.has(key),row.date+" 与 "+seen.get(key)+" 重复："+text);
   assert.doesNotMatch(text,/\d\s*月\s*\d+\s*日|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/);
   assert.doesNotMatch(text,/(?:国际服|国服)：.*\d+ 项|(?:信条|终幕|轮换).*(?:加成|百分点|[%％]|火焰|冰冻|毒素|磁力|辐射|电击|冲击)/);
   seen.set(key,row.date);
   published.add(text);
  }
 }
 for(const group of edition)assert.ok(published.has(group.title),group.title);
});

test("逐笔文案与已收录来源一一对应，过滤项单独计数",async()=>{
 const load=name=>readFile(new URL("./docs/data/"+name+".json",import.meta.url),"utf8").then(JSON.parse);
 const {groups:copy,additions}=catalog,snapshot=await load("timeline");
 const {publicText}=await import("./publish-snapshot.mjs");
 assert.equal(Object.keys(copy).length,edition.length);
 const order=new Set(),titles=new Set();
 let omitted=0;
 for(const group of [...edition,null]){
  const rows=group?copy[group.title]:additions;
  if(group)assert.equal(rows.length,group.sources.length);
  for(const row of rows){
   if(typeof row==="string"){
    assert.ok(["定时同步","状态快照","缺少信息","例行维护","未收录"].includes(row));omitted++;continue;
   }
   const [project,stage,position,kind,title]=row;
   if(group)assert.ok(group.projects.includes(project));
   assert.match(project,/^Ws-Web(?:-[a-z0-9-]+)?$/);
   assert.ok(phases[stage-1]);
   assert.ok(!order.has(position));order.add(position);
   assert.match(kind,/^[一-龥]{2}$/);
   assert.equal(publicText(title),title);
   assert.match(title,/[一-龥]/u);
   assert.ok(title.length<=30,title);
   assert.doesNotMatch(title,/。$|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d+\s*月\s*\d+\s*日|同步信条|同步物品译名采集|同步市场物品数据|(?:信条|终幕).*(?:加成|属性|[%％])/);
   const key=title.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu,"");
   assert.ok(!titles.has(key),title);titles.add(key);
  }
 }
 assert.doesNotMatch(JSON.stringify(copy),/[a-f0-9]{40}|https?:\/\/|\.local[\\/]/);
 const log=reviewedJournal();
 assert.deepEqual(log,snapshot);
 assert.equal(log.entries.length,1328);
 assert.equal(log.entries.length,titles.size);
 assert.equal(log.entries.length+omitted,edition.reduce((n,x)=>n+x.sources.length,0)+additions.length);
 assert.ok(log.entries.filter(r=>/信条|终幕/.test(r.title)).length<=1);
});

test("展示时间从五月一日连续覆盖，阶段递进、同日项目唯一、项目内保留先后顺序",async()=>{
 const load=name=>readFile(new URL("./docs/data/"+name+".json",import.meta.url),"utf8").then(JSON.parse);
 const log=await load("timeline");
 const slots=[...Object.values(catalog.groups).flat(),...catalog.additions];
 const ranks=new Map(slots.filter(Array.isArray).map(row=>[row[4],row[2]]));
 assert.equal(log.from,"2026-05-01");
 assert.equal(log.to,"2026-12-27");
 assert.equal(new Set(log.entries.map(r=>r.project)).size,17);
 assert.deepEqual(arrangeJournal(log,slots.reverse()).entries,log.entries);
 assert.deepEqual([...new Set(log.entries.map(r=>r.phase))],phases.map(p=>p.id));
 const dates=everyDay(log.from,log.to),last=new Map();
 assert.deepEqual([...new Set(log.entries.map(r=>r.date))],dates);
 for(const date of dates){
  const rows=log.entries.filter(r=>r.date===date);
  assert.equal(new Set(rows.map(r=>r.project)).size,rows.length,date);
  assert.equal(new Set(rows.map(r=>r.phase)).size,1,date);
  for(const r of rows){
   const key=r.project+":"+r.phase;
   const rank=ranks.get(r.title);
   assert.ok(rank>(last.get(key)??-1),r.title);last.set(key,rank);
  }
 }
});

test("只展示当前快照准入的文案，未编排和单日多阶段均不丢计数",()=>{
 const day="2026-05-01",input={from:day,to:day,entries:[{title:"甲",covered:1},{title:"乙",covered:2}]};
 const a=["Ws-Web",1,1,"架构","定义榜单模块"],b=["Ws-Web",3,2,"功能","实现榜单查询"];
 const malformed={...catalog,groups:{...catalog.groups,[edition[0].title]:[]}};
 assert.throws(()=>reviewedJournal(malformed),/来源数量不符/);
 assert.deepEqual(reviewedJournal({...catalog,groups:{...catalog.groups,unreviewed:[b]}}),reviewedJournal());
 const log=arrangeJournal(input,[b,"例行维护",a]);
 assert.deepEqual(log.entries.map(x=>x.title),[a[4],b[4]]);
 assert.equal(log.omitted,1);
 assert.ok(log.entries.every(x=>x.date===day));
});

test("工程摘要逐条覆盖，跨站维护只出现一次，轮换里程碑分开编排",async()=>{
 const snapshot=JSON.parse(await readFile(new URL("./docs/data/timeline.json",import.meta.url),"utf8"));
 const {from,to,entries}=outcomeArchive();
 assert.equal(from,"2026-05-01");
 assert.deepEqual(journalStats(snapshot.entries),snapshot.summary);
 const ids=edition.flatMap(r=>r.sources);
 assert.ok(ids.every(id=>/^[a-f0-9]{64}$/.test(id)));
 assert.equal(ids.length,new Set(ids).size);
 assert.equal(entries.reduce((n,r)=>n+r.covered,0),ids.length);
 const dates=everyDay(from,to);
 assert.deepEqual([...new Set(entries.map(r=>r.date))],dates);
 for(const day of dates){
  const rows=entries.filter(r=>r.date===day);
  const projects=rows.flatMap(r=>r.projects||[r.project]);
  assert.equal(projects.length,new Set(projects).size,day);
  assert.equal(new Set(rows.map(r=>r.phase)).size,1,day);
 }
 const rotations=entries.filter(r=>/信条|终幕/.test(r.title));
 assert.ok(rotations.length<=3&&rotations.some(r=>r.covered>=45));
 for(let i=1;i<rotations.length;i++)assert.ok(dates.indexOf(rotations[i].date)-dates.indexOf(rotations[i-1].date)>=28);
 assert.ok(entries.some(r=>r.projects?.includes("Ws-Web-map")&&r.projects.includes("Ws-Web-item")));
});

test("只归并同项目例行同步，轮换功能变更仍可单独展示",()=>{
 const row={project:"Ws-Web-assets",title:"同步信条／终幕轮换 2026-12-21。"};
 assert.equal(refreshSeries(row),"rotation");
 assert.equal(refreshSeries({...row,project:"Ws-Web-core"}),undefined);
 assert.equal(refreshSeries({...row,title:"调整信条／终幕轮换的读取策略。"}),undefined);
 assert.equal(new Set(edition.filter(x=>x.series).map(x=>x.series)).size,6);
});

test("未收录的本机更新保留来源，不带入其他公开记录",()=>{
 const items=[{project:"Ws-Web-assets",date:"2026-05-01",title:"同步信条／终幕轮换 2026-05-01。"}];
 const {entries}=chronicle("2026-05-01","2026-05-02",items);
 assert.equal(entries.length,1);
 assert.equal(entries[0].covered,1);
 assert.equal(entries[0].project,items[0].project);
});

test("世界状态自动摘要保留功能模块，去掉源快照的实时数量",()=>{
 const title=displayTitle("国际服：虚空裂缝 34→33 项、入侵（8 项）；国服：集团（9 项）。");
 assert.equal(title,"维护世界状态快照，整理国际服的虚空裂缝、入侵和国服的集团数据。");
 assert.equal(displayTitle("限制请求重试次数为 3 次。"),"限制请求重试次数为 3 次。");
});

test("编排后按来源改写主副记录，保留原分类和日期",()=>{
 const items=["甲","乙"].map((ref,i)=>({ref,project:"Ws-Web-assets",date:"2026-08-1"+i,title:"同步信条／终幕轮换 2026-08-1"+i+"。"}));
 const make=fn=>buildStory(items,"2026-05-01","2026-05-01",1,fn).groups[0].entries[0];
 const card=make(r=>"说明"+r.ref);
 assert.deepEqual(card,{...make(),title:"说明甲",related:"说明乙"});
});

test("公开页面不携带私人工作项、原始提交标识或英文占位概括",async()=>{
 const load=name=>readFile(new URL("./docs/data/"+name+".json",import.meta.url),"utf8").then(JSON.parse);
 assert.deepEqual((await load("work")).items,[]);
 const {entries}=await load("timeline");
 const fields=["date","kind","phase","project","title"];
 const files=await Promise.all(["progress.html","progress.mjs","commits.css"].map(name=>readFile(new URL("./docs/"+name,import.meta.url),"utf8")));
 for(const text of files)assert.doesNotMatch(text,/edition-label|date-note|展示版|技术方案含虚构内容|日期按开发阶段编排/);
 const {publicText}=await import("./publish-snapshot.mjs");
 for(const row of entries){
  assert.deepEqual(Object.keys(row).sort(),fields);
  for(const text of [row.title,row.related].filter(Boolean)){
   assert.equal(publicText(text),text);
   assert.match(text,/[一-龥]/u);
   assert.doesNotMatch(text,/待中文核对|待核对细节|\d{4}-\d{2}-\d{2}/);
  }
 }
});
test("六个阶段的直达链接逐笔匹配且完整覆盖时间轴",()=>{
 const {entries,summary}=reviewedJournal();
 assert.deepEqual([summary.total,summary.days,summary.projects],[1328,241,17]);
 assert.deepEqual(summary.counts,{foundation:50,data:159,features:287,ui:231,delivery:223,quality:378});
 const visited=new Set();
 for(const p of phases){
  const route=new URL(journalHref({metric:p.metric}),"https://example.org/board/");
  const metric=route.searchParams.get("metric");
  assert.equal(phaseForMetric(metric),p);
  const subset=filterJournal(entries,{metric});
  assert.equal(summary.counts[metric],subset.length);
  assert.deepEqual(subset,entries.filter(row=>row.phase===p.id));
  for(const row of subset){assert.ok(!visited.has(row));visited.add(row);}
 }
 assert.equal(visited.size,entries.length);
 assert.equal(filterJournal(entries,{metric:"missing"}).length,0);
 assert.throws(()=>journalStats([{phase:"missing"}]),/工程阶段/);
});
test("项目清单与阶段、提交类型的交叉筛选和搜索保持一致",async()=>{
 const {entries,summary}=reviewedJournal();
 const board=JSON.parse(await readFile(new URL("./docs/data/projects.json",import.meta.url),"utf8"));
 const projects=new Set(board.projects.map(p=>p.name)),kinds=new Set(entries.map(r=>r.kind));
 const latest=latestByProject(entries);
 assert.deepEqual(latestByProject([...entries].reverse()),latest);
 assert.equal(latest.size,summary.projects);
 assert.equal(Object.values(summary.byProject).reduce((s,n)=>s+n,0),entries.length);
 for(const name of Object.keys(summary.byProject))assert.ok(projects.has(name),name);
 for(const project of projects){
  const scope=new URL(journalHref({project}),"https://example.org/board/").searchParams;
  const results=filterJournal(entries,{project:scope.get("project")});
  assert.equal(results.length,summary.byProject[project]||0);
  assert.equal(latest.get(project),results.at(-1)?.date);
  assert.deepEqual(results,entries.filter(e=>e.project===project));
  const stats=journalStats(results);
  for(const {metric,id} of phases){
   const subset=filterJournal(entries,{metric,project});
   assert.equal(subset.length,stats.counts[metric]);
   for(const kind of kinds){
    assert.deepEqual(filterJournal(entries,{metric,project,kind}),results.filter(e=>e.phase===id&&e.kind===kind));
   }
  }
 }
 assert.deepEqual(filterJournal(entries,{query:"  trace    id  "}),entries.filter(r=>r.title.includes("Trace ID")));
 assert.equal(filterJournal(entries,{query:"不存在的记录"}).length,0);
 assert.equal(filterJournal(entries).length,summary.total);
});
test("文案调整保持日期和顺序，拒绝重复和缺失的日历位置",()=>{
 const {entries}=reviewedJournal();
 const changed=structuredClone(catalog);
 const title=changed.additions[0][4];
 changed.additions[0][4]="核对市场快照索引的版本";
 const after=reviewedJournal(changed);
 assert.deepEqual(after.entries,entries.map(r=>r.title===title?{...r,title:changed.additions[0][4]}:r));
 const ids=changed.calendar[changed.from];
 ids.push(ids[0]);
 assert.throws(()=>reviewedJournal(changed),/重复分配/);
 ids.pop();ids.pop();
 assert.throws(()=>reviewedJournal(changed),/不匹配/);
});
