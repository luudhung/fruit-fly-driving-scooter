import{chargeHansdrexFare,hansdrexReturnFare,HANSDREX_AIRLINE}from'./hansdrex-airline.mjs';
import{validateLibertyNativeArrivals,validateLibertyNativeArrivalTransition}from'./liberty-native-arrivals.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** Explicit source-airport adoption. Legacy paid flights must finish in their
 * own coordinate system before a host can hand over their passengers. */
export function activateLibertyNativeAirport(world,runtime){
 const data=world.cityVisitors;if(!runtime?.airport||!world.libertyLifecycle||data?.nativeLifecycle?.version!==1||data.nativeLifecycle.sourceId!==runtime.sourceId)throw Error('Source airport requires the native guest lifecycle');
 if(data.nativeAirport){validateLibertyNativeAirport(world,runtime);return data.nativeAirport;}
 if((data.airportTraffic?.flights||[]).some(f=>f.exitAt==null||f.exitAt>world.simulationAgeSeconds)||data.visitors.some(v=>v.alive&&!v.departed&&(v.onPlane||v.airportFlightId||v.visitorPhase==='inbound-flight'||v.visitorPhase==='boarding')))throw Error('Legacy visitor aircraft have not finished their paid journeys');
 data.nativeAirport={version:1,sourceId:runtime.sourceId,signature:runtime.airport.signature,activatedAt:world.simulationAgeSeconds,nextFlightId:1,flights:[],departures:{}};
 data.nativeLifecycle.airportAdapter=runtime.airport.signature;world.libertyLifecycle.airportVersion=1;return data.nativeAirport;
}
export function validateLibertyNativeAirport(world,runtime){
 const state=world.cityVisitors?.nativeAirport;if(!state){if(world.libertyLifecycle?.airportVersion||world.cityVisitors?.nativeLifecycle?.airportAdapter&&world.cityVisitors.nativeLifecycle.airportAdapter!=='pending')throw Error('Source airport state is missing');return null;}
 if(!runtime?.airport||state.version!==1||state.sourceId!==runtime.sourceId||state.signature!==runtime.airport.signature||world.libertyLifecycle?.airportVersion!==1||world.cityVisitors.nativeLifecycle?.airportAdapter!==state.signature||!Number.isFinite(state.activatedAt)||state.activatedAt>world.simulationAgeSeconds||!Number.isSafeInteger(state.nextFlightId)||state.nextFlightId<1||!Array.isArray(state.flights)||!state.departures||Array.isArray(state.departures))throw Error('Invalid source airport lifecycle');
 if(state.nextFlightId!==state.flights.length+1)throw Error('Source aircraft sequence does not match retained flights');
 const ids=new Set();for(const[index,flight]of state.flights.entries()){runtime.airport.validateFlight(flight);if(ids.has(flight.id)||flight.id!=='SOURCE-FLIGHT-'+(index+1)||flight.inboundAt<state.activatedAt||flight.inboundAt>world.simulationAgeSeconds)throw Error('Duplicate or invalid source aircraft identity/clock');ids.add(flight.id);}
 for(let i=0;i<state.flights.length;i++)for(let j=i+1;j<state.flights.length;j++){const a=state.flights[i],b=state.flights[j];if(a.inboundAt<b.exitAt&&b.inboundAt<a.exitAt&&(a.standId===b.standId||a.runwayId===b.runwayId))throw Error('Conflicting source aircraft reservation');}
 const guests=new Map(world.cityVisitors.visitors.map(v=>[v.id,v])),booked=new Set();for(const flight of state.flights)for(const id of flight.passengerIds){const v=guests.get(id),fare=flight.fares[id],receipt=v?.hansdrexAirlineReceipts?.outbound,validFare=!fare||Number.isFinite(fare.amount)&&fare.amount>0&&Number.isFinite(fare.at)&&(receipt?.carrierId===HANSDREX_AIRLINE.id&&same(fare,receipt)||fare.legacyTicket===true&&!receipt&&Number(v?.returnFarePaid)>0&&fare.amount===v.returnFarePaid&&fare.reference===flight.id);if(!v||v.kind!=='visitor'||booked.has(id)||!validFare)throw Error('Source flight lost its real passenger or fare');booked.add(id);}
 for(const[id,receipt]of Object.entries(state.departures)){const v=guests.get(id),flight=state.flights.find(f=>f.id===receipt.flightId);if(!v||!v.departed||v.alive||!flight?.passengerIds.includes(id)||!flight.fares[id]||receipt.at!==flight.exitAt||receipt.at>world.simulationAgeSeconds||!Number.isFinite(receipt.amount)||receipt.amount<0||receipt.brainId!==v.brain.id||v.money!==0||v.savings!==0||!same(v.nativeVisitorExit,receipt))throw Error('Invalid source visitor departure receipt');}
 validateLibertyNativeArrivals(world,runtime);return{flights:state.flights.length,departures:Object.keys(state.departures).length};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
/** A browser advances an issued flight and its real passengers. It cannot
 * erase a plane, replace a booking, retime a paid flight or replay a fare. */
export function validateLibertyNativeAirportTransition(previous,next,runtime){
 const a=previous.cityVisitors?.nativeAirport,b=next.cityVisitors?.nativeAirport;if(!a&&!b)return;
 if(!a||!b||['version','sourceId','signature','activatedAt'].some(k=>a[k]!==b[k])||previous.libertyLifecycle?.airportVersion!==next.libertyLifecycle?.airportVersion)throw Error('Source airport activation requires an explicit handover');
 validateLibertyNativeAirport(next,runtime);
 validateLibertyNativeArrivalTransition(previous,next,runtime);
 if(b.nextFlightId<a.nextFlightId)throw Error('Source aircraft sequence moved backwards');
 const elapsed=next.simulationAgeSeconds-previous.simulationAgeSeconds,oldFlights=new Map(a.flights.map(f=>[f.id,f])),newFlights=new Map(b.flights.map(f=>[f.id,f])),oldGuests=new Map(previous.cityVisitors.visitors.map(v=>[v.id,v])),guests=new Map(next.cityVisitors.visitors.map(v=>[v.id,v]));
 if(!Number.isFinite(elapsed)||elapsed<0)throw Error('Source aircraft clock moved backwards');
 const fixed=f=>{const{passengerIds,boardingPlans,fares,...rest}=f;return rest;};
 for(const old of a.flights){const f=newFlights.get(old.id);if(!f||!same(fixed(old),fixed(f))||!same(old.passengerIds,f.passengerIds.slice(0,old.passengerIds.length)))throw Error('Source flight or reserved seat changed');for(const id of old.passengerIds)if(!same(old.boardingPlans[id],f.boardingPlans[id]))throw Error('Source passenger itinerary changed');for(const[id,fare]of Object.entries(old.fares))if(!same(fare,f.fares[id]))throw Error('Source paid fare changed');}
 let created=0;
 for(const f of b.flights){const old=oldFlights.get(f.id);if(!old){if(f.id!=='SOURCE-FLIGHT-'+(a.nextFlightId+created++)||f.inboundAt<previous.simulationAgeSeconds||f.inboundAt>next.simulationAgeSeconds)throw Error('Invalid new source aircraft booking');}
  for(let seat=0;seat<f.passengerIds.length;seat++){const id=f.passengerIds[seat],plan=f.boardingPlans[id],before=oldGuests.get(id),v=guests.get(id),fare=f.fares[id],oldFare=old?.fares[id];if(!before||!v||!same(plan,runtime.airport.plan(f.standId,'outbound',f.boardingStartedAt+seat*2*runtime.timeScale,{walkingSpeed:1.8,flightId:f.id})))throw Error('Source flight lost its booked walking itinerary');
   if(!old?.passengerIds.includes(id)&&(previous.simulationAgeSeconds>=f.boardingStartedAt||before.airportFlightId&&before.airportFlightId!==f.id))throw Error('Source passenger changed a committed flight');
   if(fare&&!oldFare){const receiptBefore=before.hansdrexAirlineReceipts?.outbound,receiptAfter=v.hansdrexAirlineReceipts?.outbound;
    if(receiptBefore){if(!same(receiptBefore,receiptAfter)||!same(fare,receiptBefore))throw Error('Previously paid source return ticket changed');}
    else if(Number(before.returnFarePaid)>0){if(!fare.legacyTicket||receiptAfter||fare.amount!==before.returnFarePaid||fare.at<plan.arrivesAt||fare.at>next.simulationAgeSeconds)throw Error('Legacy paid source return ticket changed');}
    else if(!receiptAfter||!same(fare,receiptAfter)||fare.carrierId!==HANSDREX_AIRLINE.id||fare.reference!==f.id||fare.amount!==hansdrexReturnFare(before)||fare.at<Math.max(previous.simulationAgeSeconds,plan.arrivesAt)||fare.at>Math.min(next.simulationAgeSeconds,f.outboundAt)||v.returnFarePaid!==fare.amount)throw Error('Invalid new source return fare');
   }
  }
 }
 if(b.nextFlightId!==a.nextFlightId+created)throw Error('Source aircraft sequence skipped a booking');
 for(const[id,receipt]of Object.entries(a.departures))if(!same(receipt,b.departures[id]))throw Error('Source departure receipt changed');
 let departures=0,outflow=0;for(const[id,receipt]of Object.entries(b.departures)){if(a.departures[id])continue;const v=oldGuests.get(id);if(!v?.alive||v.departed||receipt.at<previous.simulationAgeSeconds||receipt.at>next.simulationAgeSeconds)throw Error('Source visitor departure was replayed');departures++;outflow+=receipt.amount;}
 if(Number(next.cityVisitors.totalDepartures||0)!==Number(previous.cityVisitors.totalDepartures||0)+departures||Number(next.cityVisitors.externalOutflow||0)+1e-6<Number(previous.cityVisitors.externalOutflow||0)+outflow)throw Error('Source departure cash or passenger ledger changed');
}
function pose(v,p,runtime){v.x=p.x;v.y=p.y+runtime.groundOffset;v.z=p.z;v.nativeGeography.heading=p.heading;v.transitStage=p.stage;}
function completeDeparture(world,v,flight,remember,emit){
 const data=world.cityVisitors,state=data.nativeAirport;if(state.departures[v.id])return;
 const amount=Math.max(0,v.money)+Math.max(0,v.savings),receipt={flightId:flight.id,at:flight.exitAt,amount,brainId:v.brain.id};
 state.departures[v.id]=receipt;data.externalOutflow=Number(data.externalOutflow||0)+amount;data.totalDepartures=Number(data.totalDepartures||0)+1;delete data.hotels[v.hotelId].rooms[v.id];
 Object.assign(v,{nativeVisitorExit:receipt,nativeVisitorArchivePending:true,alive:false,departed:true,visitorPhase:'departed',action:'departed Francis Airport on the booked flight',onPlane:false,traveling:false,money:0,savings:0,airportFlightId:null});delete v.nativeGeography.airportFlight;
 remember(v,'source_airport_departure',{flightId:flight.id,standId:flight.standId,runwayId:flight.runwayId});emit('visitor_departure',`${v.id} departed Francis Airport on their booked flight.`,{visitorId:v.id,flightId:flight.id,brainId:v.brain.id});
}
export function tickLibertyNativeAirport(world,runtime,{remember=()=>{},emit=()=>{}}={}){
 const data=world.cityVisitors,state=data?.nativeAirport;if(!state)return;
 const airport=runtime.airport,now=world.simulationAgeSeconds,scale=runtime.timeScale;
 // Existing saved foot/air journeys advance before assigning another seat.
 for(const v of data.visitors){if(!v.alive||v.departed)continue;const g=v.nativeGeography;if(!g)throw Error('Source aircraft cannot adopt an unmigrated visitor');
  if(g.airportJourney?.direction==='inbound'||g.airportArrivalFlight)continue;
  if(g.airportJourney){const flight=state.flights.find(f=>f.id===g.airportJourney.flightId);if(!flight)throw Error('Missing saved source flight');const at=Math.min(now,g.airportJourney.arrivesAt),p=airport.sample(g.airportJourney,at);pose(v,p,runtime);g.airportClock=at;
   if(p.arrived){const seat=flight.passengerIds.indexOf(v.id);if(seat<0||!chargeHansdrexFare(world,v,'outbound',{reference:flight.id}))throw Error('Booked source passenger cannot settle the reserved return fare');flight.fares[v.id]={...(v.hansdrexAirlineReceipts?.outbound||{amount:v.returnFarePaid,at:now,reference:flight.id,legacyTicket:true})};g.airportFlight={flightId:flight.id,seat,boardedAt:now};delete g.airportJourney;delete g.airportClock;Object.assign(v,{traveling:false,onPlane:true,indoors:true,visitorPhase:'return-flight',action:'aboard the booked Francis Airport departure',transitMode:'airplane'});pose(v,airport.flightPose(flight,now,seat),runtime);remember(v,'source_airport_boarding',{flightId:flight.id,standId:flight.standId,runwayId:flight.runwayId,seat});}
  }else if(g.airportFlight){const flight=state.flights.find(f=>f.id===g.airportFlight.flightId);if(!flight)throw Error('Missing saved aircraft passenger flight');if(now>=flight.exitAt){completeDeparture(world,v,flight,remember,emit);continue;}pose(v,airport.flightPose(flight,now,g.airportFlight.seat),runtime);}
 }
 // Only real guests physically present at the Francis entry can reserve seats.
 const waiting=data.visitors.filter(v=>v.alive&&!v.departed&&!v.traveling&&!v.onPlane&&!v.nativeGeography.airportJourney&&!v.nativeGeography.airportFlight&&v.visitorPhase==='airport-wait'&&runtime.visitors.isAtLocation('airport',v)&&(Number(v.returnFarePaid)>0||v.money+v.savings>=hansdrexReturnFare(v)));
 for(const v of waiting){
  if(state.flights.some(f=>f.passengerIds.includes(v.id)))continue;
  let flight=state.flights.find(f=>now<f.boardingStartedAt&&f.passengerIds.length<HANSDREX_AIRLINE.seats);
  if(!flight){const busy=new Set(state.flights.filter(f=>f.exitAt>now).map(f=>f.runwayId)),standId=airport.standIds.find(id=>!busy.has(airport.runwayFor(id)));if(!standId)break;
   const inboundAt=now,parkedAt=now+120*scale,boardingStartedAt=parkedAt+15*scale;
   flight={id:'SOURCE-FLIGHT-'+state.nextFlightId++,nativeAirportSignature:airport.signature,standId,runwayId:airport.runwayFor(standId),airportId:'city',sector:'outside',direction:1,inboundAt,parkedAt,boardingStartedAt,outboundAt:boardingStartedAt+(600+10)*scale,exitAt:boardingStartedAt+(600+10+180)*scale,passengerIds:[],boardingPlans:{},fares:{},kind:'positioning'};state.flights.push(flight);
  }
  const plan=airport.plan(flight.standId,'outbound',flight.boardingStartedAt+flight.passengerIds.length*2*scale,{walkingSpeed:1.8,flightId:flight.id});flight.passengerIds.push(v.id);flight.boardingPlans[v.id]=plan;
  // Departure is fixed at booking, with enough time for the slowest reserved
  // walk and seat. It is never moved beneath a paid saved itinerary.
  if(plan.arrivesAt+10*scale>flight.outboundAt){flight.outboundAt=plan.arrivesAt+10*scale;flight.exitAt=flight.outboundAt+180*scale;}
  v.airportFlightId=flight.id;remember(v,'source_airport_seat_reserved',{flightId:flight.id,standId:flight.standId});
 }
 for(const flight of state.flights){if(now<flight.boardingStartedAt||now>=flight.outboundAt)continue;
  for(const id of flight.passengerIds){const v=data.visitors.find(v=>v.id===id);if(!v?.alive||v.departed||v.nativeGeography.airportJourney||v.nativeGeography.airportFlight)continue;const plan=flight.boardingPlans[id];if(now<plan.startedAt)continue;
   if(!runtime.visitors.isAtLocation('airport',v)||distance({x:v.x,y:v.y-runtime.groundOffset,z:v.z},airport.terminal)>.03)throw Error('Passenger left the confirmed airport boarding point');
   Object.assign(v.nativeGeography,{airportJourney:plan,airportClock:now,targetId:null,targetEntranceId:null});Object.assign(v,{traveling:true,indoors:false,sleeping:false,onPlane:false,visitorPhase:'boarding',action:'walking through the terminal to the booked aircraft',transitMode:'walk',routeWaypoints:[],routeIndex:0});pose(v,airport.sample(plan,now),runtime);
  }
 }
}
