import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
import {readFile,writeFile,rename,unlink,mkdir,rmdir} from "node:fs/promises";
import {resolve} from "node:path";
import {homedir} from "node:os";
import {chronicle} from "./chronicle.mjs";
import {journalStats} from "./docs/journal.mjs";
import {createHash,randomUUID} from "node:crypto";

const home=resolve(process.env.WS_MEMORY_ROOT||resolve(homedir(),"Documents/GitHub/Total-memory"));
const work=resolve(home,"collaboration/ws-dashboard/work-items.json");
const lock=resolve(home,"collaboration/ws-dashboard/.write-lock");
const projectCatalog=resolve(home,"registry/projects.json");
const kinds=new Set(["task","backlog","plan","requirement"]), states=new Set(["todo","doing","blocked","review","done"]);
const hash=b=>'"'+createHash("sha256").update(b).digest("hex")+'"';
let queue=Promise.resolve(), rebuilding=false;
function validDay(s){const d=new Date(s+"T00:00:00Z");return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
const str=(x,n)=>typeof x==="string"&&[...x].length<=n;
const fields=["id","project","kind","state","title","detail","source","updated"];
export function validWork(data,projects){
 if(!data||data.version!==1||!Array.isArray(data.items)||data.items.length>2000)throw new Error("台账格式无效");
 const seen=new Set();
 const update=data.items.map(i=>{
  if(!i||!str(i.id,85)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(i.id)||seen.has(i.id)||!projects.has(i.project)||!kinds.has(i.kind)||!states.has(i.state)||!str(i.title,180)||!i.title.trim()||!str(i.detail,2000)||!str(i.source,230)||!str(i.updated,10)||!validDay(i.updated)||["next","evidence"].some(k=>k in i&&!str(i[k],500)))throw new Error("工作项无效，请核对项目、分类、状态和标题");
  seen.add(i.id);return {...i};
 });return {version:1,items:update};
}
export async function catalogView(board, strict=false){
 const rows=JSON.parse(await readFile(projectCatalog,"utf8")).entries.filter(p=>p.scope==="managed_application");
 const catalog=new Map(rows.map(p=>[p.id,p]));
 if(catalog.size!==board.projects.length)throw Error("项目清单有差异，请核对登记与看板布局");
 for(const p of board.projects){
   const entry=catalog.get(p.id);
   if(!entry)throw Error("未登记的项目");
   const status=entry.development_state==="redesign_candidate"?"planning":entry.development_state;
   if(strict&&(entry.name!==p.name||status!==p.status||p.tasks.length))throw Error("项目身份、状态由登记维护，任务请从工作台账修改");
   p.name=entry.name;p.status=status;
 }
 return board;
}
export async function handleMemory(req,res,{origin,send,err,body}){
 const path=new URL(req.url,origin).pathname;
 if(path==="/api/timeline"){
  if(req.method==="POST"){
   if(req.headers.origin!==origin||req.headers["x-ws-editor"]!=="1")return err(res,403,"只允许本机请求重建");
   if(rebuilding)return err(res,409,"开发进程正在重建");
   rebuilding=true;
   try{
    await promisify(execFile)(process.execPath,[fileURLToPath(new URL("./timeline.mjs",import.meta.url))],{encoding:"utf8",maxBuffer:1024*1024,timeout:90000,windowsHide:true});
    return send(res,200,JSON.stringify({ok:true}));
   }catch{return err(res,500,"历史重建未完成；请在本地运行 npm run timeline 查看详情。");}
   finally{rebuilding=false;}
  }
  if(req.method!=="GET")return err(res,405,"历史只读");
  try{
    const log=JSON.parse(await readFile(new URL("./.local/timeline.json",import.meta.url),"utf8"));
    const params=new URL(req.url,origin).searchParams;
    const {from,to}=log;
    if(params.get("view")==="commits"||params.get("summary")==="1"){
     const {localJournal}=await import("./commit-log.mjs");
     const journal=localJournal(log);
     const result=params.get("summary")==="1"?{from,to,...journalStats(journal.entries)}:journal;
     return send(res,200,JSON.stringify(result));
    }
    const {entries}=chronicle(from,to,log.entries);
    return send(res,200,JSON.stringify({from,to,entries,latest:log.entries.slice(0,5).map(({project,date,title})=>({project,date,title})),generated:log.generated,distributed:true}));
  }
  catch{return err(res,404,"尚未生成本机历史，请先 npm run timeline");}
 }
 if(path!=="/api/work")return false;
 if(req.method==="GET"){
  try{
   const data=await readFile(work), etag=hash(data);
   validWork(JSON.parse(data),new Set(JSON.parse(await readFile(projectCatalog,"utf8")).entries.filter(p=>p.scope==="managed_application").map(p=>p.id)));
   if(req.headers["if-none-match"]===etag)return send(res,304,undefined,{ETag:etag});
   return send(res,200,data,{ETag:etag});
  }catch{return err(res,503,"未找到本机 Total-memory 开发台账");}
 }
 if(req.method!=="PUT")return err(res,405,"不支持此操作");
 if(req.headers.origin!==origin||req.headers["x-ws-editor"]!=="1"||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return err(res,403,"只接受本地编辑器保存");
 let data;
 try{data=JSON.parse(await body(req));}catch(e){return err(res,400,e.message);}
 const write=async()=>{
  try{await mkdir(lock);}
  catch(e){if(e.code==="EEXIST")return err(res,409,"Codex 或看板正在保存协作区，请稍后重试。");throw e;}
  try{
  const old=await readFile(work);
  if(req.headers["if-match"]!==hash(old))return err(res,409,"Total-memory 已有新版本，当前草稿未覆盖，请刷新对照后再保存。");
  const registry=JSON.parse(await readFile(projectCatalog,"utf8")), projects=new Set(registry.entries.filter(p=>p.scope==="managed_application").map(p=>p.id));
  const original=new Map(JSON.parse(old).items.map(r=>[r.id,r.project]));
  if(data?.items instanceof Array && data.items.some(r=>original.has(r?.id)&&original.get(r.id)!==r.project))return err(res,409,"已有 ID 不能更改所属项目");
  let text;try{text=JSON.stringify({...JSON.parse(old),...validWork(data,projects)},null,2)+"\n";}catch(e){return err(res,400,e.message);}
  const temp=work+".dashboard-"+randomUUID()+".tmp";
  try{await writeFile(temp,text,{flag:"wx"});if(hash(await readFile(work))!==hash(old))return err(res,409,"协作区已有外部改动，当前草稿未覆盖。");await rename(temp,work);}finally{await unlink(temp).catch(()=>{});}
  return send(res,200,text,{ETag:hash(text)});
  }finally{await rmdir(lock);}
 };
 const next=queue.then(write);queue=next.catch(()=>{});return next;
}
