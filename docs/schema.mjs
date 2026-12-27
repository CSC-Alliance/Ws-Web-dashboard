export const statuses = { active: "开发中", planning: "规划中", paused: "暂停主动开发" };
export const categories = { site: "站点", tool: "工具", infra: "数据与基础设施", knowledge: "知识库" };
export const priorities = { "": "未设优先级", high: "P1 · 优先", normal: "P2 · 常规", low: "P3 · 可稍后" };
export const taskStates = { todo: "待办", doing: "进行中", blocked: "受阻", done: "完成" };
const id = v => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const txt = (x, max) => typeof x === "string" && x.length <= max;
const date = x => x === "" || (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x);
export const safeLink = value => {
  try { const u = new URL(value); return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password; }
  catch { return false; }
};
const list = (x,n) => Array.isArray(x) && x.length <= n;
const obj = x => x !== null && typeof x === "object" && !Array.isArray(x);
const require = (ok,msg) => { if (!ok) throw new Error(msg); };
export function validate(d) {
  require(obj(d) && d.version === 1 && date(d.updated) && list(d.projects,500) && list(d.relations,1000), "看板文件格式不正确");
  const ids = new Set(), nums = new Set();
  for (const p of d.projects) {
    require(obj(p) && id(p.id) && !ids.has(p.id) && Number.isInteger(p.number) && p.number > 0 && !nums.has(p.number), "项目 ID 或编号无效或重复");
    ids.add(p.id); nums.add(p.number);
    const n = "项目 #" + p.number + "：";
    require(txt(p.name,100) && p.name.trim() && Object.hasOwn(categories,p.category) && Object.hasOwn(statuses,p.status), n+"名称、类型或状态无效");
    require(txt(p.summary,500) && txt(p.focus,500) && txt(p.next,500) && date(p.updated) && Object.hasOwn(priorities,p.priority), n+"描述、日期或优先级无效");
    require(list(p.tags,14) && p.tags.every(x=>txt(x,32) && x.trim()),n+"标签无效");
    require(list(p.links,20) && p.links.every(x=>obj(x) && txt(x.label,80) && x.label.trim() && txt(x.url,600) && safeLink(x.url)),n+"链接需使用 HTTP 或 HTTPS");
    const seen = new Set();
    require(list(p.tasks,150) && p.tasks.every(t=>{
      if (!obj(t) || !id(t.id) || seen.has(t.id) || !txt(t.title,180) || !t.title.trim() || !Object.hasOwn(taskStates,t.state) || !date(t.due)) return false;
      seen.add(t.id); return true;
    }),n+"任务无效");
  }
  const links = new Set();
  require(d.relations.every(r=>{
    if (!obj(r) || !id(r.id) || links.has(r.id) || !ids.has(r.from) || !ids.has(r.to) || r.from === r.to || !["live","planned"].includes(r.state) || !txt(r.label,140) || !r.label.trim()) return false;
    links.add(r.id); return true;
  }),"关系无效：项目必须存在，不能指向自己");
  return d;
}
