import {recoverAirportPassenger,rerouteAirportBoarding} from './airport-passenger-recovery.mjs';
import {provisionDutyMeal} from './duty-meals.mjs';
import {reserveRoadParking} from './vehicle-parking.mjs';
import {GATE_TURNAROUND_VERSION,planGateDeparture,prioritizeGroundDeparture,priorityArrivalConflict,emptyAircraftDeadline,airportPlanningTurn,holdAirportDeparture,resumeAirportDeparture,holdAirportArrival,urgentArrivalFlights,arrivalNeedsReclearance} from './airport-ground-dispatch.mjs';
import {airportTerminalForStand,airportTerminalById,AIRPORT_TAXI_BAYS} from './airport-campus.mjs';
import {AIRPORT_DEPARTURE_ROAD,AIRPORT_DEPARTURE_DROPOFFS,airportDepartureDropoff,airportDepartureDrive} from './airport-departure-roads.mjs';
import {upgradeAirportArrivalExits,visitorArrivalTerminalId,airportDepartureEntranceFor,airportGroundDepartureTerminalFor,captureAirportDepartureEntrance,visitorDepartureCompleteAt,visitorBoardingPose,visitorBoardingMotion,visitorFlightDuration,visitorRunwayTiming,visitorTouchdownSeconds,visitorStandReleaseSeconds} from './visitor-aviation.mjs';
import {createHansdrexTourism} from './hansdrex-tourism.mjs';
import {isNorthF1TrackClosed,northF1MovementBlocked} from './north-f1-closure.mjs';
import {AIRPORT,LOCATIONS,BUILDINGS,entrance,pedestrianRoute,parkingPoint,clearSegment,onIsland} from './city-map.mjs';
import {motorwaySpeedMultiplier} from './motorway.mjs';
import {COMBINED_CAP} from './population-limits.mjs';
import {signalBarrier,createVehicleIndex} from './traffic.mjs';
import {countryAt,COUNTRY_IDS,COUNTRY_AIRPORTS} from './country-map.mjs';
import {airportById} from './aviation.mjs';
import {HANSDREX_AIRLINE,hansdrexAirlineAccount,hansdrexAirlineSummary,chargeHansdrexFare,hansdrexReturnFare} from './hansdrex-airline.mjs';
import {syncHospitalityHotels,hospitalityAccount,recordHospitalitySale,diningVenues,purchaseHospitalityMeal} from './hospitality-enterprises.mjs';
import {AIRPORT_SECTORS, INBOUND_SECONDS, OUTBOUND_SECONDS, VISITOR_TOUCHDOWN_SECONDS,resolveVisitorTaxiStand, MIN_VISITOR_PASSENGERS, visitorAircraftPose, visitorArrivalPath,visitorArrivalCompleteAt,visitorStairsClearAt, visitorArrivalPose, visitorArrivalMotion, visitorRunwayReservation,visitorRunwaySlot,visitorStandReservation,legacyVisitorStand} from './visitor-aviation.mjs';
import{libertyHandoverHolding,libertyVisitorHandoverHolding,libertyVisitorHandoverRequested}from'./liberty-resident-handover.mjs';

const MAX_VISITORS=80,MAX_TAXIS=24,HOUR=3600,DAY=86400;
const TAXI_SHIFT='AIRPORT-TAXI-SHIFT';
const cap=(v,a=0,b=100)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
const money=f=>Math.max(0,Number(f.money||0))+Math.max(0,Number(f.savings||0));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const location=id=>LOCATIONS.find(l=>l.id===id);
const departurePort=v=>airportById(v.departureAirportId||v.entryAirportId||'city');
const atAirport=v=>v.currentLocationId===departurePort(v).locationId&&(dist(v,departurePort(v).terminal)<45||departurePort(v).id==='city'&&AIRPORT.terminals.some(t=>dist(v,t.gate)<15)||departurePort(v).id==='city'&&v.airportDepartureEntrance&&v.y>4&&dist(v,v.airportDepartureEntrance)<15);
const scenery=['bridge-view','park','ferris-wheel','stadium','riverside-park','rooftop'];
const hansHotels={'hotel':56,'riverside-hotel':42,'marina-bay':128};
function busy(f,now=0){return f.countryAirTrip||f.countryFlightPlan||f.industrialFreightDuty||f.publicServiceDuty||f.socialTask||f.fireEngineDuty||f.ambulanceDuty||f.onFireEngine||f.onAmbulance||!f.alive||f.sleeping||f.arrested||f.arrestedUntil>now||f.onPlane||f.onTrain||f.heliPassenger||f.airTrip||f.privateFlight||f.onPrivateHelicopter||f.privateHelicopterTrip||f.luxuryTrip||f.civicDuty||f.urbanTask||f.urbanFloodEscape||f.urbanJob||f.emergencyTask||f.sportsSession||f.cityService||f.taxiJobId||f.taxiPassenger||onIsland(f);}

