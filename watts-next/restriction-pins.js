// Restriction pins for the county map. Shared by the browser and Node tests.
// Leads only: every pin is review_pending (#69); nothing here scores, excludes or ranks a county.
(function(root){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CLASS_LABEL={adopted:'Adopted (as recorded)',proposed:'Proposed',related_limit:'Related limit, not a moratorium'};
const CONFIRMED=new Set(['adopted','effective','enacted']);
// December 7, 2026 review: an adopted pin whose record does not yet confirm the legal status gets its own label and symbol.
function unconfirmedAdopted(pin){return pin.map_class==='adopted'&&(Boolean(pin.awaiting)||!CONFIRMED.has(pin.record?.legal_status));}
function classLabel(pin){if(pin.status_wording)return pin.status_wording+(unconfirmedAdopted(pin)?' (details being confirmed)':'');return unconfirmedAdopted(pin)?'Adopted, details being confirmed':CLASS_LABEL[pin.map_class];}
const SOURCE_LABEL={'official record':'Official record','news report':'News report','official text; adoption reported in news':'Official text; adoption from news'};
function legalStatus(pin){const s=(pin.record&&pin.record.legal_status)||'unknown';return CONFIRMED.has(s)?s[0].toUpperCase()+s.slice(1)+' (per record)':s==='unknown'?'Not yet confirmed (record says unknown)':s[0].toUpperCase()+s.slice(1)+' (per record)';}
function reviewLabel(pin){const e=(pin.record&&pin.record.evidence_state)||'review_pending';return e==='review_pending'?'Review pending (#69)':'Evidence state: '+e;}
const EXTENT_LABEL={total:'Total: whole area, every size',partial:'Partial: part of the area, a size limit or exceptions',unclear:'Extent not confirmed'};
function extentLabel(pin){
 if(pin.extent==='unclear'&&pin.coverage==='whole'&&pin.size_rule==='unknown')return 'Recorded area-wide; size threshold unconfirmed';
 return EXTENT_LABEL[pin.extent];
}
const ORANGE='#b4530a',BLUE='#1d4ed8',CLUSTER_ZOOM=4;
// A size-limited restriction applies only above its limit. Unknown size rules and an unset facility size always count.
// A rule that also applies by another measure (also_applies_by, e.g. floor area) stays unknown below the power limit,
// because the dashboard knows only the facility's power.
function applies(pin,designMw){
 if(pin.size_rule!=='above_threshold')return pin.size_rule==='all_sizes'?'yes':'unknown';
 if(!Number.isFinite(designMw))return 'unknown';
 if(designMw>pin.applies_above_mw)return 'yes';
 return pin.also_applies_by?'unknown':'no';
}
function visible(pin,designMw){return applies(pin,designMw)!=='no';}
function forCounty(layer,fips){return (layer?.pins||[]).filter(p=>p.county_fips===fips);}
function allowableShare(layer,fips,designMw){
 const area=layer?.county_land_area_sqm?.[fips];if(!area)return null;
 const pins=forCounty(layer,fips);
 const county=pins.find(p=>p.level==='county'&&p.map_class==='adopted'&&visible(p,designMw));
 if(county)return {share:null,reason:'County-level measure with exceptions that are not mapped, so no share is computed.'};
 const counted=pins.filter(p=>p.counts_toward_allowable_share&&visible(p,designMw));
 const restricted=counted.reduce((s,p)=>s+p.land_area_sqm,0);
 return {share:Math.max(0,1-restricted/area),restricted_sqm:restricted,county_sqm:area,counted:counted.map(p=>p.record.name),
  understated:counted.some(p=>p.exceptions),assumes_unknown_size:counted.some(p=>p.size_rule==='unknown'),
  unconfirmed:counted.filter(unconfirmedAdopted).map(p=>p.record.name)};
}
function effect(pin,designMw){
 if(!pin.record.pilot)return 'Outside the three pilot counties: kept as a lead for later expansion, with no effect on the pilot comparison.';
 if(pin.level==='state')return pin.map_class==='proposed'?'Proposed state bill: no effect unless it is enacted. Shown for every county in the state.':'Statewide conditions, not a ban. Shown as context for every county in the state.';
 if(pin.level==='county')return (pin.status_wording?pin.status_wording+', with exceptions':'County-level measure with exceptions')+'. The county shows "Needs verification" until #69 confirms the terms. Exempt cases stay visible.';
 if(pin.map_class==='proposed')return 'No effect yet. Shown so it can be watched; it counts only once adopted and confirmed.';
 if(pin.map_class==='related_limit')return 'Not a moratorium. Shown as context: it can affect power or permits but does not change eligibility by itself.';
 const verified=(pin.record.evidence_state||'review_pending')==='verified';
 const status=verified?'Verified local restriction: the county stays in the comparison, partly restricted.':'Unreviewed lead: the local-restriction check shows "Needs verification" until #69 confirms it; it does not yet mark the county partly restricted.';
 if(!pin.counts_toward_allowable_share)return status;
 const a=applies(pin,designMw);
 return status+(a==='no'?' At this facility size it does not apply, so its land is not subtracted from the allowable share below.':' Its land is subtracted from the provisional allowable share below'+(a==='unknown'?' because it may apply at this size':'')+'.');
}
function symbol(pin,x,y,selected,s=1){
 // s converts screen pixels to map units so pins keep the same on-screen size at every zoom.
 const ring=selected?'<circle cx="'+x+'" cy="'+y+'" r="'+9.5*s+'" fill="none" stroke="'+BLUE+'" stroke-width="'+2.5*s+'"/>':'';
 if(pin.map_class==='related_limit')return ring+'<rect x="'+(x-4*s)+'" y="'+(y-4*s)+'" width="'+8*s+'" height="'+8*s+'" transform="rotate(45 '+x+' '+y+')" fill="#e5e7eb" stroke="#4b5563" stroke-width="'+1.4*s+'" stroke-dasharray="'+2*s+' '+1.5*s+'"/>';
 if(pin.map_class==='proposed')return ring+'<circle cx="'+x+'" cy="'+y+'" r="'+4.6*s+'" fill="#fff" stroke="'+ORANGE+'" stroke-width="'+2.2*s+'"/>';
 const r=(pin.level==='county'?6.5:5.4)*s;
 const pend=unconfirmedAdopted(pin)?'<circle cx="'+x+'" cy="'+y+'" r="'+(r+2.4*s)+'" fill="none" stroke="'+ORANGE+'" stroke-width="'+1.2*s+'" stroke-dasharray="'+2*s+' '+1.6*s+'"/>':'';
 if(pin.extent==='partial')return ring+pend+'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#fff" stroke="'+ORANGE+'" stroke-width="'+1.6*s+'"/><path d="M'+x+' '+(y-r)+' A'+r+' '+r+' 0 0 0 '+x+' '+(y+r)+' Z" fill="'+ORANGE+'"/>';
 const dot=pin.extent==='unclear'?'<circle cx="'+x+'" cy="'+y+'" r="'+1.7*s+'" fill="#fff"/>':'';
 return ring+pend+'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+ORANGE+'" stroke="#fff" stroke-width="'+1.4*s+'"/>'+dot;
}
// project: the county map's own lon/lat → SVG projection. zoom: current map zoom (1 = whole country).
function svg(layer,project,designMw,selectedId,zoom=1){
 // Below CLUSTER_ZOOM, a county with several pins shows one numbered badge (select it to list them).
 const s=1/Math.max(1,zoom),shown=(layer?.pins||[]).filter(p=>p.level!=='state'&&visible(p,designMw));
 const byCounty={};shown.forEach(p=>(byCounty[p.county_fips]=byCounty[p.county_fips]||[]).push(p));
 const out=[],placed=[];
 Object.entries(byCounty).forEach(([fips,ps])=>{
  if(zoom<CLUSTER_ZOOM&&ps.length>1&&!ps.some(p=>p.id===selectedId)){
   const pts=ps.map(p=>project([p.lon,p.lat])),x=pts.reduce((a,q)=>a+q[0],0)/pts.length,y=pts.reduce((a,q)=>a+q[1],0)/pts.length;
   const label=ps.length+' policy records in this county; select to view';
   out.push('<g class="restriction-cluster" data-county="'+esc(fips)+'" role="button" tabindex="0" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title><circle cx="'+x+'" cy="'+y+'" r="'+9*s+'" fill="#fff" stroke="'+ORANGE+'" stroke-width="'+2*s+'"/><text x="'+x+'" y="'+(y+3.4*s)+'" text-anchor="middle" font-size="'+10*s+'" font-weight="700" fill="#7c2d12">'+ps.length+'</text></g>');
   return;
  }
  ps.forEach(p=>{
   const [anchorX,anchorY]=project([p.lon,p.lat]),gap=18*s;
   let x=anchorX,y=anchorY;
   const overlaps=()=>placed.some(([px,py])=>Math.hypot(x-px,y-py)<gap-1e-9);
   const directions=[[1,0],[-1,0],[0,1],[0,-1]];
   for(let step=0;overlaps();step++){
    const distance=(Math.floor(step/directions.length)+1)*gap,[dx,dy]=directions[step%directions.length];
    x=anchorX+dx*distance;
    y=anchorY+dy*distance;
   }
   placed.push([x,y]);
   const leader=x===anchorX&&y===anchorY?'':'<line x1="'+anchorX+'" y1="'+anchorY+'" x2="'+x+'" y2="'+y+'" stroke="#64748b" stroke-width="'+s+'" pointer-events="none"/>';
   const label=p.record.name+' · '+classLabel(p)+' · '+(extentLabel(p)||'')+(p.source_kind?' · '+SOURCE_LABEL[p.source_kind]:'');
   out.push('<g class="restriction-pin" data-pin="'+esc(p.id)+'" role="button" tabindex="0" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title><circle cx="'+x+'" cy="'+y+'" r="'+6*s+'" fill="transparent"/>'+leader+symbol(p,x,y,p.id===selectedId,s)+'</g>');
  });
 });
 return out.join('');
}
function hiddenCount(layer,designMw){return (layer?.pins||[]).filter(p=>p.level!=='state'&&!visible(p,designMw)).length;}
function legend(layer,designMw){
 const hidden=hiddenCount(layer,designMw),size=Number.isFinite(designMw)?'at '+designMw.toLocaleString('en-US',{maximumFractionDigits:1})+' MW':'(facility size not set on Compare, so all are shown)';
 const adopted=(extent)=>symbol({map_class:'adopted',extent,record:{legal_status:'effective'}},0,0,false);
 const sw=(svgInner,text)=>'<span class="restriction-key"><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">'+svgInner+'</svg>'+esc(text)+'</span>';
 return '<div class="restriction-legend" aria-label="Policy records key"><strong>Policy records</strong>'+
  sw(adopted('total'),'Adopted, total')+
  sw(adopted('partial'),'Adopted, partial')+
  sw(adopted('unclear'),'Adopted, extent not confirmed')+
  sw(symbol({map_class:'adopted',extent:'total',level:'municipal',record:{legal_status:'unknown'}},0,0,false),'Dashed ring: adopted, details being confirmed')+
  sw(symbol({map_class:'proposed'},0,0,false),'Proposed')+
  sw(symbol({map_class:'related_limit'},0,0,false),'Related limit')+
  '<span class="restriction-note">Numbered badges group a county\'s policy records; select one to zoom to its pins and open the county summary. '+(hidden?hidden+' hidden because they apply only above this size ':'None hidden ')+esc(size)+'. Review pending (#69).</span></div>';
}
function fmtDate(d){return d||'Not recorded';}
function sizeApplicability(pin,designMw){
 const outcome=applies(pin,designMw);
 const size=Number.isFinite(designMw)?designMw.toLocaleString('en-US',{maximumFractionDigits:1})+' MW':'the selected size';
 if(outcome==='yes')return pin.map_class==='proposed'?'Would cover '+size+' if adopted':'Size criterion met at '+size;
 if(outcome==='no')return 'No, applies only above '+pin.applies_above_mw+' MW';
 if(pin.size_rule!=='above_threshold')return 'Size threshold unconfirmed';
 const rule='above '+pin.applies_above_mw+' MW'+(pin.also_applies_by?' or by '+pin.also_applies_by:'');
 return Number.isFinite(designMw)?'Unknown at '+size+': recorded trigger is '+rule+'. Floor area is unavailable here.':'Recorded trigger: '+rule+'. Set a facility size on Compare.';
}
function detail(layer,id,designMw){
 const p=(layer?.pins||[]).find(x=>x.id===id);if(!p)return '';
 const row=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>';
 return '<div class="restriction-detail"><p class="eyebrow">RESTRICTION · '+esc(reviewLabel(p).toUpperCase())+'</p><h3>'+esc(p.record.name)+'</h3>'+
  '<p class="restriction-chips"><span>'+esc(classLabel(p))+'</span><span>'+esc(extentLabel(p))+'</span>'+(p.source_kind?'<span>'+esc(SOURCE_LABEL[p.source_kind])+'</span>':'')+'</p><dl>'+
  row('Type',p.record.policy_type||'Not recorded')+row('Legal status',legalStatus(p))+row('Recorded date',fmtDate(p.record.enacted_date))+(p.record.effective_date&&p.record.effective_date!==p.record.enacted_date?row('Effective from',p.record.effective_date+(p.record.enacted_date&&p.record.effective_date<p.record.enacted_date?' (retroactive)':'')):'')+row('Ends',fmtDate(p.record.expiration_date))+
  (p.awaiting?row('Still to confirm',p.awaiting):'')+(p.source_kind?row('Status rests on',SOURCE_LABEL[p.source_kind]):'')+
  row('Recorded geographic coverage',p.coverage==='part'?'Part of '+(p.census_name||p.record.name):p.coverage==='unclear'?'Not confirmed; pinned at '+(p.census_name||p.record.name)+' for location only':p.level==='state'?'Whole state':'All of '+(p.census_name||p.record.name))+
  row('Facility-size criterion',sizeApplicability(p,designMw))+(p.exceptions?row('Exceptions',p.exceptions):'')+'</dl>'+
  '<p>'+esc(p.record.summary||'')+'</p><p class="hint">'+esc(p.note||'')+'</p>'+
  '<p><strong>What it does to the county:</strong> '+esc(effect(p,designMw))+'</p>'+
  (p.record.source_url?'<p><a href="'+esc(p.record.source_url)+'" target="_blank" rel="noopener">Open the original source</a></p>':'')+
  '<p class="hint">Unknown never counts as a pass or as an exclusion.</p></div>';
}
function countySummary(layer,fips,designMw){
 const pins=forCounty(layer,fips);if(!pins.length)return '';
 const shown=pins.filter(p=>visible(p,designMw)),state=shown.filter(p=>p.level==='state'),local=shown.filter(p=>p.level!=='state');
 const s=allowableShare(layer,fips,designMw);
 const share=!s?'':s.share==null?'<p><strong>Allowable share of county land (context only):</strong> not computed. '+esc(s.reason)+'</p>':
  '<p><strong>Allowable share of county land (context only):</strong> '+(100*s.share).toFixed(1)+'% of land area, not developable land'+(Number.isFinite(designMw)?', at '+designMw.toLocaleString('en-US',{maximumFractionDigits:1})+' MW':'')+
  ' (provisional). '+(s.counted.length?'Leaves out '+esc(s.counted.join(', '))+'. ':'No adopted local restriction applies. ')+
  (s.unconfirmed&&s.unconfirmed.length?'Legal status or approval still to confirm for '+esc(s.unconfirmed.join(', '))+' (#69); their land is still subtracted, because an unconfirmed restriction never counts as no restriction. ':'')+(s.understated?'Slightly understated: a recorded exception is not mapped. ':'')+(s.assumes_unknown_size?'The provisional estimate includes restrictions with unconfirmed size thresholds. ':'')+'Not used in any score, ranking or eligibility check.</p>';
 const list=ps=>ps.map(p=>'<li><button type="button" class="link-button" data-pin="'+esc(p.id)+'">'+esc(p.record.name)+'</button> · '+esc(classLabel(p))+(p.source_kind==='news report'?' · news report':'')+'</li>').join('');
 return '<section class="restriction-summary"><h4>Data-center restrictions (review pending)</h4>'+share+
  (local.length?'<ul>'+list(local)+'</ul>':'')+(state.length?'<p class="hint">Statewide:</p><ul>'+list(state)+'</ul>':'')+
  (pins.length>shown.length?'<p class="hint">'+(pins.length-shown.length)+' hidden because they apply only above this facility size.</p>':'')+'</section>';
}
const api={classLabel,unconfirmedAdopted,applies,visible,allowableShare,effect,svg,legend,detail,countySummary,hiddenCount,forCounty};
root.WattsRestrictionPins=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
