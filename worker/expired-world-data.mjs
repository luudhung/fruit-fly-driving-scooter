import {trimF1RouteCaches}from'./route-cache-budget.mjs';
const DAY=86400,closedEvents=new Set(['complete','cancelled','postponed']);
export function ancestorNameRecord(f){return{id:f.id,name:f.name||f.id,alive:false,parents:f.parents||[],estateSettled:true,historyPruned:true};}
const terminalGuest=g=>['departed','denied','cancelled'].includes(g.phase);
/** An unadmitted overseas reservation has not contributed money or a person to
 * either country. Never discard a real brain, paid ticket, hotel stay or entry. */
const unusedGuest=g=>g.phase==='inbound'&&g.brain==null&&g.immigrationClearedAt==null&&g.arrivedAt==null
 &&!g.countryEntrySerial&&!g.countryEntryReceipts?.length&&!g.countryPresence
 &&!Number(g.arrivalFarePaid)&&!Number(g.returnFarePaid)&&!g.hansdrexAirlineReceipts
 &&!Number(g.expensesLifetime)&&!g.hotelId&&!g.eventHotelId&&!g.rentalCar;
function obsoleteReservation(event,flight,now){
 return closedEvents.has(event.status)&&Number.isFinite(event.endsAt)&&event.endsAt<now-DAY
  &&!flight.landed&&flight.landedAt==null&&flight.touchdownAt==null&&!flight.returnLeg
  &&flight.guests?.length>0&&flight.guests.every(unusedGuest);
}
function completedGuestRecord(g){
 // Keep its manifest slot: removing an earlier passenger shifts the arrival and
 // boarding indices of real people still travelling in the same ten-seat cohort.
 return{id:g.id,phase:g.phase,alive:false,historyPruned:true};
}
function retiredPermit(id,permit,now,referenced){
 if(referenced.has(id)||!Number.isFinite(permit?.issuedAt)||permit.issuedAt>=now-3*DAY)return false;
 // Recognize only the fixed-ID private/tour flights and timestamped regional
 // service. Unknown permit kinds are retained rather than guessing their owner.
 if(/^PRIVATE-FLIGHT-\d+$/.test(id)||/^TOUR-HELI-/.test(id))return true;
 const regional=/^(?:city|north|island)-(\d+)-V\d+$/.exec(id);
 return Boolean(regional&&Number(regional[1])<now-3*DAY);
}
function pruneAirRecords(state,removedFlights,metrics){
 const now=Number(state.simulationAgeSeconds||0),referenced=new Set();
 const add=f=>{if(f?.id)referenced.add(f.id);if(f?.flightId)referenced.add(f.flightId);};
 const actors=[...(state.flies||[]),...(state.cityVisitors?.visitors||[])];
 for(const event of [state.northF1?.event,...(state.northF1?.previousTours||[]),state.worldCup?.event,...(state.worldCup?.previousTours||[])])for(const f of event?.charters||[]){add(f);add(f.returnLeg);actors.push(...(f.guests||[]));}
 for(const actor of actors){add(actor.privateFlight);for(const trip of [actor.airTrip,actor.countryAirTrip]){add(trip?.outbound);add(trip?.inbound);}}
 for(const h of state.sportsLuxury?.helicopters||[])add(h.flight);
 for(const a of state.publicServices?.aircraft||[])add(a.flight);
 for(const a of state.nationalDefense?.combatAircraft||[])add(a.flight);
 for(const shipment of state.islandAirCargo?.shipments||[])add(shipment.flight);
 for(const f of state.cityVisitors?.airportTraffic?.flights||[])add(f);
 if(state.helicopterFlight){const f=state.helicopterFlight;referenced.add(f.id||`TOUR-HELI-${f.startsAt}-${f.endsAt}`);}
 const permits=state.internationalLife?.airClearances;
 for(const id of Object.keys(permits||{}))if(removedFlights.has(id)||retiredPermit(id,permits[id],now,referenced)){delete permits[id];metrics.expiredAirClearances=Number(metrics.expiredAirClearances||0)+1;}
 for(const [id,queue]of Object.entries(state.airportPlanningQueues?.airports||{}))state.airportPlanningQueues.airports[id]=queue.filter(item=>!removedFlights.has(item.id));
}
/** Bounded disposable history; cumulative financial/population totals remain. */
export function cleanupPastWorld(state){
 const metrics=state.cleanupMetrics||{},removedFlights=new Set(),now=Number(state.simulationAgeSeconds||0);
 for(const f1 of [state.northF1,state.worldCup])if(f1){
  for(const event of f1.previousTours||[]){
   event.charters=(event.charters||[]).filter(flight=>{
    if(flight.departed){removedFlights.add(flight.id);return false;}
    if(obsoleteReservation(event,flight,now)){
     removedFlights.add(flight.id);metrics.unusedEventFlights=Number(metrics.unusedEventFlights||0)+1;
     metrics.unusedEventReservations=Number(metrics.unusedEventReservations||0)+flight.guests.length;return false;
    }
    return true;
   });
  }
  f1.previousTours=(f1.previousTours||[]).filter(e=>e.charters.length);
  // Finished visitor profiles can be removed even when one late passenger keeps
  // their old cohort alive. Slot receipts contain no wallet, memory or route.
  for(const event of [f1.event,...f1.previousTours].filter(Boolean))for(const flight of event.charters||[])flight.guests=(flight.guests||[]).map(g=>{
   if(!terminalGuest(g)||g.historyPruned||Number(g.money)||Number(g.savings))return g;
   metrics.completedVisitorProfiles=Number(metrics.completedVisitorProfiles||0)+1;return completedGuestRecord(g);
  });
  if(f1.history?.length>8)f1.history=f1.history.slice(-8);
 }
 trimF1RouteCaches(state);pruneAirRecords(state,removedFlights,metrics);
 if(state.cityVisitors?.visitors)state.cityVisitors.visitors=state.cityVisitors.visitors.filter(f=>!f.departed||f.nativeVisitorArchivePending===true||f.handoverArchivePending===true);
 if(state.events?.length>100)state.events=state.events.slice(-100);
 if(state.flies)state.flies=state.flies.filter(f=>{if(f.alive||!f.estateSettled)return true;(state.ancestors||={})[f.id]={name:f.name||f.id,parents:f.parents||[]};return false;});
 if(Object.keys(metrics).length)state.cleanupMetrics=metrics;
 state.historyCleanupVersion=1;
 return state;
}
