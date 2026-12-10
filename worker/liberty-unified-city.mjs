let enabled=false;
export const unifiedCityMode=()=>enabled;
export function setUnifiedCityMode(value){enabled=Boolean(value);}
/** Retire venues and national borders absent from the unified Liberty map.
 * Resident identity, brains, finances and memories remain untouched. */
export function retireLegacyCitySystems(state){
 if(!state)return;state.cityProfile='liberty';
 const retiredIds=new Set(),ledger=state.retiredCitySystems||={version:1,at:state.simulationAgeSeconds||0,venues:{}};
 for(const key of ['northF1','worldCup']){
  const venue=state[key];if(!venue)continue;
  for(const event of [venue.event,...(venue.previousTours||[])])for(const flight of event?.charters||[])for(const guest of flight.guests||[])retiredIds.add(guest.id);
  ledger.venues[key]||={races:venue.races||0,matches:venue.matches||0,revenue:venue.revenue||0,history:venue.history||[],retiredGuests:retiredIds.size};
  delete state[key];
 }
 for(const hotel of Object.values(state.cityVisitors?.hotels||{}))for(const id of Object.keys(hotel.rooms||{}))if(retiredIds.has(id))delete hotel.rooms[id];
 for(const person of [...(state.flies||[]),...(state.cityVisitors?.visitors||[])]){
  const retiredDestination=/north-f1|grand-prix|paddock/i.test(String(person.targetLocationId||'')+' '+String(person.currentLocationId||''));
  const cancelled=Boolean(retiredDestination||person.f1Duty||person.worldCupDuty||person.countryAirTrip||person.countryFlightPlan||person.warResponse?.active||person.countryBorderHold||person.route?.some(p=>p.stage==='border-entry'||p.stage==='border-queue'));
  for(const key of ['f1Duty','worldCupDuty','countryBorderHold','countryTravelDenied','pendingCountryMove','countryAirTrip','countryFlightPlan','warResponse'])delete person[key];
  if(cancelled){if(retiredDestination){if(/north-f1|grand-prix|paddock/i.test(person.currentLocationId||''))person.currentLocationId=null;person.targetLocationId=person.homeId;person.pendingAction=null;}person.traveling=false;person.route=[];person.routeWaypoints=[];person.routeIndex=0;person.onPlane=false;person.onTrain=false;person.transitMode='walk';person.action='continuing life in the city';}
 }
 for(const key of ['regionalAviation','nationalDefense','spaceProgram'])delete state[key];
 const international=state.internationalLife;
 if(international){international.activeConflict=null;international.conflictQueue=[];international.airClearances={};for(const relation of Object.values(international.relations||{}))relation.state='peace';}
 // Old regional public accounts become one budget; historical receipts remain.
 for(const id of ['north-city','hawaii']){const account=state.businesses?.['treasury:'+id];if(account&&Number(account.cash)){state.treasury.cash=Number(state.treasury.cash||0)+Number(account.cash);account.cash=0;}}
 return ledger;
}
export function cityVenue(service,unified){
 const retired={addChoices:()=>{},attend:()=>false,offer:()=>null,handleResident:()=>false,tick:()=>{},snapshot:()=>null,charters:()=>[],foreignVisitors:()=>[],liquidCash:()=>0,init:()=>{},finishApplication:()=>false,request:()=>false,book:()=>false,runwayAvailable:()=>true,onConflictStarted:()=>{},onPeace:()=>{},requestConflict:()=>({accepted:false}),requestPeace:()=>false};
 return Object.fromEntries(Object.entries(service).map(([key,value])=>[key,typeof value==='function'&&retired[key]?(...args)=>unified()?retired[key](...args):value(...args):value]));
}
