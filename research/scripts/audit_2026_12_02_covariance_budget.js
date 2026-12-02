"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
function audit(p,f,o){
 const h=p.output.historical,v=p.output.frozen_variance;
 const [a,b]=v.empirical_variance,c=h.rho*h.sd[0]*h.sd[1], [d,e]=v.event_variance,g=v.event_covariance;
 const detH=a*b-c*c,detE=d*e-g*g, cross=a*e+b*d-2*c*g;
 const t=2*detH/(cross+Math.sqrt(cross*cross-4*detE*detH));
 const residual=x=>({v1:a-x*d,v2:b-x*e,cov:c-x*g,det:(a-x*d)*(b-x*e)-(c-x*g)**2});
 const independent=c/g, diagMax=Math.min(a/d,b/e);
 if(!(t>0&&t<diagMax&&Math.abs(residual(t).det)<1e-8&&residual(t).v1>=0&&residual(t).v2>=0&&residual(1).det<0&&residual(independent).v2<0))throw Error("PSD regression");
 const scoring={};for(const [key,z] of [["ism_mfg_dec01",o.ism],["jolts_oct_dec01",o.jolts]]){const q=f.macro_forecasts[key];if(q.reference_level!==z.previous_first)throw Error("vintage mismatch");const y=z.first-z.previous_first;scoring[key]={actual:y,relative_to_revised:z.first-z.previous_current,previous_revision:z.previous_current-z.previous_first,unit:q.unit,arms:{}};for(const [arm,m] of Object.entries(q.arms)){const coverage={};const is={};for(const k of [50,80,90]){const [l,u]=m["interval_"+k],alpha=1-k/100;coverage[k]=l<=y&&y<=u;is[k]=u-l+2/alpha*(Math.max(l-y,0)+Math.max(y-u,0));}scoring[key].arms[arm]={absolute_error:Math.abs(y-m.point_change),direction_brier:(m.prob_positive-Number(y>0))**2,coverage,interval_score:is};}}
 const avg=Object.fromEntries(["llm","statistical","hybrid"].map(k=>[k,Object.values(scoring).reduce((s,q)=>s+q.arms[k].direction_brier,0)/2]));
 const markets={};for(const k of ["nasdaq100","nikkei225"]){const z=o.market[k];markets[k]={daily:100*(z.value/z.previous-1),since_frozen:100*(z.value/f.market_forecasts[k].reference_level-1)}}
 return {covariance_budget:{historical:[[a,c],[c,b]],event:[[d,g],[g,e]],max_common_event_covariance_multiplier:t,max_common_event_amplitude_multiplier:Math.sqrt(t),diagonal_only_max_multiplier:diagMax,residual_at_bound:residual(t),residual_at_original:residual(1),independent_residual_required_multiplier:independent,residual_at_independent_requirement:residual(independent),interpretation:"Mathematical diagnostic conditional on matching historical unconditional covariance exactly. Scale event impacts by common factor, hold Bernoulli probabilities fixed. Correlated residual allowed for PSD bound. No proposed production parameter or out-of-sample validation."},macro:{scoring,partial_mean_direction_brier:avg,ism_subindex_changes:Object.fromEntries(Object.entries(o.ism.subindices).map(([k,[x,y]])=>[k,y-x]))},market:markets};
}
const d=JSON.parse(fs.readFileSync("research/daily/2026-12-02.json","utf8")); const inputs={}; for(const [k,v] of Object.entries(d.inputs)){const b=fs.readFileSync(v.path);const sha=crypto.createHash("sha1").update("blob "+b.length).update(Buffer.from([0])).update(b).digest("hex");if(sha!==v.blob_sha)throw Error("input changed");inputs[k]=JSON.parse(b);}const out=audit(inputs.prior,inputs.forecast,d.observations);if(JSON.stringify(out)!==JSON.stringify(d.output))throw Error("replay mismatch");console.log(JSON.stringify(out,null,2));
