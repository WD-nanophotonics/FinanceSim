const fs=require('fs');
function audit(f,s,o){
 const arms=["llm","statistical","hybrid"], mean=a=>a.reduce((u,v)=>u+v,0)/a.length, assert=(x,m)=>{if(!x)throw Error(m)};
 const rows=Object.entries({ppi_mom_dec15:o.us_ppi.nov.mom,ppi_yoy_dec15:o.us_ppi.nov.yoy,uk_cpi_yoy_dec16:o.uk_cpi.nov.yoy,uk_cpi_mom_dec16:o.uk_cpi.nov.mom}).map(([id,level])=>{
 const t=f.macro_forecasts[id], y=level-t.reference_level, event=Number(y>0);
 const expected={ppi_mom_dec15:o.us_ppi.oct_first.mom,ppi_yoy_dec15:o.us_ppi.oct_first.yoy,uk_cpi_yoy_dec16:o.uk_cpi.oct_first.yoy,uk_cpi_mom_dec16:o.uk_cpi.oct_first.mom};
 assert(t.reference_level===expected[id],"vintage mismatch "+id);
 return {id,level,baseline:t.reference_level,y,event,arms:Object.fromEntries(arms.map(a=>{const p=t.arms[a];return [a,{brier:(p.prob_positive-event)**2,absolute_error:Math.abs(y-p.point_change),covered:Object.fromEntries([50,80,90].map(k=>[k,Number(y>=p["interval_"+k][0]&&y<=p["interval_"+k][1])]))}]}))};});
 const partial=Object.fromEntries(arms.map(a=>[a,{n:rows.length,brier:mean(rows.map(r=>r.arms[a].brier)),coverage:Object.fromEntries([50,80,90].map(k=>[k,mean(rows.map(r=>r.arms[a].covered[k]))]))}]));
 const ids=["sp500","nasdaq100"], events=s.scenarios, sd=ids.map(id=>s.market[id].sigma_week), cdf=x=>{const a=Math.abs(x),t=1/(1+.2316419*a),d=.3989422804014327*Math.exp(-a*a/2),v=1-d*(.319381530*t-.356563782*t*t+1.781477937*t*t*t-1.821255978*t*t*t*t+1.330274429*t*t*t*t*t);return x>=0?v:1-v;};
 const E=ids.map(i=>ids.map(j=>events.reduce((v,e)=>v+e.p*(1-e.p)*e.impacts[i]*e.impacts[j],0))), H=E.map((r,i)=>r.map((v,j)=>v+(i===j?sd[i]**2:0)));
 let w=0,joint=0,marg=[0,0],jointWith=events.map(()=>0),margWith=events.map(()=>0);
 for(let k=0;k<2**events.length;k++){let p=1,mu=ids.map(id=>s.market[id].hybrid_residual_center);events.forEach((e,j)=>{let on=Boolean(k&(1<<j));p*=on?e.p:1-e.p;if(on)ids.forEach((id,i)=>mu[i]+=e.impacts[id]);});const q=mu.map((v,i)=>cdf((-5-v)/sd[i])), z=p*q[0]*q[1];w+=p;joint+=z;q.forEach((v,i)=>marg[i]+=p*v);events.forEach((e,i)=>{if(k&(1<<i)){jointWith[i]+=z;margWith[i]+=p;}});}
 assert(Math.abs(w-1)<1e-12,"state weights");assert(joint>0&&joint<=Math.min(...marg),"joint bounds");assert(events.every((e,i)=>Math.abs(margWith[i]-e.p)<1e-12),"marginal flag weights");assert(Math.abs(joint-.07179321036514973)<1e-10,"Dec12 archived replay mismatch");
 const attribution=events.map((e,i)=>({id:e.id,prior:e.p,posterior_given_both_le_minus5:jointWith[i]/joint,tail_if_on:jointWith[i]/e.p,tail_if_off:(joint-jointWith[i])/(1-e.p),covariance_contribution:e.p*(1-e.p)*e.impacts[ids[0]]*e.impacts[ids[1]]}));
 assert(Math.abs(attribution.reduce((v,e)=>v+e.covariance_contribution,0)-E[0][1])<1e-12,"covariance attribution");
 const interim=Object.fromEntries(Object.entries(o.market).map(([id,x])=>{const base=x.levels[0],last=x.levels.at(-1); if(id!=="dgs10")assert(f.market_forecasts[id].reference_level===base,"reference mismatch "+id);return [id,{date:x.dates.at(-1),level:last,change:id==="dgs10"?(last-base)*100:100*(last/base-1),unit:id==="dgs10"?"bp":"percent",status:"interim, not settlement"}]}));
 const macro_features={ppi_mom_first_to_first:o.us_ppi.nov.mom-o.us_ppi.oct_first.mom,ppi_mom_first_to_revised:o.us_ppi.nov.mom-o.us_ppi.oct_revised.mom,ppi_yoy_first_to_first:o.us_ppi.nov.yoy-o.us_ppi.oct_first.yoy,ppi_yoy_first_to_revised:o.us_ppi.nov.yoy-o.us_ppi.oct_revised.yoy,ppi_services_first_to_first:o.us_ppi.nov.services_mom-o.us_ppi.oct_first.services_mom,ppi_services_first_to_revised:o.us_ppi.nov.services_mom-o.us_ppi.oct_revised.services_mom,uk_cpi_mom_delta:o.uk_cpi.nov.mom-o.uk_cpi.oct_first.mom,tankan:Object.fromEntries(["large_mfg","large_nonmfg","all"].map(id=>{const x=o.tankan[id];return [id,{survey_change:x.dec-x.sep,surprise_vs_previous_survey_forecast:x.dec-x.sep_forecast_for_dec,next_quarter_outlook_change:x.dec_forecast_for_mar-x.dec}]}))};
 return {partial_macro_rows:rows,partial_macro:partial,macro_features,interim,tail_attribution:{states:2**events.length,weight_sum:w,joint,marginal:marg,independent_same_marginals:marg[0]*marg[1],lift:joint/(marg[0]*marg[1]),correlation:H[0][1]/Math.sqrt(H[0][0]*H[1][1]),events:attribution}};
}
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const record=load('research/daily/2026-12-16.json');
const out=audit(load('research/weekly/2026-12-12-forecast.json'),load('research/inputs/2026-12-12-1200-snapshot.json'),record.observations);
if(JSON.stringify(out)!==JSON.stringify(record.output))throw Error('checkpoint mismatch');
console.log(JSON.stringify(out,null,2));
