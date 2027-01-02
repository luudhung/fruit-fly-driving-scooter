import{validateLibertyResidentHandover,libertyResidentCommitments,libertyVisitorCommitments,libertyLegacyAircraftWaiting}from'./liberty-resident-handover.mjs';
import{HANSDREX_AIRLINE,hansdrexReturnFare}from'./hansdrex-airline.mjs';
const native=w=>Boolean(w?.libertyGeography||w?.libertyLifecycle||w?.flies?.some(f=>f.nativeGeography));
/** Device checkpoints may finish only a server-issued drain. They cannot
 * request a source revision, discard an active map, or change its clock. */
export function validateLibertyHandoverCheckpoint(previous,next,{nativeResidentVersion,nativeHandoverVersion,runtime}={}){
 const was=native(previous),is=native(next),before=previous.libertyHandover,after=next.libertyHandover,draining=before?.status==='draining';
 if(!draining){
  if(was!==is)throw Error('native_activation_requires_server_handover');
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('native_handover_requires_server_request');
  if(next.timeScale!==previous.timeScale)throw Error('native_clock_requires_server_handover');
  if(before?.visitorVersion===1){const records=new Map((next.cityVisitors?.visitors||[]).map(v=>[v.id,v]));for(const v of previous.cityVisitors?.visitors||[])if(v.handoverArchivePending){const current=records.get(v.id);if(!current||current.brain?.id!==v.brain?.id||!current.handoverArchivePending||current.alive||!current.departed||current.money!==0||current.savings!==0||JSON.stringify(v.handoverExit)!==JSON.stringify(current.handoverExit))throw Error('native_handover_lost_retained_visitor');}}
  return false;
 }
 if(nativeResidentVersion!==1||!runtime||!after||after.version!==1||before.sourceId!==after.sourceId||before.revision!==after.revision||before.requestedAt!==after.requestedAt||before.deadline!==after.deadline||before.visitorVersion!==after.visitorVersion||before.airportSignature!==after.airportSignature||JSON.stringify(before.legacyFlightIds)!==JSON.stringify(after.legacyFlightIds))throw Error('native_handover_capability_mismatch');
 validateLibertyResidentHandover(previous,runtime);
 if(before.visitorVersion===1&&nativeHandoverVersion!==1)throw Error('native_visitor_handover_capability_mismatch');
 if(before.visitorVersion===1)validateVisitorContracts(previous,next,is);
 if(is){
  const cap=next.libertyLifecycle;
  if(was||after.status!=='activated'||cap?.sourceId!==before.sourceId||cap.revision!==before.revision||cap.activatedAt<previous.simulationAgeSeconds||cap.activatedAt>next.simulationAgeSeconds||after.finishedAt!==cap.activatedAt||next.timeScale!==runtime.timeScale||after.waiting?.length||Object.keys(after.held||{}).length)throw Error('invalid_native_handover_completion');
  if((before.visitorVersion!==1&&(next.cityVisitors?.visitors||[]).some(f=>f.alive&&!f.departed))||next.flies.some(f=>f.alive&&libertyResidentCommitments(f,next.simulationAgeSeconds).some(key=>!['traveling','onTrain'].includes(key))))throw Error('native_handover_still_has_service_obligations');
  if(before.visitorVersion===1)validateVisitorAdoption(previous,next,runtime);
  return true;
 }
 if(next.timeScale!==previous.timeScale)throw Error('native_clock_requires_server_handover');
 if(after.status==='draining')validateLibertyResidentHandover(next,runtime);
 else if(after.status!=='deferred'||!Number.isFinite(after.finishedAt)||after.finishedAt<before.requestedAt||after.finishedAt>next.simulationAgeSeconds||Object.keys(after.held||{}).length||Object.keys(after.heldVisitors||{}).length)throw Error('invalid_native_handover_deferral');
 return false;
}
function validateVisitorAdoption(previous,next,runtime){
 const h=next.libertyHandover,cap=next.cityVisitors?.nativeLifecycle,airport=next.cityVisitors?.nativeAirport;
 if(cap?.version!==1||cap.sourceId!==runtime.sourceId||cap.revision!==runtime.revision||cap.migratedAt!==h.finishedAt||cap.airportAdapter!==runtime.airport.signature||airport?.activatedAt!==h.finishedAt||airport.arrivalVersion!==1||airport.arrivalPolicy?.targetVisitors!==0||h.waitingVisitors?.length||h.waitingAircraft?.length||Object.keys(h.heldVisitors||{}).length||libertyLegacyAircraftWaiting(next).length)throw Error('invalid_native_visitor_handover_completion');
 for(const current of next.cityVisitors.visitors){if(!current.alive||current.departed)continue;const g=current.nativeGeography,booked=airport.flights.some(f=>f.id===current.airportFlightId&&f.passengerIds.includes(current.id)),sourceMotion=Boolean(g?.airportJourney||g?.airportFlight||g?.airportArrivalFlight);if(libertyVisitorCommitments(current,next.simulationAgeSeconds).some(k=>!['traveling','onTrain'].includes(k)&&!(k==='airportFlightId'&&booked)&&!(['onPlane','airport-phase'].includes(k)&&sourceMotion)))throw Error('native_handover_still_has_visitor_obligations');}
}
/** The drain cannot mint/drop guests or rewrite a paid room/ticket, including
 * on timeout. Normal source movement/boarding after activation remains legal. */
