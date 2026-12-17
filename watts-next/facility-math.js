/* Shared facility power and energy definitions.
 * Mirrors src/watts_next/facility.py; both are checked against
 * tests/fixtures/facility_cases.json. Definitions:
 * - entered MW: IT nameplate (basis IT) or whole-facility design demand (basis facility).
 * - design facility demand = IT MW x PUE, or the entered facility MW. Capacity
 *   requirements compare against this value.
 * - operating level = design facility demand x utilization (full-activity hours).
 * - day-night profile: 20:00-07:59 local at 60% of the operating level.
 * - annual IT energy = facility energy / PUE, IT basis only.
 * Nothing here is a measured facility, county attribute, grid capacity or tariff.
 */
(function(root){
'use strict';
const BASES=['IT','facility'],PROFILES=['constant','day-night'],NIGHT_FACTOR=.6;
function check(name,value,low,high){if(typeof value!=='number'||!Number.isFinite(value))throw Error(name+' must be a finite number');if(value<low||value>high)throw Error(name+' must be between '+low+' and '+high);return value;}
function profileFactor(profile,h){if(profile==='constant')return 1;if(profile==='day-night')return (h<8||h>=20)?NIGHT_FACTOR:1;throw Error('unknown operating profile');}
function isLeap(y){return (y%4===0&&y%100!==0)||y%400===0;}
function yearHours(year){if(!Number.isInteger(year)||year<2000||year>2100)throw Error('unsupported calendar year');return Array.from({length:isLeap(year)?8784:8760},(_,i)=>i%24);}
function facility(s,opts={}){
 const load=check('load_mw',s?.load_mw,100,1000),util=check('utilization',s?.utilization,.5,1),pue=check('pue',s?.pue,1,2);
 if(!BASES.includes(s.basis))throw Error('basis must be IT or facility');
 if(!PROFILES.includes(s.profile))throw Error('unknown operating profile');
 const hours=opts.localHours||yearHours(opts.year??2025);
 if(!hours.length||hours.some(h=>!Number.isInteger(h)||h<0||h>23))throw Error('local hours must be integers from 0 to 23');
 const pueApplied=s.basis==='IT',design=pueApplied?load*pue:load,operating=design*util;
 let factorSum=0;for(const h of hours)factorSum+=profileFactor(s.profile,h);
 const annual=operating*factorSum;
 return {definition_version:1,basis:s.basis,entered_mw:load,utilization:util,pue,pue_applied:pueApplied,profile:s.profile,hours:hours.length,
  design_it_mw:pueApplied?load:null,design_facility_mw:design,operating_peak_mw:operating,average_facility_mw:annual/hours.length,
  annual_facility_mwh:annual,annual_it_mwh:pueApplied?annual/pue:null,full_load_all_year:util===1&&s.profile==='constant'};
}
const api=Object.freeze({facility,profileFactor,yearHours,NIGHT_FACTOR});
root.WattsFacility=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
