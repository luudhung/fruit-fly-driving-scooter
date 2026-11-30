import {visitorRunwaySlot,visitorRunwayTiming,visitorFlightDuration,visitorStandReleaseSeconds,visitorTouchdownSeconds} from './visitor-aviation.mjs';

const planningBudgets=new WeakMap();
const APPROACH_LEAD=900;
/** Aircraft already circling cannot wait behind the entire future booking
 * calendar. Protect occupied stands, active/imminent approaches and their
 * accepted departures; later bookings recheck before they start approaching. */
export function urgentArrivalFlights(flights,now){
 return flights.filter(f=>!f.aircraftGone&&!f.arrivalHold&&(f.landed||f.landedAt!=null||f.taxiHold||Number.isFinite(f.touchdownAt)||Number.isFinite(f.inboundAt)&&f.inboundAt<=now+APPROACH_LEAD));
}
export function arrivalNeedsReclearance(flight,now){
 return Boolean(flight.hold&&!flight.arrivalHold&&!flight.aircraftGone&&!flight.landed&&flight.landedAt==null&&!Number.isFinite(flight.touchdownAt)&&Number.isFinite(flight.inboundAt)&&flight.inboundAt>now+3600&&now>=Number(flight.arrivalRecheckAt||0));
}
/** Runway searches are a queue, not work for every old tour in one city step.
 * A granted aircraft can finish one reservation's stand/runway trials; the
 * retry timestamp rotates the next step to aircraft not served this time. */
export function airportPlanningTurn(state,flight){
 const now=Number(state.simulationAgeSeconds||0),airport=flight.airportId||'city';
 let budget=planningBudgets.get(state);
 if(!budget||budget.at!==now){
  const durable=state.airportPlanningQueues||={at:now,airports:{}},staleAfter=Math.max(900,Math.min(3600,(now-Number(durable.at||now))*2));
  for(const id of Object.keys(durable.airports))durable.airports[id]=durable.airports[id].filter(item=>now-item.seenAt<=staleAfter);
  durable.at=now;budget={at:now,airports:new Map()};planningBudgets.set(state,budget);
 }
 let served=budget.airports.get(airport);if(!served){served=new Set();budget.airports.set(airport,served);}
 const id=flight.id||[airport,flight.standId,flight.inboundAt].join('|');if(served.has(id))return true;
 if(Number(flight.airportPlanningRetryAt||0)>now)return false;
 const queues=state.airportPlanningQueues.airports,queue=queues[airport]||=[];
 const airborne=Boolean(flight.arrivalHold);
 let item=queue.find(item=>item.id===id);if(item){item.seenAt=now;item.airborne=airborne;}else{item={id,seenAt:now,airborne};queue.push(item);}
 // A visible holding aircraft has already left its origin. New ticket/return
 // bookings must not put hundreds of not-yet-dispatched flights ahead of it.
 const first=queue.find(item=>item.airborne)||queue[0];
 if(served.size>=2||first!==item)return false;
 queue.splice(queue.indexOf(item),1);served.add(id);flight.airportPlanningRetryAt=now+900;return true;
}

/** A closed airport does not need a new takeoff reservation every 15 game
 * minutes. Keep the same aircraft and its physical stand until reopening. */
export function holdAirportDeparture(flight,now,reason='weather'){
 if(flight.aircraftGone||flight.tookOff)return false;
 flight.departureHold||={since:now,reason};
 flight.outboundAt=null;flight.exitAt=null;
 delete flight.standReleasedAt;delete flight.expectedStandReleaseAt;delete flight.groundDeparturePriorityAt;
 return true;
}
export function resumeAirportDeparture(state,flight,flights,readyAt){
 const now=Number(state.simulationAgeSeconds||0);
 if(!flight.departureHold||!Number.isFinite(readyAt)||readyAt>now||!airportPlanningTurn(state,flight))return false;
 const timing=flight.motionVersion>=1?visitorRunwayTiming(flight,true):null;
 const at=visitorRunwaySlot(now+120,visitorFlightDuration(flight,true),airportOperatingFlights(flights,now),flight.airportId||'city',flight.runwayId,timing);
 flight.outboundAt=at;flight.exitAt=at+visitorFlightDuration(flight,true);
 flight.expectedStandReleaseAt=flight.standReleasedAt=at+visitorStandReleaseSeconds(flight);
 flight.groundDeparturePriorityAt=now;flight.groundDeparturePriorityVersion=3;delete flight.departureHold;return true;
}

export function holdAirportArrival(flight,now,pose,reason='dispatch'){
 if(flight.landed||flight.aircraftGone||Number.isFinite(flight.touchdownAt))return false;
 if(!flight.arrivalHold){
  if(pose)flight.hold={x:pose.x,y:pose.y,z:pose.z,at:now};
  flight.arrivalRecheckAt=now+3600;
 }
 flight.arrivalHold||={since:now,reason};
 flight.inboundAt=now+900;flight.parkedAt=flight.inboundAt+visitorFlightDuration(flight);
 flight.outboundAt=null;flight.exitAt=null;
 delete flight.standReleasedAt;delete flight.expectedStandReleaseAt;
 delete flight.landingPriorityAt;
 return true;
}

