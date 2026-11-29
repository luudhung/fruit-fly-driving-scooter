import {recoverAirportPassenger,rerouteAirportBoarding} from './airport-passenger-recovery.mjs';
import {advanceRoadsideRecovery,roadsideRecoveryView} from './roadside-recovery.mjs';
import {prioritizeGroundDeparture,priorityArrivalConflict,emptyAircraftDeadline,urgentArrivalFlights,arrivalNeedsReclearance,airportPlanningTurn,holdAirportDeparture,resumeAirportDeparture,holdAirportArrival} from './airport-ground-dispatch.mjs';
import {airportTerminalForStand,airportTerminalById} from './airport-campus.mjs';
import {upgradeAirportArrivalExits,visitorArrivalTerminalId,visitorDepartureCompleteAt,visitorDeparturePath,airportDepartureEntranceFor,airportGroundDepartureTerminalFor,captureAirportDepartureEntrance,visitorBoardingPose,visitorFlightDuration,visitorRunwayTiming,visitorTouchdownSeconds,visitorStandReleaseSeconds} from './visitor-aviation.mjs';
import {BUILDINGS,LOCATIONS,clearSegment,entrance,pedestrianRoute,vehicleRoute} from './city-map.mjs';
import {trafficActors,reserveRoadParking} from './vehicle-parking.mjs';
import {createVehicleIndex,signalBarrier} from './traffic.mjs';
import {BORDER_CHECKPOINTS,COUNTRY_IDS,countryAt} from './country-map.mjs';
import {airportById} from './aviation.mjs';
import {chargeHansdrexFare,HANSDREX_AIRLINE} from './hansdrex-airline.mjs';
import {NORTH_F1_CIRCUIT,NORTH_F1_CHARTER_STANDS,NORTH_F1_AIRPORT_FOOTBRIDGE} from './north-f1-map.mjs';
import {INBOUND_SECONDS,OUTBOUND_SECONDS,visitorArrivalPath,visitorArrivalCompleteAt,visitorStairsClearAt,visitorArrivalPose,visitorArrivalMotion,visitorBoardingMotion,visitorAircraftPose,visitorRunwayReservation,visitorRunwaySlot,visitorStandReservation,visitorStandReleaseAt,legacyVisitorStand,VISITOR_TOUCHDOWN_SECONDS,resolveVisitorTaxiStand} from './visitor-aviation.mjs';

const DAY=86400,HOUR=3600;
const HANS=COUNTRY_IDS.hansdrex,NORTH=COUNTRY_IDS.north;
const airportPoint=id=>({...airportById(id).gate,id:airportById(id).locationId});
const cityStands=[{id:'CITY-GP-1',x:-155,z:-443},{id:'CITY-GP-2',x:-128,z:-443}];
const spots=['tower-observation','park','riverside-cafe','rooftop','riverside-market'];
const sectors=['west','north','east'];
const carrier={carrierId:HANSDREX_AIRLINE.id,carrierName:HANSDREX_AIRLINE.name,oneWayFare:HANSDREX_AIRLINE.oneWayFare};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

/** Keep the current mode and its prediction window together at walk/car boundaries. */
export function f1VisitorTravel(event,guest,at){
 if(guest.taxiJobId||guest.airportDepartureWalk||guest.airportTaxiWait){
  const points=(guest.routeWaypoints||[]).slice(guest.routeIndex||0,(guest.routeIndex||0)+8),walking=!guest.taxiPassenger&&Boolean(guest.traveling);
  return {taxiJobId:guest.taxiJobId,taxiPassenger:Boolean(guest.taxiPassenger),traveling:walking,transitMode:guest.taxiPassenger?'taxi':'walk',motion:walking?{at,speed:2.5,mode:'walk',points}:null,routeWaypoints:points,routeIndex:0};
 }
 const leg=guest.leg,route=leg?(event.tourPaths?.[leg.key]||[]):[];
 const rescue=roadsideRecoveryView(guest,at);if(rescue)return rescue;
 if(leg?.needsRecoveryRoute)return {traveling:false,transitMode:guest.transitMode==='car'?'walk':guest.transitMode||'walk',motion:null,routeWaypoints:[],routeIndex:0};
 if(!leg)return {traveling:Boolean(guest.motion),transitMode:guest.motion?.mode||'walk',motion:guest.motion||null,routeWaypoints:[],routeIndex:0};
 const transitMode=route[leg.index]?.mode==='car'?'car':'walk',points=[];
 for(let i=leg.index;i<route.length&&points.length<8;i++){
  if((route[i].mode==='car'?'car':'walk')!==transitMode)break;
  points.push(route[i]);
 }
 return {traveling:true,transitMode,motion:{at,speed:transitMode==='car'?11:2.8,mode:transitMode,blocked:Boolean(leg.blocked),points},routeWaypoints:route.slice(leg.index),routeIndex:0};
}

