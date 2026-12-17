/* Presentation layer: shared inputs, plain-language summaries, browser-local drafts. */
(function(){
'use strict';
const pages=['compare','test','brief','map','methods','evidence','isne'];
const aliases={overview:'map',setup:'map',scenarios:'test',scores:'compare','national-map':'map',comparison:'compare',optimizer:'isne','sources-panel':'evidence','county-comparison':'compare','map-scoring':'compare'};
const draftKey='watts-next-project-description-v1';let mapReady=false,mapLoading=null,projectDraft={},lastModel=null;
try{const d=JSON.parse(localStorage.getItem(draftKey)||'{}');projectDraft=d&&typeof d==='object'?d:{};}catch{}
function project(){return {audience:$('audience').value,required_date:$('required-date').value,budget_limit:$('required-budget').value.trim(),notes:$('score-scenario').value.trim(),requirements_status:'Checked automatically against the recorded pilot evidence; all pilot must-haves remain unverified',requirement_policy:WattsContext.get().requirement_policy};}
function saveProject(){try{localStorage.setItem(draftKey,JSON.stringify(project()));}catch{}refresh();}
function waterServiceEvidence(fips){
 const providerLeads={
  '25017':'Check the parcel’s municipal provider. The research identifies Massachusetts Water Resources Authority member communities and a separate Lowell system.',
  '51107':'Check whether Loudoun Water serves the parcel and ask which potable and reclaimed-water terms apply.',
  '06085':'Identify the parcel’s retail provider and confirm the relevant potable and recycled-water service areas.'
 };
 return {
  status:'unknown',
  evidence_review:'Pending independent review',
  checks:[
   {id:'provider_service_area',label:'Serving provider and service area',status:'unknown',next_question:providerLeads[fips]},
   {id:'peak_day_demand',label:'Peak-day water withdrawal and available supply',status:'unknown',next_question:'Calculate the proposed facility’s peak-day water withdrawal with reviewed cooling inputs and ask the provider what supply is available.'},
   {id:'reclaimed_water',label:'Reclaimed-water availability',status:'unknown',next_question:'Confirm connection eligibility, allocation and any backup-supply requirements.'},
   {id:'wastewater_discharge',label:'Wastewater discharge',status:'unknown',next_question:'Ask the sewer authority about allowable discharge volume, peak flow and pretreatment.'},
   {id:'provider_confirmation',label:'Provider confirmation',status:'unknown',next_question:'Record written confirmation tied to the parcel, quantities, timing and conditions.'}
  ],
  interpretation:'Historical watershed conditions and published provider terms inform diligence. Site service requires parcel-specific confirmation.'
 };
}
function waterServiceHTML(county){
 const water=waterServiceEvidence(county.fips);
 return `<details><summary>${esc(county.name)} water service · ${esc(water.status)}</summary><p>${esc(water.interpretation)}</p><ul>${water.checks.map(check=>`<li><strong>${esc(check.label)} · ${esc(check.status)}</strong>. ${esc(check.next_question)}</li>`).join('')}</ul></details>`;
}

function refresh(){
 if(!data)return;
 const p=project(),s=WattsContext.get().scenario,snap=window.WattsPilotScores?.snapshot(),result=snap?.result;
 const m=lastModel=WattsPanels.model(data,WattsContext.get());WattsPanels.render(data,m);
 const whatif=snap?.mode==='assumptions',complete=!!result?.complete;
 const selected=data.counties.filter(c=>WattsContext.get().counties.includes(c.fips));
 $('coverage-badge').textContent='Pilot data · '+data.counties.length+' counties';$('enabled-county-label').textContent='Data enabled: '+data.counties.map(c=>c.name.replace(' County','')).join(' · ');
 $('active-project').textContent=(s.basis==='IT'?fmt(s.load_mw*s.pue)+' MW whole building · '+fmt(s.load_mw)+' MW computers (IT)':fmt(s.load_mw)+' MW whole building')+' · '+(s.profile==='constant'?'same load all day':'lower overnight load')+' · '+selected.length+' locations selected';
 $('audience-help').textContent=p.audience==='official'?'Focus on effects on residents, public resources and conditions for approval. The facts and scoring rules stay the same.':'Focus on whether the proposed center can meet its operating needs. Must-haves still need separate checks.';
 $('persona-question').textContent=p.audience==='official'?'What would this proposal mean for the county, and what would need checking before a decision?':'Which location fits the proposal, and what would need checking before committing?';
 $('county-results').innerHTML=(result?.rows||selected.map(c=>({id:c.fips,name:c.name,score:null,rank:null,coverage:0}))).map(r=>{
 const c=data.counties.find(c=>c.fips===r.id);return `<article class="result-card ${complete&&r.rank===1?'leader':''}"><div class="result-top"><span>${esc(c.state)}</span><span>${complete?'Rank '+r.rank+' of '+selected.length:'Rank pending'}</span></div><h2>${esc(c.name.replace(' County',''))}</h2><div class="overall-score ${complete?'':'pending'}">${complete?fmt(r.score)+' <span style="font-size:15px;font-weight:400">/ 100</span>':'Score pending'}</div><small>${whatif?'Your what-if assumptions':'Evidence-backed score not ready'}</small><div class="result-meta"><div>Comparable ${whatif?'assumptions':'evidence'}: <b>${fmt(r.coverage,1)}%</b></div>${WattsPanels.cardLines(m,c.fips)}<div>Site power: <b>Unverified</b></div><div>Water service: <b>${esc(waterServiceEvidence(c.fips).status)}</b></div></div></article>`;}).join('');
 if(complete){const lead=result.rows[0],second=result.rows[1],gap=lead.score-second.score;$('ranking-margin').textContent=gap<1e-9?'The highest score is tied. These are what-if results; site feasibility and must-haves remain unverified.':lead.name+' leads the next county by '+(gap<0.5?'less than 1 point':fmt(gap)+(Math.round(gap)===1?' point':' points'))+'. This is a what-if comparison, not a confirmed site recommendation.';}else $('ranking-margin').textContent='We cannot name an evidence-backed winner yet. All seven factors need comparable inputs for all selected counties.';
 $('test-result').textContent=complete?$('ranking-margin').textContent:'Scores remain pending. You can explore priorities now; a ranking needs complete factor inputs.';
 $('county-facts').innerHTML=data.counties.map(c=>`<details class="source-entry"><summary>${esc(c.name)}, ${esc(c.state)} · reported utilities</summary><p>${c.utility_context.utilities.length} utility relationships reported in ${c.utility_context.data_year}; review pending.</p><ul>${c.utility_context.utilities.map(u=>`<li>${esc(u.utility_name)}</li>`).join('')}</ul><p>These records do not confirm which utility serves a proposed parcel or how much power it can deliver.</p></details>`).join('');
 renderShortlist(selected,result,whatif);
 if(mapReady){renderSelected();WattsCountyMap.refreshLayers?.();}
 renderContributions(result);
 const rows=result?.rows||[];
 $('brief-preview').innerHTML=`<p class="eyebrow">LOCATION COMPARISON</p><h2>${p.audience==='official'?'Local decision review':'Company location review'}</h2><div class="brief-line"><span>Proposed size</span><strong>${fmt(s.load_mw*s.pue)} MW whole building · ${fmt(s.load_mw)} MW computers (IT)</strong></div><div class="brief-line"><span>Operating settings</span><strong>${fmt(s.utilization*100)}% use · ${s.basis==='facility'?'building multiplier not applied (whole-building basis)':'building multiplier '+s.pue.toFixed(2)} · ${s.profile==='constant'?'same load all day':'lower overnight load'}</strong></div><div class="brief-line"><span>Required opening date</span><strong>${esc(p.required_date||'Not specified')}</strong></div><div class="brief-line"><span>Budget limit</span><strong>${esc(p.budget_limit||'Not specified')}</strong></div><h2>Scores and ranking</h2><p>${complete?'What-if results from analyst assumptions.':'Evidence-backed results are pending.'}</p><ul>${rows.map(r=>`<li><strong>${esc(r.name)}</strong>: ${r.score===null?'score and rank pending':'rank '+r.rank+' · '+fmt(r.score)+'/100'}</li>`).join('')}</ul><p>${esc($('ranking-margin').textContent)}</p><h2>Must-haves and assessment notes</h2><p style="white-space:pre-wrap">${esc(p.notes||'No additional notes recorded.')}</p>${WattsPanels.briefHTML(m)}<h2>Site water service</h2>${selected.map(waterServiceHTML).join('')}<h2>${p.audience==='official'?'Questions before a local decision':'Questions before a location commitment'}</h2><ul>${(p.audience==='official'?['Who pays for utility and infrastructure upgrades, and what could change for residents?','What water, environmental and community conditions would be needed?','What benefits and costs can be supported by evidence, rather than assumed?']:['Can the serving utility meet the required power and opening date?','Can cooling, water and network requirements be met at a specific parcel?','Are land, permits and total costs supported by comparable evidence?']).map(t=>'<li>'+esc(t)+'</li>').join('')}</ul><p class="fine">Pilot data currently covers three counties. Must-haves are checked automatically, but no county has verified parcel power, water or tariff evidence yet. Sources are frozen snapshots; data acquisition and independent acceptance remain separate.</p>`;
}
async function loadMap(){if(mapReady)return;if(mapLoading)return mapLoading;mapLoading=(async()=>{await WattsCountyMap.mount(data.counties);mapReady=true;const f=WattsContext.get().selected||'51107';WattsCountyMap.show(f);})();return mapLoading;}
function renderShortlist(selected,result,whatif){
 $('selection-count').textContent=selected.length+' selected · '+data.counties.length+' counties currently enabled. Select a county on the map to inspect it.';
 $('map-shortlist').innerHTML=data.counties.map(c=>{const on=selected.some(s=>s.fips===c.fips),r=result?.rows.find(r=>r.id===c.fips);return `<div class="shortlist-item ${on?'included':''}"><button type="button" class="location-jump" data-jump="${esc(c.fips)}"><strong>${esc(c.name.replace(' County',''))}</strong><span>${esc(c.state)} · ${on?'In comparison':'Not selected'}</span></button><p>${r?.score!=null?(whatif?'What-if ':'')+'#'+r.rank+' · '+fmt(r.score)+'/100':'Score pending'}</p><button type="button" class="shortlist-toggle" data-toggle="${esc(c.fips)}">${on?'Remove':'Add'}</button></div>`;}).join('');
 $('map-shortlist').querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',async()=>{await loadMap();WattsCountyMap.show(b.dataset.jump);}));
 $('map-shortlist').querySelectorAll('[data-toggle]').forEach(b=>b.addEventListener('click',()=>toggleCounty(b.dataset.toggle)));
}
function toggleCounty(id){
 if(!data.counties.some(c=>c.fips===id)){$('selection-message').textContent='This county is not enabled yet. No data, scores or analysis are available for it.';return;}
 const ids=WattsContext.get().counties;
 if(ids.includes(id)&&ids.length<=2){$('selection-message').textContent='Keep at least two locations selected for a comparison.';return;}
 $('selection-message').textContent='';WattsContext.update({counties:ids.includes(id)?ids.filter(f=>f!==id):[...ids,id]});
}
function renderSelected(){
 const id=WattsContext.get().selected,feature=WattsCountyMap.feature(id);if(!feature)return;
 const c=data.counties.find(c=>c.fips===id),r=window.WattsPilotScores?.snapshot()?.result?.rows.find(r=>r.id===id),on=WattsContext.get().counties.includes(id);
 $('selected-location-title').textContent=feature.properties.county_name+', '+feature.properties.state_abbreviation;
 const layer=WattsMapLayers.layers.find(l=>l.id===WattsContext.get().map_layer)||WattsMapLayers.layers[0],state=WattsMapLayers.value(layer.id,id,!!c,feature.properties,window.WattsPilotScores?.snapshot()||{});$('selected-layer-value').textContent=layer.label+': '+state.label;
 $('county-access-status').textContent=c?'Pilot data enabled':'Not enabled yet';$('county-access-status').className='tag '+(c?'enabled-tag':'');
 $('selected-siting').innerHTML=c?'<p>'+(r?.score!=null?'Current what-if score: <strong>'+fmt(r.score)+'/100 · rank '+r.rank+'</strong>.':'<strong>Score pending.</strong> Reviewed factor inputs are still needed.')+' Must-haves at '+fmt(lastModel?.facility.design_facility_mw,1)+' MW: <strong>'+esc(lastModel?.requirements.rows.find(x=>x.county_fips===id)?.label||'Not selected for comparison')+'</strong>. Site power remains unverified.</p>':'<p>County boundaries are available here. Data, scoring, comparison and optimization are not enabled for this county yet.</p>';
 $('toggle-selected-county').disabled=!c;$('toggle-selected-county').textContent=c?(on?'Remove from comparison':'Add to comparison'):'Data not enabled';
}

function navigate(){const raw=location.hash.slice(1),id=aliases[raw]||(pages.includes(raw)?raw:'map');if(raw!==id)history.replaceState(null,'',location.pathname+location.search+'#'+id);document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==id);document.querySelectorAll('[data-page]').forEach(a=>{if(a.dataset.page===id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});refresh();window.scrollTo(0,0);if(id==='map'&&data)loadMap();const heading=document.querySelector('#'+id+' h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
function renderContributions(result){
 const factors=WattsScoring.factors;
 $('score-contributions').innerHTML='<table><caption>Current scoring arithmetic · assumptions stay separate from accepted evidence</caption><thead><tr><th>Factor / weight</th>'+(result?.rows||[]).map(r=>'<th>'+esc(r.name)+'</th>').join('')+'</tr></thead><tbody>'+factors.map((f,i)=>'<tr><th>'+esc(f.label)+' · '+(result?.weights?.[i]??f.weight).toFixed(1)+'%</th>'+(result?.rows||[]).map(r=>{const p=r.parts?.find(p=>p.id===f.id);return '<td>'+(p?.score!=null?fmt(p.score)+' × '+fmt(p.weight,1)+'% = <strong>'+fmt(p.contribution,2)+' points</strong>':'Pending')+'</td>';}).join('')+'</tr>').join('')+'</tbody></table>';
}
function renderSeasonalHeatmap(region){
 const el=$('seasonal-heatmap');if(!el)return;
 const fmtM=new Intl.DateTimeFormat('en-US',{timeZone:region.timezone,month:'numeric'});
 const seasons=[['Winter (Dec–Feb)',[12,1,2]],['Spring (Mar–May)',[3,4,5]],['Summer (Jun–Aug)',[6,7,8]],['Fall (Sep–Nov)',[9,10,11]]];
 const sum=seasons.map(()=>Array(24).fill(0)),cnt=seasons.map(()=>Array(24).fill(0));
 region.demand_mw.forEach((v,i)=>{if(v==null||!Number.isFinite(v))return;const m=Number(fmtM.format(new Date(data.timestamps[i])));const s=seasons.findIndex(x=>x[1].includes(m));const h=region.local_hours[i];sum[s][h]+=v;cnt[s][h]++});
 const mean=sum.map((r,s)=>r.map((v,h)=>cnt[s][h]?v/cnt[s][h]:null)),all=mean.flat().filter(v=>v!=null),lo=Math.min(...all),hi=Math.max(...all);
 const shade=v=>{const t=hi>lo?(v-lo)/(hi-lo):0;const l=95-t*62;return [`hsl(210 60% ${l}%)`,l<55?'#fff':'#14212b']};
 el.innerHTML='<table class="heat-table"><caption>'+esc(region.name)+' · local time ('+esc(region.timezone)+') · GW</caption><thead><tr><th scope="col">Season</th>'+Array.from({length:24},(_,h)=>'<th scope="col">'+String(h).padStart(2,'0')+'</th>').join('')+'</tr></thead><tbody>'+seasons.map((s,i)=>'<tr><th scope="row">'+s[0]+'</th>'+mean[i].map(v=>{if(v==null)return '<td>–</td>';const [bg,fg]=shade(v);return '<td style="background:'+bg+';color:'+fg+';text-align:center;padding:4px 2px;font-size:12px">'+(v/1000).toFixed(1)+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>';
}
function renderRegionalShapes(){
 if(!$('regional-overview-chart'))return;
 $('regional-overview-chart').innerHTML=svgChart(data.regions.map((r,i)=>({label:r.name,color:colors[i],values:sampled([...r.demand_mw].sort((a,b)=>b-a))})));
 const region=data.regions.find(r=>r.id===$('chart-region').value)||data.regions[0],hours=Array.from({length:24},()=>[]);region.demand_mw.forEach((v,i)=>hours[region.local_hours[i]].push(v));
 renderSeasonalHeatmap(region);
 $('hourly-demand-chart').innerHTML=svgChart([{label:region.name+' · average by local hour',color:colors[0],values:hours.map(a=>a.reduce((sum,v)=>sum+v,0)/a.length)}],{xLabel:'Local hour · '+region.timezone,labels:Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')});
}
function fullExport(){refresh();return {kind:'watts-next-three-county-comparison',exported_at_utc:new Date().toISOString(),project:project(),map_layer:WattsContext.get().map_layer,product_release_id:data.product_release_id,regional_snapshot_id:data.release_id,context:WattsContext.get(),counties:data.counties.filter(c=>WattsContext.get().counties.includes(c.fips)).map(c=>({...c,water_service:waterServiceEvidence(c.fips)})),regional_context:{assignment:'Regional observations; no county allocation',results:comparison.map(({sorted_baseline,sorted_combined,...r})=>r)},separate_research:{snapshot_id:data.isne.snapshot_id,run_id:data.isne.evaluation.run_id,record:selectedRecord,status:data.isne.evaluation.status},scoring:window.WattsPilotScores?.snapshot()||{status:'Still loading'},provisional_must_have_review:window.WattsPilotEligibility?.exportRows(lastModel.requirements.rows.map(r=>r.county_fips),lastModel.facility.design_facility_mw,lastModel.requirements.policy)||[],comparison_model:lastModel,sources:data.sources,usage_inventory:data.usage_inventory,limitations:data.limitations};}
function readable(){const h='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Watt’s Next · Comparison summary</title><style>body{font:16px/1.7 system-ui;max-width:850px;padding:30px;margin:auto;color:#203c46}h1,h2{line-height:1.3}.brief-line{padding:10px 0;border-bottom:1px solid #ddd;display:flex;justify-content:space-between;gap:30px}.fine{font-size:13px;color:#536b74}code{overflow-wrap:anywhere}</style></head><body><h1>Watt’s Next · Comparison summary</h1>'+$('brief-preview').innerHTML+'<h2>Method and evidence</h2><p>Seven-factor weighted sum. All factors must be comparable across all selected counties. Missing information is not zero; weights are not redistributed. What-if scores are assumptions.</p><p>Data release: <code>'+esc(data.product_release_id)+'</code></p><p>Prepared '+esc(new Date().toISOString())+'.</p><p><a href="'+esc(WattsContext.url(new URL('pilots.html#evidence',location.href)))+'">Inspect sources and their review status</a></p><details><summary>Exact settings and scoring inputs</summary><pre>'+esc(JSON.stringify(fullExport(),null,2))+'</pre></details></body></html>';download(h,'watts-next-comparison-summary.html','text/html');}
window.WattsFlow={refresh,project};
window.WattsResearch={selected:feature=>{WattsContext.update({selected:feature.id});const c=data.counties.find(c=>c.fips===feature.id);$('county-research').innerHTML=c?'<h3>Reported utilities</h3><p>EIA-861 · '+c.utility_context.data_year+' · review pending.</p><ul>'+c.utility_context.utilities.map(u=>'<li>'+esc(u.utility_name)+'</li>').join('')+'</ul><details><summary>Utility / grid-area candidates and mapping limits</summary><p>These are utility/state records. County and parcel attribution remains unresolved; they are not a county grid assignment.</p><ul>'+[...new Set(c.utility_context.utility_state_ba_candidates.map(u=>u.utility_name+' → '+u.ba_code))].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><a href="'+esc(c.utility_context.issue_url)+'" target="_blank" rel="noopener">Mapping review task</a></details><p>Parcel service and available power remain unknown.</p><a href="'+esc(c.utility_context.source_url)+'" target="_blank" rel="noopener">Inspect the source</a>'+waterServiceHTML(c):'<p>No county data is connected here. This location is outside the enabled pilot.</p>';renderSelected();}};
async function start(){try{
 const [r,u,pe]=await Promise.all([fetch('dashboard-data.json'),fetch('usage-inventory.json'),fetch('pilot-evidence.json')]);if(!r.ok||!u.ok||!pe.ok)throw Error('The comparison release could not be loaded.');data=await r.json();data.usage_inventory=await u.json();data.pilot_evidence=await pe.json();WattsPilotEligibility.setEvidence(data.pilot_evidence);if(data.schema_version!==1)throw Error('Unsupported data release.');
 const saved=WattsContext.get();const warning=WattsContext.attach(data.product_release_id);if(warning){$('context-warning').hidden=false;$('context-warning').textContent=warning;}
 // Geography is national; only counties with released data can enter analysis.
 const allowed=saved.counties.filter(id=>data.counties.some(c=>c.fips===id));WattsContext.update({counties:allowed.length>=2?allowed:data.counties.map(c=>c.fips)});
 for(const [id,key] of [['load','load_mw'],['basis','basis'],['utilization','utilization'],['pue','pue'],['profile','profile']])$(id).value=saved.scenario[key];
 $('audience').value=projectDraft.audience==='official'?'official':'company';$('required-date').value=String(projectDraft.required_date||'');$('required-budget').value=String(projectDraft.budget_limit||'');
 $('chart-region').innerHTML=data.regions.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');
 $('scenario-form').addEventListener('submit',e=>e.preventDefault());$('load').addEventListener('input',()=>{$('basis').value='IT'});['load','basis','utilization','pue','profile','chart-region'].forEach(id=>$(id).addEventListener('input',()=>{updateScenario();renderRegionalShapes();refresh();}));
 document.querySelectorAll('[data-load]').forEach(b=>b.addEventListener('click',()=>{$('load').value=b.dataset.load;$('basis').value='IT';updateScenario();renderRegionalShapes();refresh();}));
 $('reset-scenario').addEventListener('click',()=>{$('load').value=500;$('basis').value='IT';$('utilization').value=.85;$('pue').value=1.2;$('profile').value='constant';updateScenario();renderRegionalShapes();refresh();});
 $('sprint-basis')?.addEventListener('click',()=>{$('utilization').value=1;$('profile').value='constant';updateScenario();renderRegionalShapes();refresh();});
 ['audience','required-date','required-budget','score-scenario'].forEach(id=>$(id).addEventListener('input',saveProject));
 const num=v=>v===''?null:Number(v),setAssumption=patch=>WattsContext.update({assumptions:{...WattsContext.get().assumptions,...patch}});
 $('requirement-policy').addEventListener('change',()=>WattsContext.update({requirement_policy:$('requirement-policy').value}));
 $('capacity-test').addEventListener('change',()=>setAssumption({capacity_test_mw:num($('capacity-test').value)}));
 for(const [id,key] of [['site-acres','acres'],['wue','wue_l_per_kwh'],['max-day','max_day_factor']])$(id).addEventListener('change',()=>setAssumption({[key]:num($(id).value)}));
 $('water-basis').addEventListener('change',()=>setAssumption({water_basis:$('water-basis').value}));
 $('cost-water-table').addEventListener('change',e=>{const t=e.target,a=WattsContext.get().assumptions;for(const [attr,key] of [['countyRate','energy_usd_per_mwh'],['countyLand','land_usd_per_acre']])if(t.dataset[attr]){const map={...a[key]},v=num(t.value);if(v===null)delete map[t.dataset[attr]];else map[t.dataset[attr]]=v;setAssumption({[key]:map});}});
 $('enable-assumptions').addEventListener('click',()=>{$('score-mode').value='assumptions';$('score-mode').dispatchEvent(new Event('change'));refresh();});
 $('toggle-selected-county').addEventListener('click',()=>toggleCounty(WattsContext.get().selected));
 ['isne-case','isne-profile'].forEach(id=>$(id).addEventListener('change',updateISNE));$('source-search').addEventListener('input',updateSources);
 $('download-scenario').addEventListener('click',()=>download({kind:'Historical regional demand with added facility; no dispatch optimization',release_id:data.release_id,product_release_id:data.product_release_id,scenario:scenario(),results:comparison.map(({sorted_baseline,sorted_combined,...r})=>r),limitations:data.limitations},'watts-next-regional-comparison.json'));
 $('download-isne').addEventListener('click',()=>download({run_id:data.isne.evaluation.run_id,snapshot_id:data.isne.snapshot_id,status:data.isne.evaluation.status,information_contract:data.isne.evaluation.identity.protocol,record:selectedRecord,limitations:data.isne.pilot.limitations},'watts-next-isne-selected-run.json'));
 $('download-sources').addEventListener('click',()=>download({built_at_utc:data.built_at_utc,product_release_id:data.product_release_id,usage_inventory:data.usage_inventory,sources:data.sources,planning:data.planning_sources},'watts-next-source-catalog.json'));
 $('download-brief').addEventListener('click',readable);$('download-full').addEventListener('click',()=>download(fullExport(),'watts-next-full-comparison.json'));
 $('share-context').addEventListener('click',()=>{$('share-label').hidden=false;$('share-url').value=WattsContext.url();$('share-url').focus();$('share-url').select();$('share-message').textContent='Copy this link for power settings. To share scores and requirement notes, download the full comparison.';});
 window.addEventListener('hashchange',navigate);window.addEventListener('watts-context-change',refresh);window.addEventListener('watts-scores-change',refresh);
 renderISNE();if(data.isne.evaluation.records.some(r=>r.case===saved.isne_case&&r.profile===saved.isne_profile)){$('isne-case').value=saved.isne_case;$('isne-profile').value=saved.isne_profile;updateISNE();}renderSources();updateScenario();renderRegionalShapes();$('release-date').textContent='Data release built '+new Date(data.built_at_utc).toLocaleDateString('en-US',{timeZone:'America/New_York'});$('loading').hidden=true;navigate();
}catch(e){$('loading').hidden=true;$('error').hidden=false;$('error').textContent=e.message+' Please reload or contact the team.';}}
start();
})();
