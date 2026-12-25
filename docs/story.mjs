import {everyDay} from "./chronology.mjs";
export const phases=[
 {id:"foundation",label:"立项与底座",desc:"先建立主站的数据编排与入口，明确项目边界，再拆出可独立迭代的站点。"},
 {id:"data",label:"数据管线与共享资产",desc:"把翻译、图标、世界状态和行情整理成可复用的输入，下游无需各自重复维护。"},
 {id:"product",label:"核心工具落地",desc:"接通榜单、物品、遗物、地图、日志等常用工作流，形成可独立使用的功能。"},
 {id:"experience",label:"交互与可用性迭代",desc:"从搜索、筛选、导航、分享和移动端着手，缩短高频操作路径。"},
 {id:"delivery",label:"跨站交付与发布治理",desc:"用发布契约、版本切换和回退处理多站点消费，降低更新牵连。"},
 {id:"quality",label:"校验与持续运营",desc:"围绕来源差异、回归、同步完整性和边界条件收紧质量，持续修正实际使用中的问题。"}
];
const clean=t=>t.replace(/^\s*\d{4}-\d{2}-\d{2}\s*[:：-]?\s*/u,"");
const isPlan=t=>/未核实|规划入口|产品总计划|暂停开发方向|迁移审计保留|(^|\s)(?:todo|proposal)(?:\b|:)/i.test(t);
const release=/发布immutable raw 发布 pointers|发布guarded 共享 runtime|迁移.*(?:workflow|工作流)|跨站.*(?:发布|同步)|Assets.*专用快照|发布指针|发布契约|版本指针|快照切换|同一发布|物品数据发布|一键发布|发布流程|部署|断点续传|KV.{0,8}(?:发布|同步)|原子切换|部署配置|批次发布|缓存策略|产物.*镜像|运行时回退/i;
const quality=/^(问题修复|修正|修复|纠正|修补|测试|回归|验证|校验|核对|防止|fix\b|test\b)|回归测试|幂等|误判|回归用例|重复记录比对|错误处理|核验|完整性|幂等|重试|退避|失败补跑/i;
const ui=/^(ui|ux|界面|交互|样式)\s*[:：]|动效|视觉|配色|对比度|响应式|布局|样式|键盘导航|移动端|无障碍|可读性|导航栏|界面|筛选控件|卡片设计|redesign|layout|tooltip/i;
const data=/图标联入资产公库|翻译表|(?:产物|单价|行情).*(?:生成|采集|聚合)|数据编排|快照(?:生成|抓取|聚合)|抓取管线|资产公库|市场均价计算|数据管线|版本化出处|增量采集|采集管线|本地化映射|译名.*(?:索引|字典)|翻译表|数据归一|数据规范|数据模型|构建字典|数据.*生产|(?:调整|修改|优化).*采集.*(?:处理|步骤|规则)|补齐.*翻译|补齐获取名录|数据合并|构建.*索引|来源映射/i;
const foundation=/^(?:调整[：:]\s*)?(?:init(?:ial commit)?\b|项目骨架|站点骨架|初始化仓库|建立主站|建立独立的浏览器日志核验|启动独立双语知识库)|独立页（从 Ws-Web 剥离|新增功能[：:]\s*站点骨架/i;
const routine=/^((?:同步市场物品数据[／/]掉落索引|同步信条[／/]终幕轮换|同步物品译名采集|同步wf-i18n\.json))\s+\d{4}-\d{2}-\d{2}[。.]?$/i;
const coreRoot=/建立主站数据编排|增加世界状态快照生成脚本|调整世界状态 Worker 的定时派发映射/i;
const opening=[
 [/^Init: Ws-Web EELOG 独立页/,"从主站拆出 EELOG 日志工作区，保留自包含的共享依赖。"],
 [/^Init: Ws-Web Item 独立页/,"将物品查询拆成独立站点，初版沿用主仓库的数据产物。"],
 [/^Init: Ws-Web Map 独立页/,"将地图工具拆成独立站点，连同共享依赖一起交付。"],
 [/^Init: Ws-Web World 独立页/,"拆分世界状态站点，经共享网关读取实时状态，移除旧的静态产物。"],
 [/^Initial commit: 遗物/,"搭建遗物工具首版，接通价格数据库、页面和自动化工作流。"],
 [/^init: Ws-Web 榜单/,"搭建本地榜单可视化编辑工具，仅依赖 Node 内置模块。"],
 [/^Init: 资产公库/,"建立共享资产公库，汇总市场与 Wiki 的 4,420 条物品图标索引。"],
 [/^调整：Initial EE.log verification console/,"搭建浏览器版 EE.log 核验工作区。"]
];
const syncTitles={
 "同步物品译名采集":"将新采集的物品译名同步到共享译名表。",
 "同步信条／终幕轮换":"维护世界状态页使用的信条与终幕轮换数据源。",
 "同步市场物品数据／掉落索引":"同步市场物品数据，更新对应的掉落索引。",
 "同步wf-i18n.json":"同步游戏译名文件。"
};
export function displayTitle(t){
 // World-state counts describe the source snapshot, not the editorial day.
 if(/^(国际服|国服)：/.test(t)&&/\d+ 项/.test(t)){
  const sections=t.replace(/。$/,"").split("；").map(section=>
   section.replace(/（\d+ 项）| \d+→\d+ 项/g,"").replace("：","的"));
  return "维护世界状态快照，整理"+sections.join("和")+"数据。";
 }
 const key=(routine.exec(t)?.[1]??t).replace("/","／");
 if(Object.hasOwn(syncTitles,key))return syncTitles[key];
 return opening.find(([rule])=>rule.test(t))?.[1]||t;}
