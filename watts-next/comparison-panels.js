/* Must-have, cost/water and hazard panels. One model object feeds the screen,
 * the readable brief and the JSON export, so they cannot disagree.
 * Uses globals from dashboard.js ($, esc, fmt, money) and the shared modules
 * WattsFacility, WattsPilotEligibility and WattsCostWater.
 */
(function(root){
'use strict';
const SPRINT_SIZES=[100,250,500,1000];
const OUTCOME_TEXT={meets:'Meets',fails:'Fails',unknown:'Unknown',needs_verification:'Needs verification'};
const CHECK_TEXT={deliverable_power:'Power capacity',water:'Water service',tariff:'Applicable tariff',local_restrictions:'Local restrictions'};
const METHOD_TEXT={fixed_national_midrank:'National midrank',fixed_national_quintile:'National quintile',fixed_national_p10_p90:'National 10th–90th percentile',equal_weight_common_hazards:'average of shared hazards',worst_common_hazard:'worst shared hazard'};
const ROLE_TEXT={retail_distribution:'Retail distribution (est. share of county land)',review_required:'Candidate, under review',route_to_economics:'Energy supply only (community choice)',context_only:'Context only, not a retail territory'};
function utilityGroups(list){return Object.keys(ROLE_TEXT).map(role=>{const g=list.filter(u=>u.role===role);return g.length?'<b>'+esc(ROLE_TEXT[role])+':</b> '+esc(g.map(u=>u.utility+(role==='retail_distribution'&&u.estimated_share_of_county_land!=null?' ~'+fmt(u.estimated_share_of_county_land*100)+'%':'')).join('; ')):'';}).filter(Boolean).join('<br>')||'No utilities recorded';}
function short(name){return String(name).replace(' County','');}
function usdM(v){return v==null?'Not calculated':'$'+fmt(v/1e6,1)+'M';}

function model(data,ctx){
 const ev=data.pilot_evidence,s=ctx.scenario,a=ctx.assumptions,policy=ctx.requirement_policy;
 const fac=WattsFacility.facility(s,{year:ev.comparison_year});
 const ids=ctx.counties.filter(id=>ev.counties[id]);
 const alt=policy==='flag_unknown'?'require_verified':'flag_unknown';
 const requirements=ids.map(id=>{
  const st=WattsPilotEligibility.status(id,fac.design_facility_mw,policy);
  return {county_fips:id,name:ev.counties[id].name,...st,
   by_sprint_size:Object.fromEntries(SPRINT_SIZES.map(mw=>[mw,WattsPilotEligibility.status(id,mw,policy).outcome])),
   under_alternative_policy:WattsPilotEligibility.screening(st.outcome,alt),
   home_issues:ev.counties[id].requirements.home_issues};
 });
 globalThis.WattsRequirementStatus=Object.fromEntries(requirements.map(r=>[r.county_fips,{label:r.label,outcome:r.outcome,design_mw:fmt(fac.design_facility_mw,1),design_mw_value:fac.design_facility_mw}]));
 const capacityTest=a.capacity_test_mw==null?null:{state:'what_if_not_evidence',capacity_mw:a.capacity_test_mw,rows:ids.map(id=>{
  const req={...ev.counties[id].requirements,deliverable_power:{status:'verified',value_mw:a.capacity_test_mw,label:'Assumed'}};
  const restr=WattsPilotEligibility.evaluateRestrictions(ev.counties[id].policy_leads,ev.as_of),both=mw=>WattsPilotEligibility.combineWithRestrictions(WattsPilotEligibility.evaluateRequirements(req,mw),restr);
  const r=both(fac.design_facility_mw);
  return {county_fips:id,power:r.checks.deliverable_power.outcome,reason:r.checks.deliverable_power.reason,overall:r.overall,
   by_sprint_size:Object.fromEntries(SPRINT_SIZES.map(mw=>[mw,both(mw).overall]))};
 })};
 let costError='',water,costs;
 try{water=WattsCostWater.water(fac.annual_it_mwh,fac.hours,a);}catch(e){costError=e.message;water={state:'invalid',reason:e.message};}
 costs=ids.map(id=>{
  const c=ev.counties[id];let energy,land;
  try{energy=WattsCostWater.energyCosts(fac.annual_facility_mwh,ev.cost_assumptions.hypothetical_energy_rates_usd_per_mwh,a.energy_usd_per_mwh[id]??null);}catch(e){costError=e.message;energy={state:'invalid',rows:[]};}
  try{land=WattsCostWater.landCost(a.acres,a.land_usd_per_acre[id]??null);}catch(e){costError=e.message;land={state:'invalid'};}
  const utility_scale={basis:'dashboard facility annual electricity ÷ utility EIA-861 2025 total retail sales',facility_annual_mwh:fac.annual_facility_mwh,
   rows:(c.electricity.utility_annual_sales||[]).map(u=>({utility:u.utility,eia_utility_id:u.eia_utility_id,total_sales_mwh:u.total_sales_mwh,share_pct:u.total_sales_mwh>0?Math.round(fac.annual_facility_mwh/u.total_sales_mwh*10000)/100:null}))};
  return {county_fips:id,name:c.name,energy_only_cost:energy,utility_scale,electricity:c.electricity,land_reference:c.land,industrial_acreage:c.industrial_acreage,land_what_if:land,
   connection_and_upgrade:c.connection_and_upgrade,construction_and_site:c.construction_and_site,water_evidence:c.water_evidence,policy_leads:c.policy_leads};
 });
 const hm=ev.hazard_methods;
 const leaderSets=new Set(hm.alternatives.map(x=>[...x.diagnostic_leaders].sort().join('+')));
 return {kind:'watts-next-comparison-model',definition_version:1,pilot_evidence_as_of:ev.as_of,pilot_evidence_inputs:ev.inputs,
  facility:fac,facility_definition:ev.facility_definition,
  requirements:{policy,policy_label:WattsPilotEligibility.POLICIES[policy].label,alternative_policy:alt,rules:ev.requirement_rules,rows:requirements,capacity_test:capacityTest,
   screening_scope:'County screening, not site feasibility'},
  cost_and_water:{assumptions:a,cost_assumptions:ev.cost_assumptions,facility_water:water,counties:costs,error:costError},
  hazards:{status:hm.status,source_version:hm.source_version,common_hazards:hm.common_hazards,alternatives:hm.alternatives.map(x=>({...x,values:Object.fromEntries(ids.map(id=>[id,x.values[id]??null]))})),
   distinct_leader_sets:leaderSets.size,summary:hm.summary,limitations:hm.limitations,decision_issue:hm.decision_issue,replay:hm.replay,
   by_county:Object.fromEntries(ids.map(id=>[id,ev.counties[id].hazards])),composite:'withheld'}};
}

function outcomeCell(o){return `<td class="outcome ${esc(o)}">${esc(OUTCOME_TEXT[o]||o)}</td>`;}
function cardLines(m,id){
 const r=m.requirements.rows.find(r=>r.county_fips===id);if(!r)return '';
 return `<div>Must-haves at ${esc(fmt(m.facility.design_facility_mw,1))} MW: <b>${esc(r.label)}</b></div><div>Best match: <b>${r.screening.excluded_from_best_match?'Excluded by screening':'Included'}</b></div>`;
}
function renderRequirements(m,data){
 const rq=m.requirements,n=rq.rows.length,excluded=rq.rows.filter(r=>r.screening.excluded_from_best_match).length;
 $('requirement-policy').value=rq.policy;
 $('requirements-summary').textContent=`This center needs ${fmt(m.facility.design_facility_mw,1)} MW of design facility demand (${m.facility.basis==='IT'?fmt(m.facility.entered_mw)+' MW IT × PUE '+m.facility.pue.toFixed(2):'entered whole-facility MW'}). `+(n?`${n-excluded} of ${n} selected counties remain in the best match under “${rq.policy_label}”.`:'');
 $('requirements-table').innerHTML='<table><caption>Pilot requirement records are an unreviewed fixture. Sprint sizes are whole-facility MW.</caption><thead><tr><th>County</th><th>Power capacity</th><th>Water service at a site</th><th>Applicable tariff</th><th>Local restrictions</th><th>This center ('+esc(fmt(m.facility.design_facility_mw,1))+' MW)</th>'+SPRINT_SIZES.map(mw=>'<th>'+mw+' MW</th>').join('')+'<th>Best match</th><th>Under the other option</th></tr></thead><tbody>'+rq.rows.map(r=>'<tr><th>'+esc(short(r.name))+'</th>'+outcomeCell(r.checks.deliverable_power.outcome)+outcomeCell(r.checks.water.outcome)+outcomeCell(r.checks.tariff.outcome)+'<td class="outcome '+esc(r.checks.local_restrictions.outcome)+'" title="'+esc(r.restrictions.records.map(x=>x.jurisdiction+': '+x.reason).join(' | '))+'">'+esc(r.restrictions.label)+'</td>'+outcomeCell(r.outcome)+SPRINT_SIZES.map(mw=>outcomeCell(r.by_sprint_size[mw])).join('')+'<td>'+(r.screening.excluded_from_best_match?'Excluded':'Included')+'</td><td>'+(r.under_alternative_policy.excluded_from_best_match?'Excluded':'Included')+'</td></tr>').join('')+'</tbody></table><p class="fine">Next evidence: power '+'<a href="https://github.com/jeffsickoria/watts-next/issues/71" target="_blank" rel="noopener">#71</a>, water <a href="https://github.com/jeffsickoria/watts-next/issues/64" target="_blank" rel="noopener">#64</a>, tariff <a href="https://github.com/jeffsickoria/watts-next/issues/40" target="_blank" rel="noopener">#40</a>, local restrictions <a href="https://github.com/jeffsickoria/watts-next/issues/69" target="_blank" rel="noopener">#69</a>. Only verified, effective restrictions can exclude a county; city or town restrictions mark it partially restricted.</p>';
 const t=rq.capacity_test;$('capacity-test').value=t?t.capacity_mw:'';
 $('capacity-test-table').innerHTML=t?'<table><caption>What-if only: '+esc(fmt(t.capacity_mw))+' MW treated as confirmed at every site</caption><thead><tr><th>County</th><th>Power at '+esc(fmt(m.facility.design_facility_mw,1))+' MW</th><th>Overall</th>'+SPRINT_SIZES.map(mw=>'<th>'+mw+' MW</th>').join('')+'</tr></thead><tbody>'+t.rows.map(r=>{const c=rq.rows.find(x=>x.county_fips===r.county_fips);return '<tr><th>'+esc(short(c.name))+'</th>'+outcomeCell(r.power)+outcomeCell(r.overall)+SPRINT_SIZES.map(mw=>outcomeCell(r.by_sprint_size[mw])).join('')+'</tr>';}).join('')+'</tbody></table>':'';
}
function renderCostWater(m){
 const cw=m.cost_and_water,a=cw.assumptions,rates=cw.cost_assumptions.hypothetical_energy_rates_usd_per_mwh;
 for(const [id,key] of [['site-acres','acres'],['wue','wue_l_per_kwh'],['max-day','max_day_factor']])if(document.activeElement!==$(id))$(id).value=a[key]??'';
 $('water-basis').value=a.water_basis;$('cost-water-error').textContent=cw.error;
 const cols=cw.counties,w=cw.facility_water;
 const row=(label,cells,note='')=>'<tr><th scope="row">'+label+(note?'<small>'+note+'</small>':'')+'</th>'+cells.join('')+'</tr>';
 const same=v=>cols.map(()=>'<td>'+v+'</td>');
 const waterText=w.state==='user_assumption'?esc(fmt(w.annual_gallons/1e6,1))+' million gallons/yr ('+esc(w.water_basis)+')<br>'+esc(fmt(w.average_day_gallons))+' gal/day average'+(w.max_day_gallons!=null?'<br>'+esc(fmt(w.max_day_gallons))+' gal on the maximum day':'')+'<br><span class="tag">Your assumption</span>':'<span class="tag muted">Not calculated</span> '+esc(w.reason);
 $('cost-water-table').innerHTML='<table><caption>Facility: '+esc(fmt(m.facility.design_facility_mw,1))+' MW design demand · '+esc(fmt(m.facility.annual_facility_mwh))+' MWh/yr facility electricity'+(m.facility.full_load_all_year?' (full load all year: an illustration, not an expected bill)':'')+'</caption><thead><tr><th>Item</th>'+cols.map(c=>'<th>'+esc(short(c.name))+'</th>').join('')+'</tr></thead><tbody>'
 +row('Energy-only cost at hypothetical rates',cols.map(c=>'<td>'+(c.energy_only_cost.rows||[]).filter(r=>r.state==='hypothetical_sensitivity_rate').map(r=>'$'+r.usd_per_mwh+'/MWh: '+usdM(r.annual_usd)+'/yr').join('<br>')+'<br><span class="tag muted">Hypothetical, not a tariff</span></td>'),'Same rates in every county; excludes demand, delivery, riders, taxes and connection costs')
 +row('Your energy rate ($/MWh)',cols.map(c=>{const u=(c.energy_only_cost.rows||[]).find(r=>r.state==='user_assumption');return '<td><input class="cell-input" type="number" min="0" step="any" inputmode="decimal" data-county-rate="'+esc(c.county_fips)+'" aria-label="Your energy rate for '+esc(short(c.name))+', dollars per MWh" value="'+esc(a.energy_usd_per_mwh[c.county_fips]??'')+'">'+(u?'<br>'+usdM(u.annual_usd)+'/yr <span class="tag">Your assumption</span>':'')+'</td>';}),'Optional; energy only')
 +row('Average price paid (EIA 2025)',cols.map(c=>{const rows=(c.electricity.utility_average_prices||[]);const by={};for(const r of rows)(by[r.utility]||=[]).push(r);return '<td>'+(Object.entries(by).map(([u,rs])=>'<b>'+esc(u)+'</b>: '+rs.map(r=>esc(r.customer_class)+' '+(r.service_type==='Delivery'?'delivery only ':'')+'$'+r.average_usd_per_kwh.toFixed(3)+'/kWh').join('; ')).join('<br>')||'Not available')+'<br><span class="tag muted">Average across customers, not a tariff</span></td>';}),'Revenue ÷ sales by utility and class; bundled includes supply')
 +row('Applicable tariff',cols.map(c=>'<td><span class="tag muted">Unknown</span> '+esc(c.electricity.label)+'<br><small>'+utilityGroups(c.electricity.utility_presence)+'</small></td>'),'EIA-861 2025 presence is not parcel service')
 +row('Facility use as share of utility sales (EIA 2025)',cols.map(c=>'<td>'+(c.utility_scale.rows.length?c.utility_scale.rows.map(r=>'<b>'+esc(r.utility)+'</b>: '+(r.share_pct===null?'n/a':esc(fmt(r.share_pct,1))+'%')+' <span class="muted">of '+esc(fmt(r.total_sales_mwh/1e6,1))+' million MWh</span>').join('<br>'):'Not available')+'<br><span class="tag muted">Scale context only; not capacity or feasibility</span></td>'),'This facility\'s yearly electricity ÷ each utility\'s 2025 sales across its whole territory (wider than the county)')
 +row('Published large-load schedules',cols.map(c=>'<td>'+(c.electricity.published_schedules||[]).map(sc=>'<b>'+esc(sc.utility)+'</b>: '+esc(sc.schedule)+(sc.effective?' (effective '+esc(sc.effective)+')':'')+'<br>'+(sc.charges?esc(sc.charges.slice(0,3).map(ch=>ch.component+' '+(ch.unit.startsWith('USD/kWh')?'$'+ch.value.toFixed(4):'$'+fmt(ch.value,2))+' '+ch.unit.replace('USD/','per ')).join('; ')):'<span class="tag muted">'+(sc.status==='approved_terms_charges_not_retrieved'?'Terms approved; charges not retrieved':'Not retrieved')+'</span>')+(/superseded/i.test(sc.charges_note||'')?'<br><span class="tag amber">Superseded</span> <small>'+esc(sc.charges_note)+'</small>':'')+(sc.source?.url?' <a href="'+esc(sc.source.url)+'" target="_blank" rel="noopener">Source</a>':'')).join('<br><br>')+'<br><span class="tag muted">Published schedule; site applicability unconfirmed; not a bill</span></td>'),'From official tariff documents; review pending (#40)')
 +row('Land: published reference',cols.map(c=>{const l=c.land_reference;return '<td>'+(l.evidence_state==='unavailable'?'<span class="tag muted">Unavailable</span> '+esc(l.label):money(l.median_usd_per_acre)+'/acre median, '+esc(l.published_rows)+' '+esc(l.sale_year)+' sales ('+esc(l.range_label||'range')+' '+money(l.low_usd_per_acre)+'–'+money(l.high_usd_per_acre)+')'+(l.large_lot_median_usd_per_acre?'; 5+ acres: '+money(l.large_lot_median_usd_per_acre)+'/acre median ('+esc(l.large_lot_deeds)+' deeds)':'')+(l.spread_note?'<br><small>'+esc(l.spread_note)+'</small>':'')+'<br><span class="tag muted">'+(l.evidence_state==='public_records_industrial_land_not_comparable'?'Industrial land, not data-centre land; not comparable':'Published market reference, not comparable')+'</span> <a href="'+esc(l.source_url)+'" target="_blank" rel="noopener">Source</a>')+'</td>';}),'Unscreened for lot size, rights and linked sales')
 +row('Industrial land in the county',cols.map(c=>{const a=c.industrial_acreage;return '<td>'+(a&&a.evidence_state!=='not_compiled'?esc(fmt(a.acres_by_category.developable_industrial_land))+' acres vacant developable, '+esc(fmt(a.acres_by_category.potentially_developable_industrial_land))+' potentially developable<br><span class="tag muted">Assessor use codes; zoning permission not checked</span>':'<span class="tag muted">Not compiled</span>')+'</td>';}),'Context only; not in the score')
 +row('Your land price ($/acre)',cols.map(c=>{const l=c.land_what_if;return '<td><input class="cell-input" type="number" min="0" step="any" inputmode="decimal" data-county-land="'+esc(c.county_fips)+'" aria-label="Your land price for '+esc(short(c.name))+', dollars per acre" value="'+esc(a.land_usd_per_acre[c.county_fips]??'')+'">'+(l.state==='user_assumption'?'<br>'+usdM(l.usd)+' for '+esc(fmt(l.acres))+' acres <span class="tag">Your assumption</span>':'')+'</td>';}),'Needs site acreage above')
 +row('Connection and upgrade cost',cols.map(c=>'<td><span class="tag muted">Unavailable</span> '+esc(c.connection_and_upgrade.label)+'</td>'),'<a href="https://github.com/jeffsickoria/watts-next/issues/71" target="_blank" rel="noopener">#71</a>')
 +row('Construction and site preparation',cols.map(c=>'<td><span class="tag muted">Unavailable</span> '+esc(c.construction_and_site.label)+'</td>'),'<a href="https://github.com/jeffsickoria/watts-next/issues/40" target="_blank" rel="noopener">#40</a>')
 +row('Facility water use',same(waterText),'Same facility in each county; needs a declared WUE')
 +row('Published water evidence (not site service)',cols.map(c=>'<td>'+c.water_evidence.map(e=>esc(e.evidence_type.replace(/_/g,' '))+': <b>'+esc(e.status)+'</b>').join('<br>')+'</td>'),'Dated observations; site service needs provider confirmation')
 +'</tbody></table>';
 $('cost-water-details').innerHTML=cols.map(c=>'<details><summary>'+esc(short(c.name))+': water and policy evidence</summary><ul>'+c.water_evidence.map(e=>'<li><strong>Published evidence, '+esc(e.evidence_type.replace(/_/g,' '))+': '+esc(e.status)+'</strong>. '+esc(e.summary)+' <small>('+esc(e.period)+'; checked '+esc(e.checked)+')</small></li>').join('')+'</ul>'+(c.policy_leads.length?'<p><strong>Policy leads (review pending):</strong></p><ul>'+c.policy_leads.map(p=>'<li>'+esc(p.jurisdiction_name)+' · '+esc(p.policy_type)+': '+esc(p.summary)+' <a href="'+esc(p.source_url)+'" target="_blank" rel="noopener">Source</a></li>').join('')+'</ul>':'')+'</details>').join('')+'<p class="fine">Energy-only cost excludes: '+esc(cw.cost_assumptions.exclusions.join(', '))+'. Rates have no currency year and are not tariffs.</p>';
}
function renderHazards(m){
 const h=m.hazards,ids=m.requirements.rows.map(r=>r.county_fips),names=Object.fromEntries(m.requirements.rows.map(r=>[r.county_fips,short(r.name)]));
 $('hazard-summary').textContent=`${h.alternatives.length} executable methods from the replayed FEMA review name ${h.distinct_leader_sets} different diagnostic leader sets; leaving out one hazard changes the leader in ${h.summary.leave_one_out_leader_changes} of ${h.summary.leave_one_hazard_out_cases} cases. Higher values mean lower relative frequency. No method is adopted and the composite score stays withheld (#84).`;
 $('hazard-methods').innerHTML='<table><caption>'+esc(h.source_version)+' · shared hazards only · diagnostic, not suitability</caption><thead><tr><th>Method</th>'+ids.map(id=>'<th>'+esc(names[id])+'</th>').join('')+'<th>Diagnostic leader</th></tr></thead><tbody>'+h.alternatives.map(x=>'<tr><th>'+esc(METHOD_TEXT[x.normalization]||x.normalization)+', '+esc(METHOD_TEXT[x.aggregation]||x.aggregation)+'</th>'+ids.map(id=>'<td>'+(x.values[id]==null?'Missing':fmt(x.values[id],1))+'</td>').join('')+'<td>'+esc(x.diagnostic_leaders.map(f=>names[f]||f).join(' = '))+'</td></tr>').join('')+'</tbody></table>';
 const hazards=[...new Set(ids.flatMap(id=>h.by_county[id].map(c=>c.hazard)))];
 $('hazard-details').innerHTML='<table><caption>Annualized frequency (source field_AFREQ). “Missing” is not zero. Hazards missing in any county are left out of the shared set.</caption><thead><tr><th>Hazard</th>'+ids.map(id=>'<th>'+esc(names[id])+'</th>').join('')+'<th>In shared set</th></tr></thead><tbody>'+hazards.map(z=>{const cells=ids.map(id=>h.by_county[id].find(c=>c.hazard===z));return '<tr><th>'+esc(cells.find(Boolean)?.name||z)+'</th>'+cells.map(c=>'<td>'+(!c||c.missing||c.raw_frequency==null?'Missing':fmt(c.raw_frequency,4))+'</td>').join('')+'<td>'+(h.common_hazards.includes(z)?'Yes':'No')+'</td></tr>';}).join('')+'</tbody></table><p class="fine">'+esc(h.limitations[1]||'')+' Replay: <code>'+esc(h.replay)+'</code></p>';
}
function render(data,m){renderRequirements(m,data);renderCostWater(m);renderHazards(m);}
function briefSprintTable(rows,names,caption,className){
 return '<table class="'+className+'"><caption>'+esc(caption)+'</caption><thead><tr><th>County</th>'+SPRINT_SIZES.map(mw=>'<th>'+mw+' MW</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><th>'+esc(names[r.county_fips]||r.county_fips)+'</th>'+SPRINT_SIZES.map(mw=>outcomeCell(r.by_sprint_size[mw])).join('')+'</tr>').join('')+'</tbody></table>';
}
function briefHTML(m){
 const f=m.facility,rq=m.requirements,cw=m.cost_and_water,w=cw.facility_water;
 const names=Object.fromEntries(rq.rows.map(r=>[r.county_fips,r.name]));
 return '<h2>Facility definition</h2><div class="brief-line"><span>Design facility demand</span><strong>'+esc(fmt(f.design_facility_mw,1))+' MW</strong></div><div class="brief-line"><span>Operating level / annual facility electricity</span><strong>'+esc(fmt(f.operating_peak_mw,1))+' MW · '+esc(fmt(f.annual_facility_mwh))+' MWh</strong></div>'
 +'<h2>Must-haves (county screening, not site feasibility)</h2><p>Policy for unverified must-haves: '+esc(rq.policy_label)+'.</p><ul>'+rq.rows.map(r=>'<li><strong>'+esc(r.name)+'</strong>: '+esc(r.label)+' at '+esc(fmt(f.design_facility_mw,1))+' MW; power '+esc(OUTCOME_TEXT[r.checks.deliverable_power.outcome])+', water '+esc(OUTCOME_TEXT[r.checks.water.outcome])+', tariff '+esc(OUTCOME_TEXT[r.checks.tariff.outcome])+', local restrictions '+esc(r.restrictions.label)+(r.restrictions.records.length?' ('+esc(r.restrictions.records.map(x=>x.jurisdiction).join(', '))+')':'')+'; best match '+(r.screening.excluded_from_best_match?'excluded':'included')+'.</li>').join('')+'</ul>'+(rq.capacity_test?'<p>What-if capacity test (not evidence): '+esc(fmt(rq.capacity_test.capacity_mw))+' MW → '+rq.capacity_test.rows.map(r=>esc(OUTCOME_TEXT[r.power])).join(', ')+'.</p>':'')
 +briefSprintTable(rq.rows,names,'Sprint sizes (whole-facility MW): provisional must-have outcomes','brief-sprint-requirements')
 +(rq.capacity_test?briefSprintTable(rq.capacity_test.rows,names,'What-if only (not evidence): '+fmt(rq.capacity_test.capacity_mw)+' MW capacity; overall outcomes by whole-facility size','brief-sprint-capacity'):'')
 +'<h2>Utility scale</h2><p>This facility\'s yearly electricity as a share of each utility\'s 2025 sales (whole territory; scale context, not capacity):</p><ul>'+cw.counties.map(c=>'<li><strong>'+esc(c.name)+'</strong>: '+(c.utility_scale.rows.map(r=>esc(r.utility)+' '+(r.share_pct===null?'n/a':esc(fmt(r.share_pct,1))+'%')).join('; ')||'not available')+'</li>').join('')+'</ul>'
 +'<h2>Cost and water</h2><ul>'+cw.counties.map(c=>'<li><strong>'+esc(c.name)+'</strong>: energy-only at hypothetical rates '+(c.energy_only_cost.rows||[]).map(r=>'$'+r.usd_per_mwh+'/MWh '+usdM(r.annual_usd)+(r.state==='user_assumption'?' (your rate)':'')).join(', ')+'; published schedules: '+((c.electricity.published_schedules||[]).map(sc=>sc.utility+' '+sc.schedule.split(' ')[0]+(sc.charges?'':' (charges not retrieved)')+(/superseded/i.test(sc.charges_note||'')?' (superseded; newer rates pending check)':'')).join(', ')||'none recorded')+'; land '+(c.land_reference.evidence_state==='unavailable'?'unavailable':(c.land_reference.evidence_state==='public_records_industrial_land_not_comparable'?'recorded industrial land median ':'published data-centre land median ')+money(c.land_reference.median_usd_per_acre)+'/acre, not comparable')+(c.land_what_if.state==='user_assumption'?'; your land what-if '+usdM(c.land_what_if.usd):'')+'; connection and construction unavailable.</li>').join('')+'</ul><p>Facility water: '+(w.state==='user_assumption'?esc(fmt(w.annual_gallons/1e6,1))+' million gallons/yr ('+esc(w.water_basis)+', your WUE '+esc(w.wue_l_per_kwh)+' L/kWh)':'not calculated. '+esc(w.reason||''))+'</p>'
 +'<h2>Natural hazards</h2><p>'+esc(m.hazards.alternatives.length)+' methods, '+esc(m.hazards.distinct_leader_sets)+' different diagnostic leader sets; composite withheld.</p>';
}
root.WattsPanels=Object.freeze({model,render,cardLines,briefHTML,SPRINT_SIZES});
})(globalThis);