/** Persisted finite visitors, physical taxi trips and compact scene records. No pixel rendering on server. */
export function createCityVisitors({world,random=()=>.5,brainRandom,emit=()=>{},remember=()=>{},startJourney,moveFly,createVisitor,needsAndActivities,payAndFinance,isUnavailable=()=>false,isWorkCommitted=()=>false,aviationAdmission,interceptMovement,requestRegionalTrip,raceFlights=()=>[],requestRaceOffer=()=>null,attendRace=()=>false,advanceHeliTour}){
 const international=Boolean(aviationAdmission||interceptMovement);
 const raw=()=>world();
 const now=()=>Number(raw().simulationAgeSeconds||0);
 const level=()=>cap(Number(raw().centralBank?.priceLevel||1),.6,8);
 const rng=()=>{
  const s=data();s.rngState=(Math.imul(s.rngState>>>0,1664525)+1013904223)>>>0;return s.rngState/4294967296;
 };
 function data(){
  const w=raw();return w.cityVisitors||=( {version:1,rngState:487329,visitors:[],departures:[],nextVisitorId:1,nextArrivalAt:now()+1800,
   hotels:{hotel:{id:'hotel',capacity:8,rooms:{}},'riverside-hotel':{id:'riverside-hotel',capacity:8,rooms:{}}},
   taxiJobs:[],nextTaxiId:1,taxiCompleted:0,taxiCancelled:0,taxiRevenue:0,totalArrivals:0,totalDepartures:0,externalInflow:0,externalOutflow:0,
   reputation:55,photos:[],nextPhotoId:1,photoCount:0,club:{nextAt:now()+7200,event:null,completed:0},lastTickAt:now()});
 }
 const residents=()=>raw().flies.filter(f=>f.alive);
 const actors=()=>[...residents(),...data().visitors.filter(v=>v.alive&&!v.departed)];
 let actorCache=null;
 const actor=id=>{
  const w=raw(),s=data();
  if(!actorCache||actorCache.world!==w||actorCache.at!==now()||actorCache.residents!==w.flies.length||actorCache.visitors!==s.visitors.length){
   actorCache={world:w,at:now(),residents:w.flies.length,visitors:s.visitors.length,known:new Map([...w.flies,...s.visitors].map(f=>[f.id,f])),external:null};
  }
  if(actorCache.known.has(id))return actorCache.known.get(id);
  if(!actorCache.external){
   const wanted=new Set([...s.taxiJobs.map(j=>j.passengerId),...(s.airportTaxiWalkers||[]),...(s.airportTaxiWaiters||[])]);
   actorCache.external=new Map();
   // Aviation display records deliberately omit guests. Resolve only actual
   // active taxi passengers from the canonical event records, once per step.
   for(const service of [w.northF1,w.worldCup])for(const event of [service?.event,...(service?.previousTours||[])])for(const flight of event?.charters||[])for(const guest of flight.guests||[])if(wanted.has(guest.id))actorCache.external.set(guest.id,guest);
  }
  return actorCache.external.get(id);
 };
 function business(id){raw().businesses||={};return raw().businesses[id]||=( {cash:0,inventory:999,price:0,sector:'city-services'});}
 function transfer(f,cost,to){
  cost=Math.max(0,Number(cost||0));if(!Number.isFinite(cost)||money(f)+1e-7<cost)return false;
  const cash=Math.min(Math.max(0,Number(f.money||0)),cost);f.money-=cash;f.savings=Math.max(0,Number(f.savings||0))-(cost-cash);to.cash=Number(to.cash||0)+cost;
  f.expensesLifetime=Number(f.expensesLifetime||0)+cost;if(cost)raw().totalTransactions=Number(raw().totalTransactions||0)+1;return true;
 }
 const tourism=createHansdrexTourism({world,isUnavailable,transfer,emit,remember,advanceHeliTour});
 function visitEventAttraction(v,id,clock){return tourism.tryVisit(v,id,clock);}
 function init(){
  const demand=data();if(!demand.arrivalDemandVersion){if(Number.isFinite(demand.nextArrivalAt))demand.nextArrivalAt=now()+Math.max(0,demand.nextArrivalAt-now())/2;demand.arrivalDemandVersion=1;}
  const s=data();business('city-taxi-escrow');business('city-tourism');business('city-media');hansdrexAirlineAccount(raw());
  s.hotels||={};
  for(const [id,capacity] of Object.entries(hansHotels)){
   const hotel=s.hotels[id]||={id,capacity,pricePerNight:id==='marina-bay'?28:18,rooms:{}};
   if(!hotel.enterpriseId)hotel.capacity=Math.max(hotel.capacity,capacity);
  }
  if(location('north-hotel'))s.hotels['north-hotel']||={id:'north-hotel',capacity:16,pricePerNight:16,rooms:{}};
  syncHospitalityHotels(raw(),{isUnavailable});
  for(const id of Object.keys(s.hotels)){business(id);s.hotels[id].rooms||={};}
  s.visitors||=[];s.departures||=[];s.taxiJobs||=[];s.photos||=[];
  s.airportTraffic||={nextFlightId:1,flights:[],landed:0,departed:0};
  for(const flight of s.airportTraffic.flights){
   flight.airportId||='city';
   flight.arrivalStand||=legacyVisitorStand(flight);
   flight.carrierId||=HANSDREX_AIRLINE.id;flight.carrierName||=HANSDREX_AIRLINE.name;
   if(flight.unloaded&&flight.landedAt==null)flight.landedAt=flight.parkedAt;
   flight.kind||=flight.arrivingGuests>0?'passenger':'ferry';
  }
  for(const v of s.visitors){v.kind='visitor';v.taxiPassenger=Boolean(v.taxiPassenger);v.entryAirportId||='city';v.departureAirportId||=v.entryAirportId;v.originCountryId||='outside';v.citizenshipCountryId||='outside';v.travelGoals||=['hansdrex','north-city'];v.travelGoalsCompleted||=[];v.siteCountryVisits||={};if(international&&!v.returnFarePaid){v.returnFareReserve=hansdrexReturnFare(v);v.visitorReservedBudget=Math.max(Number(v.visitorReservedBudget||0),v.returnFareReserve+100);}}
  if(international&&!s.internationalTourVersion){for(const v of s.visitors)if(v.airportFlightId)v.visitorMedicalException='grandfathered booked departure';s.internationalTourVersion=1;}
  for(const visitor of s.visitors){
   if(!visitor.alive||visitor.departed||visitor.onPlane)continue;
   const missingFlight=visitor.airportFlightId&&!s.airportTraffic.flights.some(f=>f.id===visitor.airportFlightId&&!f.aircraftGone);
   if(missingFlight||visitor.visitorPhase==='airport-wait'&&!atAirport(visitor)&&/return ticket|return fare/i.test(visitor.action||'')){
    Object.assign(visitor,{airportFlightId:null,visitorPhase:'airport-recovery',phase:'stranded',airportRecovery:true,traveling:false,airportMotion:null});
   }
  }
  ignoreOrphanedArrivalSlots(s);
  // Reservations and committed trips resume from stored phases; never recharge in init.
  return s;
 }
 function ignoreOrphanedArrivalSlots(s){
  const known=new Set(s.airportTraffic.flights.map(f=>f.id));let released=0;
  for(const v of s.visitors){
   if(!v.alive||v.departed||v.immigrationClearedAt!=null||!['inbound-flight','airport-arrival'].includes(v.visitorPhase)||!v.arrivalFlightId||known.has(v.arrivalFlightId))continue;
   const booked=s.hotels[v.hotelId]?.rooms?.[v.id]?.bookedAt??v.visitorArrivedAt??0;
   // Keep the old person and their money intact. A missing legacy flight must
   // not consume the admission slots intended for new ten-person manifests.
   if(now()-booked>HOUR&&v.admissionSlotExemptAt==null){v.admissionSlotExemptAt=now();released++;}
  }
  if(released){s.pendingArrivalDemand=Math.max(MIN_VISITOR_PASSENGERS,Number(s.pendingArrivalDemand||0));s.nextArrivalAt=Math.min(Number(s.nextArrivalAt??Infinity),now()+60);}
 }
 const occupiesVisitorSlot=v=>v.alive&&!v.departed&&v.admissionSlotExemptAt==null;
 function reserveRoom(v,hotelId,nights){
  const h=data().hotels[hotelId];if(!h||h.closed||!location(hotelId)||isUnavailable(hotelId,v))return false;
  if(h.rooms[v.id])return true;
  if(Object.keys(h.rooms).length>=h.capacity)return false;
  const cost=Math.round(Number(h.pricePerNight||18)*level()*nights*100)/100;
  const enterprise=hospitalityAccount(raw(),hotelId);
  if(!transfer(v,cost,enterprise||business(hotelId)))return false;
  if(enterprise)recordHospitalitySale(raw(),hotelId,cost);
  h.rooms[v.id]={visitorId:v.id,bookedAt:now(),checkoutAt:v.departAt,nights,paid:cost,checkedIn:false};
  v.hotelId=hotelId;v.hotelPaid=cost;v.hotelReserved=true;
  return true;
 }
 function roomHotels(countryId){
  return Object.values(data().hotels).filter(h=>!h.closed&&location(h.id)&&countryAt(location(h.id))===countryId&&!isUnavailable(h.id)&&Object.keys(h.rooms).length<h.capacity);
 }
 function reserveEventRoom(v,nights){
  if(v.eventHotelId&&data().hotels[v.eventHotelId]?.rooms?.[v.id])return true;
  const from=Number.isFinite(v.x)&&Number.isFinite(v.z)?v:AIRPORT.gate;
  const choices=roomHotels(COUNTRY_IDS.hansdrex).sort((a,b)=>dist(from,location(a.id))-dist(from,location(b.id)));
  for(const hotel of choices){
   const cost=Math.round(Number(hotel.pricePerNight||18)*level()*nights*100)/100;
   if(money(v)<cost+Math.max(0,Number(v.visitorReservedBudget??110))||!reserveRoom(v,hotel.id,nights))continue;
   v.eventHotelId=hotel.id;
   hotel.rooms[v.id].kind='grand-prix';
   return true;
  }
  return false;
 }
 function releaseEventRoom(v){
  const hotel=data().hotels[v.eventHotelId];
  if(hotel?.rooms?.[v.id]?.kind==='grand-prix')delete hotel.rooms[v.id];
  v.eventHotelId=null;
 }
 function spawnVisitor(options={}){
  if(libertyVisitorHandoverRequested(raw()))return null;
  const s=data();if(!createVisitor||residents().length+s.visitors.filter(v=>v.alive&&!v.departed).length>=COMBINED_CAP||s.visitors.filter(occupiesVisitorSlot).length>=MAX_VISITORS)return null;
  const entry=airportById(options.airportId||'city');if(!entry)return null;
  // The ordinary holiday package stays in Hansdrex regardless of entry airport.
  const available=roomHotels(COUNTRY_IDS.hansdrex);
  if(!available.length)return null;
  const index=s.nextVisitorId++,id=`VIS-${String(index).padStart(6,'0')}`,name=`Visitor ${index}`;
  const v=options.preparedVisitor||createVisitor(name,index);if(!v?.brain?.id)return null;
  const duration=Number(options.staySeconds||DAY*(3+Math.floor(rng()*3))),budget=Number(options.budget||Math.round((1100+rng()*700)*level()));
  Object.assign(v,{id,name,kind:'visitor',alive:true,departed:false,causeOfDeath:null,visitorArrivedAt:now(),departAt:now()+duration,
   money:budget,savings:0,debt:0,jobId:null,jobTitle:'visiting Hansdrex',wage:0,vehicle:null,vehicleLoan:null,ownsHome:false,homeId:'hotel',
   householdId:null,housingUnitId:null,businessId:null,businessEmployeeOf:null,partnerId:null,pregnancyDueAt:null,children:[],parents:[],
   x:entry.gate.x,y:1.1,z:entry.gate.z,targetX:entry.gate.x,targetZ:entry.gate.z,vx:0,vz:0,
   currentLocationId:entry.locationId,targetLocationId:entry.locationId,traveling:false,indoors:false,onTrain:false,onPlane:false,heliPassenger:false,
   citizenshipCountryId:'outside',originCountryId:'outside',entryAirportId:entry.id,departureAirportId:'city',travelGoals:entry.id==='north'?['hansdrex','north-city']:['hansdrex'],hansHoliday:true,travelGoalsCompleted:[],siteCountryVisits:{},visitorReservedBudget:international?350:190,returnFareReserve:international?200:0,
   hunger:20,thirst:15,energy:90,health:95,happiness:70,stress:10,loneliness:15,transitMode:'walk',transitStage:null,
   routeWaypoints:[],routeIndex:0,action:'arrived at the city airport',visitorPhase:'arrival',expensesLifetime:0,nextVisitAt:now(),placesVisited:[],photoInterest:rng()>.3});
  const h=available[Math.floor(rng()*available.length)];
  // This cash enters from outside Hansdrex and is accounted as an external inflow.
  if(!reserveRoom(v,h.id,Math.max(1,Math.ceil(duration/DAY))))return null;
  v.homeId=h.id;v.homeX=location(h.id).x;v.homeZ=location(h.id).z;
  s.visitors.push(v);s.externalInflow+=budget;
  v.arrivalFlightId=options.flightId||null;
  if(options.inboundFlight){
   v.visitorPhase='inbound-flight';v.onPlane=true;v.indoors=true;v.currentLocationId=null;v.targetLocationId=entry.locationId;
   v.action='flying to Hansdrex on a booked visitor flight';v.airportArrivalIndex=Number(options.arrivalIndex||0);
   v.visitorArrivedAt=null;v.staySeconds=duration;v.departAt=1e15;
   return v;
  }
  completeAirportArrival(v);
  return v;
 }
 function completeAirportArrival(v,terminalId=null){
  if(v.immigrationClearedAt!=null)return;
  const port=airportById(v.entryAirportId||'city');
  if(international){
   if(!v.arrivalFarePaid&&!chargeHansdrexFare(raw(),v,'inbound',{reference:v.arrivalFlightId||`external-${v.id}`}))return false;
   const admission=aviationAdmission?.(v,{airportId:port.id,flightId:v.arrivalFlightId||`external-${v.id}`,toCountryId:port.countryId});
   if(admission&&!admission.allowed){Object.assign(v,{x:port.terminal.x,z:port.terminal.z,y:1.1,onPlane:false,indoors:true,traveling:false,visitorPhase:'airport-arrival',action:'waiting for airport immigration clearance'});return false;}
  }
  const s=data();s.totalArrivals++;v.visitorArrivedAt=now();v.immigrationClearedAt=now();
  if(v.staySeconds){v.departAt=now()+v.staySeconds;const room=s.hotels[v.hotelId]?.rooms[v.id];if(room)room.checkoutAt=v.departAt;}
  const gate=port.id==='city'&&terminalId?airportTerminalById(terminalId).gate:port.gate;
  Object.assign(v,{x:gate.x,y:1.1,z:gate.z,arrivalTerminalId:terminalId,airportMotion:null,visitorPhase:'arrival',currentLocationId:port.locationId,targetLocationId:port.locationId,onPlane:false,indoors:false,traveling:false,routeWaypoints:[],vx:0,vz:0,action:raw().cityProfile==='liberty'?'arrived in the city':'cleared airport immigration'});
  const duration=v.departAt-now(),budget=money(v)+Number(v.hotelPaid||0),h=s.hotels[v.hotelId],id=v.id;
  emit('visitor_arrival',`${v.id} ${raw().cityProfile==='liberty'?'arrived and':'cleared immigration and'} booked ${Math.ceil(duration/DAY)} days at ${h.id}.`,{visitorId:id,hotelId:h.id,budget,departAt:v.departAt,flightId:v.arrivalFlightId});
  remember(v,'city_arrival',{hotelId:h.id,departure:v.departAt});
 }
 function startWalk(f,destinationId,action){
  const l=location(destinationId);if(!l||isUnavailable(destinationId,f))return false;
  if(startJourney){startJourney(f,{id:destinationId,action,skipAirportTaxi:true});const ok=f.traveling||f.currentLocationId===destinationId;if(ok&&f.kind==='visitor')f.visitorTransitDestination=destinationId;return ok;}
  const route=pedestrianRoute(f,l);if(!route.length)return false;
  setRoute(f,route,destinationId,action);if(f.kind==='visitor')f.visitorTransitDestination=destinationId;return true;
 }
 function setRoute(f,route,id,action){
  f.routeWaypoints=route;f.routeIndex=0;f.targetLocationId=id;f.targetX=route[0]?.x??f.x;f.targetZ=route[0]?.z??f.z;
  f.traveling=route.length>0;f.indoors=false;f.onTrain=false;f.sleeping=false;f.transitMode=route[0]?.mode||'walk';f.action=action;f.pendingAction=action;
  f.travelStartedAt=now();f.travelLastDistance=dist(f,{x:f.targetX,z:f.targetZ});f.travelStuckTicks=0;f.actionUntil=0;
 }
 function taxiCandidates(){
  return residents().filter(f=>!libertyHandoverHolding(raw(),f)&&!f.airportDepartureWalk&&(!f.airportTaxiDuty||f.airportTaxiDuty.phase==='ready')&&!busy(f.cityService===TAXI_SHIFT?{...f,cityService:null}:f,now())&&!isWorkCommitted(f)&&f.ageYears>=18&&f.ageYears<76&&String(f.vehicle||'').includes('car')&&f.energy>40&&f.hunger<80&&f.health>50&&!f.traveling&&!f.airTrip);
 }
 function releaseTaxiShift(f){
  if(f.cityService===TAXI_SHIFT){f.cityService=null;if(['reporting','resting'].includes(f.airportTaxiDuty?.phase)){f.traveling=false;f.routeWaypoints=[];f.vx=f.vz=0;}f.actionUntil=0;}
  if(f.airportTaxiDuty?.phase==='resting'){f.sleeping=false;f.recoveringEnergy=false;}
  delete f.airportTaxiDuty;
 }
 function tickTaxiStaff(dt){
  const s=data(),roster=s.airportTaxiRoster||=[],garage=location('garage');if(!garage)return;
  const people=new Map(residents().map(f=>[f.id,f]));
  s.airportTaxiRoster=roster.filter(member=>{const f=people.get(member.driverId);if(f?.alive&&f.ageYears<76&&String(f.vehicle||'').includes('car'))return true;if(f)releaseTaxiShift(f);return false;});
  const demand=s.airportTraffic?.flights?.length||s.visitors.some(v=>!v.departed)||raw().northF1?.event||raw().worldCup?.event;
  if(raw().libertyHandover?.status!=='draining'&&demand&&s.airportTaxiRoster.length<24&&now()>=Number(s.nextTaxiRecruitAt||0)){
   const enrolled=new Set(s.airportTaxiRoster.map(m=>m.driverId));
   const available=residents().filter(f=>!enrolled.has(f.id)&&f.ageYears>=21&&f.ageYears<70&&countryAt(f)===COUNTRY_IDS.hansdrex&&String(f.vehicle||'').includes('car')&&!busy(f,now())&&!isWorkCommitted(f)&&!f.traveling&&!f.publicServiceRole&&!f.nationalServiceRole&&!f.businessId&&!f.businessEmployeeOf&&!f.facilityEmployment&&f.health>50&&f.energy>25);
   available.sort((a,b)=>Number(Boolean(a.jobId))-Number(Boolean(b.jobId))||Number(b.traits?.ambition||0)-Number(a.traits?.ambition||0)||dist(a,garage)-dist(b,garage));
   for(const f of available.slice(0,Math.min(2,24-s.airportTaxiRoster.length))){
    // Voluntary off-duty shifts use the same resident, brain and owned car.
    const interest=.55+Number(f.traits?.ambition||.5)*.25+Number(f.traits?.thrift||.5)*.15;
    if(random(f)>interest)continue;
    s.airportTaxiRoster.push({driverId:f.id,joinedAt:now(),reportingUntil:now()+12*HOUR,shiftUntil:now()+8*HOUR,restUntil:0});
    remember(f,'airport_taxi_shift_accepted',{until:now()+8*HOUR});
   }
   s.nextTaxiRecruitAt=now()+1200;
  }
  const index=createVehicleIndex(residents());
  for(const member of s.airportTaxiRoster){
   const f=people.get(member.driverId);if(!f||libertyHandoverHolding(raw(),f))continue;
   if(f.cityService&&String(f.cityService).startsWith('TAXI-'))continue;
   if(busy(f.cityService===TAXI_SHIFT?{...f,cityService:null,...(f.airportTaxiDuty?.phase==='resting'?{sleeping:false}: {})}:f,now())||isWorkCommitted(f)||f.health<=50||f.energy<=10){releaseTaxiShift(f);continue;}
   if(member.readyAt!=null&&now()>=member.shiftUntil||member.readyAt==null&&now()>=Number(member.reportingUntil??member.joinedAt+12*HOUR)){releaseTaxiShift(f);member.restUntil=now()+8*HOUR;member.shiftUntil=member.restUntil+8*HOUR;member.readyAt=null;member.reportingUntil=member.restUntil+12*HOUR;continue;}
   if(now()<member.restUntil)continue;
   if(!f.airportTaxiDuty){if(f.traveling)continue;f.airportTaxiDuty={phase:f.hunger<70&&f.energy>40?'ready':'reporting',shiftUntil:member.shiftUntil};}
   const duty=f.airportTaxiDuty;f.cityService=TAXI_SHIFT;
   if(duty.phase==='ready'&&f.hunger<70&&f.energy>40){if(member.readyAt==null){member.readyAt=now();member.shiftUntil=now()+8*HOUR;duty.shiftUntil=member.shiftUntil;}f.recoveringEnergy=false;f.action='available for a paid airport taxi fare';f.sleeping=false;continue;}
   if(duty.phase!=='resting')duty.phase='reporting';
   if(!f.traveling&&dist(f,entrance(garage))>6){
    const from=f.indoors?entrance(f):{x:f.x,y:f.y??1.1,z:f.z},route=pedestrianRoute(from,entrance(garage));
    if(!route.length){releaseTaxiShift(f);continue;}
    if(f.indoors)Object.assign(f,{x:from.x,y:1.1,z:from.z});
    setRoute(f,route,'garage','reporting physically for an airport taxi shift');
   }
   if(f.traveling)localMotion(f,dt,index);
   if(f.traveling||dist(f,entrance(garage))>6)continue;
   f.currentLocationId='garage';f.indoors=true;
   if(f.hunger>45)provisionDutyMeal(raw(),f,COUNTRY_IDS.hansdrex,{budgetAccountId:'city-tourism',allowCafe:true});
   if(f.energy<55&&f.hunger<80){duty.phase='resting';f.recoveringEnergy=true;f.sleeping=true;f.action='resting indoors';continue;}
   f.recoveringEnergy=false;f.sleeping=false;duty.phase=f.hunger<80&&f.energy>=55?'ready':'reporting';
   if(duty.phase==='ready'&&member.readyAt==null){member.readyAt=now();member.shiftUntil=now()+8*HOUR;duty.shiftUntil=member.shiftUntil;}
   f.action=duty.phase==='ready'?'available for a paid airport taxi fare':'waiting for a funded finite meal before airport taxi duty';
  }
 }
 function requestTaxi(passenger,destinationId){
  const groundFlight=(destinationId==='airport'||passenger.currentLocationId==='airport')&&!passenger.onPlane&&!passenger.onTrain;
  const eligible=groundFlight?{...passenger,countryAirTrip:null,countryFlightPlan:null}:passenger;
  const s=data(),dest=location(destinationId);if(!dest||isUnavailable(destinationId,passenger)||passenger.departed||busy(eligible,now()))return false;
  if(passenger.airportDepartureWalk||s.taxiJobs.filter(j=>!['complete','cancelled'].includes(j.phase)).length>=MAX_TAXIS)return false;
  const pickupTerminal=airportGroundDepartureTerminalFor(passenger)||'T1';
  const airportPickup=passenger.currentLocationId==='airport'&&!pickupApproachFull(`${pickupTerminal}-PICKUP`);
  const assigned=s.airportTraffic?.flights?.find(f=>f.passengerIds?.includes(passenger.id)&&!f.aircraftGone)?.terminalId;
  const departureBay=destinationId==='airport'?AIRPORT_DEPARTURE_DROPOFFS.filter(b=>!s.taxiJobs.some(j=>!['complete','cancelled','exiting'].includes(j.phase)&&j.drop?.bayId===b.id)).sort((a,b)=>Number(b.terminalId===assigned)-Number(a.terminalId===assigned)||Number(s.airportTaxiTerminalUse?.[a.terminalId]||0)-Number(s.airportTaxiTerminalUse?.[b.terminalId]||0))[0]:null;
  const airportDrop=destinationId==='airport'&&Boolean(departureBay);
  const bay=kind=>{const b=AIRPORT_TAXI_BAYS.find(b=>b.terminalId===pickupTerminal&&b.kind===kind);return b?{x:b.x,z:b.z,y:1.1,heading:Math.PI/2,bayId:b.id}:null;};
  if(passenger.currentLocationId==='airport'&&!airportPickup||destinationId==='airport'&&!airportDrop)return false;
  const pickup=airportPickup?bay('pickup'):parkingPoint(passenger);let drop=airportDrop?{x:departureBay.x,y:departureBay.y,z:departureBay.z,heading:departureBay.heading,bayId:departureBay.id,terminalId:departureBay.terminalId}:parkingPoint(dest);if(!pickup||!drop||dist(pickup,drop)<30)return false;
  const drivers=taxiCandidates().filter(d=>d.id!==passenger.id&&(!groundFlight||countryAt(d)===countryAt(passenger))).sort((a,b)=>dist(a,pickup)-dist(b,pickup));
  const plans=drivers.slice(0,32).map(driver=>{const route=pedestrianRoute(driver.parkedCar||driver,pickup,'car');let length=dist(driver,driver.parkedCar||driver)*4.4;for(let i=1;i<route.length;i++)length+=dist(route[i-1],route[i]);return {driver,route,length};}).filter(p=>p.route.length).sort((a,b)=>a.length-b.length);
  const selected=plans[0],driver=selected?.driver;if(!driver)return false;
  if(!airportDrop){drop=reserveRoadParking(raw(),driver,dest);if(!drop)return false;}
  const groundRoad=pedestrianRoute(pickup,airportDrop?AIRPORT_DEPARTURE_ROAD.entry:drop,'car');
  const road=airportDrop?[...groundRoad,...airportDepartureDrive(departureBay.terminalId)]:groundRoad,walk=dist(passenger,pickup)<1.5?[{...pickup,mode:'walk'}]:pedestrianRoute(passenger,pickup);if(!groundRoad.length||!walk.length)return false;
  const fare=Math.round((3+dist(pickup,drop)*.025)*level()*100)/100;
  if(money(passenger)<fare+(international&&passenger.kind==='visitor'?passenger.visitorReservedBudget||190:30)||!transfer(passenger,fare,business('city-taxi-escrow')))return false;
  const externalPassenger=!raw().flies.some(f=>f.id===passenger.id)&&!s.visitors.some(f=>f.id===passenger.id);
  const job={id:`TAXI-${s.nextTaxiId++}`,driverId:driver.id,passengerId:passenger.id,destinationId,pickup,drop,fare,phase:'pickup',createdAt:now(),deadline:now()+24*3600,paid:false,rideRoute:road,...(externalPassenger?{externalPassenger:true}:{}),...(airportDrop?{departureTerminalId:departureBay.terminalId}: {})};
  const approach=selected.route;
  // An idle owner walks to their own curb-parked car before driving to the pickup.
  const car=driver.parkedCar||driver,access=driver.indoors?pedestrianRoute(entrance(driver),car):dist(driver,car)<1.5?[{x:car.x,y:car.y??1.1,z:car.z,mode:'walk'}]:pedestrianRoute(driver,car);
  if(!access.length){business('city-taxi-escrow').cash-=fare;passenger.money+=fare;return false;}
  if(driver.indoors){const door=entrance(driver);driver.x=door.x;driver.z=door.z;driver.y=1.1;}
  if(passenger.indoors){const door=entrance(passenger);passenger.x=door.x;passenger.z=door.z;passenger.y=1.1;}
  setRoute(driver,[...access,...approach.map(p=>({...p,mode:'car'}))],passenger.currentLocationId,'collecting a taxi passenger');
  driver.cityService=job.id;driver.taxiDriver=true;driver.roadDuty=false;driver.mobilityShopping=false;if(!airportDrop)driver.destinationParking={...drop,taxiJobId:job.id};
  setRoute(passenger,walk,passenger.currentLocationId,'walking to the taxi pickup');passenger.cityService=job.id;passenger.taxiJobId=job.id;passenger.taxiPassenger=false;
  s.taxiJobs.push(job);if(airportDrop){s.airportTaxiTerminalUse||={};s.airportTaxiTerminalUse[departureBay.terminalId]=Number(s.airportTaxiTerminalUse[departureBay.terminalId]||0)+1;}if(actorCache)actorCache.external=null;
  emit('taxi_dispatch',`${driver.id} accepted ${passenger.id}'s ride to ${destinationId}.`,{taxiId:job.id,driverId:driver.id,passengerId:passenger.id,fare});
  return job;
 }
 function pickupApproachFull(bayId){
  return data().taxiJobs.some(j=>j.pickup?.bayId===bayId&&(j.phase==='pickup'||j.phase==='riding'&&actor(j.driverId)&&dist(actor(j.driverId),j.pickup)<8));
 }
 function airportTaxiFallback(person,destinationId,reason){
  delete person.airportTaxiWait;
  person.airportTaxiFallback={destinationId,at:now(),reason};
  person.lastTransportDecision={...person.lastTransportDecision,at:now(),destinationId,mode:'public',reason};
  if(raw().flies.includes(person)||data().visitors.includes(person))startWalk(person,destinationId,'using public transport after a bounded airport taxi wait');
 }
 function tickAirportTaxiQueue(dt){
  const s=data(),waiting=s.airportTaxiWaiters||[],keep=[];let plans=0;
  for(const id of waiting){
   const person=actor(id),wait=person?.airportTaxiWait;
   if(!person||!wait)continue;
   if(!person.alive||person.departed){delete person.airportTaxiWait;continue;}
   if(divertedTaxiActor(person)){delete person.airportTaxiWait;continue;}
   if(wait.walkingToCurb&&person.traveling)localMotion(person,dt);
   const destination=location(wait.destinationId),fare=destination?(3+dist(person,destination)*.025)*level():Infinity;
   const reserve=person.kind==='visitor'?Math.max(30,Number(person.visitorReservedBudget||190)):30;
   if(now()>=wait.expiresAt||!destination||countryAt(person)!==countryAt(destination)||money(person)<fare+reserve){
    if(plans>=4){keep.push(id);continue;}
    plans++;airportTaxiFallback(person,wait.destinationId,'the bounded taxi wait ended; the return fare stays reserved');continue;
   }
   if(plans>=4){keep.push(id);continue;}
   const terminal=airportGroundDepartureTerminalFor(person)||'T1';
   if(person.currentLocationId==='airport'&&pickupApproachFull(`${terminal}-PICKUP`)){keep.push(id);continue;}
   if(wait.destinationId==='airport'&&AIRPORT_DEPARTURE_DROPOFFS.every(b=>s.taxiJobs.some(j=>!['complete','cancelled','exiting'].includes(j.phase)&&j.drop?.bayId===b.id))){keep.push(id);continue;}
   plans++;
   const job=requestTaxi(person,wait.destinationId);
   if(job){delete person.airportTaxiWait;delete person.airportTaxiFallback;person.lastTransportDecision={...person.lastTransportDecision,at:now(),mode:'taxi',reason:'the next real driver and curb became available'};}
   else keep.push(id);
  }
  s.airportTaxiWaiters=keep;
 }
 function requestAirportTaxi(person,destinationId){
  if(!person.alive||person.departed||divertedTaxiActor({...person,...(!person.onPlane&&!person.onTrain&&(destinationId==='airport'||person.currentLocationId==='airport')?{countryAirTrip:null,countryFlightPlan:null}: {})})||person.airportDepartureWalk||person.taxiJobId)return false;
  if(person.currentLocationId!=='airport'&&destinationId!=='airport')return false;
  const dest=location(destinationId);if(!dest||countryAt(person)!==countryAt(dest))return false;
  if(person.airportTaxiWait?.destinationId===destinationId)return false;
  if(person.airportTaxiFallback?.destinationId===destinationId&&now()-person.airportTaxiFallback.at<6*HOUR)return false;
  if(person.airportTaxiFallback)delete person.airportTaxiFallback;
  const distance=dist(person,dest),fare=(3+distance*.025)*level(),reserve=person.kind==='visitor'?Math.max(30,Number(person.visitorReservedBudget||190)):30;
  const score=cap(.92-Number(person.traits?.thrift??.5)*.18+Math.min(.06,Number(person.stress||0)/1000),.7,.96);
  let choice=person.airportTaxiChoice;
  if(!choice||choice.destinationId!==destinationId||choice.originId!==person.currentLocationId||now()-choice.at>=6*HOUR){
   person.transportRngState=(Math.imul(Number(person.transportRngState??(Number(String(person.id).replace(/\D/g,''))+4817)),1664525)+1013904223)>>>0;
   const draw=brainRandom?brainRandom(person):person.transportRngState/4294967296;
   choice=person.airportTaxiChoice={destinationId,originId:person.currentLocationId,at:now(),preferred:draw<score};
  }
  const preferred=money(person)>=fare+reserve&&choice.preferred,s=data();
  const job=preferred&&!s.airportTaxiWaiters?.length?requestTaxi(person,destinationId):false;
  const realDriver=id=>{const f=actor(id);return Boolean(f?.alive&&String(f.vehicle||'').includes('car'));};
  const realStaff=s.airportTaxiRoster?.some(m=>realDriver(m.driverId))||s.taxiJobs.some(j=>!['complete','cancelled'].includes(j.phase)&&realDriver(j.driverId))||taxiCandidates().length;
  if(preferred&&!job&&realStaff&&(s.airportTaxiWaiters?.length||0)<96){
   person.airportTaxiWait={destinationId,requestedAt:now(),expiresAt:now()+4*HOUR};person.traveling=false;person.routeWaypoints=[];person.vx=person.vz=0;
   person.action='waiting in the airport taxi queue for a real driver';
   if(person.currentLocationId==='airport'){
    const terminal=airportGroundDepartureTerminalFor(person)||'T1',curb=AIRPORT_TAXI_BAYS.find(b=>b.terminalId===terminal&&b.kind==='pickup');
    const walk=curb?pedestrianRoute(person,curb):[];
    if(walk.length){setRoute(person,walk,'airport','walking to the airport taxi waiting curb');person.airportTaxiWait.walkingToCurb=true;}
   }
   s.airportTaxiWaiters||=[];if(!s.airportTaxiWaiters.includes(person.id))s.airportTaxiWaiters.push(person.id);if(actorCache)actorCache.external=null;
  }
  person.lastTransportDecision={at:now(),destinationId,mode:job?'taxi':person.airportTaxiWait?'taxi-wait':'public',airport:true,taxiPreference:score,reason:job?'airport luggage and an affordable direct ride':preferred?'waiting for an available physical driver; public transport remains available':'preserving the return fare and choosing public transport'};
  remember(person,'transport_choice',person.lastTransportDecision);return job;
 }
 function localMotion(f,gameSeconds,headway){
  if(!f.traveling)return true;
  f.trafficStatus=null;f.trafficHoldUntil=0;f.signalEncounter=null;
  const trackClosed=isNorthF1TrackClosed(raw());
  let left=Math.max(0,gameSeconds)/Math.max(1,Number(raw().timeScale||120));
  for(let hop=0;left>1e-6&&hop<48;hop++){
   const p=f.routeWaypoints?.[f.routeIndex];if(!p){f.traveling=false;f.vx=f.vz=0;return true;}
   f.targetX=p.x;f.targetZ=p.z;f.transitMode=p.mode||'walk';const dx=p.x-f.x,dz=p.z-f.z,dy=(p.y??1.1)-(f.y??1.1),length=f.transitMode==='car'?Math.hypot(dx,dz):Math.hypot(dx,dy,dz),speed=f.transitMode==='car'?(p.airportDepartureRoad?7:11*motorwaySpeedMultiplier(f)):2.5;
   const waitingForF1=next=>trackClosed&&northF1MovementBlocked(f,next,f.transitMode==='car'?1.5:.32);
   if(length<.05&&!waitingForF1({...p,y:p.y??1.1})){f.x=p.x;f.z=p.z;f.y=p.y??1.1;f.routeIndex++;continue;}
   if(length<.05){f.vx=f.vz=f.motionSpeed=0;f.trafficStatus='waiting outside the closed Grand Prix circuit';f.trafficHoldUntil=now()+Math.max(1,gameSeconds);return false;}
   const ux=dx/length,uz=dz/length;let step=Math.min(length,left*speed),stop=false;
   if(f.transitMode==='car'){
    f.signalEncounter=p.airportDepartureRoad?{permit:true,airportDepartureRoad:true}:null;
    const barrier=p.airportDepartureRoad?null:signalBarrier(f,{x:f.x+ux*step,z:f.z+uz*step},now()/Math.max(1,Number(raw().timeScale||120)));
    if(barrier){step=Math.min(step,barrier.distance);stop=true;f.trafficStatus='waiting at red light';}
    const limit=headway?headway(f,{x:f.x+ux*step,z:f.z+uz*step}):step;if(limit<step){step=limit;stop=true;f.trafficStatus='queuing behind traffic';}
   }
   let next={x:f.x+ux*step,y:(f.y??1.1)+dy*step/length,z:f.z+uz*step};if(waitingForF1(next)){
    f.vx=f.vz=f.motionSpeed=0;f.trafficStatus='waiting outside the closed Grand Prix circuit';f.trafficHoldUntil=now()+Math.max(1,gameSeconds);return false;
   }
   if(!p.airportDepartureWalk&&!clearSegment(f,next)){f.vx=f.vz=0;f.trafficStatus='route temporarily blocked';f.trafficHoldUntil=now()+Math.max(1,gameSeconds);return false;}
   if(interceptMovement){const taxi=data().taxiJobs.find(j=>j.driverId===f.id&&j.phase==='riding'),admission=interceptMovement(f,{x:f.x,z:f.z},{x:next.x,z:next.z},{mode:f.transitMode==='car'?'car':'walk',commit:true,occupantIds:taxi?[f.id,taxi.passengerId]:[f.id]});if(admission&&!admission.allowed){if(admission.position)Object.assign(f,admission.position);f.trafficStatus=admission.reason||'waiting at international customs';f.vx=f.vz=0;return false;}if(admission?.position)next={...next,...admission.position};}
   f.vx=next.x-f.x;f.vz=next.z-f.z;f.x=next.x;f.z=next.z;f.y=next.y??p.y??1.1;f.motionSpeed=speed;
   if(f.transitMode==='car'){f.carPosition={x:f.x,z:f.z,...(Math.abs(f.y-1.1)>.001?{y:f.y}:{})};if(step>.001)f.vehicleHeading=Math.atan2(ux,uz);}
   f.movementTrace=[...(f.movementTrace||[]),{x:f.x,y:f.y,z:f.z,t:now()+hop*.001}].slice(-8);
   left-=step/speed;if(stop){f.trafficHoldUntil=now()+Math.max(1,gameSeconds);break;}if(step>=length-.001)f.routeIndex++;
  }
  if(f.routeIndex>=f.routeWaypoints.length){f.traveling=false;f.vx=f.vz=0;f.routeWaypoints=[];f.routeIndex=0;return true;}return false;
 }
 function divertedTaxiActor(f){
  const groundFlight=!f.onPlane&&!f.onTrain&&(f.airportDepartureWalk||f.airportTaxiWait?.destinationId==='airport'||f.targetLocationId==='airport'||f.currentLocationId==='airport'||data().taxiJobs.some(j=>j.passengerId===f.id&&j.destinationId==='airport'&&!['complete','cancelled'].includes(j.phase)));
  return Boolean(!groundFlight&&(f.countryAirTrip||f.countryFlightPlan)||f.industrialFreightDuty||f.publicServiceDuty||f.socialTask||f.fireEngineDuty||f.ambulanceDuty||f.onFireEngine||f.onAmbulance||f.urbanTask||f.urbanFloodEscape||f.emergencyTask||f.civicDuty||f.privateFlight||f.onPrivateHelicopter||f.sportsSession||f.airTrip||f.onPlane||f.onTrain||f.heliPassenger||f.arrested||f.arrestedUntil>now());
 }
 function releaseTaxiPassenger(job,passenger,cancel){
  if(!passenger||job.passengerReleased)return;
  job.passengerReleased=true;
  if(passenger.cityService===job.id)passenger.cityService=null;if(passenger.taxiJobId===job.id)passenger.taxiJobId=null;passenger.taxiPassenger=false;
  if(!passenger.alive||divertedTaxiActor(passenger))return;
  passenger.traveling=false;passenger.routeWaypoints=[];passenger.transitMode='walk';passenger.indoors=false;
  if(!cancel&&job.departureTerminalId){
   const bay=airportDepartureDropoff(job.departureTerminalId);
   delete passenger.airportDepartureEntrance;passenger.currentLocationId=null;
   passenger.airportDepartureWalk={terminalId:bay.terminalId};
   if(job.externalPassenger){const ids=data().airportTaxiWalkers||=[];if(!ids.includes(passenger.id))ids.push(passenger.id);}
   setRoute(passenger,bay.walk.map(p=>({...p,mode:'walk',airportDepartureWalk:true})),'airport','walking from the departure curb into the upstairs check-in hall');
  }else if(job.externalPassenger){
   passenger.currentLocationId=null;
   passenger.airportTaxiDropoff={destinationId:job.destinationId,x:passenger.x,y:passenger.y??1.1,z:passenger.z,at:now(),cancelled:Boolean(cancel)};
  }else startWalk(passenger,job.destinationId,cancel?'continuing after a cancelled taxi':'walking from taxi drop-off');
  if(passenger.kind==='visitor')passenger.visitorTransitDestination=job.destinationId;
 }
 function departureExitRoute(job,driver,continueToBay=false){
  const exit=airportDepartureDrive(job.departureTerminalId,true),remaining=continueToBay?(driver.routeWaypoints||[]).slice(driver.routeIndex||0):[];
  // A cancelled occupied ride still exits physically; nobody is dropped onto a ramp.
  const parking=parkingPoint(AIRPORT_DEPARTURE_ROAD.exit),last=parking?pedestrianRoute(AIRPORT_DEPARTURE_ROAD.exit,parking,'car'):[];
  job.exitParking=parking||AIRPORT_DEPARTURE_ROAD.exit;
  return [...remaining,...exit,...last];
 }
 function finishTaxi(job,cancel=false,reason=''){
  const s=data();job=job&&s.taxiJobs.find(current=>current.id===job.id);if(!job||['complete','cancelled'].includes(job.phase))return;
  const driver=actor(job.driverId),passenger=actor(job.passengerId),escrow=business('city-taxi-escrow');
  if(job.phase==='exiting'){
   if(driver?.alive&&!divertedTaxiActor(driver)&&driver.traveling&&now()<=job.deadline)return;
   if(driver){if(driver.cityService===job.id)driver.cityService=null;driver.taxiDriver=false;
    if(driver.alive&&!divertedTaxiActor(driver)){driver.traveling=false;driver.routeWaypoints=[];driver.carPosition=null;driver.parkedCar={x:driver.x,y:driver.y??1.1,z:driver.z,heading:job.exitParking?.heading??Math.PI/2};driver.action='finished a taxi job';driver.actionUntil=now()+1200;}}
   releaseTaxiPassenger(job,passenger,Boolean(job.cancelAfterExit));
   job.phase=job.cancelAfterExit?'cancelled':'complete';job.completedAt=now();return;
  }
  if(!job.paid){
   escrow.cash-=job.fare;
   if(cancel&&passenger)passenger.money=Number(passenger.money||0)+job.fare;
   else if(driver){driver.money=Number(driver.money||0)+job.fare;driver.salaryLifetime=Number(driver.salaryLifetime||0)+job.fare;}
   else business('city-tourism').cash+=job.fare;
   job.paid=true;
   if(!cancel){s.taxiRevenue+=job.fare;raw().totalTransactions=Number(raw().totalTransactions||0)+1;}
  }
  if(job.departureTerminalId&&driver?.alive&&!divertedTaxiActor(driver)&&job.phase==='riding'&&(!cancel||Number(driver.y)>1.35)){
   if(!cancel)releaseTaxiPassenger(job,passenger,false);
   else if(passenger&&!divertedTaxiActor(passenger)){passenger.taxiPassenger=true;passenger.traveling=false;passenger.cityService=job.id;passenger.taxiJobId=job.id;}
   else releaseTaxiPassenger(job,passenger,true);
   const exit=departureExitRoute(job,driver,cancel);job.phase='exiting';job.cancelAfterExit=cancel;job.deliveredAt=cancel?null:now();job.exitStartedAt=now();job.deadline=Math.max(job.deadline,now()+24*3600);
   setRoute(driver,exit,job.destinationId,cancel?'returning the cancelled taxi safely to the public street':'leaving the upstairs departure road');driver.cityService=job.id;driver.taxiDriver=true;driver.parkedCar=null;
   if(cancel)s.taxiCancelled++;else s.taxiCompleted++;
   emit(cancel?'taxi_cancelled':'taxi_completed',`${job.id} ${cancel?'cancelled: '+reason:'dropped off its passenger upstairs and settled the fare once'}.`,{taxiId:job.id,reason,fare:job.fare});return;
  }
  if(driver){
   if(driver.destinationParking?.taxiJobId===job.id)driver.destinationParking=null;
   if(driver.cityService===job.id)driver.cityService=null;driver.taxiDriver=false;
   if(driver.alive&&!divertedTaxiActor(driver)){driver.traveling=false;driver.routeWaypoints=[];driver.action='finished a taxi job';driver.actionUntil=now()+1200;driver.carPosition=null;driver.parkedCar=job.phase==='riding'?job.drop:(parkingPoint(driver)||driver.parkedCar);}
  }
  releaseTaxiPassenger(job,passenger,cancel);
  job.phase=cancel?'cancelled':'complete';job.completedAt=now();
  if(cancel)s.taxiCancelled++;else s.taxiCompleted++;
  emit(cancel?'taxi_cancelled':'taxi_completed',`${job.id} ${cancel?'cancelled: '+reason:'dropped off its passenger and settled the fare once'}.`,{taxiId:job.id,reason,fare:job.fare});
 }
 function tickTaxis(dt){
  const active=data().taxiJobs.filter(j=>!['complete','cancelled'].includes(j.phase));
  const index=createVehicleIndex(residents());
  for(const j of active){
   const d=actor(j.driverId),p=actor(j.passengerId);
   if(j.phase==='exiting'){
    if(!d||!d.alive||divertedTaxiActor(d)||now()>j.deadline){finishTaxi(j,true,'departure road exit interrupted');continue;}
    localMotion(d,dt,index);
    if(!j.passengerReleased&&p&&!divertedTaxiActor(p))Object.assign(p,{x:d.x,y:d.y,z:d.z,vx:d.vx,vz:d.vz,transitMode:'taxi',onTrain:false,traveling:false});
    if(!d.traveling)finishTaxi(j);continue;
   }
   if(!d||!p||!d.alive||!p.alive||divertedTaxiActor(d)||divertedTaxiActor(p)||now()>j.deadline){finishTaxi(j,true,!d?'driver unavailable':!p?'passenger unavailable':'pickup or trip timed out');continue;}
   d.cityService=p.cityService=j.id;
   if(j.phase==='pickup'){
    localMotion(d,dt,index);localMotion(p,dt);if(!d.traveling&&dist(d,j.pickup)<1.5)d.parkedCar={...j.pickup};
    if(!d.traveling&&!p.traveling&&dist(d,j.pickup)<1.5&&dist(p,j.pickup)<1.5){
     j.phase='riding';j.boardedAt=now();p.taxiPassenger=true;p.indoors=false;p.traveling=false;p.action='riding in a taxi';
     setRoute(d,j.rideRoute,j.destinationId,'driving a taxi passenger');d.transitMode='car';d.carPosition={x:d.x,z:d.z};
    }
   }else if(j.phase==='riding'){
    localMotion(d,dt,index);Object.assign(p,{x:d.x,y:d.y??1.1,z:d.z,vx:d.vx,vz:d.vz,transitMode:'taxi',onTrain:false,traveling:false});
    if(!d.traveling&&dist(d,j.drop)<1.5)finishTaxi(j);
   }
  }
  const externalPassengers=[...data().taxiJobs.filter(j=>j.externalPassenger).map(j=>j.passengerId),...(data().airportTaxiWalkers||[])].map(actor).filter(Boolean);
  for(const f of new Map([...residents(),...data().visitors,...externalPassengers].map(f=>[f.id,f])).values())if(f.airportDepartureWalk){
   if(!f.alive||divertedTaxiActor(f)){f.airportDepartureWalk=null;continue;}
   localMotion(f,dt);
   if(!f.traveling){const bay=airportDepartureDropoff(f.airportDepartureWalk.terminalId);f.airportDepartureEntrance={...bay.entrance,terminalId:bay.terminalId};f.airportDepartureWalk=null;f.currentLocationId=f.targetLocationId='airport';f.visitorTransitDestination=null;f.indoors=true;f.action='waiting in the upstairs departure check-in hall';}
  }
  if(data().airportTaxiWalkers)data().airportTaxiWalkers=data().airportTaxiWalkers.filter(id=>actor(id)?.alive&&actor(id).airportDepartureWalk);
  const jobs=data().taxiJobs,activeJobs=jobs.filter(j=>!['complete','cancelled'].includes(j.phase)),recent=jobs.filter(j=>['complete','cancelled'].includes(j.phase)&&now()-j.completedAt<7200).slice(-24);
  data().taxiJobs=[...activeJobs,...recent];
 }
 function depart(v){
  if(v.departed||v.ambulanceDuty||v.onAmbulance)return;
  if(international&&!v.visitorMedicalException&&!v.travelGoals?.every(id=>v.travelGoalsCompleted?.includes(id)))return false;
  const s=data(),h=s.hotels[v.hotelId];if(h)delete h.rooms[v.id];
  if(v.taxiJobId){const j=s.taxiJobs.find(j=>j.id===v.taxiJobId);if(j)finishTaxi(j,true,'visitor departure');}
  const estate=money(v);s.externalOutflow+=estate;s.totalDepartures++;
  if(libertyVisitorHandoverRequested(raw()))v.handoverExit={version:1,id:v.id,brainId:v.brain.id,kind:'flight',at:now(),flightId:v.airportFlightId,amount:estate};
  const safety=v.health>75?1:-2,value=v.placesVisited.length>=2?2:0,review=cap(2.5+safety*.4+value*.35-v.stress*.012,1,5);
  s.reputation=cap(s.reputation*.96+review*20*.04,10,95);
  s.departures.push({id:v.id,name:v.name,brainId:v.brain.id,arrivedAt:v.visitorArrivedAt,departedAt:now(),review,spending:Math.max(0,Number(v.expensesLifetime||0))});s.departures=s.departures.slice(-64);
  Object.assign(v,{alive:false,departed:true,visitorPhase:'departed',action:'departed Hansdrex by the airport',traveling:false,indoors:true,money:0,savings:0});
  emit('visitor_departure',`${v.id} departed through the airport, rating the visit ${review.toFixed(1)}/5.`,{visitorId:v.id,review,places:v.placesVisited,flightId:v.airportFlightId||null});
  v.onPlane=false;v.airportFlightId=null;
 }
 function travelVisitor(v,id,action){
  if(v.currentLocationId==='airport'||id==='airport'){
   if(requestAirportTaxi(v,id)||v.airportTaxiWait)return;
   startWalk(v,id,action);
   if(v.lastTransportDecision)v.lastTransportDecision.mode=v.transitMode||'walk';
   return;
  }
  const target=location(id),distance=target?dist(v,target):0;
  const fare=(3+distance*.025)*level(),budget=money(v),thrift=Number(v.traits?.thrift??.5);
  const comfort=Number(v.traits?.sociability??v.traits?.sociable??.5)*.12+cap(v.stress,0,100)/400;
  const taxiScore=cap(.58-thrift*.5+comfort+Math.min(.18,distance/3000)-(budget<fare*12?.35:0),.05,.85);
  let draw;
  if(brainRandom)draw=brainRandom(v);
  else {v.transportRngState=(Math.imul(Number(v.transportRngState??(Number(v.id.replace(/\D/g,''))+4817)),1664525)+1013904223)>>>0;draw=v.transportRngState/4294967296;}
  const taxiPreferred=budget>=fare+30&&distance>30&&draw<taxiScore;
  if(taxiPreferred&&requestTaxi(v,id)){
   v.lastTransportDecision={at:now(),destinationId:id,mode:'taxi',fare:Math.round(fare*100)/100,reason:'comfort and affordable fare'};
   remember(v,'transport_choice',v.lastTransportDecision);return;
  }
  startWalk(v,id,action);
  v.lastTransportDecision={at:now(),destinationId:id,mode:v.transitMode||'walk',reason:taxiPreferred?'taxi unavailable; public transport or walking':'saving the budget and using public transport or walking'};
  remember(v,'transport_choice',v.lastTransportDecision);
 }
 function tickVisitor(v,clock,dt){
  if(libertyVisitorHandoverHolding(raw(),v))return;
  if(v.departed||v.ambulanceDuty||v.onAmbulance)return;
  if(v.countryAirTrip||v.countryFlightPlan)return;
  if(v.health<=0)v.alive=false;
  if(!v.alive){
   const s=data(),h=s.hotels[v.hotelId];
   const job=s.taxiJobs.find(j=>j.id===v.taxiJobId);if(job)finishTaxi(job,true,'passenger suffered fatal injuries');
   if(h)delete h.rooms[v.id];
   const estate=money(v);s.externalOutflow+=estate;s.visitorFatalities=Number(s.visitorFatalities||0)+1;
   if(libertyVisitorHandoverRequested(raw()))v.handoverExit={version:1,id:v.id,brainId:v.brain.id,kind:'death',at:now(),cause:v.causeOfDeath||'fatal injuries',amount:estate};
   s.departures.push({id:v.id,brainId:v.brain?.id,status:'died during visit',at:now(),cause:v.causeOfDeath||'fatal injuries'});s.departures=s.departures.slice(-64);
   v.money=v.savings=0;v.departed=true;v.visitorPhase='fatality';s.reputation=cap(s.reputation-8,10,95);
   emit('visitor_fatality',`${v.id} died during a visit; the room was released and the estate returned abroad.`,{visitorId:v.id,cause:v.causeOfDeath||'fatal injuries'});return;
  }
  if(v.visitorPhase==='inbound-flight'||v.visitorPhase==='airport-arrival')return;
  if(v.airportTaxiWait)return;
  if(v.airportRecovery){
   recoverAirportPassenger(raw(),v,{airportId:departurePort(v).id});
   if(v.phase==='airport-ready'){v.visitorPhase='airport-wait';v.airportQueuedAt=now();delete v.airportRecovery;}
   return;
  }
  if(tourism.advance(v,clock))return;
  const tourComplete=!international||v.visitorMedicalException||v.travelGoals?.every(id=>v.travelGoalsCompleted?.includes(id));
  if(v.airportFlightId||v.visitorPhase==='airport-wait'&&atAirport(v)&&tourComplete)return;
  if(v.visitorPhase==='airport-wait')v.visitorPhase='departing';
  const hours=dt/3600;
  v.hunger=cap(v.hunger+hours*3);v.thirst=cap(v.thirst+hours*4);v.energy=cap(v.energy-hours*1.1);v.stress=cap(v.stress+hours*.15);
  if(v.airportDepartureWalk)return;
  if((isUnavailable(v.hotelId,v)||data().hotels[v.hotelId]?.closed)&&v.hotelEvacuatedAt==null){
   v.hotelEvacuatedAt=now();v.departAt=Math.min(v.departAt,now());v.stress=cap(v.stress+12);
   if(v.targetLocationId===v.hotelId){v.traveling=false;v.routeWaypoints=[];v.visitorTransitDestination=null;}
   const job=data().taxiJobs.find(j=>j.id===v.taxiJobId);if(job&&job.destinationId===v.hotelId)finishTaxi(job,true,'hotel closed by an emergency');
   emit('visitor_stay_interrupted',`${v.id} shortened their stay because the booked hotel became unsafe; they are returning through the airport.`,{visitorId:v.id,hotelId:v.hotelId});
  }
  if(v.urbanFloodEscape){
   const e=v.urbanFloodEscape,dx=e.x-v.x,dz=e.z-v.z,length=Math.hypot(dx,dz),step=Math.min(length,dt/Math.max(1,Number(raw().timeScale||120))*1.4);
   if(length>.01){v.x+=dx/length*step;v.z+=dz/length*step;}
   v.action='wading out of flooded streets';v.traveling=false;v.indoors=false;v.sleeping=false;v.vx=v.vz=0;v.routeWaypoints=[];v.visitorTransitDestination=null;
   if(length<=step+.15){v.urbanFloodEscape=null;v.currentLocationId=null;v.nextVisitAt=now();}return;
  }
  // A stay ending takes priority over an unfinished outing. Let an occupied vehicle or
  // current train leg finish safely; cancel an unboarded outing taxi and walk homeward.
  if(now()>=v.departAt&&tourComplete&&!v.taxiPassenger&&!v.onTrain){
   const exit=departurePort(v).locationId,outing=data().taxiJobs.find(j=>j.id===v.taxiJobId&&j.destinationId!==exit);
   if(outing)finishTaxi(outing,true,'visitor stay ended before pickup');
   if(v.traveling&&v.targetLocationId!==exit){
    v.traveling=false;v.routeWaypoints=[];v.visitorTransitDestination=null;v.visitorPhase='departing';
    startWalk(v,exit,'returning to the airport for departure');return;
   }
  }
  if(v.taxiJobId)return;
  if(v.traveling){if(moveFly)moveFly(v);else localMotion(v,dt);return;}
  if(v.visitorTransitDestination){v.currentLocationId=v.visitorTransitDestination;v.visitorTransitDestination=null;}
  if(international&&!v.onPlane&&!v.onTrain){
   const at=countryAt(v),site=location(v.currentLocationId);
   if(site&&dist(v,entrance(site))<25&&v.currentLocationId!==v.hotelId&&!COUNTRY_AIRPORTS.some(p=>p.locationId===v.currentLocationId)){
    v.travelGoalsCompleted||=[];v.siteCountryVisits||={};if(v.travelGoals?.includes(at)&&!v.travelGoalsCompleted.includes(at)){v.travelGoalsCompleted.push(at);v.siteCountryVisits[at]={at:now(),locationId:v.currentLocationId};v.nextCountryVisitAt=now()+3600;remember(v,'country_visited_on_site',{countryId:at,locationId:v.currentLocationId});}
   }
   const complete=v.travelGoals?.every(id=>v.travelGoalsCompleted?.includes(id));
   if(complete){
    if(requestRegionalTrip&&!v.hawaiiOptionalAttempt&&money(v)>650&&Number(v.traits?.ambition||.5)>.6){v.hawaiiOptionalAttempt=true;if(rng()<.25&&requestRegionalTrip(v,'island',{staySeconds:DAY})){v.visitorPhase='optional-hawaii';v.departAt=now()+DAY*3;return;}}
    if(v.hansHoliday)v.departureAirportId='city';
   else{
    const port=COUNTRY_AIRPORTS.find(p=>p.countryId===at&&p.id!=='island');if(port)v.departureAirportId=port.id;
    v.departAt=Math.min(v.departAt,Number(v.nextCountryVisitAt||now()+3600));
   }
   }
   else if(now()>=v.departAt&&!v.visitorMedicalException)v.departAt=now()+DAY;
  }
  if(now()>=v.departAt){
   if(atAirport(v)){
    v.visitorPhase='airport-wait';v.airportQueuedAt=now();v.action='checked in and waiting at the international gate';
    v.indoors=true;v.sleeping=false;v.vx=v.vz=0;
    return;
   }
   v.visitorPhase='departing';travelVisitor(v,departurePort(v).locationId,'returning to the airport for departure');return;
  }
  if(v.visitorPhase==='arrival'){
   if(international&&v.entryAirportId==='north'&&countryAt(v)===COUNTRY_IDS.north&&!v.travelGoalsCompleted?.includes(COUNTRY_IDS.north)){
    const race=requestRaceOffer(v),destination=race&&now()>=race.startsAt-20*HOUR?race.siteId:'airport-park';
    travelVisitor(v,destination,'visiting North City before checking in at the Hansdrex hotel');return;
   }
   v.visitorPhase='checking-in';travelVisitor(v,v.hotelId,'travelling to the reserved city hotel');return;
  }
  if(v.hunger>=40&&purchaseHospitalityMeal(raw(),v,v.currentLocationId)){
   v.action='eating a meal served by a resident business';v.nextVisitAt=now()+1800;
   remember(v,'restaurant_meal',{locationId:v.currentLocationId});return;
  }
  if(v.currentLocationId===v.hotelId){
   const room=data().hotels[v.hotelId]?.rooms?.[v.id];if(room&&!room.checkedIn){room.checkedIn=true;room.checkedInAt=now();v.visitorPhase='staying';emit('hotel_checkin',`${v.id} checked into ${v.hotelId}.`,{visitorId:v.id,hotelId:v.hotelId});}
   if(clock.hour>=21||clock.hour<7||v.energy<35){v.action='resting in a prepaid city hotel room';v.indoors=true;v.sleeping=true;v.energy=cap(v.energy+hours*18);v.hunger=Math.min(v.hunger,25);v.thirst=Math.min(v.thirst,20);v.stress=cap(v.stress-hours*4);return;}
   v.sleeping=false;
  }
  const race=requestRaceOffer(v),inNorth=countryAt(v)===COUNTRY_IDS.north;
  if(race&&v.energy>=35&&money(v)>=race.price+v.visitorReservedBudget){
   if(v.currentLocationId===race.siteId&&inNorth){
    if(attendRace(v)){v.action='watching the North City Grand Prix';v.northRaceStayUntil=race.endsAt;}
    else if(now()<race.startsAt){v.action='waiting at the North City Grand Prix entrance';return;}
   }else if((inNorth||v.traits?.sociability>=.62)&&now()>=race.startsAt-(inNorth?8:22)*HOUR&&now()<race.startsAt&&location(race.siteId)){
    v.hansOutingId=null;travelVisitor(v,race.siteId,'visiting the North City Grand Prix');return;
   }
  }
  if(Number(v.northRaceStayUntil||0)>now()){v.action='watching the North City Grand Prix';return;}
  if(v.hansOutingId){
   const target=v.hansOutingId;v.hansOutingId=null;
   if(tourism.tryVisit(v,target,clock))return;
  }
  if(international&&now()>=Number(v.nextCountryVisitAt||0)){
   const here=countryAt(v),next=(v.travelGoals||[]).includes(here)&&!v.travelGoalsCompleted?.includes(here)?here:(v.travelGoals||[]).find(id=>!v.travelGoalsCompleted?.includes(id));
   if(next){const destination=next===COUNTRY_IDS.north?'airport-park':'park';if(location(destination)){travelVisitor(v,destination,'following a prepaid two-country sightseeing plan');v.nextVisitAt=now()+1800;return;}}
   else if(countryAt(v)!==countryAt(location(v.hotelId))&&now()<v.departAt){
    travelVisitor(v,v.hotelId,'returning to the Hansdrex hotel after a visit to North City');return;
   }
  }
  if(now()<v.nextVisitAt)return;
  if(v.hunger>=45){
   const venues=diningVenues(raw(),v).filter(venue=>!isUnavailable(venue.id,v)&&money(v)>=venue.price*level()+30);
   const restaurant=venues.find(venue=>venue.id!==v.currentLocationId);
   if(restaurant){travelVisitor(v,restaurant.id,'visiting a resident restaurant for a meal');v.nextVisitAt=now()+1800;return;}
  }
  if(v.currentLocationId!==v.hotelId&&!v.placesVisited.includes(v.currentLocationId)){
   v.placesVisited.push(v.currentLocationId);v.happiness=cap(v.happiness+5);v.stress=cap(v.stress-3);
   if(v.photoInterest)takePhoto(v,v.currentLocationId);
   const expense=Math.min(money(v)-(international?v.visitorReservedBudget||190:35),Math.round((4+rng()*8)*level()*100)/100);if(expense>0)transfer(v,expense,business('city-tourism'));
   v.nextVisitAt=now()+3600+rng()*3600;v.action='enjoying a city attraction';return;
  }
  if(clock.hour>=20||v.energy<40||v.hunger>65){travelVisitor(v,v.hotelId,'returning to the hotel');v.nextVisitAt=now()+1800;return;}
  const outing=tourism.nextOuting(v,clock,rng());
  if(outing){
   if(v.currentLocationId===outing){if(tourism.tryVisit(v,outing,clock))return;}
   else {v.hansOutingId=outing;travelVisitor(v,outing,'going to a booked Hansdrex attraction');v.nextVisitAt=now()+1800;return;}
  }
  const places=scenery.filter(id=>location(id)&&!isUnavailable(id,v)&&!v.placesVisited.slice(-3).includes(id));
  if(!places.length)return;
  const id=places[Math.floor(rng()*places.length)];travelVisitor(v,id,'visiting a city attraction');v.nextVisitAt=now()+1800;
 }
 function takePhoto(f,subjectId){
  const s=data(),subject=location(subjectId)||BUILDINGS.find(b=>b.id===subjectId);if(!subject||f.indoors||!f.alive||now()-Number(f.lastCityPhotoAt??-DAY)<1800)return null;
  // A camera is an actual durable purchase, funded by the photographer and paid to city media.
  if(!f.cameraOwned){const price=20*level();if(money(f)<price+(international&&f.kind==='visitor'?f.visitorReservedBudget||190:35)||!transfer(f,price,business('city-media')))return null;f.cameraOwned={model:'compact',purchasedAt:now(),price};remember(f,'camera_purchased',{model:'compact',price});}
  const number=s.nextPhotoId++,quality=cap(.35+Number(f.professionSkills?.photography||0)*.3+(1-Number(raw().weather?.precipitation||0))*.2+rng()*.15,0,1),round=n=>Math.round(n*100)/100;
  const camera={x:round(f.x),y:round(Number(f.y||1.1)+.45),z:round(f.z)};
  let target={x:subject.x,y:Math.min(50,Number(subject.h||BUILDINGS.find(b=>b.id===subjectId)?.h||12)*.55),z:subject.z};
  if(dist(camera,target)<6){const skyline=BUILDINGS.filter(b=>b.h>50&&dist(b,camera)>35).sort((a,b)=>dist(a,camera)-dist(b,camera))[0];if(skyline)target={x:skyline.x,y:Math.min(60,skyline.h*.55),z:skyline.z};else target={x:camera.x+35,y:8,z:camera.z+20};}
  const p={id:`PHOTO-${number}`,photographerId:f.id,photographerName:f.name||f.id,subjectId,subjectName:subject.name||subjectId,at:now(),camera,target,daylightAt:(now()%DAY)/3600,weather:raw().weather?.condition||'clear',quality,kind:'scene-record',rendered:false};
  s.photos.push(p);s.photos=s.photos.slice(-64);s.photoCount++;f.lastCityPhotoAt=now();f.professionSkills||={};f.professionSkills.photography=cap(Number(f.professionSkills.photography||0)+.01,0,1);
  f.happiness=cap(Number(f.happiness||50)+2);remember(f,'photographed_city',{photoId:p.id,subjectId,quality});
  if(quality>.65&&scenery.includes(subjectId))s.reputation=cap(s.reputation+.05,10,95);
  emit('city_photograph',`${f.id} recorded a photograph of ${subjectId}.`,{photoId:p.id,subjectId,photographerId:f.id,recordType:'resident camera pose; pixels rendered on device'});return p;
 }
 function tickClub(clock){
  const s=data(),club=s.club;if(!club)return;
  if(!club.event&&now()>=club.nextAt){
   club.event={id:`PHOTO-WALK-${club.completed+1}`,locationId:'bridge-view',startsAt:now(),endsAt:now()+14400,attendees:[],winnerId:null};club.nextAt=now()+2*DAY;
   emit('community_event','Residents organized a riverbank photo walk and exhibition.',{eventId:club.event.id,locationId:'bridge-view'});
  }
  const e=club.event;if(!e||now()<e.endsAt)return;
  const photos=s.photos.filter(p=>p.at>=e.startsAt&&e.attendees.includes(p.photographerId)).sort((a,b)=>b.quality-a.quality);
  if(photos[0]){
   const winner=actor(photos[0].photographerId);if(winner){const prize=Math.min(25,Math.max(0,Number(raw().treasury.cash||0)));raw().treasury.cash-=prize;winner.money+=prize;e.winnerId=winner.id;remember(winner,'photo_competition_won',{eventId:e.id,prize});}
  }
  s.lastCommunityEvent={...e,attendees:e.attendees.slice()};club.event=null;club.completed++;
 }
 function handleResident(f,clock){
  if(f.airportTaxiWait){needsAndActivities?.(f,clock);payAndFinance?.(f,clock);return true;}
  if(f.airportTaxiDuty&&f.cityService===TAXI_SHIFT){needsAndActivities?.(f,clock);payAndFinance?.(f,clock);return true;}
  if(f.airportDepartureWalk){needsAndActivities?.(f,clock);payAndFinance?.(f,clock);return true;}
  if(f.cityService&&String(f.cityService).startsWith('TAXI-')){
   const id=f.cityService,job=data().taxiJobs.find(j=>j.id===id&&!['complete','cancelled'].includes(j.phase)&&(j.driverId===f.id||j.passengerId===f.id));
   if(!job){f.cityService=null;if(f.taxiJobId===id)f.taxiJobId=null;f.taxiPassenger=false;f.taxiDriver=false;if(!divertedTaxiActor(f)){f.traveling=false;f.routeWaypoints=[];f.action='orphan taxi commitment released';f.actionUntil=0;}return false;}
   if(f.kind!=='visitor'){needsAndActivities?.(f,clock);payAndFinance?.(f,clock);}return true;}
  if(!f.alive||f.kind==='visitor'||f.traveling)return false;
  if(f.action==='calling a city taxi'){
   if(!f.requestedTaxiDestination){const destinations=scenery.filter(id=>location(id)&&dist(f,location(id))>140);f.requestedTaxiDestination=destinations[Math.floor(random(f)*destinations.length)];}
   if(f.requestedTaxiDestination&&requestTaxi(f,f.requestedTaxiDestination)){f.requestedTaxiDestination=null;return true;}
   f.requestedTaxiDestination=null;f.action='taxi unavailable; choosing public transport';f.actionUntil=now()+1800;return false;
  }
  if(f.action==='photographing the city'||f.action==='joining the riverbank photo club'){
   if(!f.photoSession||f.photoSession.locationId!==f.currentLocationId)f.photoSession={locationId:f.currentLocationId,until:now()+1800};
   if(now()>=f.photoSession.until){f.photoSession=null;f.action='finished a photography outing';f.actionUntil=now();return false;}
   takePhoto(f,f.currentLocationId);
   const e=data().club.event;if(e&&e.locationId===f.currentLocationId&&!e.attendees.includes(f.id)&&e.attendees.length<24){e.attendees.push(f.id);f.loneliness=cap(f.loneliness-8);remember(f,'photo_club_meeting',{eventId:e.id,with:e.attendees.filter(id=>id!==f.id).slice(-3)});}
   f.actionUntil=f.photoSession.until;return false;
  }
  return false;
 }
 function addChoices(f,clock,add){
  if(f.kind==='visitor'||!f.alive||f.ageYears<12||f.energy<30||f.hunger>75)return;
  if(clock.hour>=7&&clock.hour<21&&Number(raw().weather?.precipitation||0)<.5){
   const nearest=scenery.filter(id=>location(id)&&!BUILDINGS.some(b=>b.id===id)&&id!=='rooftop'&&!isUnavailable(id,f)).sort((a,b)=>dist(f,location(a))-dist(f,location(b)))[0];
   if(nearest&&money(f)>(f.cameraOwned?35:55)*level())add(nearest,'photographing the city',12+f.stress*.35+Number(f.traits?.ambition||.5)*15+Number(f.professionSkills?.photography||0)*25);
  }
  const event=data().club.event;
  if(event&&event.endsAt>now())add(event.locationId,'joining the riverbank photo club',32+f.loneliness*.5+Number(f.traits?.sociability||.5)*20);
  if(money(f)>350&&f.ageYears>=18&&Number(f.traits?.thrift||.5)<.45&&f.currentLocationId&&location(f.currentLocationId)&&clock.hour>=7&&clock.hour<21&&!f.vehicle)add(f.currentLocationId,'calling a city taxi',8+f.stress*.25);
 }
 function airportAdmissionCapacity(){
  const s=data(),active=s.visitors.filter(occupiesVisitorSlot).length,allPresent=s.visitors.filter(v=>v.alive&&!v.departed).length;
  const rooms=roomHotels(COUNTRY_IDS.hansdrex)
   .reduce((sum,h)=>sum+Math.max(0,h.capacity-Object.keys(h.rooms).length),0);
  return Math.max(0,Math.min(MAX_VISITORS-active,COMBINED_CAP-residents().length-allPresent,rooms));
 }
 function reserveManifest(flight){
  const count=MIN_VISITOR_PASSENGERS,existing=flight.arrivalPassengerIds?.length||0;
  if(existing>=count)return true;
  if(!createVisitor||airportAdmissionCapacity()<count-existing)return false;
  const start=data().nextVisitorId;
  const seeds=Array.from({length:count-existing},(_,index)=>createVisitor(`Visitor ${start+index}`,start+index));
  if(seeds.some(seed=>!seed?.brain?.id))return false;
  flight.arrivingGuests=count;flight.kind='passenger';flight.arrivalPassengerIds||=[];
  if(now()>flight.parkedAt)flight.disembarkAt=now();
  for(let index=existing;index<count;index++){
   const visitor=spawnVisitor({flightId:flight.id,airportId:flight.airportId||'city',inboundFlight:true,arrivalIndex:index,preparedVisitor:seeds[index-existing]});
   if(!visitor)throw new Error('Reserved airport manifest lost its hotel or admission capacity');
   flight.arrivalPassengerIds.push(visitor.id);
  }
  flight.arrivalCompleteAt=visitorArrivalCompleteAt(flight,count,Number(raw().timeScale||120));
  return true;
 }
 function queueAircraft(guests,airportId='city',departing=[]){
  if(guests>0&&libertyVisitorHandoverRequested(raw()))return false;
  const traffic=data().airportTraffic;
  if(guests>0&&airportAdmissionCapacity()<MIN_VISITOR_PASSENGERS)return false;
  const sector=AIRPORT_SECTORS[Math.floor(rng()*AIRPORT_SECTORS.length)];
  const direction=sector==='east'?-1:sector==='west'?1:rng()<.5?-1:1;
  const flight={id:`${airportId==='city'?'HCA':'NCA'}-${traffic.nextFlightId++}`,airportId,sector,direction,
   carrierId:HANSDREX_AIRLINE.id,carrierName:HANSDREX_AIRLINE.name,oneWayFare:HANSDREX_AIRLINE.oneWayFare,
   arrivingGuests:guests>0?MIN_VISITOR_PASSENGERS:0,unloaded:false,passengerIds:[],
   kind:guests>0?'passenger':'ferry',arrivalPassengerIds:guests>0?undefined:[],
   boardAt:null,outboundAt:null,exitAt:null};
  if(departing.length){flight.preboarding=true;flight.departurePathVersion=2;flight.boardingStartedAt=now();flight.passengerIds=departing.map(v=>v.id);flight.departureEntrances={};for(const [index,v]of departing.entries()){const entry=airportDepartureEntranceFor(v);if(entry)flight.departureEntrances[index]=entry;else{const terminal=airportGroundDepartureTerminalFor(v);if(terminal)(flight.departureGroundTerminals||={})[index]=terminal;}}}
  if(!reserveAircraft(flight,now()+180))return false;
  traffic.flights.push(flight);
  if(departing.length)for(const visitor of departing){visitor.airportFlightId=flight.id;visitor.action='checking in ahead of the arriving return aircraft';delete visitor.airportDepartureEntrance;}
  if(guests>0&&!reserveManifest(flight)){traffic.flights=traffic.flights.filter(f=>f!==flight);return false;}
  // The aircraft rotates after its ten passengers have left the stairs. Their
  // walk through immigration continues independently of the parked aircraft.
  return true;
 }
 function airportClosed(){
  const weather=raw().weather||{};
  return weather.condition==='thunderstorm'||Number(weather.precipitation||0)>=.7||Number(weather.wind||0)>.72;
 }
 function airportFlights(airportId,except){
  const flights=[...data().airportTraffic.flights,...raceFlights()].filter(f=>f!==except&&(f.airportId||'city')===airportId);
  for(const plane of raw().nationalServices?.aircraft||[])if(plane.airportId===airportId&&plane.flight)flights.push({inboundAt:plane.flight.departure,parkedAt:plane.flight.arrival,outboundAt:null,exitAt:null});
  return flights;
 }
 function runwaySlot(time,duration,airportId,except){
  if(duration===OUTBOUND_SECONDS&&except?.runwayId)return visitorRunwaySlot(time,duration,airportFlights(airportId,except),airportId,except.runwayId);
  const reservation=visitorRunwayReservation(time,duration,airportFlights(airportId,except),airportId);
  if(except)except.runwayId=reservation.runwayId;
  return reservation.at;
 }
 function scheduleTurnaround(flight,otherFlights=airportFlights(flight.airportId||'city',flight),freshBooking=false){
  if(!freshBooking&&!airportPlanningTurn(raw(),flight)){if(!Number.isFinite(flight.outboundAt))holdAirportDeparture(flight,now(),'dispatch');return false;}
  const count=Number(flight.arrivingGuests||0),stairs=count?visitorStairsClearAt(flight,count,Number(raw().timeScale||120)):flight.parkedAt;
  const assigned=(flight.passengerIds||[]).length,boarded=(flight.passengerIds||[]).some(id=>data().visitors.some(v=>v.id===id&&v.onPlane&&v.airportFlightId===flight.id));
  const departing=flight.landingPriorityAt!=null&&!boarded?0:assigned;
  if(flight.departurePathVersion==null&&!(departing&&Number.isFinite(flight.boardingStartedAt)))flight.departurePathVersion=2;
  // Seats are a capacity, never a dispatch requirement. Empty arriving aircraft
  // must not reserve ten hypothetical upstairs check-in walks at the stand.
  flight.boardingStartedAt=flight.boardingStartedAt??(flight.preboarding?flight.boardingStartedAt??now():departing?Math.max(now()+720,flight.parkedAt+1000,Number(stairs||flight.parkedAt)+600):Math.max(now()+120,flight.parkedAt+600,Number(stairs||flight.parkedAt)+120));
  const earliest=Math.max(now()+120,Number(stairs||flight.parkedAt)+120,emptyAircraftDeadline(flight));
  planGateDeparture(flight,earliest,[...otherFlights,flight]);
  flight.boardAt=flight.terminalId?visitorDepartureCompleteAt(flight,assigned,Number(raw().timeScale||120)):flight.outboundAt-420;flight.exitAt=flight.outboundAt+visitorFlightDuration(flight,true);
  flight.expectedStandReleaseAt=flight.standReleasedAt=flight.outboundAt+visitorStandReleaseSeconds(flight);
  flight.turnaroundVersion=1;flight.gateTurnaroundVersion=GATE_TURNAROUND_VERSION;
 }
 function rescheduleArrival(flight,earliest){
  if(!reserveAircraft(flight,earliest))return false;
  if(flight.arrivalPassengerIds?.length)flight.arrivalCompleteAt=visitorArrivalCompleteAt(flight,flight.arrivalPassengerIds.length,Number(raw().timeScale||120));
  return true;
 }
 function reserveAircraft(flight,earliest){
  const freshBooking=flight.inboundAt==null;
  if(!freshBooking&&!airportPlanningTurn(raw(),flight))return false;
  const airport=flight.airportId||'city',all=airportFlights(airport,flight),urgent=Boolean(flight.arrivalHold),others=urgent?urgentArrivalFlights(all,now()):all;
  let stay=21600,terminalLock=flight.preparedTerminalId;
  for(let tries=0;tries<40;tries++){
   const reservation=visitorStandReservation(earliest,others,airport,stay,{...flight,preparedTerminalId:terminalLock,motionVersion:2});if(!reservation)return false;
   const candidate={...flight,...(urgent?{landingPriorityAt:now()}:{}),arrivalPathVersion:flight.arrivalPathVersion??(flight.inboundAt==null?2:1),motionVersion:2,inboundAt:reservation.at,parkedAt:reservation.at+reservation.duration,runwayId:reservation.runwayId,
    standId:reservation.stand.id,arrivalStand:reservation.stand,terminalId:airport==='city'?airportTerminalForStand(reservation.stand).id:undefined,outboundAt:null,boardAt:null,exitAt:null};
   if(flight.preboarding&&airport==='city'){terminalLock||=candidate.terminalId;candidate.preparedTerminalId=terminalLock;}
   scheduleTurnaround(candidate,others,freshBooking);
   if(flight.preboarding&&!urgent){const ready=visitorDepartureCompleteAt({...candidate,preboarding:false},candidate.passengerIds.length,Number(raw().timeScale||120));if(candidate.parkedAt<ready-600){earliest=Math.max(earliest,ready-600-reservation.duration);continue;}}
   const actualStay=candidate.expectedStandReleaseAt-candidate.parkedAt;
   if(actualStay>stay){stay=actualStay;continue;}
   Object.assign(flight,candidate);delete flight.arrivalHold;return true;
  }
  return false;
 }
 function updateAirport(){
  const s=data(),traffic=s.airportTraffic,time=now(),closed=airportClosed();
  const previous=Number(s.lastTickAt??time);
  for(const f of traffic.flights){
   upgradeAirportArrivalExits(f,time,Number(f.arrivingGuests||0),Number(raw().timeScale||120));
   // Upgrade a scheduled legacy 1–3 guest service before it reaches the runway.
   // Existing people and completed arrivals are never regenerated.
   if(!libertyVisitorHandoverRequested(raw())&&!f.unloaded&&(f.arrivalPassengerIds?.length||0)<MIN_VISITOR_PASSENGERS&&f.arrivingGuests>0&&!reserveManifest(f)){
    rescheduleArrival(f,time+900);continue;
   }
   if(arrivalNeedsReclearance(f,time))holdAirportArrival(f,time,visitorAircraftPose(time,f));
   if(f.arrivalHold){
    holdAirportArrival(f,time);
    if(!closed)rescheduleArrival(f,time+900);
    continue;
   }
   if(!f.unloaded&&!Number.isFinite(f.touchdownAt)&&time>=f.inboundAt&&previous<f.inboundAt+visitorTouchdownSeconds(f)){
    const pose=visitorAircraftPose(Math.max(f.inboundAt,previous),f);
    if(closed){
     holdAirportArrival(f,time,pose,'weather');continue;
    }
    if(priorityArrivalConflict(f,airportFlights(f.airportId||'city',f),time)){
     holdAirportArrival(f,time,pose);rescheduleArrival(f,time+900);continue;
    }
   }
   if(time>=f.inboundAt+visitorTouchdownSeconds(f))f.touchdownAt??=f.inboundAt+visitorTouchdownSeconds(f);
   const previousStand=f.arrivalStand;
   if(resolveVisitorTaxiStand(f,airportFlights(f.airportId||'city',f),time)){
    rerouteAirportBoarding(raw(),f,previousStand,s.visitors);
    if(f.taxiHold)holdAirportDeparture(f,time,'taxi-stand');else scheduleTurnaround(f,airportFlights(f.airportId||'city',f));
   }
   if(f.taxiHold)continue;
   // Saved empty aircraft keep their real parked pose, but get a fresh, finite
   // takeoff clearance instead of waiting out an obsolete full-manifest timer.
   // Never rewrite a passenger's accepted boarding walk or a taxiing departure.
   if(!closed&&!f.departureHold&&!f.aircraftGone&&time>=f.parkedAt&&f.gateTurnaroundVersion!==GATE_TURNAROUND_VERSION&&(f.outboundAt==null||time<f.outboundAt))scheduleTurnaround(f);
   if(closed&&f.outboundAt!=null&&time>=f.outboundAt&&previous<f.outboundAt)holdAirportDeparture(f,time);
   if(f.departureHold&&!f.taxiHold&&time>=f.parkedAt&&!closed){
    const count=f.passengerIds?.length||0,stairs=visitorStairsClearAt(f,Number(f.arrivingGuests||0),Number(raw().timeScale||120))+120;
    const ready=count?visitorDepartureCompleteAt(f,count,Number(raw().timeScale||120))+600:stairs;
    resumeAirportDeparture(raw(),f,airportFlights(f.airportId||'city',f),Math.min(ready,emptyAircraftDeadline(f)));
   }
   if(!f.landedAt&&time>=f.parkedAt){f.landedAt=time;traffic.landed++;}
   let allOffPlane=true;
   for(const [index,id] of (f.arrivalPassengerIds||[]).entries()){
    const visitor=s.visitors.find(v=>v.id===id&&v.alive&&!v.departed);
    if(!visitor||visitor.immigrationClearedAt!=null)continue;
    const pose=visitorArrivalPose(time,f,index,Number(raw().timeScale||120));
    if(!pose){allOffPlane=false;continue;}
    const oldX=visitor.x,oldZ=visitor.z;
    Object.assign(visitor,{x:pose.x,y:pose.y,z:pose.z,indoors:pose.indoors,onPlane:pose.onPlane,
     transitMode:pose.onPlane?'airplane':'walk',visitorPhase:pose.onPlane?'inbound-flight':'airport-arrival',
     traveling:!pose.onPlane&&pose.phase!=='complete',airportMotion:visitorArrivalMotion(time,f,index,Number(raw().timeScale||120)),
     action:pose.phase==='disembarking'?'walking down the aircraft boarding stairs':pose.phase==='apron'?'walking across the apron to the terminal':pose.phase==='immigration'?'clearing airport immigration':'arriving on an international flight',
     vx:pose.x-oldX,vz:pose.z-oldZ,motionSpeed:1.8,routeIndex:0,
     routeWaypoints:pose.next?[{x:pose.next.x,y:pose.next.y,z:pose.next.z,mode:'walk'}]:[]});
    visitor.movementTrace=[...(visitor.movementTrace||[]),{x:visitor.x,y:visitor.y,z:visitor.z,t:time}].slice(-8);
    if(pose.onPlane)allOffPlane=false;
    if(pose.phase==='complete')completeAirportArrival(visitor,visitorArrivalTerminalId(f,index));
   }
   if(!f.unloaded&&time>=f.parkedAt&&allOffPlane)f.unloaded=true;
   if(!closed&&!f.departureHold&&time>=f.parkedAt){
    const stairs=visitorStairsClearAt(f,Number(f.arrivingGuests||0),Number(raw().timeScale||120))+120;
    const ready=Math.max(emptyAircraftDeadline(f),stairs);
    prioritizeGroundDeparture(raw(),f,airportFlights(f.airportId||'city',f),ready);
   }
   if(f.boardAt==null||time<(f.terminalId?f.boardingStartedAt:f.boardAt)&&(f.outboundAt==null||time<f.outboundAt))continue;
   const pose=visitorAircraftPose(time,f);
   for(const [index,id] of f.passengerIds.entries()){
    const visitor=s.visitors.find(v=>v.id===id&&v.alive&&!v.departed);
    if(!visitor||visitor.airportFlightId!==f.id)continue;
    if(visitor.ambulanceDuty||visitor.onAmbulance||!visitor.onPlane&&visitor.visitorPhase!=='boarding'&&!atAirport(visitor)){
     Object.assign(visitor,{airportFlightId:null,onPlane:false,visitorPhase:'departing'});
     continue;
    }
    if(f.outboundAt!=null&&time>=f.outboundAt&&!visitor.onPlane){Object.assign(visitor,{airportFlightId:null,visitorPhase:'airport-recovery',phase:'stranded',airportRecovery:true,missedReturnFlightId:f.id,traveling:false,airportMotion:null,action:'returning for the next flight after the thirty-minute aircraft turnaround'});continue;}
    const boarding=f.terminalId?visitorBoardingPose(time,f,index,Number(raw().timeScale||120)):null;
    if(boarding&&!boarding.onPlane&&!visitor.onPlane){
     Object.assign(visitor,boarding,{onPlane:false,indoors:boarding.y>2,visitorPhase:'boarding',transitMode:'walk',traveling:true,currentLocationId:null,
      airportMotion:visitorBoardingMotion(time,f,index,Number(raw().timeScale||120)),action:'upstairs check-in and walking to the departure gate'});continue;
    }
    if(!visitor.onPlane&&international&&!chargeHansdrexFare(raw(),visitor,'outbound',{reference:f.id})){
     Object.assign(visitor,{airportFlightId:null,visitorPhase:'airport-recovery',phase:'stranded',airportRecovery:true,missedReturnFlightId:f.id,action:'walking back for a funded replacement return ticket'});continue;
    }
    if(f.exitAt!=null&&time>=f.exitAt){depart(visitor);continue;}
    visitor.onPlane=true;visitor.indoors=true;visitor.visitorPhase='return-flight';visitor.airportMotion=null;visitor.traveling=false;
    visitor.transitMode='airplane';visitor.action=f.departureHold?'waiting aboard for airport reopening':time<f.outboundAt?'boarded at the international stand':'flying out of Hansdrex';
    if(pose)Object.assign(visitor,{x:pose.x,y:pose.y,z:pose.z});
   }
   if(f.exitAt!=null&&time>=f.exitAt){f.aircraftGone=true;if(!f.departureCounted){traffic.departed++;f.departureCounted=true;}}
  }
  traffic.flights=traffic.flights.filter(f=>f.exitAt==null||time<f.exitAt||(f.arrivalPassengerIds||[]).some(id=>s.visitors.some(v=>v.id===id&&v.alive&&!v.departed&&v.immigrationClearedAt==null)));
  if(closed)return;
  const waiting=s.visitors.filter(v=>v.alive&&!v.departed&&!libertyVisitorHandoverHolding(raw(),v)&&v.visitorPhase==='airport-wait'&&!v.airportFlightId&&!v.ambulanceDuty&&!v.onAmbulance&&atAirport(v)&&(!international||v.visitorMedicalException||v.travelGoals?.every(id=>v.travelGoalsCompleted?.includes(id))))
   .sort((a,b)=>a.airportQueuedAt-b.airportQueuedAt);
  for(const f of traffic.flights){
   if(!f.unloaded||f.aircraftGone)continue;
   if(f.departureHold)continue;
   if(f.outboundAt==null)scheduleTurnaround(f);
   if(time>=(f.terminalId?f.boardingStartedAt:f.outboundAt))continue;
   f.passengerIds||=[];
   const seats=Math.max(0,HANSDREX_AIRLINE.seats-f.passengerIds.length);
   const passengers=waiting.filter(v=>departurePort(v).id===(f.airportId||'city')&&(!international||v.returnFarePaid||money(v)>=hansdrexReturnFare(v))).slice(0,seats);
   if(passengers.length&&!f.preboarding&&visitorDepartureCompleteAt({...f,departurePathVersion:2,boardingStartedAt:Math.max(time+720,Number(f.boardingStartedAt||0))},passengers.length,Number(raw().timeScale||120))+600>emptyAircraftDeadline(f))continue;
   for(const v of passengers){const i=waiting.indexOf(v);if(i>=0)waiting.splice(i,1);}
   f.passengerIds.push(...passengers.map(v=>v.id));
   for(const v of passengers){captureAirportDepartureEntrance(f,v,f.passengerIds.indexOf(v.id));v.airportFlightId=f.id;v.action=`waiting to board ${f.id}`;}
   // Only an actual booking can lengthen this still-open boarding window.
   // Partial manifests depart too; nobody waits for the last seat to sell.
   if(passengers.length)scheduleTurnaround(f);
  }
  // A return flight can operate even when all hotel rooms are occupied.
  for(const airport of ['city','north']){const passengers=waiting.filter(v=>departurePort(v).id===airport).slice(0,HANSDREX_AIRLINE.seats);if(passengers.length)queueAircraft(0,airport,passengers);}
 }
 function tick(gameSeconds,clock){
  init();const s=data(),dt=Math.max(0,Number(gameSeconds||0));
  tickTaxiStaff(dt);
  tickTaxis(dt);
  tickAirportTaxiQueue(dt);
  for(const v of s.visitors)tickVisitor(v,clock,dt);
  updateAirport();
  // Retain whole people who leave while the requested handover is draining.
  // A later deferral must not make the next legacy tick erase those brains.
  if(libertyVisitorHandoverRequested(raw()))for(const v of s.visitors)if(v.departed)v.handoverArchivePending=true;
  s.visitors=s.visitors.filter(v=>!v.departed||v.handoverArchivePending);
  if(!libertyVisitorHandoverRequested(raw())&&now()>=s.nextArrivalAt){
   // Ordinary holidays enter Hansdrex. North's inbound foreign demand is the
   // separately booked, same-day Grand Prix cohort, about one quarter of charters.
   const airport='city',capacity=airportAdmissionCapacity(),pending=Number(s.pendingArrivalDemand||0)>=MIN_VISITOR_PASSENGERS;
   if(!airportClosed()&&capacity>=MIN_VISITOR_PASSENGERS&&(pending||rng()<.35+s.reputation/140)&&queueAircraft(MIN_VISITOR_PASSENGERS,airport)){
    s.lastArrivalAirportId=airport;if(pending)s.pendingArrivalDemand-=MIN_VISITOR_PASSENGERS;
   }
   s.nextArrivalAt=now()+(s.pendingArrivalDemand>0?450:Math.round((7200+rng()*12600)*(1.4-s.reputation/140)/2));
  }
  tickClub(clock);s.lastTickAt=now();
 }
 function snapshot(){
  const s=data(),airport=s.airportTraffic;return {
   airportTraffic:airport?{flights:[...airport.flights,...raceFlights()],airline:hansdrexAirlineSummary(raw()),landed:airport.landed,departed:airport.departed,waiting:s.visitors.filter(v=>v.visitorPhase==='airport-wait').length}:undefined,
   capacity:MAX_VISITORS,tourism:tourism.snapshot(),totalArrivals:s.totalArrivals,totalDepartures:s.totalDepartures,reputation:Math.round(s.reputation*10)/10,
   externalInflow:s.externalInflow,externalOutflow:s.externalOutflow,visitorFatalities:Number(s.visitorFatalities||0),hotelRooms:Object.values(s.hotels).map(h=>({id:h.id,capacity:h.capacity,occupied:Object.keys(h.rooms).length})),
   taxiCompleted:s.taxiCompleted,taxiRevenue:s.taxiRevenue,taxiCancelled:s.taxiCancelled,
   taxiJobs:s.taxiJobs.filter(j=>!['complete','cancelled'].includes(j.phase)).map(j=>({id:j.id,driverId:j.driverId,passengerId:j.passengerId,destinationId:j.destinationId,phase:j.phase,fare:j.fare,x:actor(j.driverId)?.x,y:actor(j.driverId)?.y,z:actor(j.driverId)?.z})),
   visitors:s.visitors.filter(v=>v.alive&&!v.departed).map(v=>({citizenshipCountryId:v.citizenshipCountryId,originCountryId:v.originCountryId,entryAirportId:v.entryAirportId,departureAirportId:v.departureAirportId,travelGoals:v.travelGoals,travelGoalsCompleted:v.travelGoalsCompleted,siteCountryVisits:v.siteCountryVisits,countryPresence:v.countryPresence,id:v.id,name:v.name,kind:'visitor',arrivalFlightId:v.arrivalFlightId,airportFlightId:v.airportFlightId,visitorPhase:v.visitorPhase,alive:true,ageYears:v.ageYears,generation:v.generation,sex:v.sex,x:v.x,y:v.y,z:v.z,vx:v.vx,vz:v.vz,money:v.money,savings:v.savings,action:v.action,traveling:v.traveling,indoors:v.indoors,sleeping:v.sleeping,onTrain:v.onTrain,onPlane:v.onPlane,transitMode:v.transitMode,metroLineId:v.metroLineId,heliPassenger:Boolean(v.heliPassenger),heliTourStartedAt:v.heliTourStartedAt,heliTourUntil:v.heliTourUntil,taxiPassenger:v.taxiPassenger,currentLocationId:v.currentLocationId,targetLocationId:v.targetLocationId,movementTrace:(v.movementTrace||[]).slice(-8),motion:v.airportMotion||(v.traveling&&!v.onTrain?{at:now(),speed:Number(v.motionSpeed||Math.hypot(v.vx,v.vz)||2.5),mode:v.transitMode,blocked:Number(v.trafficHoldUntil||0)>now(),points:(v.routeWaypoints||[]).slice(v.routeIndex||0,(v.routeIndex||0)+8).filter(p=>p.mode===v.transitMode).map(p=>({x:p.x,y:p.y??1.1,z:p.z}))}:null),health:v.health,hunger:v.hunger,energy:v.energy,stress:v.stress,happiness:v.happiness,excitement:v.excitement,loneliness:v.loneliness,children:[],parents:[],homeId:v.hotelId,hotelId:v.hotelId,departAt:v.departAt,brainId:v.brain.id})),
   photoCount:s.photoCount,photos:s.photos.slice(-16),communityEvent:s.club.event||s.lastCommunityEvent||null};
 }
  return {init,tick,handleResident,addChoices,snapshot,visitors:()=>data().visitors.filter(v=>v.alive&&!v.departed),spawnVisitor,reserveRoom,reserveEventRoom,releaseEventRoom,visitEventAttraction,requestTaxi,requestAirportTaxi,finishTaxi,takePhoto,depart,queueAircraft};
}
