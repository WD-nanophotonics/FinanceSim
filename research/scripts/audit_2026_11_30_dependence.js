"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
function audit(s,f,i,p,o){
  const m=new Map();
  const monday=date=>{const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)};
  const keys=["sp500","nasdaq100","us10y_fred"];
  for(const k of keys)for(const [date,value] of Object.entries(s.series[k])){
    if(!Number.isFinite(value))throw Error("nonfinite "+k+" "+date);
    const w=monday(date),b=m.get(w)||{};if(!b[k]||b[k].date<date)b[k]={date,value};m.set(w,b);
  }
  const weeks=[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])),rows=[];
  for(let j=1;j<weeks.length;j++){const [w,c]=weeks[j],p=weeks[j-1][1];if(!c.sp500||!c.nasdaq100||!p.sp500||!p.nasdaq100||c.sp500.date!==c.nasdaq100.date||p.sp500.date!==p.nasdaq100.date)throw Error("equity date mismatch");rows.push({w,x:100*(c.sp500.value/p.sp500.value-1),y:100*(c.nasdaq100.value/p.nasdaq100.value-1),z:c.us10y_fred&&p.us10y_fred&&w!=="2026-11-16"?100*(c.us10y_fred.value-p.us10y_fred.value):null,matchedBondDates:c.us10y_fred&&p.us10y_fred&&c.sp500.date===c.us10y_fred.date&&p.sp500.date===p.us10y_fred.date});}
  const stats=(r,a,b)=>{const n=r.length,mx=r.reduce((t,v)=>t+v[a],0)/n,my=r.reduce((t,v)=>t+v[b],0)/n;let vx=0,vy=0,c=0;for(const v of r){const x=v[a]-mx,y=v[b]-my;vx+=x*x;vy+=y*y;c+=x*y}return {n,mean:[mx,my],sd:[Math.sqrt(vx/(n-1)),Math.sqrt(vy/(n-1))],correlation:c/Math.sqrt(vx*vy),same_sign:r.filter(v=>v[a]*v[b]>0).length}};
  const cohort=rows.filter(r=>r.z!==null),strict=cohort.filter(r=>r.matchedBondDates);
  const tails=cohort.filter(r=>r.x<=-5&&r.y<=-5).length;
  if(cohort.length!==p.cohort.weekly_changes||tails!==p.main_result.joint_tail_weeks||rows.length!==521)throw Error("historical cohort regression");
  const cov=(a,b)=>i.scenarios.reduce((t,e)=>t+e.p*(1-e.p)*(e.impacts[a]||0)*(e.impacts[b]||0),0);
  const model=(a,b)=>cov(a,b)/Math.sqrt((cov(a,a)+i.market[a].sigma_week**2)*(cov(b,b)+i.market[b].sigma_week**2));
  let seed=20261130>>>0;const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296};
  const reps=[];for(let j=0;j<3000;j++){const b=[];while(b.length<cohort.length){const t=Math.floor(random()*cohort.length);for(let k=0;k<4&&b.length<cohort.length;k++)b.push(cohort[(t+k)%cohort.length]);}reps.push(stats(b,"x","y").correlation)}
  reps.sort((a,b)=>a-b);const ci=[reps[Math.floor(.025*(reps.length-1))],reps[Math.floor(.975*(reps.length-1))]];
  const eq=stats(cohort,"x","y"),implied=model("sp500","nasdaq100");
  const first=Object.fromEntries(Object.entries(o.china.current).filter(([k])=>Object.hasOwn(o.china.previous_first,k)).map(([k,v])=>[k,{change_points:v-o.china.previous_first[k],distance_from_50:v-50,prior_revision:o.china.previous_as_reported_now[k]-o.china.previous_first[k]}]));
  const close=o.nikkei.close,ref=f.market_forecasts.nikkei225.reference_level;
  const fred=Object.fromEntries(Object.entries(o.fred).map(([k,v])=>[k,{quote_date:v.date,reference_date:"2026-11-27",difference:k==="us10y"?100*(v.value-f.market_forecasts[k].reference_level):100*(v.value/f.market_forecasts[k].reference_level-1),unit:k==="us10y"?"bp":"percent of frozen reference"}]));
  if(Math.abs(implied-.2263)>.0001||!Number.isFinite(eq.correlation)||o.nikkei.date!=="2026-11-30")throw Error("model/input regression");
  return {historical:{cohort_520:{first:cohort[0].w,last:cohort.at(-1).w,eq,sp_bond:stats(cohort,"x","z"),ndx_bond:stats(cohort,"y","z"),joint_5pct_left_tail_count:tails},equity_only_521:stats(rows,"x","y"),last_260_of_520:stats(cohort.slice(-260),"x","y"),first_260_of_520:stats(cohort.slice(0,260),"x","y"),strict_bond_dates_both_endpoints:{sp_bond:stats(strict,"x","z"),ndx_bond:stats(strict,"y","z")},bootstrap:{seed:20261130,replicates:3000,block_weeks:4,method:"circular paired moving blocks, percentile floor indices",correlation_95_interval:ci}},frozen_model:{statistical_equity_correlation:0,hybrid_equity_correlation:implied,hybrid_sp_bond:model("sp500","us10y"),hybrid_ndx_bond:model("nasdaq100","us10y"),historical_minus_hybrid: eq.correlation-implied,empirical_interval_excludes_hybrid:implied<ci[0]||implied>ci[1],empirical_covariance_eq:eq.correlation*eq.sd[0]*eq.sd[1],hybrid_event_covariance_eq:cov("sp500","nasdaq100"),interpretation:"Unconditional historical dependence versus one week's conditional assumed covariance; diagnostic, not a formal equality test or new candidate."},macro_features:{china:first,production_minus_new_orders:o.china.current.production-o.china.current.new_orders,prior_production_minus_new_orders:o.china.previous_first.production-o.china.previous_first.new_orders,boj_simple_policy_minus_underlying_inflation_pp:o.boj.policy_rate-o.boj.underlying_cpi_assessment,boj_next_meeting_explicitly_in_scope:1,opec_new_numeric_production_target_announced:null},market:{nikkei_interim_return_percent:100*(close/ref-1),nikkei_reference:ref,fred},scoring:"No China PMI, BOJ speech or OPEC statement is a frozen group A target; Monday cash close is not Friday settlement. No new formal score."}
}
const d=JSON.parse(fs.readFileSync("research/daily/2026-11-30.json","utf8"));
function pinned(v){const b=fs.readFileSync(v.path);const h=crypto.createHash("sha1").update("blob "+b.length).update(Buffer.from([0])).update(b).digest("hex");if(h!==v.blob_sha)throw Error("input blob changed "+v.path);return JSON.parse(b);}
const out=audit(pinned(d.inputs.staging),pinned(d.inputs.forecast),pinned(d.inputs.input),pinned(d.inputs.prior),d.observations);
if(JSON.stringify(out)!==JSON.stringify(d.output))throw Error("output mismatch");
process.stdout.write(JSON.stringify(out,null,2)+"\n");
