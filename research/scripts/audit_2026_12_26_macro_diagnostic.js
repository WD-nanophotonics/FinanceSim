// Exploratory archive-only macro diagnostics. No new predictions or source authentication.
const fs=require('fs');
const paths=["research/weekly/2026-11-28-verification.json","research/weekly/2026-12-05-verification-correction01.json","research/weekly/2026-12-12-verification.json","research/weekly/2026-12-19-verification.json","research/weekly/2026-12-26-verification-correction01.json"];
function diagnostic(inputs){
 const arms=["llm","statistical","hybrid"], mean=x=>x.reduce((a,b)=>a+b,0)/x.length, check=(x,msg)=>{if(!x)throw Error(msg)}, out=[];
 for(const {path,data} of inputs)for(const r of data.rows){
  if((r.group??r.cohort)!=="A"||!["verified","verified_observational","scored"].includes(r.status))continue;
  const y=r.actual_change??r.actual??r.y, event=r.event??r.event_positive;
  check(Number.isFinite(y)&&[0,1].includes(event)&&event===Number(y>0),r.id+" event");
  const family=/claim/i.test(r.id)?"claims":/wei/i.test(r.id)?"WEI":r.unit==="binary_0or1"||/hike|fomc|boe|ecb|boj/i.test(r.id)?"policy": "other_macro";
  const row={week:path.match(/\d{4}-\d{2}-\d{2}/)[0],id:r.id,unit:r.unit,y,event,family,arms:{}};
  for(const a of arms){const q=r.scores?.[a]??r.arms?.[a],f=r.forecasts?.[a];const p=q.p??q.prob??q.prob_positive??f?.prob_positive,point=q.point??q.point_change??f?.point_change,covered=q.intervals?.["80"]?.covered??q.covered80??q.covered??q.coverage80;
   check(Number.isFinite(p)&&p>=0&&p<=1&&Number.isFinite(point)&&[0,1,true,false].includes(covered),r.id+" "+a+" schema");
   const brier=(p-event)**2,err=y-point;check(Math.abs(q.brier-brier)<1.1e-6,r.id+" brier");check(Math.abs((q.abs_error??q.ae??Math.abs(q.error))-Math.abs(err))<1.1e-6,r.id+" point");
   row.arms[a]={p,point,brier,err,coverage80:Number(covered)};
  }out.push(row);
 }
 const summarize=rs=>({n:rs.length,positive:rs.filter(r=>r.event===1).length,ties:rs.filter(r=>Math.abs(r.y)<1e-10).length,arms:Object.fromEntries(arms.map(a=>[a,{mean_p:mean(rs.map(r=>r.arms[a].p)),brier:mean(rs.map(r=>r.arms[a].brier)),coverage80:mean(rs.map(r=>r.arms[a].coverage80)),per_unit:Object.fromEntries([...new Set(rs.map(r=>r.unit))].map(u=>{const arows=rs.filter(r=>r.unit===u);return [u,{n:arows.length,mae:mean(arows.map(r=>Math.abs(r.arms[a].err))),bias_actual_minus_forecast:mean(arows.map(r=>r.arms[a].err))}]}))}]))});
 const weeks=[...new Set(out.map(r=>r.week))], byWeek=weeks.map(w=>({week:w,...summarize(out.filter(r=>r.week===w))}));
 const baseline=[];let pos=0,n=0;for(const w of weeks){const rs=out.filter(r=>r.week===w),p=(pos+1)/(n+2);baseline.push({week:w,p,n:rs.length,brier:mean(rs.map(r=>(p-r.event)**2))});pos+=rs.reduce((s,r)=>s+r.event,0);n+=rs.length;}
 const nonTies=out.filter(r=>Math.abs(r.y)>1e-10);
 return {rows:out,all:summarize(out),nonzero_sensitivity:summarize(nonTies),by_family:Object.fromEntries([...new Set(out.map(r=>r.family))].map(f=>[f,summarize(out.filter(r=>r.family===f))])),by_week:byWeek,exploratory_past_week_pooled_laplace_baseline:{weeks:baseline,weighted_brier:baseline.reduce((s,r)=>s+r.n*r.brier,0)/n,warning:"Retrospective diagnostic; no proof that prior settlement archive was available by next forecast origin; not frozen, not a replacement model."},paired_equal_week_brier_difference_hybrid_minus_llm:mean(byWeek.map(w=>w.arms.hybrid.brier-w.arms.llm.brier))};
}
const input=paths.map(path=>({path,data:JSON.parse(fs.readFileSync(path,'utf8'))}));
const r=diagnostic(input);if(JSON.stringify(r)!==JSON.stringify(diagnostic(input)))throw Error('nonrepeat');console.log(JSON.stringify(r,null,2));
