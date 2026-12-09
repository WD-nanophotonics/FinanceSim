// Read-only Dec9 audit; node research/scripts/audit_2026_12_09_mixture.js
const fs=require('fs');
function audit(s,o){
 const ret=(x,b)=>100*(x/b-1), ids=["sp500","nasdaq100"], e=s.scenarios;
 const eventCov=ids.map(a=>ids.map(b=>e.reduce((z,v)=>z+v.p*(1-v.p)*(v.impacts[a]||0)*(v.impacts[b]||0),0)));
 const total=eventCov.map((row,i)=>row.map((x,j)=>x+(i===j?s.market[ids[i]].sigma_week**2:0)));
 const centers=ids.map(a=>s.market[a].hybrid_residual_center+e.reduce((z,v)=>z+v.p*(v.impacts[a]||0),0));
 const combos=[];for(let m=0;m<2**e.length;m++){let p=1,shift=[0,0];e.forEach((v,i)=>{const flag=!!(m&(1<<i));p*=flag?v.p:1-v.p;if(flag)ids.forEach((a,j)=>shift[j]+=v.impacts[a]||0)});combos.push({p,shift});}
 const cdf=x=>{const a=Math.abs(x),t=1/(1+.2316419*a),d=.3989422804014327*Math.exp(-a*a/2),v=1-d*(.319381530*t-.356563782*t*t+1.781477937*t*t*t-1.821255978*t*t*t*t+1.330274429*t*t*t*t*t);return x>=0?v:1-v;};
 const tail=combos.reduce((z,c)=>z+c.p*ids.reduce((p,a,j)=>p*cdf((-5-s.market[a].hybrid_residual_center-c.shift[j])/s.market[a].sigma_week),1),0);
 const nullTail=ids.reduce((p,a)=>p*cdf(-5/s.market[a].sigma_week),1);
 const sum=combos.reduce((z,c)=>z+c.p,0);if(Math.abs(sum-1)>1e-12)throw Error("probability sum");
 const overlap=e[0].p*e[1].p;const union=e[0].p+e[1].p-overlap;
 const p=o.productivity,rev=Object.fromEntries(Object.keys(p.first).map(k=>[k,p.revised[k]-p.first[k]]));
 const ulcExact=(x)=>100*((1+x.compensation/100)/(1+x.productivity/100)-1);
 const sp7=ret(o.sp500.values["2026-12-07"],o.sp500.reference),sp8=ret(o.sp500.secondary.value,o.sp500.reference);
 return {event_covariance_pct_squared:eventCov,total_covariance_pct_squared:total,implied_correlation:total[0][1]/Math.sqrt(total[0][0]*total[1][1]),analytic_centers_pct:centers,mixture_components:combos.length,mixture_weight_sum:sum,joint_both_le_minus5_pct:{hybrid:100*tail,statistical:100*nullTail},opposing_tech_rebound_flags:{both_probability:overlap,either_probability:union,note:"independence allows co-occurrence, not necessarily contradictory within week; no assumption of exclusive states"},macro_revision_pp:rev,unit_labor_cost_from_rounded_rates:{first:ulcExact(p.first),revised:ulcExact(p.revised)},interim:{sp500_dec7:sp7,sp500_dec8_secondary:sp8,stale_sp500_error_pp:sp7-sp8,ndx_dec7:ret(o.nasdaq100.values["2026-12-07"],o.nasdaq100.reference),ndx_dec8:ret(o.nasdaq100.values["2026-12-08"],o.nasdaq100.reference),nikkei_dec9:ret(o.nikkei.close,o.nikkei.reference),nikkei_daily:ret(o.nikkei.close,o.nikkei.close-o.nikkei.day_change),nikkei_nontech_contribution:o.nikkei.day_change-o.nikkei.technology_contribution,dgs10_dec7_change_bp:0},page_update_hours_after_close:{sp500:(Date.parse(o.sp500.updated)-Date.parse("2026-12-07T16:00:00-05:00"))/36e5,ndx:(Date.parse(o.nasdaq100.updated)-Date.parse("2026-12-08T16:00:00-05:00"))/36e5}};
}
const s=JSON.parse(fs.readFileSync('research/inputs/2026-12-05-1200-snapshot.json','utf8'));const r=JSON.parse(fs.readFileSync('research/daily/2026-12-09.json','utf8'));const o=audit(s,r.observations);require('assert').deepStrictEqual(o,r.output);console.log(JSON.stringify(o,null,2));
