import {regionalAircraftVisibleUntil} from './regional-empty-rotation.mjs';
import {airportTerminalForStand} from './airport-campus.mjs';
import {createIslandAirCargo} from './island-air-cargo.mjs';
import {MAIN_SCHOOL_IDS} from './education-map.mjs';
import {ISLAND} from './city-map.mjs';
import {COUNTRY_AIRPORTS,COUNTRY_IDS,HAWAII_APARTMENTS,NORTH_SPORTS_PARK,countryAt} from './country-map.mjs';
import {AVIATION,airportById,nextRegionalFlight,regionalFlightPath,flightPose,tourismFares,scheduledAircraftFlights,isScheduledIslandFlight} from './aviation.mjs';
import {visitorArrivalPose,visitorArrivalMotion,visitorRunwaySlot,visitorDeparturePath,visitorDepartureCompleteAt,visitorBoardingPose,visitorBoardingMotion,airportDepartureEntranceFor,captureAirportDepartureEntrance} from './visitor-aviation.mjs';
const DAY=86400,wallet=f=>Math.max(0,Number(f.money||0))+Math.max(0,Number(f.savings||0));
const SPORTS_STOP_SECONDS=3600;
const STUDY_NIGHTS=2,STUDY_TUITION=15,STUDY_COOLDOWN=18*DAY;
const STUDY_ACTION='applying for exchange at ';
const RACE_ACTION='booking a North City Grand Prix flight';
const eligibleStudent=f=>f.alive&&f.kind!=='visitor'&&f.citizenshipCountryId===COUNTRY_IDS.north&&f.ageYears>=16&&f.ageYears<35&&!f.publicServiceRole&&!f.facilityEmployment&&!f.businessId&&!f.nationalServiceDuty&&!f.civicDuty;

function sportsDestination(id){
  let key=0;
  for(const digit of String(id))key=(key*31+digit.charCodeAt(0))>>>0;
  return NORTH_SPORTS_PARK.activities[key%NORTH_SPORTS_PARK.activities.length];
}
const hotelFor={city:'hotel',north:'north-hotel',island:'island-resort'};

/** Quote the actual return fare, both entry visas and protected essential cash. */
export function regionalJourneyBudget(person,toId,{priceLevel=1}={}){
 const from=COUNTRY_AIRPORTS.find(p=>p.countryId===countryAt(person)),to=airportById(toId);
 if(!from||!to||from.id===to.id)return {affordable:false,cost:0,visaReserve:0,required:Infinity,from:from?.id||null,to:to?.id||null};
 const fares=tourismFares(priceLevel),cost=fares.roundTrip+fares.resortNight,viaHans=from.id==='north'&&to.id==='island'||from.id==='island'&&to.id==='north',visaReserve=(person.citizenshipCountryId===to.countryId?0:50)+(person.citizenshipCountryId===from.countryId?0:50)+(viaHans&&person.citizenshipCountryId!==COUNTRY_IDS.hansdrex?100:0),required=cost+visaReserve+80;
 return {affordable:wallet(person)>=required,cost,visaReserve,required,from:from.id,to:to.id};
}


