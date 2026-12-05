// Read-only audit of archived records. Node.js, no network; run at repo root.
const fs=require('fs');
function audit(f,v,p,l){
 const arms=["llm","statistical","hybrid"],gs=["A","B","C"],mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
 const targets={...f.macro_forecasts,...f.market_forecasts,...f.risk_forecasts};
 const groups={},paired={};
 for(const g of gs){
  const rs=v.rows.filter(r=>r.group===g&&r.status==="verified");
  groups[g]={n:rs.length,arms:{}};
  for(const a of arms){
   const zs=rs.map(r=>{const t=targets[r.id].arms[a],pr=t.event_probability??t.prob_positive,y=r.actual,b=(pr-r.event)**2;
    if(Math.abs(b-r.scores[a].brier)>1e-10)throw Error("Brier mismatch "+r.id);
    const ints={};for(const q of [50,80,90]){const [lo,hi]=t["interval_"+q];ints[q]={covered:Number(lo<=y&&y<=hi),score:hi-lo+2/(1-q/100)*(Math.max(lo-y,0)+Math.max(y-hi,0))};}
    return {unit:r.unit,b,pr,event:r.event,error:y-t.point_change,ints};});
   const u={};for(const z of zs)(u[z.unit]??=[]).push(z);
   const brier=mean(zs.map(z=>z.b));if(Math.abs(brier-v.groups[g].strict[a].brier)>1e-10)throw Error("group mismatch");
   groups[g].arms[a]={brier,coverage:Object.fromEntries([50,80,90].map(q=>[q,zs.reduce((s,z)=>s+z.ints[q].covered,0)])),mean_event_probability:mean(zs.map(z=>z.pr)),event_rate:mean(zs.map(z=>z.event)),by_unit:Object.fromEntries(Object.entries(u).map(([unit,x])=>[unit,{n:x.length,mae:mean(x.map(z=>Math.abs(z.error))),signed_actual_minus_point:mean(x.map(z=>z.error)),interval_terms:Object.fromEntries([50,80,90].map(q=>[q,mean(x.map(z=>z.ints[q].score))]))}]))};
  }
  const weeks=l.groups.find(x=>x.group===g).source_weeks.map(x=>({week:x.week,n:x.n,hybrid_delta:x.arms.hybrid.brier-x.arms.statistical.brier,llm_delta:x.arms.llm.brier-x.arms.statistical.brier}));
  for(const [week,s] of [["2026-11-21/11-27",p],["2026-11-28/12-04",v]]){const t=s.groups[g].strict;weeks.push({week,n:s.groups[g].n??t.statistical.n??null,hybrid_delta:t.hybrid.brier-t.statistical.brier,llm_delta:t.llm.brier-t.statistical.brier});}
  paired[g]={weeks,hybrid_better_weeks:weeks.filter(x=>x.hybrid_delta<0).length,llm_better_weeks:weeks.filter(x=>x.llm_delta<0).length,equal_week_hybrid_delta:mean(weeks.map(x=>x.hybrid_delta)),equal_week_llm_delta:mean(weeks.map(x=>x.llm_delta))};
 }
 const eq=v.rows.filter(r=>r.status==="verified"&&["sp500","nasdaq100","stoxx600","nikkei225","kospi","csi300"].includes(r.id));
 const equity={n:eq.length,mean_actual:mean(eq.map(r=>r.actual)),positive:eq.filter(r=>r.actual>0).length,arms:Object.fromEntries(arms.map(a=>[a,{mean_point:mean(eq.map(r=>targets[r.id].arms[a].point_change)),mae:mean(eq.map(r=>Math.abs(r.actual-targets[r.id].arms[a].point_change))),mean_actual_minus_point:mean(eq.map(r=>r.actual-targets[r.id].arms[a].point_change))}]))};
 const stale={sp500_Dec3_return:100*(7405.98/f.market_forecasts.sp500.reference_level-1),sp500_Dec4_return:v.rows.find(r=>r.id==="sp500").actual,us10y_Dec3_change_bp:100*(5.08-f.market_forecasts.us10y.reference_level),us10y_Dec4_change_bp:v.rows.find(r=>r.id==="us10y").actual};
 stale.sp500_bias_pp=stale.sp500_Dec3_return-stale.sp500_Dec4_return;stale.us10y_bias_bp=stale.us10y_Dec3_change_bp-stale.us10y_Dec4_change_bp;
 const features={payroll_delta_vs_first_k:-6-165,payroll_delta_vs_revised_k:-6-144,combined_payroll_revision_k:-57-21,claims_delta_vs_first_k:181-189,claims_delta_vs_revised_k:181-191,wei_delta_vs_first:3.75-3.36,wei_delta_vs_revised:3.75-3.52,services_orders_minus_employment:61.9-48.9};
 if(eq.length!==5||Math.abs(stale.us10y_bias_bp-7)>1e-8||features.payroll_delta_vs_first_k!==-171||groups.C.n!==10)throw Error("audit assertion");
 return {groups,equity,paired,stale,features};
}
const paths=["research/weekly/2026-11-28-forecast.json","research/weekly/2026-12-05-verification-correction01.json","research/weekly/2026-11-28-verification.json","research/experiments/2026-11-21-cumulative-26wk-ledger.json"];
if(require.main===module)console.log(JSON.stringify(audit(...paths.map(p=>JSON.parse(fs.readFileSync(p,'utf8')))),null,2));
module.exports={audit};
