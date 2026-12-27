import {spawnSync} from "node:child_process";
const known = [
 [/cert-renew|deploy_cert/i,"腾讯云证书续期"],[/purge_tencent_cdn/i,"腾讯云 CDN 缓存维护"],
 [/build_worldstate/i,"世界状态快照生成"],[/build_aux_state|build_wfwiki_state|ws-intl-(en|zh)\.json/i,"国际服辅助状态数据"],[/harvest_aux_i18n|aux-i18n-harvest/i,"辅助状态词库采集"],
 [/build_drops_index|drops-index|drop.table/i,"掉落表索引"],[/gen_cn_solnodes|fetch_null00_cn/i,"国服节点资料"],[/fetch_tenet_coda|tenet-coda/i,"信条／终幕轮换采集"],
 [/build_arb_baseline|arbys|arbitration|仲裁/i,"仲裁赛道与效率基线"],[/auction_dict/i,"拍卖词库"],[/fetch_avg_prices|prices\.json/i,"市场均价计算"],[/cache_item_icons|harvest_wiki_icons/i,"物品缩略图工具"],[/build_wm_items|wm-items/i,"市场物品目录"],[/harvest_item_i18n|wf-translations|gen_i18n|wf-i18n|gen_wf_translation/i,"游戏物品中文译名"],[/harvest_pinyin|pinyin/i,"物品拼音检索"],[/lookup_names/i,"游戏名称匹配"],[/gen_solnodes|solnodes/i,"星图节点索引"],
 [/cloudflare-worker-wm\/edgeone-function/i,"市场边缘网关"],[/cloudflare-worker-wm\/worker/i,"市场 Worker 网关"],[/cloudflare-worker\/worker/i,"世界状态与调度 Worker"],[/wrangler\.toml/i,"Worker 部署参数"],[/anchorprobe/i,"日志时间锚点检查"],[/cloudflare-worker[^/]*\/README/i,"网关使用说明"],
 [/leaderboard-sync.*speedrun|speedrun.*(?:mapping|reference)/i,"Speedrun.com 对应表"],[/leaderboard-sync|hidden-list/i,"榜单同步工具与隐藏项"],[/eidolon[-_]macro|夜灵.*宏/i,"夜灵宏赛道记录"],[/eidolon|夜灵/i,"夜灵捕获与分榜"],[/disruption|中断/i,"中断赛道成绩"],[/defense|防御/i,"防御赛道成绩"],[/survival|生存/i,"生存赛道成绩"],[/ptaker|profit-taker/i,"大蜘蛛赛道成绩"],[/archon|执刑官/i,"执刑官赛道"],[/spy|间谍/i,"间谍任务榜单"],[/capture|捕获/i,"捕获赛道"],[/exterminate|歼灭/i,"歼灭赛道"],[/defection|叛逃/i,"叛逃赛道"],[/excavation|挖掘/i,"挖掘赛道"],[/plague|瘟疫/i,"瘟疫之星赛道"],[/junction|接合/i,"接合点赛道"],[/leaderboard|hall-of-fame/i,"主站榜单目录"],[/challenge|挑战/i,"特殊挑战入口与成绩"],[/search|track-finder/i,"赛道搜索"],[/upload|submission/i,"成绩投稿入口"],[/notic[eé]|announcement/i,"规则提醒与公告"],[/about|credits/i,"关于本站和团队说明"],[/profile|player|players/i,"玩家档案"],[/^CNAME$/i,"站点自定义域名"],[/^LICENSE/i,"仓库许可文件"],[/^README/i,"项目使用说明"],[/styles?|\.css$/i,"站点布局和视觉样式"],[/^index\.html$/i,"主站首页"],[/nav|toolbar|header|footer/i,"共享导航和页面入口"],[/\.github\/|config.*(?:yml|json)|edgeone\.json/i,"构建和部署配置"],[/picture|assets|\.svg$|\.webp$/i,"页面图标与视觉资源"],[/^data\//i,"赛道或站点数据"],[/\.html$/i,"业务页面"],[/\.js$/i,"网页交互逻辑"],[/\.py$|\.mjs$/i,"维护脚本"],[/\.md$/i,"项目说明"]
];
function classify(path){return known.find(([r])=>r.test(path))?.[1];}
const junk=/__pycache__|\.pyc$|(?:^|\/)\.DS_Store$|\.lock$/i;
export function dateSubject(s){
 return /^\s*(?:v?\d{4}[-./]\d{1,2}[-./]\d{1,2}(?:\s+(?:#?\d+|update|sync))?|v?[\d.]+)\s*$/i.test(s);
}
export function statusEvidence(folder,hashes,mode){
 if(!hashes.length)return new Map();
 const run=spawnSync("git",["-c","core.quotePath=false","-C",folder,"diff-tree","--stdin","--root","-r","--no-renames",mode],{input:hashes.join("\n")+"\n",encoding:"utf8",maxBuffer:10*1024*1024,windowsHide:true});
 const output=new Map();if(run.status!==0)return output;
 let ref;
 for(const s of run.stdout.split(/\r?\n/)){
  if(/^[a-f0-9]{40,64}$/i.test(s)){ref=s;output.set(ref,[]);}
  else if(ref&&s.includes("\t"))output.get(ref).push(s.split("\t"));
 }
 return output;
}
export function summarizeChange(status,stats=[],used=new Set()){
 if(!status?.length)return "保留这次历史维护记录；没有足够信息说明具体变更。";
 const buckets=new Map(), amounts=new Map();let modules=0;
 for(const [add,del,path] of stats){
  if(!path||junk.test(path))continue;
  const label=classify(path)||"项目文件";const i=amounts.get(label)||[0,0];
  i[0]+=Number(add)||0;i[1]+=Number(del)||0;amounts.set(label,i);
 }
 for(const [st,path] of status){
  if(!path||junk.test(path)||/\/?\.gitignore$/i.test(path))continue;
  modules++;
  const dimension=classify(path)||"项目文件";
  const key=st==="A"?"新增":st==="D"?"移除":"更新";
  if(!buckets.has(key))buckets.set(key,new Map());
  const b=buckets.get(key);b.set(dimension,(b.get(dimension)||0)+1);
 }
 if(!buckets.size)return "调整仓库的文件管理规则，未记录产品功能变更。";
 const by=label=>(amounts.get(label)||[0,0]).reduce((a,b)=>a+b);
 const out=[];
 for(const [verb,b] of buckets){
  const names=[...b.keys()].sort((a,c)=>by(c)-by(a)||b.get(c)-b.get(a));
  const trim=names.slice(0,3);
  out.push(verb+trim.join("、")+(names.length>3?"等内容":""));
 }
 let title=out.join("；")+"。";
 if(used.has(title)){
  const ranked=[...amounts].sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]);
  if(ranked.length){
   const [module,[plus,minus]]=ranked[0];
   const scope=plus&&minus?"增补 "+plus+" 行，替换或删减 "+minus+" 行":plus?"增补 "+plus+" 行":minus?"删减 "+minus+" 行":"更新文件内容";
   title=title.slice(0,-1)+"，本次以"+module+"为主（"+scope+"）。";
  }else if(modules>1)title=title.slice(0,-1)+"，涉及 "+modules+" 个文件。";
 }
 return title;
}

const statePath=/^data\/ws-(?:cn|intl)-(?:zh|en|null00)\.json$/;
const fields=[
 ["fissures","虚空裂缝"],["invasions","入侵"],["alerts","警报"],["sortie","突击"],
 ["archonHunt","执刑官猎杀"],["voidTrader","虚空商人"],["bounties","赏金"],["bountyBoard","赏金面板"],
 ["cycles","开放地形周期"],["events","活动"],["nightwave","午夜电波"],["duviriCircuit","双衍王境回路"],
 ["weeklyChallenges","每周挑战"],["dailyDeals","每日特惠"],["news","公告"],["archimedea","地脉深层"],["descents","下降"],
 ["calendar","日历"],["syndicates","集团"],["globalUpgrades","全服加成"],["varzia","瓦尔齐娅轮换"]
];
const ignoreClock=/^(timestamp|time|eta|seconds|remaining|expiresin|startstring|endstring|countdown|buildlabel)$/i;
function content(v){
 if(Array.isArray(v))return v.map(content);
 if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).filter(([k])=>!ignoreClock.test(k)).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,content(x)]));
 return v;
}
function batchBlobs(folder,requests){
 if(!requests.length)return new Map();
 const run=spawnSync("git",["-C",folder,"cat-file","--batch"],{input:requests.join("\n")+"\n",maxBuffer:65*1024*1024,windowsHide:true});
 const out=new Map();
 if(run.status!==0||!run.stdout)return out;
 const b=run.stdout;let offset=0;
 for(const req of requests){
  const end=b.indexOf(10,offset);if(end===-1)break;
  const m=b.subarray(offset,end).toString("ascii").match(/^[0-9a-f]+ blob (\d+)$/i);
  offset=end+1;if(!m)continue;
  const size=Number(m[1]);if(size<0||offset+size>b.length)break;
  try{out.set(req,JSON.parse(b.subarray(offset,offset+size).toString("utf8").replace(/^\uFEFF/,"")));}catch{}
  offset+=size+1;
 }
 return out;
}
export function describeStateChanges(folder,changed){
 const getters=new Map(), requests=[];
 for(const [ref,list] of changed){
  const names=new Set(list.filter(([,path])=>statePath.test(path||"")).map(([,path])=>path));
  if(!names.size||!/^[a-f0-9]{40,64}$/i.test(ref))continue;
  const paths=[];
  for(const prefix of ["intl","cn"]){const p=["zh","en","null00"].map(l=>"data/ws-"+prefix+"-"+l+".json").find(n=>names.has(n));if(p){paths.push([prefix,p]); requests.push(ref+"^:"+p,ref+":"+p);}}
  getters.set(ref,paths);
 }
 const blobs=batchBlobs(folder,requests), reports=new Map();
 for(const [ref,paths] of getters){
  const sections=[];
  for(const [realm,p] of paths){
   const before=blobs.get(ref+"^:"+p),after=blobs.get(ref+":"+p);
   if(!before||!after||Array.isArray(after))continue;
   const shifts=[];
   for(const [key,label] of fields){
    const a=before[key],b=after[key];
    if(a===undefined&&b===undefined)continue;
    if(JSON.stringify(content(a))===JSON.stringify(content(b)))continue;
    if(Array.isArray(a)&&Array.isArray(b)&&a.length!==b.length){shifts.push({rank:1,copy:label+" "+a.length+"→"+b.length+" 项"});continue;}
    if(Array.isArray(b)){shifts.push({rank:2,copy:label+"（"+b.length+" 项）"});continue;}
    shifts.push({rank:3,copy:label});
   }
   shifts.sort((a,b)=>a.rank-b.rank);
   if(shifts.length)sections.push((realm==="intl"?"国际服：":"国服：")+shifts.slice(0,3).map(x=>x.copy).join("、"));
  }
  if(sections.length)reports.set(ref,sections.join("；")+"。");
  else if(paths.length)reports.set(ref,"同步"+(paths.length===2?"两服":paths[0][0]==="intl"?"国际服":"国服")+"状态快照；未发现活动条目变化。");
 }
 return reports;
}
