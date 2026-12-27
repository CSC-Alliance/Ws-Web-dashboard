import http from "node:http";
import { readFile, writeFile, rename, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { validate } from "./docs/schema.mjs";
import { handleMemory,catalogView } from "./memory-bridge.mjs";

const port = Number(process.env.WS_DASHBOARD_PORT || 4178);
const host = "127.0.0.1";
const origin = "http://" + host + ":" + port;
const dataFile = fileURLToPath(new URL("./docs/data/projects.json", import.meta.url));
const boardView=async()=>JSON.stringify(validate(await catalogView(JSON.parse(await readFile(dataFile,"utf8")))),null,2)+"\n";
const files = new Map([["/","index.html"],["/index.html","index.html"],["/styles.css","styles.css"],["/experience.css","experience.css"],["/app.mjs","app.mjs"],["/schema.mjs","schema.mjs"],["/data/projects.json","data/projects.json"],["/operations.mjs","operations.mjs"],["/progress.html","progress.html"],["/progress.mjs","progress.mjs"],["/story.mjs","story.mjs"],["/chronology.mjs","chronology.mjs"],["/flow.css","flow.css"],["/studio.css","studio.css"],["/edition.css","edition.css"],["/sector.css","sector.css"],["/ws-logo.png","ws-logo.png"],["/atlas.mjs","atlas.mjs"],["/galaxy.mjs","galaxy.mjs"],["/shell.mjs","shell.mjs"],["/data/timeline.json","data/timeline.json"],["/data/work.json","data/work.json"]]);
files.set("/commits.css","commits.css");
files.set("/journal.mjs","journal.mjs");
const types = {png:"image/png",html:"text/html; charset=utf-8", css:"text/css; charset=utf-8", mjs:"text/javascript; charset=utf-8", json:"application/json; charset=utf-8"};
const tag = raw => '"' + createHash("sha256").update(raw).digest("hex") + '"';
let writes = Promise.resolve();
function send(res, status, body, headers = {}) {
  res.writeHead(status, {"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    "Content-Type":types.json, ...headers});
  res.end(body);
}
const err = (res,status,error) => send(res,status,JSON.stringify({error}));
function body(req) {
  return new Promise((resolve,reject)=>{
    const chunks = []; let n=0;
    req.on("data",c=>{n+=c.length;if(n<=2000000) chunks.push(c);});
    req.on("end",()=> n>2000000 ? reject(new Error("数据超过 2 MB")) : resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error",reject);
  });
}
const server = http.createServer(async(req,res)=>{
  if(req.headers.host !== host+":"+port) return err(res,403,"请使用启动器提供的本机地址");
  try {
    const path=new URL(req.url,origin).pathname;
    if(path==="/api/work"||path==="/api/timeline")return await handleMemory(req,res,{origin,send,err,body});
    if(path==="/api/board") {
      if(req.method==="GET") {
        const current=await boardView(); return send(res,200,current,{ETag:tag(current)});
      }
      if(req.method!=="PUT") return err(res,405,"不支持此操作");
      if(req.headers.origin!==origin || req.headers["x-ws-editor"]!=="1" || !/^application\/json(?:;|$)/i.test(req.headers["content-type"]||"")) return err(res,403,"只接受本地编辑器保存");
      let parsed;
      try { parsed=await catalogView(validate(JSON.parse(await body(req))),true); }
      catch(e) { return err(res,400,e.message); }
      const save=async()=>{
        const current=await boardView();
        if(req.headers["if-match"]!==tag(current)) return err(res,409,"磁盘数据已被修改。先导出当前草稿，再刷新对照；没有覆盖文件。");
        const content=JSON.stringify(parsed,null,2)+"\n";
        const temp=dataFile+".dashboard-"+randomUUID()+".tmp";
        let wrote=false;
        try { await writeFile(temp,content,{flag:"wx"}); wrote=true; await rename(temp,dataFile); }
        finally { if(wrote) await unlink(temp).catch(()=>{}); }
        send(res,200,content,{ETag:tag(content)});
      };
      const next=writes.then(save); writes=next.catch(()=>{}); await next; return;
    }
    if(req.method!=="GET" && req.method!=="HEAD") return err(res,405,"此路径只读");
    const f=files.get(path); if(!f) return err(res,404,"未找到页面");
    const raw=await readFile(new URL("./docs/"+f,import.meta.url));
    return send(res,200,req.method==="HEAD"?undefined:raw,{"Content-Type":types[f.split(".").pop()]});
  } catch(e) {console.error(e.message);if(!res.headersSent) err(res,500,"请求未完成，请查看启动窗口。");else res.end();}
});
server.on("error",e=>{ console.error(e.code==="EADDRINUSE" ? "端口 "+port+" 已在使用。请打开已运行的看板，或设置 WS_DASHBOARD_PORT 后重试。" : e.message); process.exitCode=1; });
server.listen(port,host,()=>console.log("WS 项目看板｜本地编辑 "+origin+"/"));
