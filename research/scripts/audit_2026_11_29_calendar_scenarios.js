"use strict";
// Deterministic diagnostic; no forecast generation.
const fs=require("node:fs"); const crypto=require("node:crypto");
function audit(s,f,i,o){
 const dates=[];for(let t=Date.UTC(2016,10,21);t<=Date.UTC(2026,10,27);t+=86400000){let d=new Date(t);if(d.getUTCDay()!==0&&d.getUTCDay()!==6)dates.push(d.toISOString().slice(0,10));}
 const all=dates.filter(d=>d<="2026-11-20"),eq=s.series.sp500,nd=s.series.nasdaq100,fr=s.series.us10y_fred;
 const present=(obj,d)=>Object.hasOwn(obj,d)&&obj[d]!==null;
 const expectedClosed=new Set([...o.sifma_full_closed_2021_to_2026,...o.older_sifma_columbus_veterans]);
 const eqNoBond=all.filter(d=>present(eq,d)&&!present(fr,d)),bondNoEq=all.filter(d=>!present(eq,d)&&present(fr,d));
 const confirmed=eqNoBond.filter(d=>expectedClosed.has(d)),unmatched=eqNoBond.filter(d=>!expectedClosed.has(d));
 const window=all.slice(-1311),recent=dates.slice(-1311);
 const unexpectedMissing=window.filter(d=>!expectedClosed.has(d)&&!present(fr,d));
 const unexpectedPresent=window.filter(d=>expectedClosed.has(d)&&present(fr,d));
 const early=bondNoEq.filter(d=>Object.hasOwn(o.sifma_cross_asset_early_close,d));
 const assets=["sp500","nasdaq100","us10y","wti"],scenarios=i.scenarios, means={},variance={},cov={},frozenShift={},zScore={},terms={};
 for(const a of assets){const v=i.market[a];terms[a]=scenarios.map(e=>({id:e.id,mean:e.p*(e.impacts[a]||0)}));means[a]=v.hybrid_residual_center+terms[a].reduce((z,t)=>z+t.mean,0);variance[a]=scenarios.reduce((z,e)=>z+e.p*(1-e.p)*(e.impacts[a]||0)**2,0);frozenShift[a]=f.market_forecasts[a].arms.hybrid.point_change-f.market_forecasts[a].arms.statistical.point_change;zScore[a]=(frozenShift[a]-means[a])/Math.sqrt(variance[a]/i.n);}
 for(const a of assets)for(const b of assets)if(a!==b){const q=scenarios.reduce((z,e)=>z+e.p*(1-e.p)*(e.impacts[a]||0)*(e.impacts[b]||0),0);cov[a+"_"+b]={event_covariance:q,implied_full_model_correlation:q/Math.sqrt((variance[a]+i.market[a].sigma_week**2)*(variance[b]+i.market[b].sigma_week**2))};}
 const stale={};for(const a of ["sp500","nasdaq100","us10y"]){const x=o.fred_pages[a],v=f.market_forecasts[a].reference_level;stale[a]={date:x.last_date,reference_date:"2026-11-27",latest_page_minus_frozen:a==="us10y"?100*(x.value-v):100*(x.value/v-1),unit:a==="us10y"?"bp":"percent of frozen reference"}}
 const clock=Object.fromEntries(Object.entries(o.scheduled_events).map(([k,v])=>[k,new Date(v).toISOString()]));
 const boJHours=(Date.parse(o.scheduled_events.boj_speech)-Date.parse("2026-11-30T09:00:00+09:00"))/3600000;
 if(all.length!==2610||eqNoBond.length!==19||confirmed.length!==18||JSON.stringify(unmatched)!=='["2026-11-20"]'||early.length!==4||window.length!==1311||Object.values(zScore).some(z=>Math.abs(z)>5))throw Error("audit regression");
 return {calendar:{all_weekdays:all.length,equity_without_fred:eqNoBond,matched_to_sifma_full_closure:confirmed,unmatched,fred_on_equity_closed:bondNoEq,matched_to_sifma_early_close:early,minimum_history_window:{first:window[0],last:window.at(-1),weekdays:window.length,recommended_full_closures:window.filter(d=>expectedClosed.has(d)).length,expected_open_missing_quote:unexpectedMissing,expected_closed_with_quote:unexpectedPresent},nov27_minimum_window:{first:recent[0],last:recent.at(-1),weekdays:recent.length,pre_method_break_weekdays:recent.filter(d=>d<o.treasury_method_break).length,pre_method_break_observed_fred:recent.filter(d=>d<o.treasury_method_break&&present(fr,d)).length}},conditional_model:{scenario_mean_shift:means,scenario_contributions:terms,event_variance:variance,observed_mc_hybrid_minus_statistical:frozenShift,mc_shift_z_score:zScore,pair_covariance_and_correlation:cov,interpretation:"Model-implied independent Bernoulli event covariance plus independent Gaussian innovations; analytic diagnosis of frozen assumptions, not fitted correlation or a new forecast."},current_fred_page_reference_errors:stale,schedule_utc:clock,boj_speech_hours_after_tokyo_open:boJHours};
}
const d=JSON.parse(fs.readFileSync("research/daily/2026-11-29.json","utf8"));
function pinned(v){const b=fs.readFileSync(v.path);const h=crypto.createHash("sha1").update("blob "+b.length).update(Buffer.from([0])).update(b).digest("hex");if(h!==v.blob_sha)throw Error("input blob changed "+v.path);return JSON.parse(b);}
const result=audit(pinned(d.inputs.staging),pinned(d.inputs.forecast),pinned(d.inputs.frozen_model_input),d.observations);
if(JSON.stringify(result)!==JSON.stringify(d.output))throw Error("output mismatch");process.stdout.write(JSON.stringify(result,null,2)+"\n");
