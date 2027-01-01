import{libertySourceUnitKey}from'./liberty-source-residency.mjs';
import{validateLibertyNativeAirportTransition}from'./liberty-native-airport.mjs';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export const LIBERTY_NATIVE_VISITOR_VERSION=1;
export const activeLibertyVisitors=world=>(world.cityVisitors?.visitors||[]).filter(v=>v.alive&&!v.departed);
/** Shared route tables, separate temporary hotel units and legal contracts. */
export function libertyVisitorWorld(world){
 return{...world.cityVisitors,flies:activeLibertyVisitors(world),simulationAgeSeconds:world.simulationAgeSeconds,timeScale:world.timeScale};
}
export function validateLibertyNativeVisitors(world,runtime){
 const guests=activeLibertyVisitors(world),cap=world.cityVisitors?.nativeLifecycle;
 if(!guests.length&&!cap)return null;
 if(!runtime?.visitors||cap?.version!==LIBERTY_NATIVE_VISITOR_VERSION||cap.revision!==runtime.revision||cap.sourceId!==runtime.sourceId||!Number.isFinite(cap.migratedAt)||cap.migratedAt>world.simulationAgeSeconds)throw Error('Source visitors require their matching hotel lifecycle');
 const view=libertyVisitorWorld(world),proof=runtime.visitors.validateCheckpoint(view),ids=new Set(world.flies.map(f=>f.id)),brains=new Set(world.flies.map(f=>f.brain?.id));
 if(proof.deferred||proof.residents!==guests.length)throw Error('Source visitors await committed journeys');
 for(const v of world.cityVisitors.visitors){
  if(typeof v.id!=='string'||!v.id||typeof v.brain?.id!=='string'||!v.brain.id||v.kind!=='visitor'||ids.has(v.id)||brains.has(v.brain.id)||v.householdId||v.ownsHome||v.jobId||v.businessId||v.businessEmployeeOf||v.facilityEmployment||!object(v.brain?.memory)||!object(v.brain?.dynamic)||!object(v.brain?.plasticity)||!object(v.traits)||!Array.isArray(v.friends)||!Array.isArray(v.children))throw Error('Invalid source visitor identity or residence contract');ids.add(v.id);brains.add(v.brain.id);
  for(const key of['x','y','z','money','savings','debt','health','energy','hunger','thirst','bornAtGameYears','departAt'])if(!Number.isFinite(v[key]))throw Error('Invalid source visitor value: '+key);
  if(!v.alive||v.departed)continue;
  const room=world.cityVisitors.hotels?.[v.hotelId]?.rooms?.[v.id],unit=view.libertyGeography.units[libertySourceUnitKey(v,'hotel')];
  if(!room||room.visitorId!==v.id||!Number.isFinite(room.paid)||room.paid<0||!v.hotelReserved||v.homeId!==v.hotelId||unit?.unitId!==v.nativeGeography.homeUnitId)throw Error('Source visitor lacks a prepaid room contract');
 }
 return{...proof,visitors:guests.length};
}
/** Explicit preparation only. Airport/flight handover remains separately gated
 * until the source aircraft and terminal adapters own those obligations. */
export function migrateLibertyNativeVisitors(world,runtime){
 if(!runtime?.visitors||!world.libertyGeography||world.timeScale!==runtime.timeScale||!Array.isArray(world.cityVisitors?.visitors))throw Error('Native hotel migration requires source residents and guest records');
 if(world.cityVisitors.nativeLifecycle){validateLibertyNativeVisitors(world,runtime);return{migrated:[],deferred:[],unmapped:[],alreadyMigrated:true};}
 const candidate=structuredClone(world.cityVisitors),staged={...world,cityVisitors:candidate},view=libertyVisitorWorld(staged),before=activeLibertyVisitors(world).map(v=>[v.id,v.brain.id,v.money,v.savings,v.hotelId,v.hotelPaid,JSON.stringify(v.hansdrexAirlineReceipts)]);
 const report=runtime.visitors.migrate(view);
 if(report.deferred.length||report.unmapped.length)throw Error('Visitor hotel migration awaits all journeys and verified locations');
 candidate.libertyGeography=view.libertyGeography;
 candidate.nativeLifecycle={version:LIBERTY_NATIVE_VISITOR_VERSION,sourceId:runtime.sourceId,revision:runtime.revision,migratedAt:world.simulationAgeSeconds,airportAdapter:'pending'};
 validateLibertyNativeVisitors(staged,runtime);
 const after=activeLibertyVisitors(staged).map(v=>[v.id,v.brain.id,v.money,v.savings,v.hotelId,v.hotelPaid,JSON.stringify(v.hansdrexAirlineReceipts)]);
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Hotel migration changed a paid visitor contract');
 world.cityVisitors=candidate;
 if(world.libertyLifecycle)world.libertyLifecycle.visitorVersion=LIBERTY_NATIVE_VISITOR_VERSION;
 return report;
}
/** Until source airport admission/archival is implemented, a device may
 * advance these exact guests but cannot drop/replace one or invent arrivals. */
