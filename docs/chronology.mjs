const DAY=86400000;
function epoch(value){
  const n=Date.parse(value+"T00:00:00Z");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==value)throw new Error("时间范围无效");
  return n;
}
export function everyDay(from,to){
  const a=epoch(from),b=epoch(to);
  if(b<a||(b-a)/DAY>5000)throw new Error("时间范围无效");
  return Array.from({length:(b-a)/DAY+1},(_,i)=>new Date(a+i*DAY).toISOString().slice(0,10));
}
export function spreadDays(records,from,to){
  const days=everyDay(from,to), groups=days.map(date=>({date,entries:[]}));
  const dateOrder=records.map((r,i)=>({r,i})).sort((a,b)=>a.r.date.localeCompare(b.r.date)||a.i-b.i);
  const stable=[];
  for(let i=0;i<dateOrder.length;){
    const date=dateOrder[i].r.date, perProject=new Map();
    do{const row=dateOrder[i++], key=row.r.project;(perProject.get(key)||perProject.set(key,[]).get(key)).push(row);}while(dateOrder[i]?.r.date===date);
    const slices=[...perProject.values()];
    const max=Math.max(...slices.map(rows=>rows.length));
    for(let j=0;j<max;j++)for(const rows of slices)if(rows[j])stable.push(rows[j]);
  }
  for(const [i,{r}] of stable.entries()){
    const slot=stable.length===1 ? days.length-1 : stable.length>=days.length ? Math.floor(i*days.length/stable.length) : Math.round(i*(days.length-1)/(stable.length-1));
    const data=groups[slot];
    data.entries.push({date:data.date,project:r.project,title:r.title});
  }
  return groups.reverse();
}
