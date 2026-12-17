/* Must-have checks for each facility scenario. Mirrors src/watts_next/requirements.py;
 * both are checked against tests/fixtures/requirement_cases.json.
 * Recorded rules: unknown is not a pass; a verified failure cannot be offset by a
 * preference score; confirmed power is compared with each scenario's design
 * facility demand. Requirement records come from the built pilot evidence file,
 * which reads registers/pilot_three_county_contract.json. Pilot statuses are an
 * unreviewed fixture, not verified parcel feasibility.
 */
(function(root){
'use strict';
const OUTCOMES=['meets','fails','unknown'],CHECKS=['deliverable_power','water','tariff'];
const POLICIES=Object.freeze({
 flag_unknown:{label:'Keep counties with unverified must-haves and flag them',status:'interim default (Jeff, December 1, 2026); Carrie and Lei may revise under #120',excluded:['fails']},
 require_verified:{label:'Exclude counties until every must-have is verified',status:'alternative; selectable for comparison (#120)',excluded:['fails','needs_verification']}
});
const DEFAULT_POLICY='flag_unknown';
const LABELS={meets:'Meets must-haves',fails:'Fails a must-have',needs_verification:'Needs verification'};
let evidence=null;
function positive(v){return typeof v==='number'&&Number.isFinite(v)&&v>0;}
// Compare at one-millionth of a MW so floating-point noise (100 x 1.10 = 110.00000000000001) cannot fail an equal capacity.
function round6(v){return Math.round(v*1e6)/1e6;}
function fmt(v){return Number(v).toLocaleString('en-US',{maximumFractionDigits:6});}
function evaluateCapacity(power,design){
 if(!positive(design))throw Error('design facility demand must be a positive number');
 const p=power||{},status=p.status??'unknown',value=p.value_mw??null;
 if(status==='unknown'){if(value!==null)throw Error('an unverified capacity must not carry a MW value');return {outcome:'unknown',reason:'No verified deliverable capacity for this location.'};}
 if(status==='fails'&&value===null)return {outcome:'fails',reason:'A qualified source states that the required service is not available.'};
 if(!['verified','meets','fails'].includes(status))throw Error('invalid deliverable power status');
 if(!positive(value))throw Error('a verified capacity needs a positive MW value');
 const word=p.label==='Assumed'?'Assumed':'Verified',need=round6(design);
 return round6(value)>=need?{outcome:'meets',reason:word+' '+fmt(value)+' MW covers the '+fmt(need)+' MW design demand.'}:{outcome:'fails',reason:word+' '+fmt(value)+' MW is below the '+fmt(need)+' MW design demand.'};
}
function evaluateRequirements(req,design){
 const r=req||{},checks={deliverable_power:evaluateCapacity(r.deliverable_power,design)};
 for(const k of ['water','tariff']){const s=r[k]?.status??'unknown';if(!OUTCOMES.includes(s))throw Error('invalid requirement status: '+k);checks[k]={outcome:s};}
 const failed=CHECKS.filter(k=>checks[k].outcome==='fails'),unverified=CHECKS.filter(k=>checks[k].outcome==='unknown');
 return {design_facility_mw:design,overall:failed.length?'fails':unverified.length?'needs_verification':'meets',checks,failed,unverified};
}
function screening(overall,policy=DEFAULT_POLICY){
 if(!['meets','fails','needs_verification'].includes(overall))throw Error('invalid overall outcome');
 const p=POLICIES[policy];if(!p)throw Error('unknown screening policy');
 return {policy,excluded_from_best_match:p.excluded.includes(overall)};
}
// Local restrictions: mirrors requirements.py (November 6, 2026 moratorium direction).
const RESTRICTIVE=['ban','moratorium'],WHOLE=['countywide','statewide'],PART=['municipality_only','partial','unincorporated_only'],INACTIVE=['expired','repealed','stayed'],PENDING=['proposed','adopted_not_effective'];
const RESTRICTION_LABELS={excluded:'Excluded (verified countywide restriction)',needs_verification:'Needs verification (unreviewed lead)',not_checked:'Not checked',partially_restricted:'Partially restricted',conditions_apply:'Conditions apply (verified rule; not a ban)',no_effective_restriction_found:'No effective restriction found'};
function classifyRestriction(r,asOf){
 const name=r?.jurisdiction_name||'unknown jurisdiction',out=(effect,reason)=>({effect,jurisdiction:name,reason});
 if(r?.evidence_state!=='verified')return out('needs_verification','Lead not yet verified by the policy reviewer.');
 if(INACTIVE.includes(r.legal_status))return out('none','Verified '+r.legal_status+'; no current effect.');
 if(PENDING.includes(r.legal_status))return out('none','Verified but not yet in effect; shown as a pending restriction.');
 if(r.legal_status!=='effective')return out('needs_verification','Legal status unknown.');
 if(r.facility_applicability==='does_not_apply')return out('none','Verified as not applying to the declared facility.');
 if(r.facility_applicability!=='applies')return out('needs_verification','Applicability to the declared facility not yet determined.');
 if(r.expiration_date&&r.expiration_date<=asOf)return out('none','Expired on or before the evidence date.');
 if(r.effective_date&&r.effective_date>asOf)return out('none','Not yet effective at the evidence date.');
 if(!RESTRICTIVE.includes(r.policy_type))return out('conditions','Verified rule that sets conditions rather than prohibiting data centres.');
 if(WHOLE.includes(r.geographic_scope))return out('excluded','Verified, effective restriction covering the whole county or state.');
 if(PART.includes(r.geographic_scope))return out('partial','Verified, effective restriction covering only part of the county.');
 return out('needs_verification','Geographic scope unknown.');
}
function evaluateRestrictions(records,asOf){
 const items=(records||[]).map(r=>classifyRestriction(r,asOf)),effects=new Set(items.map(i=>i.effect));
 let outcome,state;
 if(effects.has('excluded')){outcome='fails';state='excluded';}
 else if(!items.length){outcome='unknown';state='not_checked';}
 else if(effects.has('needs_verification')){outcome='unknown';state='needs_verification';}
 else if(effects.has('partial')){outcome='meets';state='partially_restricted';}
 else if(effects.has('conditions')){outcome='meets';state='conditions_apply';}
 else{outcome='meets';state='no_effective_restriction_found';}
 return {outcome,state,label:RESTRICTION_LABELS[state],as_of:asOf,records:items,partial:items.filter(i=>i.effect==='partial').map(i=>i.jurisdiction)};
}
function combineWithRestrictions(result,restrictions){
 const checks={...result.checks,local_restrictions:{outcome:restrictions.outcome,state:restrictions.state}};
 const failed=[...result.failed,...(restrictions.outcome==='fails'?['local_restrictions']:[])],unverified=[...result.unverified,...(restrictions.outcome==='unknown'?['local_restrictions']:[])];
 return {...result,overall:failed.length?'fails':unverified.length?'needs_verification':'meets',checks,failed,unverified,restrictions};
}
// Simple status combination kept for the earlier bridge contract.
function evaluate(checks){
 const values=[checks?.power,checks?.water,checks?.tariff];
 if(values.some(v=>!OUTCOMES.includes(v)))throw Error('Invalid requirement status');
 return values.includes('fails')?'fails':values.includes('unknown')?'needs_verification':'meets';
}
function setEvidence(e){if(e?.kind!=='watts-next-pilot-evidence'||e.schema_version!==1)throw Error('Unsupported pilot evidence');evidence=e;}
function status(fips,design,policy=DEFAULT_POLICY){
 const county=evidence?.counties?.[String(fips)];
 if(!county||!positive(design))return {outcome:'needs_verification',label:'Not evaluated',review_state:county?'awaiting_scenario':'not_in_pilot'};
 const r=combineWithRestrictions(evaluateRequirements(county.requirements,design),evaluateRestrictions(county.policy_leads,evidence.as_of));
 return {outcome:r.overall,label:LABELS[r.overall]+' (provisional)',review_state:county.requirements.review_state,source:county.requirements.source,
  design_facility_mw:design,checks:r.checks,failed:r.failed,unverified:r.unverified,restrictions:r.restrictions,screening:screening(r.overall,policy)};
}
function exportRows(ids,design,policy=DEFAULT_POLICY){return ids.map(id=>({county_fips:String(id),...status(id,design,policy)}));}
root.WattsPilotEligibility=Object.freeze({evaluate,evaluateCapacity,evaluateRequirements,evaluateRestrictions,combineWithRestrictions,screening,setEvidence,status,exportRows,POLICIES,DEFAULT_POLICY,LABELS});
if(typeof module!=='undefined')module.exports=root.WattsPilotEligibility;
})(globalThis);