export function validateLibertyNativeVisitorTransition(previous,next,runtime){
 const before=previous.cityVisitors?.nativeLifecycle,after=next.cityVisitors?.nativeLifecycle;
 if(!before&&!after)return;
 if(!before||!after||before.version!==after.version||before.sourceId!==after.sourceId||before.revision!==after.revision||before.migratedAt!==after.migratedAt||before.airportAdapter!==after.airportAdapter)throw Error('Native visitor lifecycle cannot change within a device lease');
 validateLibertyNativeAirportTransition(previous,next,runtime);
 const elapsed=(next.simulationAgeSeconds-previous.simulationAgeSeconds)/runtime?.timeScale,maxSpeed=runtime?.visitors?.maximumMovementSpeed;
 if(!Number.isFinite(elapsed)||elapsed<0||!Number.isFinite(maxSpeed)||maxSpeed<=0)throw Error('Invalid source visitor checkpoint clock');
 const oldGuests=previous.cityVisitors.visitors,newGuests=next.cityVisitors.visitors,records=new Map();
 if(!Array.isArray(oldGuests)||!Array.isArray(newGuests))throw Error('Missing source visitor records');
 for(const v of newGuests){if(!v||typeof v.id!=='string'||records.has(v.id))throw Error('Duplicate source visitor identity');records.set(v.id,v);}
 const arrivals=next.cityVisitors.nativeAirport?.arrivals,priorArrivals=previous.cityVisitors.nativeAirport?.arrivals||{},oldIds=new Set(oldGuests.map(v=>v.id)),added=newGuests.filter(v=>!oldIds.has(v.id));
 if(oldGuests.some(v=>!records.has(v.id))||newGuests.length!==oldGuests.length+added.length||added.some(v=>!arrivals?.[v.id]||priorArrivals[v.id])||Object.keys(arrivals||{}).filter(id=>!priorArrivals[id]).length!==added.length)throw Error('Source visitor arrival/archive adapter is not enabled');
 for(const v of oldGuests){const current=records.get(v.id);const oldTicket=v.hansdrexAirlineReceipts?.outbound,newTicket=current?.hansdrexAirlineReceipts?.outbound,boardingFlight=next.cityVisitors.nativeAirport?.flights?.find(f=>f.id===newTicket?.reference&&f.passengerIds.includes(v.id)),newFare=!oldTicket&&newTicket&&boardingFlight?.fares?.[v.id]?.at===newTicket.at&&boardingFlight.fares[v.id].amount===newTicket.amount;
  if(!current||current.brain?.id!==v.brain?.id||current.hotelId!==v.hotelId||current.hotelPaid!==v.hotelPaid||current.nativeGeography?.homeUnitId!==v.nativeGeography?.homeUnitId||!v.alive&&current.alive||JSON.stringify(current.hansdrexAirlineReceipts?.inbound)!==JSON.stringify(v.hansdrexAirlineReceipts?.inbound)||JSON.stringify(oldTicket)!==JSON.stringify(newTicket)&&!newFare)throw Error('Source visitor identity or prepaid room changed');
  // Schedules measure real seconds. The margin covers the short platform/door
  // offsets at rail corners; it cannot authorize a long same-segment teleport.
  const flightMotion=Boolean(v.nativeGeography?.airportFlight||current.nativeGeography?.airportFlight||v.nativeGeography?.airportArrivalFlight||current.nativeGeography?.airportArrivalFlight);
  if(!flightMotion&&Math.hypot(current.x-v.x,current.y-v.y,current.z-v.z)>maxSpeed*elapsed*1.25+16)throw Error('Source visitor moved beyond its checkpoint time budget');
  if(current.alive&&!current.departed){const oldRoom=previous.cityVisitors.hotels?.[v.hotelId]?.rooms?.[v.id],newRoom=next.cityVisitors.hotels?.[v.hotelId]?.rooms?.[v.id];if(!oldRoom||!newRoom||['visitorId','paid','bookedAt','checkoutAt','nights'].some(key=>oldRoom[key]!==newRoom[key]))throw Error('Source visitor prepaid booking changed');}
 }
}