function validateVisitorContracts(previous,next,adopting){
 const h=next.libertyHandover,old=previous.cityVisitors?.visitors||[],guests=next.cityVisitors?.visitors||[],byId=new Map(guests.map(v=>[v.id,v]));if(byId.size!==guests.length||old.length!==guests.length)throw Error('native_handover_changed_visitor_identities');
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),allowedFlights=new Set(h.legacyFlightIds),sourceFlights=adopting?next.cityVisitors.nativeAirport?.flights||[]:[];
 for(const v of old){const current=byId.get(v.id);if(!current||current.brain?.id!==v.brain?.id||current.hotelId!==v.hotelId||current.hotelPaid!==v.hotelPaid||current.bornAtGameYears!==v.bornAtGameYears||v.departed&&!current.departed||!v.alive&&current.alive||v.handoverArchivePending&&(!current.handoverArchivePending||!same(v.handoverExit,current.handoverExit)))throw Error('native_handover_changed_visitor_contract');
  for(const direction of['inbound','outbound']){const a=v.hansdrexAirlineReceipts?.[direction],b=current.hansdrexAirlineReceipts?.[direction],sourceFare=Boolean(b)&&direction==='outbound'&&sourceFlights.some(f=>f.passengerIds.includes(v.id)&&same(f.fares[v.id],b)),knownFlight=allowedFlights.has(b?.reference)||sourceFare&&b.at>=h.finishedAt,expected=direction==='inbound'?HANSDREX_AIRLINE.oneWayFare:hansdrexReturnFare(v);if(a&&!same(a,b)||!a&&b&&(b.carrierId!==HANSDREX_AIRLINE.id||b.amount!==expected||b.at<previous.simulationAgeSeconds||b.at>next.simulationAgeSeconds||!knownFlight))throw Error('native_handover_changed_paid_visitor_ticket');}
  if(current.alive&&!current.departed){const a=previous.cityVisitors.hotels?.[v.hotelId]?.rooms?.[v.id],b=next.cityVisitors.hotels?.[v.hotelId]?.rooms?.[v.id];if(!a||!b||['visitorId','paid','bookedAt','nights'].some(k=>a[k]!==b[k]))throw Error('native_handover_changed_paid_hotel');}
  else if(v.alive&&!v.departed){const exit=current.handoverExit,sourceExit=adopting&&current.nativeVisitorArchivePending&&(current.nativeVisitorExit||current.nativeVisitorEstate),validSourceExit=sourceExit&&Number.isFinite(sourceExit.at)&&sourceExit.at>=h.finishedAt&&sourceExit.at<=next.simulationAgeSeconds;const validLegacyExit=current.handoverArchivePending&&exit?.version===1&&exit.id===v.id&&exit.brainId===v.brain.id&&Number.isFinite(exit.amount)&&exit.amount>=0&&exit.at>=previous.simulationAgeSeconds&&exit.at<=(adopting?h.finishedAt:next.simulationAgeSeconds)&&['flight','death'].includes(exit.kind)&&(exit.kind!=='flight'||allowedFlights.has(exit.flightId));if((!validSourceExit&&!validLegacyExit)||current.money!==0||current.savings!==0)throw Error('native_handover_lost_departing_visitor');}
 }
}
/** A checkpoint can span two simulation rates. Re-anchor the server lease at
 * the saved activation instant so subsequent uploads do not gain extra time. */
export function libertyHandoverLeaseClock(previous,next,lease){
 if(native(previous)||!native(next))return lease;
 const at=next.libertyLifecycle.activatedAt,oldScale=previous.timeScale;
 return{...lease,baseAge:at,startedAt:lease.startedAt+(at-lease.baseAge)/oldScale*1000};
}