export function createF1Charters({world,signature,admit,intercept,weatherClosed,movementBlocked,account,bookHotel,releaseHotel,visitAttraction,attend,onVehicleCollision,airportTaxi,eventKey='northF1',eventVenue=null,foreignDemand=null,teamPlayers=0}){
 const now=()=>Number(world().simulationAgeSeconds||0);
 const scale=()=>Number(world().timeScale||120);
 const ports=['city','north'].map(airportById);
 const byLocation=id=>ports.some(p=>p.locationId===id)
  ?airportPoint(ports.find(p=>p.locationId===id).id)
  :(()=>{const l=LOCATIONS.find(p=>p.id===id)||BUILDINGS.find(p=>p.id===id);return l?{...entrance(l),id}:null;})();
 const spectator=eventVenue||NORTH_F1_CIRCUIT.spectator;
 const stats=()=>world()[eventKey];
 function charge(f,price,to){
  const reserve=f.legacyAirlineContract||f.returnFarePaid?0:200;
  if(Number(f.money||0)<price+reserve)return false;
  const paid=price;
  if(!paid)return true;
  f.money-=paid;f.expensesLifetime=Number(f.expensesLifetime||0)+paid;
  to.cash=Number(to.cash||0)+paid;world().totalTransactions=Number(world().totalTransactions||0)+1;
 }
 function groundPath(f,a,b,walkOnly=false){
  const assess=(path)=>{
   if(!path.length)return false;
   let from=a;
   for(const point of path){
    if(countryAt(from)!==countryAt(point)&&intercept?.(f,from,point,{mode:point.mode==='car'?'car':'walk',commit:false})?.allowed===false)return false;
    from=point;
   }
   return distance(from,b)<4;
  };
  if((a.id===spectator.id&&b.id==='north-airport')||(a.id==='north-airport'&&b.id===spectator.id)){
   const route=[
    {...spectator,y:1.1},{x:-592,z:-944,y:1.1},
    ...NORTH_F1_AIRPORT_FOOTBRIDGE.toReversed(),
    {x:-906,z:-908,y:1.1},{x:-886,z:-908,y:1.1},
    {...airportPoint('north'),y:1.1},
   ].map(p=>({...p,mode:'walk'}));
   if(a.id==='north-airport')route.reverse();
   return route;
  }
  // Most arriving fans use walkable routes; a bounded minority hire cars.
  // The old shared path silently created a car for every one of 200 guests.
  const hire=!walkOnly&&!f.vehicleRecovery&&(f.rentalCar||signature(f.id+'rental-car')<.12);
  const origin=hire?(f.parkedCar||(f.traveling&&f.transitMode==='car'?{x:f.x,z:f.z,heading:Number(f.vehicleHeading??Math.atan2(f.vx||0,f.vz||0))}:reserveRoadParking(world(),f,a))):null;
  if(origin)f.parkedCar=origin;
  f.destinationParking=hire?reserveRoadParking(world(),f,b):null;
  const drive=origin&&f.destinationParking?vehicleRoute(a,b,'car',origin,f.destinationParking):[];
  if(drive.some(p=>p.mode==='car')&&assess(drive)){f.rentalCar=true;return drive;}
  f.destinationParking=null;
  if(countryAt(a)===countryAt(b)){
   const walk=pedestrianRoute(a,b);
   if(assess(walk))return walk;
   return null;
  }
  // The pedestrian crossing must begin and end on the designated sidewalks.
  const bridges=BORDER_CHECKPOINTS.filter(p=>!p.motorway).sort((x,y)=>distance(a,x.bounds)+distance(b,x.bounds)-distance(a,y.bounds)-distance(b,y.bounds));
  for(const bridge of bridges){
   const side=bridge.walkDirections[countryAt(b)];if(!side)continue;
   const {queuePoint,admissionPoint}=side;
   const before=pedestrianRoute(a,queuePoint),after=pedestrianRoute(admissionPoint,b);
   if(!before.length||!after.length||!clearSegment(queuePoint,admissionPoint))continue;
   const walk=[...before,{...admissionPoint,mode:'walk'},...after];
   if(assess(walk))return walk;
  }
  return null;
 }
 function makeRoute(e,f,destination,fromPoint=null,walkOnly=false){
  const key=f.id+'|'+f.currentLocationId+'>'+destination;
  const paths=e.tourPaths||={};
  // Each car has its own origin/arrival reservation. Reusing a route for all
  // 200 spectators used to send their vehicles onto the identical curb point.
  if(f.currentLocationId===destination)return null;
  const from=fromPoint||(f.currentLocationId==='airport'&&Number.isFinite(f.x)&&Number.isFinite(f.z)?{x:f.x,y:f.y??1.1,z:f.z}:byLocation(f.currentLocationId)),to=byLocation(destination);
  if(!from||!to)return null;
  const path=groundPath(f,from,to,walkOnly);
  if(!path)return null;
  paths[key]=path.map(p=>({x:p.x,z:p.z,y:p.y??1.1,mode:p.mode==='car'?'car':'walk',...(p.stage?{stage:p.stage}:{}),...(p.spaceId?{spaceId:p.spaceId,heading:p.heading}: {})}));
  return key;
 }
 function begin(e,f,destination,fromPoint=null,{walkOnly=false,skipAirportTaxi=false}={}){
  if(!destination||f.currentLocationId===destination)return false;
  if(!walkOnly&&!skipAirportTaxi&&!f.leg&&!f.traveling&&(airportTaxi?.(f,destination)||f.airportTaxiWait)){f.leg=null;f.motion=null;return true;}
  const key=makeRoute(e,f,destination,fromPoint,walkOnly);
  if(!key){f.retryAt=now()+600;return false;}
  f.leg={key,destination,index:0,at:now(),parkingVersion:1};if(f.parkedCar)f.vehicleHeading=f.parkedCar.heading;f.transitMode=e.tourPaths[key][0]?.mode||'walk';f.traveling=true;f.motion=null;f.action='travelling to '+destination;return true;
 }
 let headway=null;
 function move(e,f){
  if(f.leg.needsRecoveryRoute){
   const destination=f.leg.destination,key=makeRoute(e,f,destination,{x:f.x,z:f.z,y:f.y??1.1});
   if(!key){f.leg.blocked=true;return;}
   f.leg={key,destination,index:0,at:now(),parkingVersion:1};f.traveling=true;
  }
  if(!f.leg.parkingVersion&&e.tourPaths[f.leg.key]?.some(p=>p.mode==='car')&&now()>=Number(f.leg.parkingRetryAt||0)){
   if(f.transitMode==='car')f.rentalCar=true;
   const destination=f.leg.destination,key=makeRoute(e,f,destination,{x:f.x,z:f.z,y:f.y??1.1});
   if(key)f.leg={key,destination,index:0,at:f.leg.at,parkingVersion:1};
   else f.leg.parkingRetryAt=now()+600; // keep draining the existing legal route while a curb reservation is unavailable
  }
  const leg=f.leg,route=e.tourPaths[leg.key];
  let left=Math.min(1200,Math.max(0,now()-leg.at))/scale();
  leg.at=now();
  leg.blocked=false;f.vx=f.vz=0;
  for(let i=0;i<30&&left>0&&leg.index<route.length;i++){
   const p=route[leg.index],d=distance(f,p);
   if(d<.015){if(p.stage==='parking'){f.parkedCar=f.destinationParking;f.destinationParking=null;}leg.index++;continue;}
   const speed=p.mode==='car'?11*(.55+.45*Number(f.vehicleCondition??100)/100):2.8;let step=Math.min(d,left*speed);
   f.targetX=p.x;f.targetZ=p.z;f.transitMode=p.mode;
   if(p.mode==='car'){
    const parkingManoeuvre=p.stage==='parking'||f.parkedCar&&distance(f,f.parkedCar)<5.5;
    f.vehicleHeading=parkingManoeuvre?Number((p.stage==='parking'?f.vehicleHeading:f.parkedCar?.heading)??Math.atan2(p.x-f.x,p.z-f.z)):Math.atan2(p.x-f.x,p.z-f.z);
   }
   if(p.mode==='car'){
    if(now()<Number(f.trafficHoldUntil||0)){leg.blocked=true;return;}
    const end={x:f.x+(p.x-f.x)*step/d,z:f.z+(p.z-f.z)*step/d};
    const light=signalBarrier(f,end,now()/scale());if(light)step=Math.min(step,light.distance);
    const allowed=headway?.(f,{x:f.x+(p.x-f.x)*step/d,z:f.z+(p.z-f.z)*step/d});
    if(allowed!==undefined&&allowed<step){step=allowed;leg.blocked=true;}
   }
   const next={x:f.x+(p.x-f.x)*step/d,z:f.z+(p.z-f.z)*step/d,y:p.y};
   f.transitMode=p.mode;
   if(movementBlocked?.(f,next,p.mode==='car'?1:.25)){leg.blocked=true;return;}
   if(countryAt(f)!==countryAt(next)&&intercept?.(f,f,next,{mode:p.mode})?.allowed===false){leg.blocked=true;return;}
   f.vx=step>.001?(p.x-f.x)/d*speed:0;f.vz=step>.001?(p.z-f.z)/d*speed:0;
   Object.assign(f,next);left-=step/speed;
   if(step>=d-.01){if(p.stage==='parking'){f.parkedCar=f.destinationParking;f.destinationParking=null;}leg.index++;}
   if(step<.001){leg.blocked=true;return;}
  }
  if(leg.index>=route.length){
   f.currentLocationId=leg.destination;f.leg=null;f.traveling=false;f.transitMode='walk';f.vx=f.vz=0;
  }else f.transitMode=route[leg.index]?.mode||'walk';
 }
 function traffic(e,id,except){
  const city=world().cityVisitors?.airportTraffic?.flights||[];
  const events=[...(world().northF1?.previousTours||[]),world().northF1?.event,...(world().worldCup?.previousTours||[]),world().worldCup?.event,e].filter(Boolean);
  const planes=[...new Set(events)].flatMap(event=>(event.charters||[]).flatMap(f=>[f,...(f.returnLeg?[f.returnLeg]:[])]));
  return [...city,...planes].filter(f=>f!==except&&(!except?.id||f.id!==except.id)&&(f.airportId||'city')===id&&!f.aircraftGone&&Number.isFinite(f.inboundAt));
 }
 let arrivalDispatchAt=-Infinity;const arrivalDispatches=new Map();
 function schedule(e,flight,earliest,stay=1800){
  if(!airportPlanningTurn(world(),flight))return false;
  const fresh=!Number.isFinite(flight.inboundAt)&&!Number.isFinite(flight.parkedAt);
  if(fresh){
   if(now()<Number(flight.arrivalBookingRetryAt||0))return false;
   if(arrivalDispatchAt!==now()){arrivalDispatchAt=now();arrivalDispatches.clear();}
   const airport=flight.airportId||'city',used=arrivalDispatches.get(airport)||0;
   // Planning a whole 38-plane football cohort against years of accepted tours
   // exceeded the free worker's CPU allowance in a single atomic social step.
   // Keep every guest/manifest, but assign a bounded number of new clearances
   // per airport and step during the event's multi-day arrival lead time.
   if(used>=2)return false;arrivalDispatches.set(airport,used+1);
  }
  const unavailable=()=>{if(fresh)flight.arrivalBookingRetryAt=now()+900;return false;};
  const urgent=Boolean(flight.arrivalHold),all=traffic(e,flight.airportId,flight),others=urgent?urgentArrivalFlights(all,now()):all;let terminalLock=flight.preparedTerminalId;
  for(let tries=0;tries<40;tries++){
   const reservation=visitorStandReservation(earliest,others,flight.airportId,stay,{...flight,preparedTerminalId:terminalLock,motionVersion:2});
   if(!reservation)return unavailable();
   const candidate={...flight,...(urgent?{landingPriorityAt:now()}:{}),arrivalPathVersion:flight.arrivalPathVersion??(fresh?2:1),departurePathVersion:flight.boardingStartedAt==null?2:flight.departurePathVersion,motionVersion:2,standId:reservation.stand.id,arrivalStand:reservation.stand,terminalId:flight.airportId==='city'?airportTerminalForStand(reservation.stand).id:undefined,runwayId:reservation.runwayId,
    inboundAt:reservation.at,parkedAt:reservation.at+reservation.duration};
   const prepared=flight.preboarding&&!urgent?visitorDepartureCompleteAt({...candidate,preboarding:false},flight.boardingGuestIds?.length||0,scale()):null;
   if(flight.preboarding&&flight.airportId==='city'){terminalLock||=candidate.terminalId;candidate.preparedTerminalId=terminalLock;}
   if(prepared!=null&&candidate.parkedAt<prepared-600){earliest=Math.max(earliest,prepared-600-reservation.duration);continue;}
   const ground=prepared!=null?Math.max(1200,prepared+600-candidate.parkedAt):candidate.kind==='positioning'&&!urgent?visitorDepartureCompleteAt({...candidate,boardingStartedAt:candidate.parkedAt},flight.guests?.length||10,scale())-candidate.parkedAt+780:Math.max(1200,visitorStairsClearAt(candidate,candidate.kind==='positioning'?0:flight.guests?.length||10,scale())-candidate.parkedAt+120);
   outbound(e,candidate,candidate.parkedAt+ground,others);
   const actualStay=candidate.standReleasedAt-candidate.parkedAt;
   if(actualStay>stay){stay=actualStay;continue;}
   Object.assign(flight,candidate);delete flight.arrivalHold;delete flight.arrivalBookingRetryAt;return true;
  }
  return unavailable();
 }
 function migrate(e){
  if(e.tenPassengerVersion){routeFutureVisitors(e);return;}
  e.tenPassengerVersion=1;
  const flights=[];
  for(const flight of e.charters||[]){
   if(flight.guests.length<=10||flight.landed||Number(flight.parkedAt)<=now()){
    if(!flight.arrivalStand)flight.arrivalStand=legacyVisitorStand(flight)||undefined;
    for(const guest of flight.guests)if(guest.phase!=='inbound')guest.legacyAirlineContract=true;
    flights.push(flight);continue;
   }
   for(let i=0;i<flight.guests.length;i+=10){
    const guests=flight.guests.slice(i,i+10),copy={...flight,id:flight.id+'-BATCH-'+(i/10+1),guests,arrivingGuests:guests.length,
     tenPassengerTour:true,earliestAt:Math.max(now()+60,Number(flight.inboundAt)||now()+60),inboundAt:null,parkedAt:null,outboundAt:null,exitAt:null,landed:false};
    for(const guest of guests){guest.money=Math.max(750,guest.money);guest.initialCash=guest.money;guest.leaveRaceAt??=e.endsAt;guest.touringUntil??=e.endsAt;guest.nights??=0;guest.visitorReservedBudget=330;}
    delete copy.arrivalStand;delete copy.expectedStandReleaseAt;flights.push(copy);
   }
  }
  e.charters=flights;
  routeFutureVisitors(e);
 }
 function routeFutureVisitors(e){
  if(e.airportItineraryVersion)return;
  for(const flight of e.charters||[]){
   if(flight.landed||flight.departed||Number.isFinite(flight.inboundAt)&&flight.inboundAt<=now()||flight.guests.some(f=>f.phase!=='inbound'||f.immigrationClearedAt!=null))continue;
   const airport=flight.guests.every(f=>!f.nights)?'north':'city';
   if(flight.airportId===airport)continue;
   Object.assign(flight,{airportId:airport,inboundAt:null,parkedAt:null,outboundAt:null,exitAt:null,earliestAt:Math.max(now()+60,Number(flight.earliestAt)||now()+60)});
   for(const key of ['standId','arrivalStand','runwayId','disembarkAt','standReleasedAt','expectedStandReleaseAt','tookOff','aircraftGone'])delete flight[key];
   for(const f of flight.guests)f.entryAirportId=airport;
  }
  e.airportItineraryVersion=1;
 }
 function make(e){
  if(e.charterPlanned){migrate(e);return;}
  e.charterPlanned=true;e.tenPassengerVersion=1;e.airportItineraryVersion=1;
  e.charterDemand=foreignDemand??400+Math.min(10,Math.floor(signature(e.id+'crowd')*11))*20;
  const count=Math.ceil((e.charterDemand+teamPlayers)/10),shortCount=foreignDemand===null?Math.max(1,Math.round(count*.25)):0;
  for(let i=0;i<count;i++){
   const short=i>=count-shortCount,airport=short?'north':'city',id=e.id+'-TOUR-'+(i+1);
   const day=Math.floor(e.startsAt/DAY)*DAY;
   // Long-stay guests arrive early enough for shared runway traffic,
   // immigration queues and an inter-terminal transfer before race day.
   const earliest=short?e.startsAt-(28+signature(id+'hour')*2)*HOUR:e.startsAt-(60+signature(id+'hour')*10)*HOUR;
   const flight={...carrier,id,airportId:airport,sector:sectors[Math.floor(signature(id)*3)],direction:signature(id+'wind')<.5?-1:1,
    earliestAt:Math.max(now()+60,earliest),inboundAt:null,parkedAt:null,arrivingGuests:10,kind:'passenger',guests:[],
    outboundAt:null,exitAt:null,landed:false};
   for(let n=0;n<10;n++){
    const uid=id+'-'+(n+1),temperament=signature(uid+'stay'),long=!short;
    const budget=long?1450+Math.round(signature(uid+'wallet')*550):750+Math.round(signature(uid+'wallet')*190);
    flight.guests.push({id:uid,name:(eventKey==='worldCup'?'World Cup guest ':'Grand Prix visitor ')+(i*10+n+1),kind:'visitor',eventRole:i*10+n>=e.charterDemand?'football-player':'spectator',alive:true,ageYears:i*10+n>=e.charterDemand?20+Math.floor(signature(uid+'age')*16):18+Math.floor(signature(uid+'age')*65),
     entryAirportId:airport,citizenshipCountryId:'outside',originCountryId:'outside',money:budget,savings:0,initialCash:budget,phase:'inbound',
     nights:long?2+Math.floor(temperament*2):0,visitorReservedBudget:330,attractionOffset:Math.floor(signature(uid+'interests')*spots.length),
     touringUntil:long?e.startsAt+HOUR*(32+Math.floor(temperament*10)):e.startsAt+16*HOUR,leaveRaceAt:long?e.endsAt:e.startsAt+16*HOUR});
   }
   e.charters.push(flight);
  }
  for(const flight of [...e.charters].sort((a,b)=>a.earliestAt-b.earliestAt))schedule(e,flight,flight.earliestAt);
 }
 function hospitalityStop(f){
  const hotel=world().cityVisitors?.hotels?.[f.hotelId];
  if(hotel?.rooms?.[f.id])hotel.rooms[f.id].checkedIn=true;
 }
 function atSite(f,id){return f.currentLocationId===id;}
 function visit(e,f,flight,index=0){
  if(f.taxiJobId||f.taxiPassenger||f.airportDepartureWalk||f.airportTaxiWait)return;
  if(f.airportTaxiFallback){
   const fallback=f.airportTaxiFallback;delete f.airportTaxiFallback;
   if(begin(e,f,fallback.destinationId,{x:f.x,y:f.y??1.1,z:f.z},{skipAirportTaxi:true}))return;
  }
  if(f.airportTaxiDropoff){
   const drop=f.airportTaxiDropoff;delete f.airportTaxiDropoff;f.leg=null;f.traveling=false;
   if(begin(e,f,drop.destinationId,{x:f.x,y:f.y??1.1,z:f.z},{walkOnly:true}))return;
  }
  if(advanceRoadsideRecovery(world(),f,headway))return;
  if(f.phase==='inbound'){
   if(!Number.isFinite(f.terminalAt)||now()<f.terminalAt)return;
   const port=airportById(flight.airportId);
   if(admit?.(f,{airportId:port.id,flightId:flight.id,toCountryId:port.countryId})?.allowed===false){f.phase='denied';return;}
   if(!f.legacyAirlineContract&&!chargeHansdrexFare(world(),f,'inbound',{reference:flight.id})){f.action='waiting for airline ticket payment';return;}
   const arrivalGate=port.id==='city'?airportTerminalById(visitorArrivalTerminalId(flight,index)).gate:port.gate;
   Object.assign(f,arrivalGate,{arrivalTerminalId:visitorArrivalTerminalId(flight,index),phase:'visiting',y:1.1,currentLocationId:port.locationId,traveling:false,motion:null,arrivedAt:now()});
   const totals=stats();
   totals.charterArrivals++;totals.externalInflow+=f.initialCash;
   f.immigrationClearedAt=now();f.visitorReservedBudget=Math.max(200,Number(f.visitorReservedBudget||0));
   if(f.nights>0){
    // A delayed flight does not consume a holiday while its passenger is still
    // abroad. Retain a valid later itinerary, but give newly admitted guests
    // their contracted nights starting from the actual immigration arrival.
    const planned=Number(f.touringUntil),contractedEnd=now()+Math.max(1,Math.floor(f.nights))*DAY;
    f.departAt=Math.max(Number.isFinite(planned)?planned+20*HOUR:0,contractedEnd);
    f.touringUntil=Math.max(Number.isFinite(planned)?planned:now(),f.departAt-20*HOUR);f.visitorReservedBudget=330;
    const reserved=bookHotel?.(f,f.nights);
    if(reserved===false||!f.hotelId){
     delete f.hotelId;delete f.eventHotelId;
     // A sold-out hotel must not send an event ticket holder home before
     // the race they flew here to see. Keep their real day-visitor itinerary.
     f.nights=0;f.arrivalDayVisitUntil=Math.max(now()+8*HOUR,e.endsAt);
     f.touringUntil=f.arrivalDayVisitUntil;f.departAt=Math.max(now()+12*HOUR,e.endsAt+4*HOUR);
    }else totals.hotelBookings=Number(totals.hotelBookings||0)+1;
   }
  }
  if(f.phase!=='visiting')return;
  if(f.hansTowerTrip||f.heliPassenger){visitAttraction?.(f,null,{hour:Math.floor(now()%DAY/HOUR)});return;}
  // An obsolete sightseeing route must not own the guest forever after their
  // booked stay ends. Replan from the actual position, retaining visa and fare.
  const exit=airportById(flight.airportId).locationId;
  if(f.leg&&f.leg.destination!==exit&&now()>=Number(f.departAt??f.touringUntil??e.endsAt)&&now()>=Number(f.returnRouteRetryAt||0)){
   f.returnRouteRetryAt=now()+600;
   begin(e,f,exit,{x:f.x,z:f.z,y:f.y??1.1});
  }
  if(f.leg&&!f.rentalCar&&!f.watched&&f.leg.destination!==spectator.id&&!(f.hotelId&&!f.checkedIn&&f.leg.destination===f.hotelId)&&now()>=Number(f.retryAt||0)&&now()>=e.startsAt-36*HOUR&&now()<Math.min(e.endsAt,f.leaveRaceAt)&&e.status!=='cancelled')
   begin(e,f,spectator.id,{x:f.x,z:f.z,y:f.y??1.1});
  if(f.leg?.blocked&&f.rentalCar){
   f.leg.blockedSince??=now();
   if(now()-f.leg.blockedSince>=2*HOUR&&Number(f.money||0)>=235){
    // A paid rental recovery ends a genuine long road deadlock. The guest
    // walks from the actual roadside position; no jump to the destination.
    const destination=f.leg.destination;f.rentalCar=false;
    const key=makeRoute(e,f,destination,{x:f.x,z:f.z,y:f.y??1.1});
    if(key){charge(f,35,account('vehicle-showroom'));f.leg={key,destination,index:0,at:now(),parkingVersion:1};f.parkedCar=null;f.destinationParking=null;f.rentalRecoveredAt=now();stats().rentalRecoveries=Number(stats().rentalRecoveries||0)+1;}
    else f.rentalCar=true;
   }
  }else if(f.leg)delete f.leg.blockedSince;
  if(f.leg){move(e,f);if(f.leg)return;}
  if(now()<Number(f.retryAt||0))return;
  const endPort=airportById(flight.airportId).locationId;
  if(atSite(f,f.hotelId))hospitalityStop(f);
  if(atSite(f,spectator.id)){
   if(!f.watched&&now()>=e.startsAt-5*HOUR&&now()<Math.min(e.endsAt,f.leaveRaceAt)&&e.status!=='cancelled'){
    f.watched=attend(f,e)||f.lastNorthF1Ticket===e.id;
   }
   if(now()<Math.min(e.endsAt,f.leaveRaceAt)&&e.status!=='cancelled')return;
  }
  const raceTripAt=f.nights||f.arrivalDayVisitUntil?e.startsAt-36*HOUR:f.terminalAt;
  if(!f.watched&&e.status!=='cancelled'&&now()>=raceTripAt&&now()<Math.min(e.endsAt,f.leaveRaceAt)){
   if(!atSite(f,spectator.id))begin(e,f,spectator.id);return;
  }
  if((f.nights||f.arrivalDayVisitUntil)&&now()<f.touringUntil){
   if(!f.checkedIn&&f.hotelId){
    if(!atSite(f,f.hotelId)){begin(e,f,f.hotelId);return;}
    f.checkedIn=true;f.nextSightAt=now()+HOUR;
   }
   if(now()<Number(f.nextSightAt||0))return;
   const count=Number(f.sights||0),site=spots[(f.attractionOffset+count)%spots.length];
   if(atSite(f,site)){
    const paid=visitAttraction?.(f,site,{hour:Math.floor(now()%DAY/HOUR)});
    if(paid&&(f.hansTowerTrip||f.heliPassenger))return;
    f.sights=count+1;f.nextSightAt=now()+2*HOUR;
    if(!paid)charge(f,12,account('city-tourism'));
    stats().hansdrexSightVisits=Number(stats().hansdrexSightVisits||0)+1;
   }else if(byLocation(site))begin(e,f,site);
   else {f.sights=count+1;f.nextSightAt=now()+600;}
   return;
  }
  if(!atSite(f,endPort)){begin(e,f,endPort);return;}
  f.rentalCar=false;f.parkedCar=null;f.destinationParking=null;
  f.phase='airport-ready';f.action='waiting for the Hansdrex Airline return flight';releaseHotel?.(f);
 }
 function outbound(e,plane,earliest,available=null){
  if(!airportPlanningTurn(world(),plane)){holdAirportDeparture(plane,now(),'dispatch');return false;}
  const stairs=visitorStairsClearAt(plane,plane.kind==='positioning'?0:plane.guests?.length||plane.arrivingGuests||0,scale())+120;
  earliest=Math.max(now()+120,stairs,Math.min(earliest,emptyAircraftDeadline(plane)));
  const at=visitorRunwaySlot(earliest,visitorFlightDuration(plane,true),available||traffic(e,plane.airportId,plane),plane.airportId,plane.runwayId,plane.motionVersion>=1?visitorRunwayTiming(plane,true):null);
  plane.outboundAt=at;plane.exitAt=at+visitorFlightDuration(plane,true);
  plane.expectedStandReleaseAt=plane.standReleasedAt=at+visitorStandReleaseSeconds(plane);
 }
 function stepPlane(e,plane){
  if(plane.aircraftGone||!Number.isFinite(plane.parkedAt))return;
  const previous=Number(plane.lastAirfieldAt??Math.min(now(),plane.inboundAt));plane.lastAirfieldAt=now();
  if(arrivalNeedsReclearance(plane,now()))holdAirportArrival(plane,now(),visitorAircraftPose(now(),plane));
  if(plane.arrivalHold){
   holdAirportArrival(plane,now());
   if(!weatherClosed())schedule(e,plane,now()+900,plane.kind==='positioning'?8*HOUR:1800);
   return;
  }
  if(!plane.landed&&!Number.isFinite(plane.touchdownAt)&&now()>=plane.inboundAt&&previous<plane.inboundAt+visitorTouchdownSeconds(plane)){
   const pose=visitorAircraftPose(Math.max(plane.inboundAt,previous),plane);
   if(weatherClosed()){
    holdAirportArrival(plane,now(),pose,'weather');return;
   }
   if(priorityArrivalConflict(plane,traffic(e,plane.airportId,plane),now())){
    holdAirportArrival(plane,now(),pose);schedule(e,plane,now()+900,plane.kind==='positioning'?8*HOUR:1800);return;
   }
  }
  if(!plane.landed&&now()>=plane.inboundAt+visitorTouchdownSeconds(plane))plane.touchdownAt??=plane.inboundAt+visitorTouchdownSeconds(plane);
  const wasTaxiHeld=Boolean(plane.taxiHold),previousStand=plane.arrivalStand;
  if(resolveVisitorTaxiStand(plane,traffic(e,plane.airportId,plane),now())&&plane.outboundAt!=null){
   const cohort=(e.charters||[]).find(f=>f.returnLeg===plane);
   if(cohort)rerouteAirportBoarding(world(),plane,previousStand,cohort.guests);
   // A taxiway hold invalidated the old takeoff slot. Once a real bay opens,
   // rotate from its actual parking time rather than retaining days of mutually
   // postponed phantom reservations. A committed boarding path still wins.
   if(plane.taxiHold)holdAirportDeparture(plane,now(),'taxi-stand');
   else{
    const boarding=plane.boardingStartedAt!=null?visitorDepartureCompleteAt(plane,plane.boardingGuestIds?.length||plane.passengerIds?.length||0,scale())+600:0;
    const earliest=(plane.airportId||'city')==='city'&&wasTaxiHeld?Math.max(plane.parkedAt+1200,boarding):Math.max(plane.outboundAt,plane.parkedAt+1200);
    outbound(e,plane,earliest);
   }
  }
  if(!plane.landed&&!plane.taxiHold&&now()>=plane.parkedAt)plane.landed=true;
  if(plane.departureHold&&plane.landed&&!plane.taxiHold&&!weatherClosed()){
   const count=plane.boardingGuestIds?.length||plane.passengerIds?.length||0;
   const ready=plane.boardingStartedAt!=null?visitorDepartureCompleteAt(plane,count,scale())+600:visitorStairsClearAt(plane,plane.guests?.length||plane.arrivingGuests||0,scale())+120;
   resumeAirportDeparture(world(),plane,traffic(e,plane.airportId,plane),Math.min(ready,emptyAircraftDeadline(plane)));
  }
  if(plane.landed&&!plane.departureHold&&!weatherClosed()){
   const count=plane.boardingGuestIds?.length||plane.passengerIds?.length||0;
   const planned=plane.boardingStartedAt!=null?visitorDepartureCompleteAt(plane,count,scale())+600:plane.kind==='positioning'?Infinity:visitorStairsClearAt(plane,plane.guests?.length||plane.arrivingGuests||0,scale())+120;
   const stairs=visitorStairsClearAt(plane,plane.kind==='positioning'?0:plane.guests?.length||plane.arrivingGuests||0,scale())+120;
   const ready=Math.min(planned,Math.max(emptyAircraftDeadline(plane),stairs));
   prioritizeGroundDeparture(world(),plane,traffic(e,plane.airportId,plane),ready);
  }
  if(plane.outboundAt!=null&&now()>=plane.outboundAt&&!plane.tookOff){
   if(weatherClosed())holdAirportDeparture(plane,now());else plane.tookOff=true;
  }
  if(plane.tookOff&&now()>=plane.exitAt)plane.aircraftGone=true;
 }
 function boardingPose(plane,index){return visitorBoardingPose(now(),plane,index,scale());}
 let returnDispatchAt=-Infinity;const returnDispatches=new Map();
 function reserveReturn(e,flight,plane){
  if(now()<Number(flight.returnBookingRetryAt||0))return false;
  if(returnDispatchAt!==now()){returnDispatchAt=now();returnDispatches.clear();}
  const airport=plane.airportId||'city',used=returnDispatches.get(airport)||0;
  if(used>=2)return false;
  returnDispatches.set(airport,used+1);
  plane.preboarding=true;plane.departurePathVersion=2;plane.boardingStartedAt=now();plane.passengerIds=[];
  plane.boardingGuestIds=flight.guests.filter(f=>f.phase==='airport-ready').map(f=>f.id);
  plane.departureEntrances={};for(const [index,id] of plane.boardingGuestIds.entries()){const guest=flight.guests.find(f=>f.id===id),entry=airportDepartureEntranceFor(guest);if(entry)plane.departureEntrances[index]=entry;else{const terminal=airportGroundDepartureTerminalFor(guest);if(terminal)(plane.departureGroundTerminals||={})[index]=terminal;}}
  const accepted=schedule(e,plane,plane.earliestAt,8*HOUR);
  if(accepted)for(const id of plane.boardingGuestIds){const guest=flight.guests.find(f=>f.id===id);if(guest)delete guest.airportDepartureEntrance;}
  if(!accepted)flight.returnBookingRetryAt=now()+HOUR;else delete flight.returnBookingRetryAt;
  return accepted;
 }

 function tick(e){
  migrate(e);
  headway=createVehicleIndex(trafficActors(world()),onVehicleCollision);
  // Keep the original earliest-arrival planning order while draining the
  // bounded queue; array/team order must not push the overseas squads behind
  // later-booked spectators and make them miss their fixed kickoff.
  for(const flight of e.charters.filter(f=>(e.format===2||f.tenPassengerTour)&&!f.departed&&!Number.isFinite(f.parkedAt)).sort((a,b)=>(a.earliestAt||0)-(b.earliestAt||0))){
   schedule(e,flight,Math.max(now()+60,flight.earliestAt||now()+60));
  }
  for(const flight of e.charters){
   if(e.format!==2&&!flight.tenPassengerTour)continue;
   if(flight.departed)continue;
   if(!Number.isFinite(flight.parkedAt))continue;
   stepPlane(e,flight);
   if(flight.guests.some(f=>f.phase==='inbound'))upgradeAirportArrivalExits(flight,now(),flight.guests.length,scale());
   for(const [index,f] of flight.guests.entries()){
    if(recoverAirportPassenger(world(),f,flight))continue;
    if(f.phase==='inbound'){
     if(!flight.landed&&now()>=flight.parkedAt)continue;
     const pose=visitorArrivalPose(now(),flight,index,scale());
     if(!pose)continue;
     Object.assign(f,{x:pose.x,y:pose.y,z:pose.z,onPlane:pose.onPlane,indoors:pose.indoors,
      action:pose.phase==='inbound'?'flying to the Grand Prix':pose.phase==='disembarking'?'walking down the aircraft stairs':pose.phase==='immigration'?'clearing airport immigration':'walking across the airport apron'});
     const arrivalPath=visitorArrivalPath(flight,index,scale());
     f.terminalAt=arrivalPath.at(-1).at;
     f.motion=visitorArrivalMotion(now(),flight,index,scale());
     if(pose.phase!=='complete')continue;
    }
    visit(e,f,flight,index);
   }
   // Empty arriving equipment leaves promptly; its passengers keep their own
   // durable ground itineraries instead of reserving the stand for their holiday.
   if(flight.landed&&!flight.departureHold&&flight.outboundAt==null){
    const stairsClear=visitorStairsClearAt(flight,flight.guests.length,scale())||flight.parkedAt+900;
    outbound(e,flight,Math.max(flight.parkedAt+1200,stairsClear+120));
   }
   const waiting=flight.guests.filter(f=>f.phase==='airport-ready');
   if(waiting.length)flight.returnReadyAt??=now();else delete flight.returnReadyAt;
   const ready=flight.guests.every(f=>['airport-ready','denied','departed','cancelled'].includes(f.phase));
   // A stranded or late holidaymaker cannot hold every other passenger forever.
   // Depart after a bounded boarding wait; missing people retain their own trip.
   if(waiting.length&&!flight.returnLeg&&(ready||now()-flight.returnReadyAt>=HOUR)){
    const returnNumber=Number(flight.completedReturnFlights||0)+1;
    const plane={...carrier,id:flight.id+'-RETURN'+(returnNumber>1?'-'+returnNumber:''),airportId:flight.airportId,kind:'positioning',arrivingGuests:0,sector:flight.sector,
     direction:flight.direction,earliestAt:now()+120,inboundAt:null,parkedAt:null,outboundAt:null,exitAt:null,
     preboarding:true,departurePathVersion:2,boardingStartedAt:now(),boardingGuestIds:waiting.map(f=>f.id),passengerIds:[],departureEntrances:{}};
    for(const [index,person]of waiting.entries()){const entry=airportDepartureEntranceFor(person);if(entry)plane.departureEntrances[index]=entry;else{const terminal=airportGroundDepartureTerminalFor(person);if(terminal)(plane.departureGroundTerminals||={})[index]=terminal;}}
    if(reserveReturn(e,flight,plane)){flight.returnLeg=plane;for(const person of waiting)delete person.airportDepartureEntrance;}
   }
   const plane=flight.returnLeg;if(!plane)continue;
   if(!Number.isFinite(plane.parkedAt))schedule(e,plane,Math.max(now()+60,plane.earliestAt||now()+60),8*HOUR);
   stepPlane(e,plane);
   if(plane.landed&&plane.boardingStartedAt==null){
    plane.boardingStartedAt=now();plane.departurePathVersion=2;
    plane.boardingGuestIds=flight.guests.filter(f=>f.phase==='airport-ready').map(f=>f.id);
    for(const [index,id] of plane.boardingGuestIds.entries()){const person=flight.guests.find(f=>f.id===id);if(person)captureAirportDepartureEntrance(plane,person,index);}
    const duration=visitorDepartureCompleteAt(plane,plane.boardingGuestIds.length,scale())-now();
    if(plane.outboundAt==null||plane.outboundAt<now()+duration+600)outbound(e,plane,now()+duration+600);
    plane.boardAt=now()+duration;plane.passengerIds=[];
   }
   if(plane.boardingStartedAt!=null&&!plane.boardingGuestIds)plane.boardingGuestIds=flight.guests.filter(f=>['airport-ready','boarding','return-flight'].includes(f.phase)).map(f=>f.id);
   if(!plane.aircraftGone&&plane.boardingStartedAt!=null)for(const [index,id] of plane.boardingGuestIds.entries()){
    const f=flight.guests.find(f=>f.id===id);if(!f)continue;
    if(f.missedReturnFlightId===plane.id||!['airport-ready','boarding','return-flight'].includes(f.phase))continue;
    if(plane.tookOff&&!plane.passengerIds?.includes(f.id)){f.phase='stranded';f.missedReturnFlightId=plane.id;f.onPlane=false;f.motion=null;f.action='returning to the terminal after the one-hour aircraft turnaround';continue;}
    const pose=boardingPose(plane,index);if(!pose)continue;
    if(pose.onPlane&&!f.legacyAirlineContract&&!chargeHansdrexFare(world(),f,'outbound',{reference:plane.id})){
     f.phase='stranded';f.missedReturnFlightId=plane.id;f.onPlane=false;f.motion=null;f.action='waiting at the terminal: return ticket funds unavailable';continue;
    }
    Object.assign(f,pose,{indoors:pose.onPlane,traveling:false,motion:pose.onPlane?null:visitorBoardingMotion(now(),plane,index,scale()),action:pose.onPlane?'flying home with Hansdrex Airline':'walking through the terminal to board Hansdrex Airline'});
    f.phase=pose.onPlane?'return-flight':'boarding';
    if(pose.onPlane&&!plane.passengerIds.includes(f.id)){
     plane.passengerIds.push(f.id);
    }
   }
   if(plane.aircraftGone){
    const totals=stats();
    for(const f of flight.guests){
     if(!plane.passengerIds?.includes(f.id)||f.phase!=='return-flight')continue;
     totals.charterDepartures++;totals.externalOutflow+=f.money+f.savings;
     f.phase='departed';f.departedAt=now();f.money=f.savings=0;f.onPlane=false;
    }
    flight.departed=flight.guests.every(f=>['departed','denied','cancelled'].includes(f.phase));
    if(!flight.departed){flight.completedReturnFlights=Number(flight.completedReturnFlights||0)+1;flight.returnLeg=null;delete flight.returnReadyAt;}
   }
  }
 }
 return {make,tick,migrate};
}
