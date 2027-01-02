/** A map handover must wait for actual obligations, not just `traveling`.
 * Employment/home ownership are contracts and do not prevent relocation;
 * purchased journeys, cargo, emergency duty and visitors still do. */
export function libertyResidentCommitments(f,now=0){
 const keys=['traveling','onTrain','onPlane','onPrivateHelicopter','heliPassenger','onFireEngine','onAmbulance','privateFlight','cityService','urbanTask','roadDuty','taxiPassenger','taxiJobId','airportTaxiWait','airportDepartureWalk','airportTaxiDuty','fireEngineDuty','ambulanceDuty','industrialFreightDuty','internationalFreightDuty','airTrip','countryAirTrip','countryFlightPlan','socialTask','civicDuty','sportsSession','emergencyTask','playerTaxi'];
 const reasons=keys.filter(k=>Boolean(f[k]));
 if(Number(f.wheelRideUntil||0)>now)reasons.push('wheelRide');
 if(Number(f.heliTourUntil||0)>now)reasons.push('heliTour');
 if(f.arrested||Number(f.arrestedUntil||0)>now)reasons.push('arrested');
 return reasons;
}
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const externalVisitors=world=>(world.cityVisitors?.visitors||[]).filter(f=>f.alive&&!f.departed);
export function libertyHandoverHolding(world,f){return world?.libertyHandover?.status==='draining'&&world.libertyHandover.held?.[f.id]===true;}
export function libertyVisitorHandoverHolding(world,f){return world?.libertyHandover?.status==='draining'&&world.libertyHandover.visitorVersion===1&&world.libertyHandover.heldVisitors?.[f.id]===true;}
export function libertyVisitorCommitments(f,now=0){
 const reasons=libertyResidentCommitments(f,now);for(const key of['airportFlightId','airportMotion','airportRecovery'])if(f[key])reasons.push(key);
 if(['inbound-flight','airport-arrival','boarding','return-flight'].includes(f.visitorPhase))reasons.push('airport-phase');return reasons;
}
export function libertyLegacyAircraftWaiting(world){const now=world.simulationAgeSeconds;return(world.cityVisitors?.airportTraffic?.flights||[]).filter(f=>!Number.isFinite(f.exitAt)||f.exitAt>now).map(f=>({id:f.id,reason:'legacy-aircraft',exitAt:f.exitAt??null}));}
export function libertyVisitorHandoverRequested(world){return world?.libertyHandover?.status==='draining'&&world.libertyHandover.visitorVersion===1;}
export function validateLibertyResidentHandover(world,runtime){
 const h=world?.libertyHandover;
 if(world?.cityProfile!=='liberty'||h?.version!==1||h.status!=='draining'||!validId(h.sourceId)||h.sourceId!==runtime?.sourceId||h.revision!==runtime.revision||!Number.isFinite(h.requestedAt)||!Number.isFinite(h.deadline)||h.deadline<h.requestedAt+15||h.deadline-h.requestedAt>86400||!Number.isFinite(world.simulationAgeSeconds)||world.simulationAgeSeconds<h.requestedAt||!h.held||typeof h.held!=='object'||Array.isArray(h.held)||!Array.isArray(h.waiting)||!Array.isArray(world.flies)||Object.keys(h.held).some(id=>h.held[id]!==true||!world.flies.some(f=>f.id===id)))throw Error('Invalid saved resident handover or source capability');
 if(h.visitorVersion!==undefined&&(h.visitorVersion!==1||typeof runtime?.visitors?.migrate!=='function'||!runtime?.airport||h.airportSignature!==runtime.airport.signature||!Array.isArray(h.legacyFlightIds)||h.legacyFlightIds.some(id=>typeof id!=='string'||!id)||new Set(h.legacyFlightIds).size!==h.legacyFlightIds.length||!h.heldVisitors||typeof h.heldVisitors!=='object'||Array.isArray(h.heldVisitors)||!Array.isArray(h.waitingVisitors)||!Array.isArray(h.waitingAircraft)||Object.keys(h.heldVisitors).some(id=>h.heldVisitors[id]!==true||!externalVisitors(world).some(v=>v.id===id))))throw Error('Invalid coordinated visitor handover capability');return h;
}
export function beginLibertyResidentHandover(world,runtime,{maxGameSeconds=3600,includeVisitors=false}={}){
 if(!world||world.cityProfile!=='liberty'||world.libertyGeography||world.libertyLifecycle||world.flies?.some(f=>f.nativeGeography)||!validId(runtime?.sourceId)||typeof runtime.migrate!=='function'||!Number.isFinite(world.simulationAgeSeconds)||!Number.isFinite(maxGameSeconds)||maxGameSeconds<15||maxGameSeconds>86400)throw Error('Invalid native resident handover request');
 const previous=world.libertyHandover;
 if(previous?.status==='draining'){
  if(previous.sourceId!==runtime.sourceId)throw Error('A different source handover is already draining');
  return previous;
 }
 // Separate hotel/airport adoption is explicitly requested. A resident-only
 // adapter must never freeze the city while stranding saved airport people.
 if(typeof includeVisitors!=='boolean'||includeVisitors&&(typeof runtime?.visitors?.migrate!=='function'||typeof runtime?.airport?.signature!=='string'))throw Error('Source handover requires the visitor lifecycle adapter');
 if(externalVisitors(world).length&&!includeVisitors)throw Error('Source handover requires the visitor lifecycle adapter');
 const at=world.simulationAgeSeconds;
 world.libertyHandover={version:1,sourceId:runtime.sourceId,revision:runtime.revision,status:'draining',requestedAt:at,deadline:at+maxGameSeconds,held:{},waiting:[],...(includeVisitors?{visitorVersion:1,airportSignature:runtime.airport.signature,legacyFlightIds:(world.cityVisitors?.airportTraffic?.flights||[]).map(f=>f.id),heldVisitors:{},waitingVisitors:[],waitingAircraft:[]}:{}),...(previous?{previous:{status:previous.status,requestedAt:previous.requestedAt,finishedAt:previous.finishedAt,reason:previous.reason}}:{})};
 return updateLibertyResidentHandover(world);
}
export function updateLibertyResidentHandover(world){
 const h=world?.libertyHandover;if(h?.status!=='draining')return h||null;
 if(h.version!==1||!validId(h.sourceId)||!Number.isFinite(h.requestedAt)||!Number.isFinite(h.deadline)||h.deadline<h.requestedAt||h.deadline-h.requestedAt>86400||!h.held||Array.isArray(h.held))throw Error('Invalid saved resident handover');
 const now=world.simulationAgeSeconds;
 if(externalVisitors(world).length&&h.visitorVersion!==1)return deferLibertyResidentHandover(world,'visitor-lifecycle-unavailable');
 const held={},waiting=[];
 for(const f of world.flies){if(!f.alive)continue;const reasons=libertyResidentCommitments(f,now);if(reasons.length)waiting.push({id:f.id,reasons});else held[f.id]=true;}
 h.held=held;h.waiting=waiting;
 if(h.visitorVersion===1){const guests={},pending=[];for(const v of externalVisitors(world)){const reasons=libertyVisitorCommitments(v,now);if(reasons.length)pending.push({id:v.id,reasons});else guests[v.id]=true;}h.heldVisitors=guests;h.waitingVisitors=pending;h.waitingAircraft=libertyLegacyAircraftWaiting(world);}
 // Release all holds at a bounded deadline; no paid journey is cleared,
 // refunded implicitly or teleported to make a migration test pass.
 if((waiting.length||h.waitingVisitors?.length||h.waitingAircraft?.length)&&now>=h.deadline)return deferLibertyResidentHandover(world,'committed-services-not-finished');
 return h;
}
export function deferLibertyResidentHandover(world,reason){const h=world.libertyHandover;if(!h||h.status!=='draining')throw Error('No resident handover is draining');Object.assign(h,{status:'deferred',finishedAt:world.simulationAgeSeconds,reason,held:{},...(h.visitorVersion===1?{heldVisitors:{}}:{})});return h;}
