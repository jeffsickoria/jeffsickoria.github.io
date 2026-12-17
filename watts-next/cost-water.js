/* Cost and water arithmetic for the comparison. Mirrors src/watts_next/water.py
 * (site WUE: litres per IT kWh, withdrawal or consumption declared, no default)
 * and src/watts_next/pilot_economics.py (energy-only cost at hypothetical rates,
 * never a tariff bill). Checked against tests/fixtures/water_cost_cases.json.
 * Every result carries its evidence state so published values, user assumptions
 * and unavailable estimates are never mixed.
 */
(function(root){
'use strict';
const LITERS_PER_GALLON=3.785411784,LITERS_PER_ACRE_FOOT=1233481.83754752;
function finite(v){return typeof v==='number'&&Number.isFinite(v);}
function optional(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:NaN;}
function energyCost(annualMwh,usdPerMwh){
 if(!finite(annualMwh)||annualMwh<0||!finite(usdPerMwh)||usdPerMwh<0)throw Error('Energy and rate must be finite and nonnegative');
 return Math.round(annualMwh*usdPerMwh*100)/100;
}
function energyCosts(annualMwh,rates,userRate){
 const rows=rates.map(rate=>({usd_per_mwh:rate,annual_usd:energyCost(annualMwh,rate),state:'hypothetical_sensitivity_rate'}));
 const u=optional(userRate);
 if(u!==null){if(!(u>=0))throw Error('Your energy rate must be a nonnegative number');rows.push({usd_per_mwh:u,annual_usd:energyCost(annualMwh,u),state:'user_assumption'});}
 return {annual_facility_mwh:annualMwh,rows,state:'hypothetical_not_a_tariff'};
}
function landCost(acres,usdPerAcre){
 const a=optional(acres),p=optional(usdPerAcre);
 if(a===null||p===null)return {state:'not_calculated',reason:'Enter both acreage and your own price per acre to calculate a what-if land cost.'};
 if(!(a>0)||!(p>=0))throw Error('Acreage must be positive and price nonnegative');
 return {state:'user_assumption',acres:a,usd_per_acre:p,usd:Math.round(a*p*100)/100};
}
function water(annualItMwh,hours,inputs){
 const wue=optional(inputs?.wue_l_per_kwh),basis=inputs?.water_basis,maxDay=optional(inputs?.max_day_factor);
 if(annualItMwh===null)return {state:'not_calculated',reason:'Water use needs IT energy. Use the IT basis; under decision D04 (December 6, 2026; #8, #161) IT MW is the only stored input.'};
 if(wue===null)return {state:'not_calculated',reason:'Enter a declared site WUE (litres per IT kWh). There is no default.'};
 if(!(wue>=0))throw Error('WUE must be a nonnegative number');
 if(!['withdrawal','consumption'].includes(basis))throw Error('Declare whether WUE measures withdrawal or consumption');
 if(hours!==8760&&hours!==8784)throw Error('hours must be 8760 or 8784');
 const itKwh=annualItMwh*1000,liters=itKwh*wue,days=hours/24,gallons=liters/LITERS_PER_GALLON;
 const out={state:'user_assumption',water_basis:basis,wue_l_per_kwh:wue,it_kwh:itKwh,annual_liters:liters,annual_gallons:gallons,annual_acre_feet:liters/LITERS_PER_ACRE_FOOT,average_day_gallons:gallons/days,average_day_mgd:gallons/days/1e6,max_day_gallons:null,max_day_mgd:null};
 if(maxDay!==null){if(!(maxDay>=1))throw Error('Maximum day cannot be below the average day');out.max_day_factor=maxDay;out.max_day_gallons=out.average_day_gallons*maxDay;out.max_day_mgd=out.max_day_gallons/1e6;}
 return out;
}
const api=Object.freeze({energyCost,energyCosts,landCost,water,LITERS_PER_GALLON,LITERS_PER_ACRE_FOOT});
root.WattsCostWater=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