export function inspect(r){
 const t=clean(r.title);
 if(routine.test(t))return {t,phase:5,metric:"",rank:3};
 if(isPlan(t))return {t,phase:5,metric:"",rank:5,planned:true};
 if(r.project==="Ws-Web-core"&&coreRoot.test(t))return {t,phase:0,metric:"data",rank:/建立主站/.test(t)?-2:/快照生成/.test(t)?-1:0};
 if(r.project==="Ws-Web-assets"&&/^Init[:：]/i.test(t))return {t,phase:1,metric:"data",rank:0};
 if(foundation.test(t))return {t,phase:0,metric:"",rank:/骨架/.test(t)?2:1};
 // One primary lane per entry; keep presentation/quality/release distinct even when a title spans several.
 if(quality.test(t)&&!/^(?:新增功能|完善|推出|加入|建立|启动)/.test(t))return {t,phase:5,metric:"quality",rank:1};
 if(release.test(t))return {t,phase:4,metric:"delivery",rank:/契约|指针|切换/.test(t)?0:1};
 if(ui.test(t))return {t,phase:3,metric:"ui",rank:/导航|全量改版|重做/.test(t)?0:1};
 if(data.test(t)||/-data$|-(?:core|assets)$/.test(r.project))return {t,phase:1,metric:data.test(t)?"data":"",rank:1};
 return {t,phase:2,metric:"",rank:1};
}
const capability=[
 ["board","Ws-Web",/榜单.*(?:录入|新增|显示|上线)|新增.*(?:赛道|榜单)|增加.*赛道/,"赛道与成绩榜单"],
 ["upload","Ws-Web-upload",/独立桌面发行入口|绑定实际主站|Windows 桌面端榜单编辑器|desktop.*(?:release|standalone)/i,"榜单桌面录入"],
 ["upload-review","Ws-Web-upload",/重复记录比对|人工裁决|中断恢复保护|reference protection and multi-record review/,"榜单重复记录与人工裁决"],
 ["item-farm","Ws-Web-item",/掉落查询|掉落反查|统一 Item 奖励池/,"物品掉落查询"],
 ["item-frames","Ws-Web-item",/普通战甲整套获取|普通战甲.*分件/,"战甲整套获取与分件"],
 ["item-png","Ws-Web-item",/分享图.*(?:实物素材|扫码回查)|支持实物素材|遗物精炼对照与分享图/,"获取清单分享图"],
 ["item-missing","Ws-Web-item",/Prime 缺件清单/,"圣装缺件清单"],
 ["item-riven","Ws-Web-item",/修正裂罅拍卖三正一负|拍卖.*总评级筛选/,"裂罅拍卖筛选"],
 ["log","Ws-Web-eelog",/EELOG 读取与历史管理|读取.*EE\.log/i,"日志读取与历史管理"],
 ["log-review","Ws-Web-eelog",/五类报告复盘|仲裁复盘的变慢|仲裁(?:复盘|检测).*回落/,"仲裁与战斗复盘"],
 ["log-profile","Ws-Web-eelog",/军械库图鉴\/指挥官漂泊者|profile 全量改版/i,"档案与军械库图鉴"],
 ["map-cycle","Ws-Web-map",/开放地图周期读取|循环数据走直连|开放地图.*计时/,"开放地图周期计时"],
 ["world-arbi","Ws-Web-world",/已校验的仲裁排程|统一World 仲裁排程/,"世界状态仲裁排程"],
 ["world-trader","Ws-Web-world",/vaultTrader 映射|瓦奇娄德/i,"虚空商人数据桥接"],
 ["3d","Ws-Web-3d-tilesets",/三维地图直达|3D.*(?:结构|地图|预览)/i,"三维地图直达"],
 ["3d-timer","Ws-Web-3d-tilesets",/仲裁排程 and reminders|仲裁排程.*提醒/,"仲裁排程与提醒"],
 ["price-chart","Ws-Web-price",/布林带.*十字线|折线图.*布林带/,"行情历史与区间图表"],
 ["price-grades","Ws-Web-price-data",/可分级物品等级拆分|avg_zero\/avg_max/,"可升级物品分级行情"],
 ["relic","Ws-Web-relic",/遗物搜索|Initial commit: 遗物/i,"遗物清单与查询"],
 ["relic-riven","Ws-Web-relic",/紫卡分析入口|裂罅分析入口/,"紫卡分析入口"],
 ["verify","Ws-Web-verifyeelog",/verification console|日志核验界面/i,"浏览器日志核验"],
 ["wiki","Ws-Web-wiki",/本地全文和参考资料阅读器|版本化出处与中文摘要/,"双语知识参考与出处"]
];
export const metrics=[
 {id:"features",label:"项功能完善",hint:"按项目下具名能力计数，同一能力多次迭代只算一项；不含规划。"},
 {id:"ui",label:"次 UI 升级",hint:"按以界面、交互或可用性为主的整理记录计；同项目同描述只算一次。"},
 {id:"data",label:"次数据建设",hint:"按明确涉及索引、快照、资产、采集或数据契约的主类更新计。"},
 {id:"delivery",label:"次交付改进",hint:"按明确涉及上线流程、跨站发布、缓存或回退的主类更新计。"},
 {id:"quality",label:"次质量加固",hint:"按明确涉及修错、回归、校验或完整性保护的主类更新计。"}
];
const norm=s=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,"");
function featureHits(r){
 return capability.filter(([,project,re])=>r.project===project&&!isPlan(r.title)&&re.test(r.title));
}
export function matchesMetric(r,id){
 return id==="features"?(r.features?.length??featureHits(r).length)>0:(r.metric??inspect(r).metric)===id;
}
export function countOutcomes(records){
 const counts=Object.fromEntries(metrics.map(m=>[m.id,0])), seen=new Set(), features=new Map();
 for(const r of records){
  const {metric,t,planned}={...inspect(r),...(r.metric===undefined?{}:{metric:r.metric})};
  if(planned)continue;
  const key=r.project+"\u0000"+norm(t);
  for(const [id,,,label] of (r.features?capability.filter(([id])=>r.features.includes(id)):featureHits(r)))features.set(id,label);
  if(metric&&!seen.has(key)){counts[metric]++;seen.add(key);}
 }
 counts.features=features.size;
 return {counts,features:[...features.values()]};
}
function ordered(rows){
 return [...rows].sort((a,b)=>a.rank-b.rank||a.r.date.localeCompare(b.r.date)||a.i-b.i);
}
export function buildStory(records,from,to,capacity=0,copyFor=()=>undefined){
 const days=everyDay(from,to), groups=days.map(date=>({date,entries:[]}));
 for(const [i,r] of records.entries()){
  if(!r||typeof r.title!=="string"||typeof r.project!=="string"||typeof r.date!=="string")throw Error("开发记录缺少必要字段");
 }
 const classified=[], routineSeries=new Map();
 for(const [i,r] of records.entries()){
  const x={r,i,...inspect(r),weight:1};
  const scheduled=routine.exec(x.t);
  if(scheduled&&!capacity){
   const key=r.project+":"+scheduled[1];
   if(routineSeries.has(key)){routineSeries.get(key).weight++;continue;}
   routineSeries.set(key,x);x.t=scheduled[1];
  }
  classified.push(x);
 }
 const streams=phases.map((p,n)=>({phase:p,rows:ordered(classified.filter(x=>x.phase===n)),slots:1})).filter(x=>x.rows.length);
 const begins=new Map();
 if(capacity){
  // Combine adjacent changes only within the same engineering phase and project.
  // Spread large project queues across the phase rather than leaving a repetitive tail.
  const flat=streams.flatMap(s=>{
   const queues=new Map(), result=[];
   for(const x of s.rows){
    if(!queues.has(x.r.project))queues.set(x.r.project,[]);
    queues.get(x.r.project).push(x);
   }
   const scheduled=[];
   for(const rows of queues.values())rows.forEach((entry,index)=>scheduled.push({entry,position:(index+0.5)/rows.length}));
   result.push(...scheduled.sort((a,b)=>a.position-b.position||a.entry.rank-b.entry.rank).map(x=>x.entry));
   return result;
  });
  let extra=Math.max(0,flat.length-capacity);
  const keep=[], prior=new Map();
  for(const x of flat){
   const key=x.phase+":"+x.r.project, last=prior.get(key);
   if(extra && last && last.weight===1 && last.metric===x.metric){
    last.more=x;last.weight++;extra--;prior.delete(key);
   }else{keep.push(x);prior.set(key,x);}
  }
  for(const [i,x] of keep.entries())emit(x,phases[x.phase].id,Math.floor(i*days.length/keep.length));
 }else if(classified.length<days.length){
  // The public selection is deliberately sparse; never invent updates to fill its empty days.
  const flat=streams.flatMap(stream=>stream.rows.map(x=>({x,id:stream.phase.id})));
  for(const [i,{x,id}] of flat.entries())emit(x,id,flat.length<=1?days.length-1:Math.round(i*(days.length-1)/(flat.length-1)));
 }else{
  // Give each chapter readable space and keep a full day inside one chapter.
  // A square-root weight tempers large chapters without asking chapters to fill days they can't support.
  for(let left=days.length-streams.length;left>0;left--){
   const eligible=streams.filter(s=>s.slots<s.rows.length);
   eligible.sort((a,b)=>Math.sqrt(b.rows.length)/b.slots-Math.sqrt(a.rows.length)/a.slots);
   eligible[0].slots++;
  }
  let offset=0;
  for(const {phase,rows,slots} of streams){
   for(const [i,x] of rows.entries())emit(x,phase.id,offset+Math.floor(i*slots/rows.length));
   offset+=slots;
  }
 }
 function emit(x,phase,slot){
  const d=groups[slot];
  const label=entry=>copyFor(entry.r)||displayTitle(entry.t);
  const title=!x.more&&x.weight>1?displayTitle(x.t).replace(/。$/,"")+"（合并 "+x.weight+" 条例行同步记录）。":label(x);
  const card={date:d.date,project:x.r.project,title,phase,metric:x.metric,features:featureHits(x.r).map(([id])=>id),covered:x.weight};
  if(capacity){
   card.actual=x.r.date;
   if(x.more){
    card.related=label(x.more);card.relatedDate=x.more.r.date;
    card.features=[...new Set([...card.features,...featureHits(x.more.r).map(([id])=>id)])];
   }
  }
  d.entries.push(card);
  if(!begins.has(phase))begins.set(phase,{id:phase,date:d.date,count:0});
  begins.get(phase).count++;
 }
 return {groups:groups.reverse(),chapters:[...begins.values()]};
}