/** Protect actual approaches and every accepted departure clearance. A not-yet-started booking cannot keep a ready aircraft at a gate
 * for days; that booking rechecks its landing slot before starting approach. */
export function airportOperatingFlights(flights,now){
 return flights.filter(f=>!f.aircraftGone).map(f=>({...f,inboundAt:!f.arrivalHold&&Number(f.inboundAt)<=now+APPROACH_LEAD?f.inboundAt:null}));
}
export function prioritizeGroundDeparture(state,flight,flights,readyAt){
 const now=Number(state.simulationAgeSeconds||0);
 if(Number.isFinite(flight.groundDeparturePriorityAt)&&flight.groundDeparturePriorityVersion===3)return false;
 if(flight.aircraftGone||flight.taxiHold||!Number.isFinite(flight.parkedAt)||flight.parkedAt>now||!Number.isFinite(readyAt)||readyAt>now||flight.outboundAt!=null&&flight.outboundAt<=now+120)return false;
 const budget=state.airportGroundDispatch||={at:now,counts:{}};if(budget.at!==now){budget.at=now;budget.counts={};}
 const airport=flight.airportId||'city';if(Number(budget.counts[airport]||0)>=2)return false;
 budget.counts[airport]=Number(budget.counts[airport]||0)+1;
 const timing=flight.motionVersion>=1?visitorRunwayTiming(flight,true):null;
 const at=visitorRunwaySlot(now+120,visitorFlightDuration(flight,true),airportOperatingFlights(flights,now),airport,flight.runwayId,timing);
 // Do not replace an already better clearance. The budget still bounds work.
 if(flight.outboundAt!=null&&at>=flight.outboundAt){if(Number.isFinite(flight.groundDeparturePriorityAt))flight.groundDeparturePriorityVersion=3;return false;}
 flight.outboundAt=at;flight.exitAt=at+visitorFlightDuration(flight,true);
 flight.expectedStandReleaseAt=flight.standReleasedAt=at+visitorStandReleaseSeconds(flight);
 flight.groundDeparturePriorityAt=now;flight.groundDeparturePriorityVersion=3;return true;
}
export function priorityArrivalConflict(flight,flights,now){
 if(flight.taxiHold||flight.landed||flight.landedAt!=null||Number.isFinite(flight.touchdownAt)||!Number.isFinite(flight.inboundAt)||flight.inboundAt>now)return false;
 const priority=flights.filter(f=>f!==flight&&(!flight.id||f.id!==flight.id)&&!f.aircraftGone&&!f.arrivalHold&&!f.taxiHold&&(Number.isFinite(f.groundDeparturePriorityAt)||Number.isFinite(f.landingPriorityAt)));
 if(!priority.length)return false;
 const timing=flight.motionVersion>=1?visitorRunwayTiming(flight,false):null;
 const at=visitorRunwaySlot(flight.inboundAt,visitorFlightDuration(flight,false),priority.map(f=>({...f,inboundAt:Number.isFinite(f.landingPriorityAt)?f.inboundAt:null,outboundAt:Number.isFinite(f.groundDeparturePriorityAt)?f.outboundAt:null})),flight.airportId||'city',flight.runwayId,timing);
 return at>flight.inboundAt+1e-6;
}

export function emptyAircraftDeadline(flight){
 // The gate clock starts when taxi-in finishes, rather than while the aircraft
 // is still travelling across the apron. Seats sold never extend this clock.
 const parked=Number.isFinite(flight.parkedAt)?flight.parkedAt:Number.isFinite(flight.touchdownAt)?flight.touchdownAt:Number.isFinite(flight.inboundAt)?flight.inboundAt+visitorTouchdownSeconds(flight):Infinity;
 return parked+1800;
}

/** A runway reservation may delay takeoff, but never monopolizes an empty gate. */
export function planGateDeparture(flight,earliest,flights){
 const baseline={...flight,departureTaxiWaitSeconds:0},timing=visitorRunwayTiming(baseline,true);
 const others=flights.filter(f=>f!==flight&&(!flight.id||f.id!==flight.id));
 const slot=visitorRunwaySlot(earliest,visitorFlightDuration(baseline,true),others,flight.airportId||'city',flight.runwayId,timing);
 flight.departureTaxiWaitSeconds=Math.max(0,slot-earliest);flight.outboundAt=earliest;
 flight.exitAt=earliest+visitorFlightDuration(flight,true);
 flight.expectedStandReleaseAt=flight.standReleasedAt=earliest+visitorStandReleaseSeconds(flight);
 flight.gateTurnaroundVersion=3;
 return slot;
}
