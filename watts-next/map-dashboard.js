// Cloud adapter for the existing map dashboard. Arithmetic comparisons and
// frozen ISNE research are explicit; no unavailable Python API is impersonated.
'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,d=0)=>n==null?'Not available':Number(n).toLocaleString('en-US',{maximumFractionDigits:d});
let release,results=[];
function inputs(){return {load_mw:Number($('load_mw').value),basis:$('load_basis').value,utilization:Number($('utilization').value),pue:Number($('pue').value),profile:$('profile').value};}
function compare(event){
 event?.preventDefault();if(!release)return;
 const s=inputs();results=release.regions.map(r=>WattsScenario.calculate(r,s));
 WattsContext.update({scenario:s});
 $('load_mw_value').textContent=num(s.load_mw)+' MW';$('utilization_value').textContent=num(s.utilization*100)+'%';$('pue_value').textContent=s.pue.toFixed(2);$('pue').disabled=s.basis==='facility';
 document.querySelectorAll('[data-load]').forEach(b=>b.classList.toggle('active',Number(b.dataset.load)===s.load_mw));
 $('state').textContent='Historical scenario';
 $('screening').innerHTML='<p class="notice">Regional context only. No county has been assigned this regional demand, and no site capacity is established.</p><div class="screen-grid">'+results.map((r,i)=>'<article class="screen-card"><h3>'+esc(release.regions[i].name)+'</h3><p class="outcome">Site power unknown</p><dl><dt>Historical peak</dt><dd>'+num(r.baseline_peak_mw)+' MW</dd><dt>Added combined peak</dt><dd>'+num(r.peak_increment_mw,1)+' MW</dd><dt>Extra hours above p99</dt><dd>'+num(r.additional_hours_above_p99)+'</dd><dt>Hours above prior peak</dt><dd>'+num(r.hours_above_historical_peak)+'</dd><dt>Facility energy</dt><dd>'+num(r.annual_facility_mwh/1000,1)+' GWh</dd></dl><p class="hint">'+esc(release.regions[i].timezone)+' · historical prototype</p></article>').join('')+'</div>';
 $('cloud-comparison-table').innerHTML='<table><caption>2025 regional demand with added facility load; no dispatch optimization</caption><tr><th>Region</th><th>Historical peak MW</th><th>Combined peak MW</th><th>Additional hours above p99</th><th>Facility MWh</th></tr>'+results.map((r,i)=>'<tr><td>'+esc(release.regions[i].name)+'</td><td>'+num(r.baseline_peak_mw)+'</td><td>'+num(r.combined_peak_mw,1)+'</td><td>'+num(r.additional_hours_above_p99)+'</td><td>'+num(r.annual_facility_mwh)+'</td></tr>').join('')+'</table>';
 $('status').textContent='Comparison ready · '+(s.basis==='facility'?'facility basis; PUE not applied':'IT × utilization × PUE')+' · no site-capacity inference';
 const region=release.regions[0],byHour=Array.from({length:24},()=>[]);region.demand_mw.forEach((v,i)=>byHour[region.local_hours[i]].push(v));
 const means=byHour.map(a=>a.reduce((x,y)=>x+y,0)/a.length),max=Math.max(...means),points=means.map((v,h)=>(34+h*12.4)+','+(150-120*v/max)).join(' ');
 $('resilience_summary').innerHTML='<div class="mini-metrics"><div><span>Region</span><strong>ISO New England</strong></div><div><span>Calendar</span><strong>Eastern local</strong></div></div><svg class="resilience-chart" viewBox="0 0 340 175" role="img" aria-label="2025 ISO New England average demand by local hour; zero-based vertical axis"><path d="M34 15 V150 H325" fill="none" stroke="#c7d2d7"/><text x="0" y="29" font-size="9">'+num(max)+'</text><text x="19" y="153" font-size="9">0</text><text x="34" y="169" font-size="9">00</text><text x="310" y="169" font-size="9">23</text><polyline points="'+points+'" fill="none" stroke="#20a7c4" stroke-width="3"/></svg><p class="hint">Published regional demand, averaged by hour. This is not a resilience or outage-risk estimate.</p>';
}
function researchPanels(){
 const record=release.isne.evaluation.records.find(r=>r.case==='reference'&&r.profile==='Constant'),base=record.options[0];
 $('optimizer_summary').innerHTML='<table class="option-table"><caption>ISNE · frozen reference case · constant shape</caption><tr><th>Strategy</th><th>Combined peak MW</th><th>Bill change</th></tr>'+record.options.map(o=>'<tr><td>'+esc(o.strategy)+'</td><td>'+num(o.regional_combined_peak_mw,1)+'</td><td>'+num(o.modeled_period_bill_usd-base.modeled_period_bill_usd)+' USD</td></tr>').join('')+'</table><p class="hint">100 MW assumed capacity; 20% flexible work; no storage. Jul–Dec 2025. This experiment is separate from the campus slider above.</p><p class="cloud-link"><a href="research.html#isne">Explore all ISNE cases and exact exports →</a></p>';
 const forecast=release.ferc.forecasts;
 $('planning_outlook').innerHTML='<p class="plain-warning">FERC ISNE planning-area forecast · conditional evidence. Forecast demand is not spare capacity.</p><div class="planning-regions">'+[forecast[0],forecast.at(-1)].map(r=>'<span><span>'+r.year+' forecast<small>Summer / winter peak demand</small></span><b>'+num(r.summer_peak_mw)+' / '+num(r.winter_peak_mw)+' MW</b></span>').join('')+'</div><p class="cloud-link"><a href="research.html#evidence">Inspect forecasts, planning documents and source states →</a></p>';
 const list=document.querySelector('.source-list');list.innerHTML=[['EIA','Historical demand','Conditional / prototype'],['BLS','Pilot LAUS + QCEW','Acquired'],['FERC','Planning-area outlook','Conditional'],['Census','County boundaries','Candidate'],['ACS','Community estimates','Not acquired'],['USGS','Water','Next'],['FEMA','Hazards','Next'],['EPA','Emissions','Next']].map(([n,p,s])=>'<li><b>'+n+'</b><span>'+p+'</span><em>'+s+'</em></li>').join('');
 $('coverage').textContent='Source acceptance is independent of loading or acquisition. National workforce is the historical August 2025 prototype. Newer pilot labor evidence covers three counties only.';
 $('evidence-matrix').innerHTML='<p><a href="research.html#evidence">Open the full source library</a></p>';
}
async function start(){try{
 const response=await fetch('dashboard-data.json');if(!response.ok)throw Error('Research release unavailable');release=await response.json();
 const saved=WattsContext.get().scenario;for(const [id,key] of [['load_mw','load_mw'],['load_basis','basis'],['utilization','utilization'],['pue','pue'],['profile','profile']])$(id).value=saved[key];
 $('scenario').addEventListener('submit',compare);
 ['load_mw','load_basis','utilization','pue','profile'].forEach(id=>$(id).addEventListener('input',compare));
 document.querySelectorAll('[data-load]').forEach(b=>b.addEventListener('click',()=>{$('load_mw').value=b.dataset.load;compare();}));
 $('export-map').addEventListener('click',()=>{const payload={release_id:release.release_id,scenario:inputs(),results:results.map(({sorted_baseline,sorted_combined,...r})=>r),limitations:release.limitations};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='watts-next-map-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 researchPanels();compare();await WattsCountyMap.mount(release.counties);WattsResearch.start(release);
 }catch(error){$('status').textContent=error.message;$('county_map_status').textContent='Map or data could not load. Reload this release.';}}
start();