/** Paid manifests and journeys share the existing world and existing residents. */
export function createRegionalAviationSystem({world,startJourney,moveFly,aviationAdmission,requestAirClearance,schoolOpen=()=>false,schoolAccepting=schoolOpen,studyAtSchool=()=>false,raceOffer=()=>null,attendRace=()=>false,weatherDanger=()=>0,needsAndActivities=()=>{},payAndFinance=()=>{},emit=()=>{},remember=()=>{}}){
 const raw=()=>world(),now=()=>Number(raw().simulationAgeSeconds||0),people=()=>[...(raw().flies||[]),...(raw().cityVisitors?.visitors||[])];
 const data=()=>raw().regionalAviation||={version:1,ticketsSold:0,completedTrips:0,cancellations:0,flightsOperated:[],history:[],revenue:0,northSportsVisits:0};
 const account=id=>{raw().businesses||={};return raw().businesses[id]||={cash:0,inventory:0,sector:'air-transport'};};
 const occupancy=flight=>people().filter(f=>f.alive&&[f.countryAirTrip?.outbound?.id,f.countryAirTrip?.inbound?.id,f.airTrip?.outbound?.id,f.airTrip?.inbound?.id].includes(flight.id)).length;
 function charge(f,amount,to){if(wallet(f)<amount)return false;const cash=Math.min(f.money||0,amount);f.money=Number(f.money||0)-cash;f.savings=Number(f.savings||0)-(amount-cash);to.cash+=amount;f.expensesLifetime=Number(f.expensesLifetime||0)+amount;raw().totalTransactions=Number(raw().totalTransactions||0)+1;return true;}
 function clearLeg(flight,operatorCountryId){
  // Authorize the actual circuit, including the Hansdrex airspace between North
  // and Hawaii; an unrelated country must not close a route it never crosses.
  const route=regionalFlightPath(flight)||[],countries=[...new Set(route.map(p=>countryAt({x:p[0],z:p[2]})))];
  return !requestAirClearance||requestAirClearance({flightId:flight.id,operatorCountryId,fromAirportId:flight.from,toAirportId:flight.to,countries,kind:'commercial'}).allowed;
 }
 const cargo=createIslandAirCargo({world,emit,mayDepart:flight=>weatherDanger()<=.3&&clearLeg(flight,COUNTRY_IDS.hansdrex)});
 function hotels(){raw().cityVisitors||={visitors:[],hotels:{}};raw().cityVisitors.hotels||={};return raw().cityVisitors.hotels;}
 function init(){data();cargo.init();for(const id of ['regional-air','regional-flight-escrow'])account(id);return data();}
 function availableSeat(flight,except){return occupancy(flight)-(except?.countryAirTrip&&[except.countryAirTrip.outbound.id,except.countryAirTrip.inbound.id].includes(flight.id)?1:0)<AVIATION.seats;}
 function departurePlan(flight,boardingStartedAt){
  if(flight.from!=='city'||!(flight.motionVersion>=2))return null;
  const stand=airportById('city').stands.at(-1);
  return {...flight,departurePathVersion:2,airportId:'city',standId:stand.id,arrivalStand:stand,terminalId:airportTerminalForStand(stand).id,boardingStartedAt,parkedAt:boardingStartedAt,outboundAt:flight.departure,exitAt:flight.arrival};
 }
 function nextReadyFlight(at,from,to,minimumLead=AVIATION.checkInSeconds){
  let flight=nextRegionalFlight(at,from,to,minimumLead);if(!flight)return null;
  const plan=departurePlan(flight,at);
  if(plan){const readyAt=visitorDepartureCompleteAt(plan,AVIATION.seats,raw().timeScale||120)+60+(AVIATION.seats-1)*36;if(flight.departure<readyAt)flight=nextRegionalFlight(readyAt,from,to,0);}
  for(let i=0;flight&&i<24;i++){
   const conflict=people().some(person=>person.alive&&[person.countryAirTrip?.outbound,person.countryAirTrip?.inbound,person.airTrip?.outbound,person.airTrip?.inbound].some(leg=>leg&&leg.from===from&&leg.id!==flight.id&&Math.abs(leg.departure-flight.departure)<10800));
   if(!conflict)return flight;flight=nextRegionalFlight(flight.departure+1,from,to,0);
  }
  return flight;
 }
 function boardingLead(flight,at=now()){
  const plan=departurePlan(flight,at);return plan?visitorDepartureCompleteAt(plan,AVIATION.seats,raw().timeScale||120)-at+600:AVIATION.checkInSeconds;
 }
 function standFor(flight,airportId){const port=airportById(airportId);return port.id==='city'&&flight.motionVersion===1?port.stands[7]:port.stands.at(-1);}
 function activeFlights(at){
  const flights=new Map(scheduledAircraftFlights(at).map(f=>[f.id,f]));
  for(const person of people())if(person.alive)for(const flight of [person.countryAirTrip?.outbound,person.countryAirTrip?.inbound,person.airTrip?.outbound,person.airTrip?.inbound])if(flight&&at>=flight.departure&&at<=flight.arrival+24000&&at<=regionalAircraftVisibleUntil(flight))flights.set(flight.id,flight);
  return [...flights.values()];
 }
 function atStand(flight,at,airportId){
  const port=at>=flight.arrival?flight.to:flight.from;if(port!==airportId)return false;
  const pose=flightPose(at,flight),stand=standFor(flight,port);return pose.y<6&&Math.hypot(pose.x-stand.x,pose.z-stand.z)<8;
 }
 function groundAircraft(airportId,at=now()){
  const active=activeFlights(at).filter(f=>atStand(f,at,airportId)).sort((a,b)=>(at>=a.arrival?a.arrival:a.departure)-(at>=b.arrival?b.arrival:b.departure)||a.id.localeCompare(b.id));
  if(active.length)return active[0];
  const upcoming=new Map();
  for(const person of people())if(person.alive){const trip=person.countryAirTrip;if(!trip)continue;for(const key of ['outbound','inbound']){const flight=trip[key];if(flight?.from===airportId&&flight.departure>at&&trip[`${key}Boarding`]?.id===flight.id)upcoming.set(flight.id,flight);}}
  return [...upcoming.values()].sort((a,b)=>a.departure-b.departure||a.id.localeCompare(b.id))[0]||null;
 }
 function departureWalk(plan,index){
  const path=visitorDeparturePath(plan,index,raw().timeScale||120),gateIndex=path.findIndex(p=>p.stage==='departure-concourse');if(gateIndex<0)return {path,gateIndex};
  const gate=path[gateIndex],delay=Math.max(0,plan.departure-60-(AVIATION.seats-1-index)*36-path.at(-1).at),result=path.slice(0,gateIndex+1);
  if(delay>0)result.push({...gate,at:gate.at+delay});
  result.push(...path.slice(gateIndex+1).map(p=>({...p,at:p.at+delay})));return {path:result,gateIndex};
 }
 function pathPoseAt(path,at){
  if(at<=path[0].at)return path[0];if(at>=path.at(-1).at)return path.at(-1);
  const i=path.findIndex(p=>p.at>at),a=path[i-1],b=path[i],u=(at-a.at)/Math.max(1,b.at-a.at);return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u};
 }
 function book(f,toId,{staySeconds=DAY,hotelId,studySchoolId,race=false,visitAirportId=null}={}){
  init();const from=COUNTRY_AIRPORTS.find(p=>p.countryId===countryAt(f)),to=airportById(toId);
  const upperEntrance=from?.id==='city'&&airportDepartureEntranceFor(f);
  if(!f.alive||f.countryAirTrip||f.airTrip||f.onPlane||f.onTrain||f.traveling||f.fireEngineDuty||f.ambulanceDuty||f.publicServiceDuty||f.industrialFreightDuty||f.cityService||f.taxiJobId||f.urbanTask||!from||!to||from.id===to.id||f.currentLocationId!==from.locationId||!upperEntrance&&Math.hypot(f.x-from.terminal.x,f.z-from.terminal.z)>55||weatherDanger()>.3)return false;
  if(studySchoolId&&(!eligibleStudent(f)||from.id!=='north'||to.id!=='city'||!MAIN_SCHOOL_IDS.includes(studySchoolId)||now()-Number(f.lastExchangeAt??-STUDY_COOLDOWN)<STUDY_COOLDOWN))return false;
  if(!nextRegionalFlight(now(),from.id,to.id))return false;
  if(visitAirportId&&!(from.id==='island'&&to.id==='city'&&visitAirportId==='north'))return false;
  const raceEvent=race&&to.id==='north'?raceOffer(f):null;
  if(race&&!raceEvent)return false;
  const nights=studySchoolId?STUDY_NIGHTS:1;
  if(studySchoolId)staySeconds=STUDY_NIGHTS*DAY;
  const outbound=nextReadyFlight(now(),from.id,to.id),inbound=nextReadyFlight(outbound.arrival+Math.max(7200,staySeconds),to.id,from.id,0),fares=tourismFares(raw().centralBank?.priceLevel),defaultHotel=hotelId||(from.id==='city'&&to.id==='north'&&f.citizenshipCountryId===COUNTRY_IDS.hansdrex?NORTH_SPORTS_PARK.clubhouse.id:hotelFor[visitAirportId||to.id]),roomCost=fares.resortNight*nights,tuition=studySchoolId?STUDY_TUITION:0,cost=fares.roundTrip+roomCost+tuition;
  if(raceEvent&&(outbound.arrival>raceEvent.startsAt-7200||inbound.departure<raceEvent.endsAt+7200))return false;
  const budget=regionalJourneyBudget(f,visitAirportId||to.id,{priceLevel:raw().centralBank?.priceLevel}),visas=budget.visaReserve;
  if(wallet(f)<cost+visas+80||!availableSeat(outbound)||!availableSeat(inbound))return false;
  const rooms=hotels();
  let hotel=defaultHotel,capacity=to.id==='island'?24:16;
  const full=h=>h?.closed||h?.rooms&&!h.rooms[f.id]&&Object.keys(h.rooms).length>=h.capacity;
  if(to.id==='island'&&!hotelId&&full(rooms[hotel])){
   const apartment=HAWAII_APARTMENTS.find(b=>!b.primaryResidence&&!full(rooms[b.id]));
   if(apartment){hotel=apartment.id;capacity=apartment.capacity;}
  }
  const h=rooms[hotel]||={id:hotel,capacity,rooms:{},pricePerNight:fares.resortNight};h.rooms||={};
  if(h.closed||!h.rooms[f.id]&&Object.keys(h.rooms).length>=h.capacity)return false;
  for(const leg of [outbound,inbound])if(!clearLeg(leg,from.countryId))return false;
  if(!charge(f,cost,account('regional-flight-escrow')))return false;
  h.rooms[f.id]={visitorId:f.id,bookedAt:now(),checkoutAt:inbound.departure,nights,paid:roomCost,checkedIn:false};
  f.countryAirTrip={phase:'outbound-wait',from:from.id,to:to.id,...(visitAirportId?{visitAirportId}:{}),outbound:{...outbound,regional:true},inbound:{...inbound,regional:true},outboundIndex:occupancy(outbound),inboundIndex:occupancy(inbound),hotelId:hotel,cost,fares,settled:false,bookedAt:now(),visaReserve:visas,...(studySchoolId?{studySchoolId,roomCost,tuition}:{}),...(raceEvent?{raceEvent}:{} )};
  const boarding=departurePlan(f.countryAirTrip.outbound,now());if(boarding){captureAirportDepartureEntrance(boarding,f,f.countryAirTrip.outboundIndex||0);f.countryAirTrip.outboundBoarding=boarding;}
  f.countryFlightPlan=null;f.sleeping=false;f.action='waiting at the regional gate with a paid return ticket';data().ticketsSold+=2;
  remember(f,'regional_flight_booked',{from:from.id,to:to.id,cost,outbound:outbound.id,inbound:inbound.id});return true;
 }
 function request(f,toId,options={}){
  const from=COUNTRY_AIRPORTS.find(p=>p.countryId===countryAt(f)),to=airportById(toId);if(!f.alive||!from||!to||from.id===to.id||f.countryAirTrip||f.airTrip||f.traveling||!regionalJourneyBudget(f,to.id,{priceLevel:raw().centralBank?.priceLevel}).affordable)return false;
  const hub=from.id==='north'&&to.id==='island'?airportById('city'):from;
  const destination=from.id==='island'&&to.id==='north'?airportById('city'):to;
  if(destination!==to)options={...options,visitAirportId:to.id};
  f.countryFlightPlan={toId:destination.id,options,requestedAt:now(),...(hub!==from?{viaAirportId:hub.id}:{})};
  if(f.currentLocationId===hub.locationId&&!f.traveling)return book(f,destination.id,options);
  startJourney?.(f,{id:hub.locationId,action:hub!==from?'reaching Hansdrex airport for the Hawaii connection':'checking in for an international regional flight'});
  if(!f.traveling&&!f.airportTaxiWait&&!f.taxiJobId)f.countryFlightPlan=null;
  return Boolean(f.traveling||f.airportTaxiWait||f.taxiJobId);
 }
 function releaseRoom(f,t){const h=hotels()[t.hotelId];if(h?.rooms)delete h.rooms[f.id];}
 function cancel(f,t){if(!t.settled){account('regional-flight-escrow').cash-=t.cost;f.money=Number(f.money||0)+t.cost;f.expensesLifetime=Number(f.expensesLifetime||0)-t.cost;}releaseRoom(f,t);f.countryAirTrip=null;f.onPlane=false;f.action='regional trip refunded because flying weather is unsafe';data().cancellations++;}
 function settle(t){if(t.settled)return;account('regional-flight-escrow').cash-=t.cost;account('regional-air').cash+=t.fares.roundTrip;account(t.hotelId).cash+=t.roomCost??t.fares.resortNight;if(t.tuition)account(t.studySchoolId).cash+=t.tuition;t.settled=true;data().revenue+=t.cost;}
 function arrivalFlight(flight){const port=airportById(flight.to),stand=port.id==='city'&&flight.motionVersion===1?port.stands[7]:port.stands.at(-1);return{...flight,terminalId:port.id==='city'&&flight.motionVersion>=2?airportTerminalForStand(stand).id:undefined,airportId:port.id,standId:stand.id,arrivalStand:stand,sector:'north',direction:1,inboundAt:flight.departure,parkedAt:flight.arrival,outboundAt:null,exitAt:null};}
 function delayReturn(f,t){const destination=t.to==='island'&&t.from==='north'?'city':t.from;let next=nextReadyFlight(now(),t.to,destination);if(!next)return false;for(let i=0;i<24&&!availableSeat(next,f);i++)next=nextRegionalFlight(next.departure+1,t.to,destination,0);if(!availableSeat(next,f)||!clearLeg(next,airportById(t.from).countryId))return false;t.inbound={...next,regional:true};t.inboundIndex=occupancy(next);delete t.inboundBoarding;const room=hotels()[t.hotelId]?.rooms?.[f.id];if(room)room.checkoutAt=next.departure;return true;}
 function care(f,clock){
  if(f.regionalCareAt===now())return;
  f.regionalCareAt=now();needsAndActivities(f,clock);payAndFinance(f,clock);
 }
 function handleResident(f,clock={hour:12}){
  const owned=handleRegionalResident(f,clock);if(owned&&f.alive)care(f,clock);return owned;
 }
 function handleRegionalResident(f,clock){
  if(!f.countryAirTrip&&!f.traveling&&String(f.action||'').startsWith(STUDY_ACTION)){
   const id=f.action.slice(STUDY_ACTION.length);
   if(!book(f,'city',{studySchoolId:id})){f.action='checking later exchange dates';f.actionUntil=now()+3600;}
   return true;
  }
  if(!f.countryAirTrip&&!f.traveling&&f.action===RACE_ACTION){
   if(!book(f,'north',{race:true,staySeconds:1.5*DAY})){f.action='checking later Grand Prix flights';f.actionUntil=now()+3600;}
   return true;
  }
  if(!f.countryAirTrip&&!f.traveling&&String(f.action||'').startsWith('regional holiday to ')){const destination=f.action.slice('regional holiday to '.length);if(!request(f,destination)){f.action='keeping savings for a later regional holiday';f.actionUntil=now()+3600;}return true;}
  if(f.countryFlightPlan&&!f.countryAirTrip){
   if(f.traveling){moveFly?.(f);return true;}
   if(countryAt(f)===COUNTRY_IDS.north&&f.countryFlightPlan.toId==='island'){
    const options=f.countryFlightPlan.options;f.countryFlightPlan=null;
    if(!request(f,'island',options)){f.action='waiting for a lawful route to Hansdrex airport';f.actionUntil=now()+3600;}return true;
   }
   const plan=f.countryFlightPlan;if(!book(f,plan.toId,plan.options)){f.countryFlightPlan=null;f.action='keeping savings because a regional trip is unavailable';}return true;
  }
  const t=f.countryAirTrip;if(!t)return false;
  if(!f.alive){releaseRoom(f,t);if(!t.settled){account('regional-flight-escrow').cash-=t.cost;if(f.estateSettled){const heir=(raw().flies||[]).find(h=>h.alive&&(h.id===f.partnerId||(f.children||[]).includes(h.id)));if(heir)heir.savings=Number(heir.savings||0)+t.cost;else raw().treasury.cash+=t.cost;}else f.money=Number(f.money||0)+t.cost;f.expensesLifetime=Number(f.expensesLifetime||0)-t.cost;}f.countryAirTrip=null;f.onPlane=false;return true;}
  const out=['outbound-wait','outbound','arrival'].includes(t.phase);let leg=out?t.outbound:t.inbound;
  if(t.phase==='outbound-wait'||t.phase==='inbound-wait'){
   const key=out?'outboundBoarding':'inboundBoarding';
   if(departurePlan(leg,now())){
    let plan=t[key];
    if(!plan||plan.id!==leg.id){
     plan=departurePlan(leg,now());
     if(visitorDepartureCompleteAt(plan,AVIATION.seats,raw().timeScale||120)+60>leg.departure){
      if(!out){if(!delayReturn(f,t))return true;leg=t.inbound;}
      else{
       let next=nextReadyFlight(now(),leg.from,leg.to);
       for(let i=0;next&&i<24&&!availableSeat(next,f);i++)next=nextRegionalFlight(next.departure+1,leg.from,leg.to,0);
       if(!next||!availableSeat(next,f)||!clearLeg(next,airportById(leg.from).countryId)){f.action='waiting for an available cleared flight after upstairs check-in';return true;}
       t.outbound={...next,regional:true};t.outboundIndex=occupancy(next);leg=t.outbound;
      }
      plan=departurePlan(leg,now());
     }
     captureAirportDepartureEntrance(plan,f,out?t.outboundIndex||0:t.inboundIndex||0);t[key]=plan;
    }
    const index=out?t.outboundIndex||0:t.inboundIndex||0,walk=departureWalk(plan,index),path=walk.path,completeAt=path.at(-1)?.at||now(),boarded=now()>=completeAt;
    const pose=boarded?flightPose(Math.min(now(),leg.departure),leg):pathPoseAt(path,now());
    Object.assign(f,{x:pose.x,y:pose.y,z:pose.z,onPlane:boarded,indoors:!boarded&&pose.y>3.5,traveling:false,airportMotion:boarded?null:{at:now(),speed:1.8,mode:'walk',timed:true,points:path.map(({x,y,z,at})=>({x,y,z,at}))},transitMode:boarded?'airplane':'walk',currentLocationId:null,action:boarded?'seated on the reserved regional flight':'taking the terminal train and checking in upstairs for the reserved flight'});

   }
   if(now()<leg.departure)return true;
   if(weatherDanger()>.3){if(out)cancel(f,t);else delayReturn(f,t);return true;}
   if(out)settle(t);t.phase=out?'outbound':'inbound';f.onPlane=true;f.indoors=false;f.traveling=false;f.airportMotion=null;
  }
  if(t.phase==='outbound'||t.phase==='inbound'||t.phase==='arrival'||t.phase==='return-arrival'){
   const returning=t.phase==='inbound'||t.phase==='return-arrival',flight=returning?t.inbound:t.outbound;
   if(now()<flight.arrival){const pose=flightPose(now(),flight);Object.assign(f,{x:pose.x,y:pose.y,z:pose.z,onPlane:true,indoors:false,traveling:false,transitMode:'airplane',action:`flying ${flight.from} to ${flight.to}`});return true;}
   const airport=airportById(flight.to),arrival=arrivalFlight(flight),pose=visitorArrivalPose(now(),arrival,returning?t.inboundIndex||0:t.outboundIndex||0,raw().timeScale||120);t.phase=returning?'return-arrival':'arrival';
   Object.assign(f,{x:pose.x,y:pose.y,z:pose.z,onPlane:pose.onPlane,indoors:pose.indoors,traveling:false,airportMotion:visitorArrivalMotion(now(),arrival,returning?t.inboundIndex||0:t.outboundIndex||0,raw().timeScale||120),transitMode:pose.onPlane?'airplane':'walk',action:'walking from the aircraft through immigration'});
   if(pose.phase!=='complete')return true;
   f.airportMotion=null;
   const admitted=aviationAdmission?.(f,{airportId:airport.id,flightId:flight.id,toCountryId:airport.countryId});if(admitted&&!admitted.allowed){f.x=airport.terminal.x;f.z=airport.terminal.z;f.indoors=true;f.action='waiting for lawful airport admission';return true;}
   Object.assign(f,{x:airport.gate.x,y:1.1,z:airport.gate.z,onPlane:false,indoors:false,currentLocationId:airport.locationId,targetLocationId:airport.locationId,routeWaypoints:[],routeIndex:0});
   if(returning){releaseRoom(f,t);f.countryAirTrip=null;f.lastCountryFlightAt=now();data().completedTrips++;if(t.studySchoolId){
    f.lastExchangeAt=now();
    if(t.studiedAt!=null)data().completedExchanges=Number(data().completedExchanges||0)+1;
   }f.action='completed a paid international return journey';f.actionUntil=now()+1200;emit('regional_trip_complete',`${f.id} returned on a reserved regional flight.`,{flyId:f.id,from:t.from,to:t.to});}
   else{t.phase='visiting';t.arrivedAt=now();startJourney?.(f,{id:t.hotelId,action:'checking into the prepaid destination hotel'});}
   return true;
  }
  if(t.phase==='visiting'){
   const visitingSports=t.from==='city'&&t.to==='north'&&f.citizenshipCountryId===COUNTRY_IDS.hansdrex;
   const venue=visitingSports?sportsDestination(f.id):null;
   if(venue&&!f.traveling&&f.currentLocationId===venue.id&&Math.hypot(f.x-venue.x,f.z-venue.z)<18&&t.northSportsArrivedAt==null){
    t.northSportsArrivedAt=now();
    data().northSportsVisits=Number(data().northSportsVisits||0)+1;
    remember(f,'north_sports_visit',{tripId:t.outbound.id,locationId:venue.id});
   }

   if(!f.traveling&&f.currentLocationId===t.hotelId){const room=hotels()[t.hotelId]?.rooms?.[f.id];if(room)room.checkedIn=true;}
   const airport=airportById(t.to);
   const extendedReturn=t.hotelId===NORTH_SPORTS_PARK.clubhouse.id||Boolean(t.studySchoolId||t.raceEvent||t.visitAirportId||departurePlan(t.inbound,now()));
   const walkLead=extendedReturn?Math.min(14*3600,Math.hypot(f.x-airport.gate.x,f.z-airport.gate.z)*Number(raw().timeScale||120)/2.5*1.35):0;
   // Preserve the longer return buffer after the traveller starts moving.
   if(t.returningToGate||t.northSportsReturning||now()>=t.inbound.departure-boardingLead(t.inbound)-walkLead){
    if(extendedReturn)t.returningToGate=true;
    if(!f.traveling&&f.currentLocationId===airport.locationId){t.phase='inbound-wait';return handleResident(f,clock);}
    if(now()>=t.inbound.departure)delayReturn(f,t);
    if(!f.traveling||f.targetLocationId!==airport.locationId)startJourney?.(f,{id:airport.locationId,action:'checking in for the reserved return flight'});
   }else if(!f.traveling){
    const hungry=Number(f.hunger||0)>55;
    const sportsStop=venue&&(t.northSportsArrivedAt==null||now()-t.northSportsArrivedAt<SPORTS_STOP_SECONDS);
    const classHours=t.studySchoolId&&clock.hour>=7&&clock.hour<15&&schoolOpen(t.studySchoolId,clock);
    const raceStop=t.raceEvent&&now()>=t.raceEvent.startsAt-21600&&now()<=t.raceEvent.endsAt;
    const visiting=t.visitAirportId||t.to;
    const destination=hungry?({island:'island-resort',north:'north-market',city:'market'}[visiting])
      :classHours?t.studySchoolId:raceStop?t.raceEvent.siteId:t.studySchoolId?t.hotelId:sportsStop?venue.id:({island:'island-beach',north:'airport-park',city:'park'}[visiting]);
    const action=hungry?'going to a real holiday meal':classHours?'studying on a North City exchange':raceStop?'attending the North City Grand Prix':t.studySchoolId?'resting between exchange classes':sportsStop?`visiting ${venue.name}`:'visiting the destination country on a paid holiday';
    if(f.currentLocationId!==destination)startJourney?.(f,{id:destination,action});
    else if(classHours){
     f.action=action;
     if(studyAtSchool(f,clock)&&t.studiedAt==null){
      t.studiedAt=now();data().exchangeStudents=Number(data().exchangeStudents||0)+1;
      remember(f,'north_school_exchange',{schoolId:t.studySchoolId,flightId:t.outbound.id});
     }
    }else if(raceStop)attendRace(f);
    else if(!hungry)f.energy=Math.min(100,Number(f.energy||50)+.5);
   }
   moveFly?.(f);care(f,clock);
   // The paid island room includes board, but every onsite meal uses existing
   // resort stock. City/North guests buy meals through needsAndActivities.
   const resort=raw().businesses?.['island-resort'];
   if(t.to==='island'&&t.settled&&!f.traveling&&!f.onPlane&&f.currentLocationId==='island-resort'&&Math.hypot(f.x-ISLAND.resort.x,f.z-ISLAND.resort.z)<=40&&Number(f.hunger||0)>45&&Number(resort?.inventory||0)>=1){resort.inventory-=1;f.hunger=Math.max(0,f.hunger-60);t.mealsConsumed=Number(t.mealsConsumed||0)+1;}
   return true;
  }
  return true;
 }
 function snapshot(){
  const at=now(),manifests=new Map();
  const manifest=(flight,ownerCountryId,pose)=>({...flight,kind:'plane',ownerCountryId,clearance:'scheduled-commercial',passengerIds:[],seats:AVIATION.seats,pose});
  for(const flight of scheduledAircraftFlights(at))manifests.set(flight.id,{...manifest(flight,COUNTRY_IDS.hansdrex,flightPose(at,flight)),scheduled:true});
  for(const f of people()){
   const trip=f.countryAirTrip||f.airTrip;
   if(!trip||!f.alive)continue;
   for(const leg of [trip.outbound,trip.inbound]){
    if(!leg||at<leg.departure-300||at>leg.arrival+24000||at>regionalAircraftVisibleUntil(leg))continue;
    if(isScheduledIslandFlight(leg)&&leg.motionVersion>=1&&!manifests.has(leg.id))continue;
    let record=manifests.get(leg.id);
    if(!record){
     record=manifest(leg,airportById(leg.from).countryId,flightPose(at,leg));
     manifests.set(leg.id,record);
    }
    record.passengerIds.push(f.id);
   }
  }
  // Only one physical plane owns a regional stand while boarding. Other paid
  // departures wait upstairs until that actual aircraft has cleared the stand.
  for(const port of COUNTRY_AIRPORTS){
   const owner=groundAircraft(port.id,at);if(!owner||at>=owner.departure)continue;
   if(!manifests.has(owner.id))manifests.set(owner.id,manifest(owner,port.countryId,flightPose(at,owner)));
  }
  const airports=COUNTRY_AIRPORTS.map(port=>({id:port.id,countryId:port.countryId,
   nextFlights:COUNTRY_AIRPORTS.map(to=>nextRegionalFlight(at,port.id,to.id,0)).filter(Boolean)}));
  return {...data(),cargo:cargo.snapshot(),seats:AVIATION.seats,flights:[...manifests.values()].slice(0,12),airports};
 }
 function tick(){init();cargo.tick();for(const f of people())if(f.countryAirTrip&&!f.alive||f.kind==='visitor'&&(f.countryAirTrip||f.countryFlightPlan))handleResident(f,{hour:now()%DAY/3600});for(const record of snapshot().flights)if(!record.scheduled&&now()>=record.departure&&now()<record.arrival&&!data().flightsOperated.includes(record.id)){data().flightsOperated.push(record.id);data().flightsOperated=data().flightsOperated.slice(-96);const airline=account('regional-air'),fuel=account('vehicle-showroom'),cost=Math.min(24,airline.cash);airline.cash-=cost;fuel.cash+=cost;}}
 function runwayAvailable({airportId,departure,arrival}){const external=(raw().cityVisitors?.airportTraffic?.flights||[]).filter(f=>(f.airportId||'city')===airportId);return visitorRunwaySlot(departure,arrival-departure,external,airportId)===departure;}
 function addChoices(f,clock,add){
  if(f.alive&&f.citizenshipCountryId===COUNTRY_IDS.north&&countryAt(f)===COUNTRY_IDS.north&&!f.traveling&&!f.onPlane&&!f.onTrain&&!f.countryAirTrip&&f.energy>55&&f.hunger<45&&clock.hour>=9&&clock.hour<=17&&weatherDanger()<.25){
   const venue=sportsDestination(f.id);
   add(venue.id,`visiting ${venue.name}`,14+Number(f.stress||0)*.4+Number(f.traits?.sociability||.5)*12);
  }
  if(!f.alive||f.kind==='visitor'||f.ageYears<16||f.traveling||f.airTrip||f.countryAirTrip||f.onPlane||f.onTrain||f.fireEngineDuty||f.ambulanceDuty||f.publicServiceDuty||f.industrialFreightDuty||f.cityService||f.urbanTask||f.civicDuty||f.health<55||f.energy<36||weatherDanger()>.25||clock.hour<6||clock.hour>17)return;
  const origin=COUNTRY_AIRPORTS.find(p=>p.countryId===countryAt(f));if(!origin)return;
  if(origin.id==='north'&&eligibleStudent(f)&&now()-Number(f.lastExchangeAt??-STUDY_COOLDOWN)>=STUDY_COOLDOWN&&clock.hour>=6&&clock.hour<15){
   const budget=regionalJourneyBudget(f,'city',{priceLevel:raw().centralBank?.priceLevel});
   const extra=tourismFares(raw().centralBank?.priceLevel).resortNight+STUDY_TUITION;
   if(wallet(f)>=budget.required+extra){
    const start=Math.floor((Number(f.traits?.ambition)||.5)*MAIN_SCHOOL_IDS.length);
    const order=MAIN_SCHOOL_IDS.map((_,i)=>MAIN_SCHOOL_IDS[(start+i)%MAIN_SCHOOL_IDS.length]);
    const campus=order.find(id=>schoolAccepting(id,clock));
    if(campus)add(origin.locationId,STUDY_ACTION+campus,138+Number(f.traits?.ambition||.5)*40+Math.max(0,70-Number(f.educationLevel||0))*.2);
   }
  }
  if(f.ageYears<18||f.health<65||f.energy<55||wallet(f)<400||now()-Number(f.lastCountryFlightAt??-8*DAY)<7*DAY)return;
  if(origin.id!=='north'&&raceOffer(f)&&regionalJourneyBudget(f,'north',{priceLevel:raw().centralBank?.priceLevel}).affordable)add(origin.locationId,RACE_ACTION,96+Number(f.traits?.sociability||.5)*25);
  const destinations=COUNTRY_AIRPORTS.filter(p=>p.id!==origin.id);let hash=Math.floor(now()/DAY);for(const c of String(f.id))hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
  const score=8+Number(f.stress||0)*.2+Number(f.traits?.ambition||.5)*10+Number(f.traits?.sociability||.5)*8;
  const northSports=origin.id==='city'&&f.citizenshipCountryId===COUNTRY_IDS.hansdrex&&regionalJourneyBudget(f,'north',{priceLevel:raw().centralBank?.priceLevel}).affordable;
  const destination=destinations[hash%destinations.length];
  if(!northSports||destination.id!=='north')add(origin.locationId,`regional holiday to ${destination.id}`,score);
  if(northSports&&hash%4!==0)add(origin.locationId,'regional holiday to north',score+24);

 }
 return{init,book,request,handleResident,addChoices,tick,snapshot,runwayAvailable};
}
