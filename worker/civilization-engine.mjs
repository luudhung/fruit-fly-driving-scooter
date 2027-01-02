import{LIBERTY_NATIVE_LIFECYCLE_VERSION,validateLibertyNativeWorld}from'./liberty-native-lifecycle.mjs';
import{beginLibertyResidentHandover,updateLibertyResidentHandover,deferLibertyResidentHandover,libertyHandoverHolding,validateLibertyResidentHandover}from'./liberty-resident-handover.mjs';
import{activeLibertyVisitors,migrateLibertyNativeVisitors,LIBERTY_NATIVE_VISITOR_VERSION}from'./liberty-native-visitors.mjs';
import{libertyVisitorRhythm}from'./liberty-visitor-rhythm.mjs';
import{activateLibertyNativeAirport,tickLibertyNativeAirport}from'./liberty-native-airport.mjs';
import{enableLibertyNativeArrivals,scheduleLibertyNativeArrival,tickLibertyNativeArrivals}from'./liberty-native-arrivals.mjs';
import{libertySiteOpen}from'./liberty-site-hours.mjs';
import {applyLibertyWellnessPulse} from './liberty-wellness.mjs';
import {libertyPhysiologySteps,libertyElapsedProbability} from './liberty-clock.mjs';
import {retireLegacyCitySystems,cityVenue,unifiedCityMode,setUnifiedCityMode} from './liberty-unified-city.mjs';
const unifiedCity=unifiedCityMode;
export function setCityProfile(profile){setUnifiedCityMode(profile==='liberty');}
// Staged native geography: explicit installation only. Existing hosts keep
// their current save protocol until source service/transport handover is ready.
let residentGeography=null;
let activeNativeResident=null;
export function setResidentGeography(runtime){residentGeography=runtime;}
export function migrateNativeVisitors(){if(!unifiedCity()||!residentGeography)throw Error('Source visitors require installed Liberty geography');return migrateLibertyNativeVisitors(state,residentGeography);}
export function activateNativeAirport(){if(!unifiedCity()||!residentGeography)throw Error('Source airport requires installed Liberty geography');return activateLibertyNativeAirport(state,residentGeography);}
const createSourceGuest=index=>createFly(index,null,{id:'VIS-'+String(index).padStart(6,'0'),name:'Visitor '+index,visitor:true});
export function enableNativeArrivals(options){return enableLibertyNativeArrivals(state,residentGeography,options);}
export function scheduleNativeArrival(options){return scheduleLibertyNativeArrival(state,residentGeography,options,createSourceGuest);}
export function requestNativeResidentHandover(options){if(!unifiedCity())throw Error('Native handover requires Liberty mode');return beginLibertyResidentHandover(state,residentGeography,options);}
function processNativeResidentHandover(){
 if(state?.libertyHandover?.status!=='draining')return;
 validateLibertyResidentHandover(state,residentGeography);
 const h=updateLibertyResidentHandover(state);if(h.status!=='draining'||h.waiting.length||h.waitingVisitors?.length||h.waitingAircraft?.length)return;
 // Preflight on a detached candidate. A missing address or employer cannot
 // leave the running world half migrated or reset a paid journey/brain.
 try{
  const candidate=structuredClone(state),report=residentGeography.migrate(candidate,{employment:collectNativeEmployment(true,candidate)});
  if(report.deferred.length||report.unmapped.length||report.workAccessUnresolved.length)throw Error('unmapped-resident-address');
  const employment=residentGeography.assignWorkplaces(candidate,collectNativeEmployment(false,candidate));
  if(employment.unavailable.length||employment.deferred.length)throw Error('unmapped-resident-workplace');
  candidate.timeScale=residentGeography.timeScale;
  candidate.libertyLifecycle={version:LIBERTY_NATIVE_LIFECYCLE_VERSION,sourceId:residentGeography.sourceId,revision:residentGeography.revision,timeScale:residentGeography.timeScale,activatedAt:candidate.simulationAgeSeconds,lastHouseholdHour:null,lastEmploymentHour:null,steps:0};
  if(h.visitorVersion===1){const guests=migrateLibertyNativeVisitors(candidate,residentGeography);activateLibertyNativeAirport(candidate,residentGeography);enableLibertyNativeArrivals(candidate,residentGeography,{targetVisitors:0});Object.assign(candidate.libertyHandover,{heldVisitors:{},waitingVisitors:[],waitingAircraft:[],migratedVisitors:guests.migrated.length});}
  Object.assign(candidate.libertyHandover,{status:'activated',finishedAt:candidate.simulationAgeSeconds,held:{},waiting:[],migrated:report.migrated.length,assignedWorkplaces:employment.assigned.length});
  validateLibertyNativeWorld(candidate,residentGeography);
  state=candidate;GAME_SECONDS_PER_REAL_SECOND=residentGeography.timeScale;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;
 }catch(error){deferLibertyResidentHandover(state,'source-preflight-failed');state.libertyHandover.failure=String(error.message).slice(0,200);}
}
export function migrateResidentGeography(){if(!residentGeography||!unifiedCity())throw Error('Native geography must be explicitly installed in Liberty mode');const result=residentGeography.migrate(state,{employment:collectNativeEmployment(true)});result.employment=refreshNativeWorkplaces();GAME_SECONDS_PER_REAL_SECOND=residentGeography.timeScale;state.timeScale=GAME_SECONDS_PER_REAL_SECOND;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;return result;}
/** Explicit capability handover; no regular host invokes this until it has
 * loaded and verified source geography. It never replaces a resident brain. */
export function activateNativeLifecycle(){
 if(!residentGeography||!unifiedCity())throw Error('Source-native lifecycle requires Liberty source geography');
 const proof=validateLibertyNativeWorld(state,residentGeography,{activation:true});
 state.libertyLifecycle||={version:LIBERTY_NATIVE_LIFECYCLE_VERSION,...(residentGeography.sourceId?{sourceId:residentGeography.sourceId}:{}),...(state.cityVisitors?.nativeLifecycle?{visitorVersion:LIBERTY_NATIVE_VISITOR_VERSION}:{}),revision:residentGeography.revision,timeScale:residentGeography.timeScale,activatedAt:state.simulationAgeSeconds,lastHouseholdHour:null,lastEmploymentHour:null,steps:0};
 validateLibertyNativeWorld(state,residentGeography);return proof;
}
function restoreNativeWorld(candidate){
 if(!unifiedCity())throw Error('Source-native world requires Liberty mode');
 validateLibertyNativeWorld(candidate,residentGeography);
 // Adopt the saved documents verbatim. Old city initialization/migrations
 // must never move a source resident, replan a journey or rebuild a brain.
 state=candidate;GAME_SECONDS_PER_REAL_SECOND=residentGeography.timeScale;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;return state;
}
function collectNativeEmployment(includeUnmigrated=false,world=state){
 if(!residentGeography)throw Error('Source facilities require native resident geography');
 const sectors={manufacturing:'industrial',logistics:'industrial',food:'food',retail:'shopping',health:'health',education:'education',hotel:'hotel',nightlife:'leisure',leisure:'leisure',technology:'work',finance:'work',services:'service'};
 const records=[];for(const f of world.flies){if(!f.alive||!includeUnmigrated&&!f.nativeGeography)continue;const business=world.enterprises?.[f.businessId||f.businessEmployeeOf],job=JOBS.find(j=>j.id===f.jobId),id=f.facilityEmployment?.buildingId||f.internationalWork?.locationId||business?.locationId||job?.locationId||(f.publicServiceRole==='police'?'police':null);if(!id)continue;const purpose=residentGeography.purposeFor(id)||sectors[business?.sector]||'work';records.push({residentId:f.id,contractId:id,purpose:purpose==='housing'?'work':purpose,role:f.jobTitle||job?.title||f.publicServiceRole||'employee',...(business||f.facilityEmployment?{sharedKey:'site:'+id}:{}),priority:f.businessId?1:0});}
 return records;
}
export function refreshNativeWorkplaces(){
 if(!residentGeography||!state.libertyGeography)throw Error('Source facilities require native resident geography');
 return residentGeography.assignWorkplaces(state,collectNativeEmployment());
}
function nativeFacilityPopulation(){const guests=activeLibertyVisitors(state);return guests.length?{...state,flies:[...state.flies,...guests]}:state;}
export function sampleNativeFacilities(seconds=activeGameStepSeconds){if(!residentGeography||!state.libertyGeography)throw Error('Source facilities require native resident geography');const population=nativeFacilityPopulation();residentGeography.sampleFacilities(population,seconds,state.simulationAgeSeconds);state.libertyFacilities=population.libertyFacilities;return residentGeography.publicFacilities(state,gameClock());}
function nativeGeographyFor(fly){const runtime=fly.kind==='visitor'?residentGeography?.visitors:residentGeography;if(!runtime||fly.nativeGeography.revision!==runtime.revision)throw Error('Source-native resident requires matching geography');return runtime;}
import {urbanDayRhythm,urbanChoiceBias,taxiLeisureEligible} from './urban-day-rhythm.mjs';
import {createWorldCup} from './world-cup.mjs';
import {createPlayerTaxiService} from './player-taxi.mjs';
import {relocateSpaceportHousing} from './west-spaceport-relocation.mjs';
import {cleanupPastWorld} from './expired-world-data.mjs';
import {isNorthF1TrackClosed,northF1MovementBlocked} from './north-f1-closure.mjs';
import {MAIN_SCHOOL_IDS} from './education-map.mjs';
import {createSpaceProgram} from './space-program.mjs';
import {createNorthF1} from './north-f1.mjs';
import {lifeSkillsLesson,readyToDrive} from './life-skills.mjs';
import {relocateNorthTower} from './north-tower-relocation.mjs';
import {relocateHansdrexAirport} from './hansdrex-airport-map.mjs';
import {createResidentVision} from './resident-vision.mjs';
import {settleHawaiiResidents} from './hawaii-settlement.mjs';
import {createResidentSelfModel} from './resident-self-model.mjs';
import {countryAt as economicCountryAt,countryForHome as economicHomeCountry} from './country-map.mjs';
import {migrateDistrictRiverJourneys,relocateNorthAccessRoutes,resumeNorthAccessJourney,relocateNorthCustoms} from './district-river-migration.mjs';
import {createInternationalLife} from './international-life.mjs';
import {migrateCountryMetroJourneys} from './country-metro-migration.mjs';
import {createNationalServices,NORTH_PUBLIC_WORKSITES} from './national-services.mjs';
import {createNationalDefense} from './national-defense.mjs';
import {createNationalDefenseIntegration,tourHelicopterFlightId} from './national-defense-integration.mjs';
import {applyNationalResidences,ownsCountryHome} from './country-migration.mjs';
import {createIndustrialEconomy} from './industrial-economy.mjs';
import {migrateNorthIndustry} from './industry-relocation.mjs';
import {DISTRICT_PROFILES,districtAt,districtProfile,districtHousingUtility,applyDistrictExposure} from './district-economy.mjs';
import {createPublicServices} from './public-services.mjs';
import {createResidentRelationships} from './resident-relationships.mjs';
import {createCivicConflict} from './civic-conflict.mjs';
import {createUrbanWorld} from './urban-world.mjs';
import {createSportsLuxury} from './sports-luxury.mjs';
import {createCityVisitors} from './city-visitors.mjs';
import {createRegionalAviationSystem,regionalJourneyBudget} from './regional-aviation.mjs';
import {motorwaySpeedMultiplier} from './motorway.mjs';
import {apartmentHouseholdCapacity,apartmentHasVacancy,occupiedHouseholdCount,normalizeHousingCapacities,housingOccupancy} from './housing-capacity.mjs';
import {RESIDENT_CAP,RESIDENT_TARGET,NEW_DISTRICT_RESIDENTS} from './population-limits.mjs';
import {settleExpansionResidents as applyExpansionSettlement} from './expansion-settlement.mjs';
import {settleThousandResidents as applyThousandSettlement} from './thousand-settlement.mjs';
import {isHospitalitySector,hospitalityPremises,hospitalityDemand,openHospitalityPremises,restoreHospitalityPremises,hospitalityReady,diningVenues,purchaseHospitalityMeal} from './hospitality-enterprises.mjs';
import {signalBarrier,createVehicleIndex} from './traffic.mjs';
import {planNetworkMetroRoute,repairMetroRoute,METRO_ACCESS_VERSION} from './metro-planner.mjs';
import {createRoadLife} from './road-life.mjs';
import {trafficActors} from './vehicle-parking.mjs';
import { MAP_VERSION, urbanGeometryRevision, SKYLINE_PLOTS, SKY_LOUNGE, LUXURY_RESIDENCES, SKYLINE_REDEVELOPMENTS, AIRPORT, ISLAND, onIsland, PARK, AIRPORT_PARK, PARK_PONDS, contains, FERRIS_WHEEL, wheelCabin, LOCATIONS, METRO_LINES, BUILDINGS, APARTMENTS, HOUSE_LOTS, entrance, blocked, clearSegment, clearMetroAccessSegment, pedestrianRoute, vehicleRoute, parkingPoint, trainState, trainStates, trainById, metroServiceBetween, metroStationGeometry } from "./city-map.mjs";
import {AVIATION,tourismFares,helicopterPose} from "./aviation.mjs";
import {createTourismSystem} from "./tourism.mjs";
const ENV = globalThis.process?.env || {};

const WORLD_ID = ENV.CIV_WORLD_ID || "WORLD-A";
const EXPERIMENT_ID = ENV.CIV_EXPERIMENT_ID || "EXP-0001";
const WORLD_SEED = Number(ENV.CIV_WORLD_SEED || 948291);
const DEFAULT_GAME_SECONDS_PER_REAL_SECOND=Number(ENV.CIV_TIME_SCALE||120);
let GAME_SECONDS_PER_REAL_SECOND=DEFAULT_GAME_SECONDS_PER_REAL_SECOND;
const TARGET_POPULATION = RESIDENT_TARGET;
const RECOVERY_POPULATION = 500;
const WELFARE_VERSION = 3;
const INITIAL_POPULATION = Math.min(TARGET_POPULATION-100-NEW_DISTRICT_RESIDENTS*2, Math.max(12, Number(ENV.CIV_INITIAL_POPULATION || RECOVERY_POPULATION)));
const MAX_POPULATION = Math.min(RESIDENT_CAP, Math.max(TARGET_POPULATION, Number(ENV.CIV_MAX_POPULATION || RESIDENT_CAP)));
const FLYWIRE_BRAIN_URL = (ENV.FLYWIRE_BRAIN_URL || "https://flybrain-worker-production.up.railway.app").replace(/\/$/, "");
const NEURAL_SYNC_INTERVAL_MS = Math.max(500, Number(ENV.NEURAL_SYNC_INTERVAL_MS || 1000));
const DAYS_PER_YEAR = 12; // compressed life calendar; one simulated year = 12 simulated days

const CURRENCY_CODE = "H$";
const CURRENCY_NAME = "Hansdrex Dollar";
const CITY_NAME = "Hansdrex City of Fruit Fly";
const WEATHER_UPDATE_GAME_SECONDS = 45 * 60;


const VERSION = {
  worldEngineVersion: "synthetic-civilization-0.5.0",
  brainVersion: "per-fly independent full-connectome bridge + persistent cognition",
  physicsVersion: "district-city-transit-0.5.0",
  geneticsVersion: "heritable-traits-0.2.0",
  economicVersion: "adaptive-hansdrex-dollar-education-economy-0.7.0",
};

const planMetroRoute=planNetworkMetroRoute;


const MAIN_EMPLOYMENT_TARGET=.8;
const CENTRAL_RECRUITMENT='interviewing for a Main City job';
const LOCAL_JOB_FLOORS={'riverside-office':4,'riverside-hotel':12,'riverside-market':3,'riverside-cafe':2,'marina-bay-day':3,'marina-bay-evening':3,'marina-bay-night':3};
const CENTRAL_DAY_JOBS=new Set(['office','lab','central-finance','central-technology']);
const JOBS = [
  {id:'island-hotel-day',locationId:'island-resort',title:'Hawaii hotel concierge',publicOnly:true,employerId:'island-resort',wage:9.8,shiftStart:7,shiftEnd:15},
  {id:'island-hotel-evening',locationId:'island-resort',title:'Hawaii hotel staff',publicOnly:true,employerId:'island-resort',wage:10,shiftStart:15,shiftEnd:23},
  {id:'island-retail',locationId:'island-market',title:'Hawaii market vendor',publicOnly:true,employerId:'island-market',wage:8.8,shiftStart:8,shiftEnd:16},
  {id:'island-food',locationId:'island-restaurant',title:'Hawaii restaurant staff',publicOnly:true,employerId:'island-restaurant',wage:9.2,shiftStart:11,shiftEnd:19},
  {id:'island-airport-staff',locationId:'island-airport',title:'Hawaii airport worker',publicOnly:true,employerId:'regional-air',wage:9.6,shiftStart:6,shiftEnd:14},
  {id:'central-finance',locationId:'office',title:'financial operations analyst',wage:7.1,shiftStart:8,shiftEnd:16,publicOnly:true},
  {id:'central-technology',locationId:'lab',title:'technology services specialist',wage:7.4,shiftStart:9,shiftEnd:17,publicOnly:true},
  {id:'spaceworks-engineer',locationId:'spaceworks-assembly',title:'Spaceworks assembly engineer',wage:8.2,shiftStart:8,shiftEnd:16,publicOnly:true,employerId:'spaceworks'},
  {id:'spaceworks-operations',locationId:'spaceworks-control',title:'Spaceworks mission controller',wage:8.6,shiftStart:8,shiftEnd:16,publicOnly:true,employerId:'spaceworks'},
  {id:'military',locationId:'military-base',title:'army service member',wage:6.6,shiftStart:0,shiftEnd:8,publicOnly:true},
  {id:'firefighter',locationId:'firestation',title:'firefighter',wage:4.8,shiftStart:0,shiftEnd:24},
  {id:'paramedic',locationId:'hospital-central',title:'paramedic',wage:5.2,shiftStart:0,shiftEnd:24},
  {id:'riverside-office',locationId:'riverside-office',title:'Riverside exchange clerk',wage:5.4,shiftStart:8,shiftEnd:17},
  {id:'riverside-market',locationId:'riverside-market',title:'Riverside market vendor',wage:4.8,shiftStart:7,shiftEnd:16},
  {id:'riverside-cafe',locationId:'riverside-cafe',title:'Riverside barista',wage:4.7,shiftStart:8,shiftEnd:17},
  {id:'marina-bay-day',locationId:'marina-bay',title:'Marina Bay hotel concierge',wage:6.2,shiftStart:7,shiftEnd:15},
  {id:'marina-bay-evening',locationId:'marina-bay',title:'Marina Bay hotel staff',wage:6.4,shiftStart:15,shiftEnd:23},
  {id:'marina-bay-night',locationId:'marina-bay',title:'Marina Bay night reception',wage:6.7,shiftStart:23,shiftEnd:7},
  {id:'riverside-hotel',locationId:'riverside-hotel',title:'Riverside hotel worker',wage:5.1,shiftStart:9,shiftEnd:18},
  {id:'riverside-clinic',locationId:'riverside-clinic',title:'Riverside nurse',wage:6.1,shiftStart:7,shiftEnd:16},
  {id:'riverside-school',locationId:'riverside-school',title:'Riverside community teacher',wage:5.8,shiftStart:7,shiftEnd:15},
  { id: "office", locationId: "office", title: "clerk", wage: 5.2, shiftStart: 8, shiftEnd: 17 },
  { id: "factory", locationId: "factory", title: "processor", wage: 4.4, shiftStart: 7, shiftEnd: 16 },
  { id: "factory-east", locationId: "factory-east", title: "materials operator", wage: 5.0, shiftStart: 7, shiftEnd: 16 },
  { id: "factory-south", locationId: "factory-south", title: "packaging worker", wage: 4.7, shiftStart: 8, shiftEnd: 17 },
  { id: "lab", locationId: "lab", title: "researcher", wage: 6.4, shiftStart: 9, shiftEnd: 18 },
  { id: "market", locationId: "market", title: "market vendor", wage: 4.8, shiftStart: 7, shiftEnd: 16 },
  { id: "farm", locationId: "farm", title: "farmer", wage: 4.6, shiftStart: 6, shiftEnd: 15 },
  { id: "bakery", locationId: "bakery", title: "baker", wage: 4.9, shiftStart: 5, shiftEnd: 14 },
  { id: "grocery", locationId: "grocery", title: "shop clerk", wage: 4.5, shiftStart: 9, shiftEnd: 18 },
  { id: "corner-shop", locationId: "corner-shop", title: "retail clerk", wage: 4.7, shiftStart: 10, shiftEnd: 19 },
  { id: "garage", locationId: "garage", title: "mechanic", wage: 5.4, shiftStart: 8, shiftEnd: 17 },
  { id: "vehicle-showroom", locationId: "vehicle-showroom", title: "vehicle sales associate", wage: 5.3, shiftStart: 9, shiftEnd: 18 },
  { id: "police", locationId: "police", title: "police officer", wage: 6.3, shiftStart: 7, shiftEnd: 19 },
  { id: "doctor", locationId: "hospital-central", title: "doctor", wage: 7.4, shiftStart: 7, shiftEnd: 19 },
  { id: "hospital-central", locationId: "hospital-central", title: "hospital worker", wage: 6.2, shiftStart: 7, shiftEnd: 16 },
  { id: "hospital-east", locationId: "hospital-east", title: "nurse", wage: 6.1, shiftStart: 8, shiftEnd: 17 },
  { id: "clinic", locationId: "clinic", title: "care worker", wage: 5.8, shiftStart: 7, shiftEnd: 16 },
  { id: "pharmacy", locationId: "pharmacy", title: "pharmacy clerk", wage: 5.1, shiftStart: 8, shiftEnd: 17 },
  { id: "gym", locationId: "gym", title: "trainer", wage: 4.9, shiftStart: 10, shiftEnd: 19 },
  { id: "warehouse", locationId: "warehouse", title: "warehouse worker", wage: 4.6, shiftStart: 7, shiftEnd: 16 },
  { id: "restaurant", locationId: "restaurant", title: "cook", wage: 5.0, shiftStart: 11, shiftEnd: 21 },
  { id: "cafe", locationId: "cafe", title: "barista", wage: 4.7, shiftStart: 8, shiftEnd: 17 },
  { id: "tea-house", locationId: "tea-house", title: "tea server", wage: 4.6, shiftStart: 10, shiftEnd: 19 },
  { id: "hotel", locationId: "hotel", title: "hotel worker", wage: 5.0, shiftStart: 9, shiftEnd: 18 },
  { id: "cinema", locationId: "cinema", title: "cinema attendant", wage: 4.4, shiftStart: 14, shiftEnd: 23 },
  { id: "library", locationId: "library", title: "librarian", wage: 5.0, shiftStart: 9, shiftEnd: 18 },
  { id: "school", locationId: "school", title: "teacher", wage: 5.7, shiftStart: 7, shiftEnd: 15 },
  { id: "post-office", locationId: "post-office", title: "postal worker", wage: 4.9, shiftStart: 8, shiftEnd: 17 },
  { id: "construction", locationId: "construction", title: "builder", wage: 5.6, shiftStart: 7, shiftEnd: 16 },
  { id: "transit", locationId: "transit", title: "metro operator", wage: 5.6, shiftStart: 6, shiftEnd: 15 },
  { id: "power", locationId: "power", title: "power plant operator", wage: 6.2, shiftStart: 6, shiftEnd: 14 },
  { id: "power-evening", locationId: "power", title: "power plant evening operator", wage: 6.4, shiftStart: 14, shiftEnd: 22 },
  { id: "power-night", locationId: "power", title: "power plant night operator", wage: 6.8, shiftStart: 22, shiftEnd: 6 },
  { id: "grid-dispatch", locationId: "power", title: "grid dispatcher", wage: 6.9, shiftStart: 8, shiftEnd: 17 },
  { id: "recycling", locationId: "recycling", title: "recycling worker", wage: 4.8, shiftStart: 7, shiftEnd: 16 },
  { id: "night-market", locationId: "night-market", title: "night market vendor", wage: 4.9, shiftStart: 18, shiftEnd: 2 },
  { id: "arcade", locationId: "arcade", title: "arcade attendant", wage: 4.7, shiftStart: 16, shiftEnd: 1 },
  { id: "music-hall", locationId: "music-hall", title: "music hall crew", wage: 5.1, shiftStart: 17, shiftEnd: 2 },
  { id: "nightclub", locationId: "nightclub", title: "nightclub staff", wage: 5.2, shiftStart: 19, shiftEnd: 3 },
  { id: "rooftop", locationId: "rooftop", title: "rooftop host", wage: 5.3, shiftStart: 17, shiftEnd: 1 },
  { id:"airline-pilot",locationId:"airport",title:"island airline pilot",wage:10.8,shiftStart:7,shiftEnd:21 },
  { id:"airport-ground",locationId:"airport",title:"airport ground crew",wage:6.5,shiftStart:7,shiftEnd:21 },
  { id:"resort-host",locationId:"airport",title:"island resort host",wage:5.8,shiftStart:8,shiftEnd:18 },
  { id: "heli-pilot-day", locationId: "heliport", title: "helicopter sightseeing pilot", wage: 9.6, shiftStart: 8, shiftEnd: 16 },
  { id: "heli-pilot-evening", locationId: "heliport", title: "helicopter sightseeing pilot", wage: 10.2, shiftStart: 16, shiftEnd: 22 },
  { id: "heli-ground", locationId: "heliport", title: "heliport ground crew", wage: 6.8, shiftStart: 8, shiftEnd: 18 },
  { id: "heli-ground-evening", locationId: "heliport", title: "heliport ground crew", wage: 7.1, shiftStart: 14, shiftEnd: 22 },
];

const BUSINESSES = {
  'marina-bay':{inventory:999,cash:0,price:28,sector:'hotel'},
  'riverside-market':{inventory:0,cash:0,price:5.2,sector:'food'},
  'riverside-cafe':{inventory:0,cash:0,price:5,sector:'leisure'},
  'riverside-clinic':{inventory:0,cash:0,price:12,sector:'health'},
  firestation:{inventory:0,cash:0,price:0,sector:'emergency-service'},
  'riverside-school':{inventory:0,cash:0,price:0,sector:'education'},
  farm: { inventory: 900, cash: 3200, price: 1.4, sector: "food" },
  market: { inventory: 450, cash: 2600, price: 5.2, sector: "food" },
  bakery: { inventory: 220, cash: 1800, price: 6.2, sector: "food" },
  grocery: { inventory: 360, cash: 2200, price: 4.8, sector: "food" },
  restaurant: { inventory: 180, cash: 2400, price: 9.5, sector: "food" },
  cafe: { inventory: 220, cash: 2000, price: 5.0, sector: "leisure" },
  "tea-house": { inventory: 180, cash: 1600, price: 4.2, sector: "leisure" },
  "corner-shop": { inventory: 160, cash: 1500, price: 7.5, sector: "retail" },
  "night-market": { inventory: 240, cash: 2100, price: 6.0, sector: "nightlife" },
  arcade: { inventory: 999, cash: 1800, price: 4.0, sector: "nightlife" },
  "music-hall": { inventory: 999, cash: 2300, price: 8.0, sector: "nightlife" },
  nightclub: { inventory: 999, cash: 2600, price: 10.0, sector: "nightlife" },
  rooftop: { inventory: 999, cash: 2500, price: 9.0, sector: "nightlife" },
  "island-air": { inventory:999, cash:18000, price:45, sector:"aviation" },
  "island-resort": { inventory:999, cash:12000, price:44, sector:"tourism" },
  'island-market':{inventory:120,cash:3000,price:6,sector:'food'},
  'island-restaurant':{inventory:120,cash:3000,price:10,sector:'food'},
  "travel-escrow": { inventory:0, cash:0, price:0, sector:"escrow" },
  "heli-tour": { inventory: 999, cash: 12000, price: 185, sector: "luxury-tourism" },
  "vehicle-showroom": { inventory: 80, cash: 60000, price: 650, sector: "automotive" },
  "vehicle-supplier": { inventory: 0, cash: 0, price: 320, sector: "automotive-supply" },
};
const VEHICLE_CATALOG = [
  { id:"scooter", price:420 },
  { id:"compact car", price:760 },
  { id:"premium car", price:1650 },
];

const STARTUP_TYPES = [
  { sector: "hotel", baseCapital: 6500, locationId: "hotel", margin: 0.32 },
  { sector: "cafe", baseCapital: 1500, locationId: "cafe", margin: 0.18 },
  { sector: "retail", baseCapital: 1100, locationId: "corner-shop", margin: 0.16 },
  { sector: "food", baseCapital: 2300, locationId: "restaurant", margin: 0.20 },
  { sector: "nightlife", baseCapital: 1700, locationId: "nightclub", margin: 0.24 },
  { sector: "logistics", baseCapital: 1500, locationId: "warehouse", margin: 0.14 },
  { sector: "manufacturing", baseCapital: 2300, locationId: "factory-east", margin: 0.17 },
  { sector: "health", baseCapital: 1800, locationId: "hospital-central", margin: 0.16 },
  { sector: "education", baseCapital: 1200, locationId: "school", margin: 0.13 },
  { sector: "mobility", baseCapital: 1600, locationId: "transit", margin: 0.16 },
  { sector: "maintenance", baseCapital: 1400, locationId: "power", margin: 0.15 },
  { sector: "construction", baseCapital: 2200, locationId: "construction", margin: 0.18 },
  { sector: "media", baseCapital: 950, locationId: "music-hall", margin: 0.21 },
  { sector: "automotive", baseCapital: 1800, locationId: "vehicle-showroom", margin: 0.17 },
];

const EMERGENT_ROLES = {
  hotel:["hotel receptionist","housekeeper","guest services","hotel manager"],
  cafe:["barista","coffee roaster","customer host","delivery runner"],
  retail:["sales associate","inventory planner","customer support","visual merchandiser"],
  food:["cook","kitchen specialist","food buyer","delivery runner"],
  nightlife:["event host","sound technician","security officer","venue manager"],
  logistics:["dispatcher","warehouse coordinator","delivery runner","route planner"],
  manufacturing:["machine operator","quality inspector","maintenance technician","production planner"],
  health:["care assistant","medical coordinator","clinic technician","patient services"],
  education:["teaching assistant","learning coach","school coordinator","library tutor"],
  mobility:["metro operator","station attendant","dispatcher","fleet technician"],
  maintenance:["utility technician","repair specialist","facilities engineer","safety inspector"],
  construction:["builder","site coordinator","electrician","materials planner"],
  media:["event producer","stage technician","content coordinator","ticketing specialist"],
  automotive:["vehicle sales specialist","mechanic","detailer","parts coordinator"],
};

function cityNeedScores() {
  const living=state.flies.filter((f)=>f.alive);
  const n=Math.max(1,living.length);
  return {
    food: living.reduce((a,f)=>a+f.hunger,0)/n/100,
    health: living.filter((f)=>f.illness||f.health<72).length/n,
    mobility: living.filter((f)=>!f.vehicle).length/n,
    education: living.filter((f)=>f.ageYears>=5&&f.ageYears<18).length/n,
    maintenance: weatherDanger()*0.6 + Object.values(state.enterprises||{}).filter((b)=>b.status==="operating").length/30,
    commerce: Number(state.economy?.index||1)/1.65,
    leisure: living.reduce((a,f)=>a+f.stress,0)/n/100,
  };
}
function emergentRoleForBusiness(business, owner) {
  const roles=EMERGENT_ROLES[business.sector] || ["operations coordinator","customer support","bookkeeper","facilities worker"];
  const needs=cityNeedScores();
  const sectorNeed =
    business.sector==="food"||business.sector==="cafe" ? needs.food :
    business.sector==="health" ? needs.health :
    business.sector==="education" ? needs.education :
    business.sector==="mobility"||business.sector==="automotive"||business.sector==="logistics" ? needs.mobility :
    business.sector==="maintenance"||business.sector==="manufacturing"||business.sector==="construction" ? needs.maintenance :
    business.sector==="nightlife"||business.sector==="media" ? needs.leisure : needs.commerce;
  const idx=Math.min(roles.length-1,Math.floor(brainRand(owner)*roles.length));
  const title=roles[idx];
  const wage=clamp(4.2 + sectorNeed*2.2 + business.reputation*1.5 + owner.traits.empathy*0.5,3.8,10.5);
  return {title,wage:Number(wage.toFixed(2)),need:sectorNeed};
}


const POPULATION_BOOTSTRAP_VERSION = 3;

function buildApartmentBlocks() { return APARTMENTS.map(b=>({...b,capacity:apartmentHouseholdCapacity(b.h),capacityUnit:'households',occupants:[]})); }
function buildGroundHouseLots() { return HOUSE_LOTS.map(b=>({...b,capacity:1,capacityUnit:'households',ownerHouseholdId:null})); }

function ensureHousingState() {
  state.housing = state.housing || {
    apartmentBlocks: buildApartmentBlocks(),
    houseLots: buildGroundHouseLots(),
    households: {},
    nextHouseholdId: 1,
  };
  state.housing.apartmentBlocks = state.housing.apartmentBlocks || buildApartmentBlocks();
  state.housing.houseLots = state.housing.houseLots || buildGroundHouseLots();
  state.housing.households = state.housing.households || {};
  state.housing.capacityUnit='households';
  state.housing.nextHouseholdId = Number(state.housing.nextHouseholdId || 1);
}

function migrateGroundHousesToSafeLots(previousMapVersion) {
  if(previousMapVersion>=MAP_VERSION)return;
  if(previousMapVersion>=18){
    const known=new Set(state.housing.apartmentBlocks.map(b=>b.id));
    for(const b of buildApartmentBlocks())if(!known.has(b.id))state.housing.apartmentBlocks.push(b);
    const houses=new Set(state.housing.houseLots.map(b=>b.id));
    for(const b of buildGroundHouseLots())if(!houses.has(b.id))state.housing.houseLots.push(b);
    return;
  }
  state.housing.houseLots=buildGroundHouseLots();
  state.housing.apartmentBlocks=buildApartmentBlocks();
  for(const hh of Object.values(state.housing.households)) {
    const members=(hh.members||[]).map(id=>state.flies.find(f=>f.id===id&&f.alive)).filter(Boolean);
    if(!members.length)continue;
    const owner=members[0],wasHouse=hh.housingType==="house",wasOwned=members.some(f=>f.ownsHome);
    if(!wasHouse||!assignGroundHouse(owner,Math.max(1,owner.homeTier||1),hh))assignApartment(owner,hh);
    if(!wasHouse&&wasOwned)owner.ownsHome=true;
    for(const f of members){const wasAtHome=f.currentLocationId===f.homeId;f.homeId=owner.homeId;if(wasAtHome)f.currentLocationId=f.homeId;f.housingType=hh.housingType;f.housingUnitId=hh.unitId;f.homeX=hh.homeX;f.homeZ=hh.homeZ;}
  }
}

function migrateResidentNavigation(previousMapVersion, residents=state.flies) {
  if(previousMapVersion>=20) return;
  if(previousMapVersion>=19){
    // The east-bank correction does not reset the entire city's cars, trains or flights.
    for(const f of [...residents,...(state.cityVisitors?.visitors||[])]){
      if(!f.alive||f.onTrain||f.onPlane||f.privateFlight||f.cityService||f.urbanTask)continue;
      if(f.traveling&&['car','scooter'].includes(f.transitMode)){
        // Keep the exact live position and committed destination; replace legacy center-line paths.
        const dest={x:f.finalTargetX??f.targetX,z:f.finalTargetZ??f.targetZ},park=roadLife.destination(f,dest),mode=f.transitMode;
        const planned=vehicleRoute(f,dest,mode,{x:f.x,z:f.z},park),firstDrive=planned.findIndex(p=>p.mode===mode),route=firstDrive>=0?planned.slice(firstDrive):[];
        if(route.some(p=>p.mode===mode)){f.routeWaypoints=route;f.routeIndex=0;f.targetX=route[0].x;f.targetZ=route[0].z;f.transitMode=route[0].mode;f.signalEncounter=null;f.travelStuckTicks=0;}
      }
      if(f.targetLocationId==='riverside-park'||f.currentLocationId==='riverside-park'&&!f.traveling){
        f.traveling=false;f.routeWaypoints=[];f.actionUntil=0;
        startJourney(f,{id:'riverside-park',action:f.pendingAction||'visiting the relocated Riverside Gardens'});
      }
    }
    return;
  }

  for(const fly of residents){
    if(!fly.alive) continue;
    const base=fly.currentLocationId===fly.homeId
      ? {x:Number(fly.homeX??location(fly.homeId).x),z:Number(fly.homeZ??location(fly.homeId).z)}
      : location(fly.currentLocationId);
    const inside=fly.currentLocationId===fly.homeId||BUILDINGS.some(b=>b.id===fly.currentLocationId)||["rooftop","heliport"].includes(fly.currentLocationId);
    const p=inside?base:legalDestinationPoint(base);
    fly.x=p.x;fly.z=p.z;fly.targetX=p.x;fly.targetZ=p.z;fly.finalTargetX=p.x;fly.finalTargetZ=p.z;
    fly.indoors=inside;fly.actionUntil=0;fly.sleeping=false;fly.pendingAction=null;fly.parkedCar=parkingPoint(p);fly.traveling=false;fly.routeWaypoints=[];fly.routeIndex=0;fly.metroLineId=null;fly.transitStage=null;fly.transitMode="walk";fly.travelStuckTicks=0;
  }
}

function createHousehold(fly, inherited = null) {
  ensureHousingState();
  if (inherited && state.housing.households[inherited]) {
    const hh = state.housing.households[inherited];
    if (!hh.members.includes(fly.id)) hh.members.push(fly.id);
    fly.householdId = inherited;
    return hh;
  }
  const id = `HH-${String(state.housing.nextHouseholdId++).padStart(5, "0")}`;
  const hh = {
    id,
    members: [fly.id],
    housingType: null,
    unitId: null,
    homeX: fly.homeX,
    homeZ: fly.homeZ,
    monthlyHousingCost: 0,
    propertyValue: 0,
  };
  state.housing.households[id] = hh;
  fly.householdId = id;
  return hh;
}

function availableApartmentBlock() {
  ensureHousingState();
  const available = state.housing.apartmentBlocks
    .filter((b) => !b.luxury && !b.retiredResidential && apartmentHasVacancy(b))
    .sort((a, b) => occupiedHouseholdCount(a)-occupiedHouseholdCount(b));
  return available.length ? available[Math.floor(rand() * Math.min(8, available.length))] : null;
}

function housingHomeLocation(block){
  if(block.id.startsWith('HAWAII-HOME-'))return block.id;
  if(block.id.startsWith('AIRPORT-APT-'))return 'airport-gardens-homes';
  if(block.id.startsWith('WEST-'))return 'west-gardens-homes';
  if(block.x>480)return 'riverside-homes';
  const centralHomes=new Set(['apt-north','apt-east','apt-south','apt-west']);
  return homeLocations().filter(l=>centralHomes.has(l.id))
    .sort((a,b)=>Math.hypot(a.x-block.x,a.z-block.z)-Math.hypot(b.x-block.x,b.z-block.z))[0]?.id||'apt-west';
}

function assignApartment(fly, household = null) {
  ensureHousingState();
  const hh = household || state.housing.households[fly.householdId] || createHousehold(fly);
  const block = fly.homeDistrict==='riverside'?riversideApartment():availableApartmentBlock();
  if (!block) return false;
  block.occupants = block.occupants || [];
  releaseHousingUnit(hh);
  if (!block.occupants.includes(hh.id)) block.occupants.push(hh.id);
  hh.housingType = "apartment";
  hh.unitId = block.id;
  hh.homeX = block.x;
  hh.homeZ = block.z;
  hh.monthlyHousingCost = block.rent;
  hh.propertyValue = 0;
  fly.housingType = "apartment";
  fly.housingUnitId = block.id;
  fly.homeX = block.x;
  fly.homeZ = block.z;
  fly.homeId=housingHomeLocation(block);
  fly.ownsHome = false;
  fly.homeTier = 0;
  fly.homeEquity = 0;
  return true;
}

function purchaseLuxuryApartment(fly,buildingId){
  const block=state.housing?.apartmentBlocks?.find(item=>item.id===buildingId&&item.luxury);
  const household=state.housing?.households?.[fly.householdId];
  if(!fly.alive||fly.ageYears<21||fly.ownsHome||!block||!household||
     household.members[0]!==fly.id||fly.traveling||fly.currentLocationId!==buildingId||
     urbanWorld.isUnavailable(buildingId,fly))return false;
  if(household.unitId!==buildingId&&!apartmentHasVacancy(block))return false;
  const price=block.purchaseValue;
  if(fly.money+fly.savings<price+5000)return false;
  const cash=Math.min(Math.max(0,fly.money),price);
  fly.money-=cash;
  fly.savings-=price-cash;
  state.treasury.cash+=price;
  state.totalTransactions++;
  releaseHousingUnit(household);
  block.occupants||=[];
  block.occupants.push(household.id);
  Object.assign(household,{unitId:block.id,housingType:'apartment',homeX:block.x,homeZ:block.z,
    propertyValue:price,monthlyHousingCost:Math.round(price*.0004),luxuryPurchaseAt:state.simulationAgeSeconds});
  for(const member of householdMembers(household.id)){
    const wasHome=!member.traveling&&member.indoors&&member.currentLocationId===member.homeId;
    Object.assign(member,{homeId:block.id,homeX:block.x,homeZ:block.z,housingUnitId:block.id,
      housingType:'apartment',homeDistrict:'central',actionUntil:0});
    if(wasHome){
      const door=entrance(member);
      Object.assign(member,door,{y:1.1,indoors:false,movementTrace:[],currentLocationId:null});
    }
  }
  Object.assign(fly,{ownsHome:true,homeEquity:price,homeTier:4,currentLocationId:block.id,
    x:block.x,y:1.1,z:block.z,indoors:true,action:'moving into a luxury residence',
    pendingAction:null,actionUntil:state.simulationAgeSeconds+1800});
  brainRemember(fly,'luxury_home_purchase',{buildingId,price});
  emit('home_purchase',`${fly.id} purchased an apartment at ${buildingId} for ${price.toLocaleString('en-US')} H$.`,
    {flyId:fly.id,buildingId,price,householdId:household.id});
  return true;
}

function assignGroundHouse(fly, tier = 1, household = null) {
  if(fly.homeDistrict==='riverside')return false;
  ensureHousingState();
  const hh = household || state.housing.households[fly.householdId] || createHousehold(fly);
  const free = state.housing.houseLots.filter((lot) => !lot.ownerHouseholdId);
  if (!free.length) return false;
  const lot = free[Math.floor(rand() * free.length)];
  releaseHousingUnit(hh);
  lot.ownerHouseholdId = hh.id;
  const value = lot.baseValue * (1 + (tier - 1) * 0.58);
  hh.housingType = "house";
  hh.unitId = lot.id;
  hh.homeX = lot.x;
  hh.homeZ = lot.z;
  hh.monthlyHousingCost = Math.round(value * 0.003);
  hh.propertyValue = value;
  fly.housingType = "house";
  fly.housingUnitId = lot.id;
  fly.homeX = lot.x;
  fly.homeZ = lot.z;
  fly.homeId=housingHomeLocation(lot);
  fly.ownsHome = true;
  fly.homeTier = tier;
  fly.homeEquity = value;
  return true;
}

function seedSocioeconomicProfile(fly) {
  const roll = rand();
  let cls =
    roll < 0.18 ? "low income" :
    roll < 0.55 ? "working" :
    roll < 0.80 ? "middle" :
    roll < 0.92 ? "affluent" :
    roll < 0.99 ? "wealthy" : "elite";

  if (fly.ageYears < 18) cls = rand() < 0.55 ? "working" : "middle";
  fly.socialClass = cls;

  const profiles = {
    "low income": { cash:[20,180], save:[0,180], debt:[120,850], credit:[430,610], home:0, vehicle:0.05 },
    "working": { cash:[100,650], save:[100,1600], debt:[0,520], credit:[540,700], home:0.05, vehicle:0.28 },
    "middle": { cash:[280,1400], save:[1000,6500], debt:[0,900], credit:[620,770], home:0.22, vehicle:0.62 },
    "affluent": { cash:[900,4200], save:[5500,19000], debt:[0,1500], credit:[690,810], home:0.66, vehicle:0.88 },
    "wealthy": { cash:[2500,10000], save:[16000,65000], debt:[0,2500], credit:[730,835], home:0.92, vehicle:0.96 },
    "elite": { cash:[8000,28000], save:[65000,180000], debt:[0,4000], credit:[780,850], home:1, vehicle:1 },
  };
  const p = profiles[cls];
  fly.money = randRange(...p.cash);
  fly.savings = randRange(...p.save);
  fly.debt = rand() < 0.42 ? randRange(...p.debt) : 0;
  fly.creditScore = Math.round(randRange(...p.credit));

  const hh = createHousehold(fly);
  if (rand() < p.home && fly.ageYears >= 24) {
    const tier = cls === "elite" ? 3 : cls === "wealthy" ? (rand() < 0.55 ? 3 : 2) : cls === "affluent" ? 2 : 1;
    if (!assignGroundHouse(fly, tier, hh)) assignApartment(fly, hh);
  } else {
    assignApartment(fly, hh);
  }

  if (rand() < p.vehicle && fly.ageYears >= 18) {
    fly.vehicle = cls === "wealthy" || cls === "elite"
      ? "compact car"
      : (rand() < 0.48 ? "compact car" : "scooter");
  }
  fly.transitPass = rand() < (fly.vehicle ? 0.28 : 0.72);

  if (fly.ageYears >= 18 && fly.ageYears <= 75) {
    const jobs = JOBS.filter(j=>!j.publicOnly).sort((a,b) => a.wage - b.wage);
    const percentile =
      cls === "elite" ? 0.9 :
      cls === "wealthy" ? 0.82 :
      cls === "affluent" ? 0.72 :
      cls === "middle" ? 0.56 :
      cls === "working" ? 0.38 : 0.2;
    const center = Math.floor(percentile * (jobs.length - 1));
    const idx = Math.max(0, Math.min(jobs.length - 1, center + Math.floor(randRange(-4, 5))));
    const job = jobs[idx];
    if (job && rand() < (cls === "low income" ? 0.68 : 0.9)) {
      fly.jobId = job.id;
      fly.jobTitle = job.title;
      fly.wage = job.wage;
    } else {
      fly.jobId = null;
      fly.jobTitle = null;
      fly.wage = 0;
    }
  }
}

function inheritHousehold(child,mother) {
  const hh=state.housing?.households?.[mother?.householdId];
  if(!hh){createHousehold(child);assignApartment(child);return;}
  if(!hh.members.includes(child.id))hh.members.push(child.id);
  Object.assign(child,{householdId:hh.id,housingType:hh.housingType,housingUnitId:hh.unitId,homeId:mother.homeId,homeX:hh.homeX,homeZ:hh.homeZ,ownsHome:false,homeTier:mother.homeTier||0,homeEquity:0,homeDistrict:mother.homeDistrict||null});
}
function releaseHousingUnit(hh) {
  for(const b of state.housing.apartmentBlocks)b.occupants=(b.occupants||[]).filter(id=>id!==hh.id);
  for(const lot of state.housing.houseLots)if(lot.ownerHouseholdId===hh.id)lot.ownerHouseholdId=null;
}



const eventSubscribers = new Set();
let state = null;
let vehicleHeadway=null;
let activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;
let nationalDefense=null;
let nationalServices=null;
const tourism=createTourismSystem({world:()=>state,emit,remember:brainRemember,weatherDanger,startJourney,moveFly,needsAndActivities,payAndFinance,requestAirClearance:request=>countries.requestAirClearance(request),aviationAdmission:(f,request)=>countries.aviationAdmission(f,request),requestRegionalTrip:(f,to,options)=>regionalAviation.request(f,to,options)});
const {bookIslandHoliday,simulateIslandHoliday,aviationSummary,aviationTick}=tourism;
const roadLife=createRoadLife({world:()=>state,random:brainRand,remember:brainRemember,emit,neuralDrive,startJourney,isWorkCommitted});
const cityServices={world:()=>state,random:brainRand,emit,remember:brainRemember,spend,startJourney,moveFly,needsAndActivities,payAndFinance,isWorkCommitted};
const urbanWorld=createUrbanWorld(cityServices);
const legacySpaceProgram=createSpaceProgram({...cityServices,isUnavailable:(id,f)=>urbanWorld.isUnavailable(id,f)});
const spaceProgram=cityVenue(legacySpaceProgram,unifiedCity);
const countries=createInternationalLife({...cityServices,unifiedCity,neuralDrive,housingHomeLocation,redistribute:false,onConflictStarted:conflict=>nationalDefense?.onConflictStarted(conflict),onPeace:conflict=>nationalDefense?.onPeace(conflict)});
const legacyNorthF1=createNorthF1({...cityServices,onVehicleCollision:(f,other,impact)=>roadLife.recordCollision(f,other,impact),isUnavailable:(id,f)=>urbanWorld.isUnavailable(id,f),northAccount:()=>countries.countryAccount('north-city'),lawfulPresence:(f,id)=>countries.lawfulPresence(f,id),aviationAdmission:(f,request)=>countries.aviationAdmission(f,request),travelCost:(f,id)=>countries.travelCost(f,id),
 interceptMovement:(f,from,to,options)=>countries.interceptMovement(f,from,to,options),
 bookEventHotel:(f,nights)=>cityVisitors.reserveEventRoom(f,nights),releaseEventHotel:f=>cityVisitors.releaseEventRoom(f),
 visitEventAttraction:(f,id,clock)=>cityVisitors.visitEventAttraction?.(f,id,clock),airportTaxi:(f,id)=>cityVisitors.requestAirportTaxi(f,id)});
const northF1=cityVenue(legacyNorthF1,unifiedCity);
const sportsLuxury=createSportsLuxury({...cityServices,requestAirClearance:request=>countries.requestAirClearance(request),aviationAdmission:(f,request)=>countries.aviationAdmission(f,request)});
const cityVisitors=createCityVisitors({...cityServices,brainRandom:brainRand,isUnavailable:(id,f)=>urbanWorld.isUnavailable(id,f),aviationAdmission:(f,request)=>countries.aviationAdmission(f,request),interceptMovement:(f,from,to,options)=>countries.interceptMovement(f,from,to,options),requestRegionalTrip:(f,to,options)=>regionalAviation.request(f,to,options),raceFlights:()=>[...northF1.charters(),...worldCup.charters()],requestRaceOffer:f=>northF1.offer(f),attendRace:f=>northF1.attend(f),advanceHeliTour:simulateHeliTour,createVisitor:(name,index)=>createFly(index,null,{id:`VIS-${String(index).padStart(6,'0')}`,name,visitor:true})});
const legacyWorldCup=createWorldCup({...cityServices,aviationAdmission:(f,q)=>countries.aviationAdmission(f,q),interceptMovement:(f,a,b,o)=>countries.interceptMovement(f,a,b,o),lawfulPresence:(f,id)=>countries.lawfulPresence(f,id),bookEventHotel:(...a)=>cityVisitors.reserveEventRoom(...a),releaseEventHotel:f=>cityVisitors.releaseEventRoom(f),visitEventAttraction:(...a)=>cityVisitors.visitEventAttraction(...a),airportTaxi:(f,id)=>cityVisitors.requestAirportTaxi(f,id)});
const worldCup=cityVenue(legacyWorldCup,unifiedCity);
const legacyRegionalAviation=createRegionalAviationSystem({...cityServices,weatherDanger,
 raceOffer:f=>northF1.offer(f),attendRace:f=>northF1.attend(f),
 schoolAccepting:id=>!urbanWorld.isUnavailable(id)&&(id==='school'||state.flies.some(f=>f.alive&&f.facilityEmployment?.buildingId===id)),
 schoolOpen:(id,clock)=>!urbanWorld.isUnavailable(id)&&Boolean(teacherAtSchool(id,clock)),
 studyAtSchool:(f,clock)=>educationTick(f,clock,activeGameStepSeconds),
aviationAdmission:(f,request)=>countries.aviationAdmission(f,request),requestAirClearance:request=>countries.requestAirClearance(request)});
const regionalAviation=cityVenue(legacyRegionalAviation,unifiedCity);
const civicConflict=createCivicConflict({...cityServices,urbanWorld});
const publicServices=createPublicServices({...cityServices,neuralDrive,urbanWorld,recordViolation:recordLawViolation});
const industrialEconomy=createIndustrialEconomy({...cityServices,neuralDrive,urbanWorld,freightProviders:()=>[countries.economy.freightProvider],countryAccount:id=>countries.countryAccount(id),interceptMovement:(f,from,to,options)=>countries.interceptMovement(f,from,to,options)});
const residentRelationships=createResidentRelationships({...cityServices,urbanWorld,neuralDrive});
const residentVision=createResidentVision({world:()=>state});
const nativeResidentVision=createResidentVision({world:()=>state,buildings:()=>residentGeography?.visionBuildings()||[],includeUrban:false,includeLegacyTraffic:false,actorFilter:f=>f.nativeGeography?.revision===residentGeography?.revision,indoorRoomFor:f=>f.nativeGeography?(f.nativeGeography.currentId===f.nativeGeography.homeId?f.nativeGeography.homeUnitId:f.nativeGeography.currentId):null});
const residentSelfModel=createResidentSelfModel({world:()=>state,workplaceFor:residentWorkplace});
function perceiveResident(fly,clock){
 if(!fly?.alive||!fly.brain)return;
 const time={...clock,at:state.simulationAgeSeconds};
 residentSelfModel.observe(fly,(fly.nativeGeography?nativeResidentVision:residentVision).observe(fly,time),time);
}
function updateResidentPerception(clock,budget=96){
 const actors=neuralActors();if(!actors.length)return;
 const count=Math.min(actors.length,Math.max(1,Math.min(320,Number(budget)||96)));
 let cursor=Math.max(0,Number(state.perceptionCursor||0))%actors.length;
 for(let n=0;n<count;n++)perceiveResident(actors[(cursor+n)%actors.length],clock);
 state.perceptionCursor=(cursor+count)%actors.length;
}
const nationalDefenseWorld=createNationalDefenseIntegration({...cityServices,urbanWorld,countryAccount:id=>countries.countryAccount(id)});
nationalServices=createNationalServices({...cityServices,managesFireResponse:()=>urbanWorld.fireService.managesCountry('north-city'),mayWork:(f,country,options)=>countries.mayWork(f,country,options),countryAccount:id=>countries.countryAccount(id),runwayAvailable:request=>regionalAviation.runwayAvailable(request)});
nationalDefense=cityVenue(createNationalDefense({...cityServices,...nationalDefenseWorld,international:countries,homeLocation:f=>({id:f.homeId,x:f.homeX??location(f.homeId).x,z:f.homeZ??location(f.homeId).z})}),unifiedCity);
function neuralActors(){return [...state.flies,...(state.cityVisitors?.visitors||[])].filter(f=>f.alive&&!f.departed);}
function syncDistrictHousingPrices(){
 const base=new Map(APARTMENTS.map(b=>[b.id,b]));
 const houses=new Map(HOUSE_LOTS.map(b=>[b.id,b]));for(const lot of state.housing.houseLots){const plot=houses.get(lot.id);if(plot)lot.baseValue=plot.baseValue;}
 for(const block of state.housing.apartmentBlocks){const plot=base.get(block.id);if(plot&&!plot.luxury){block.rent=plot.rent;block.purchaseValue=plot.purchaseValue;}}
 for(const hh of Object.values(state.housing.households)){if(hh.housingType==='apartment'&&!hh.propertyValue&&base.get(hh.unitId)&&!base.get(hh.unitId).luxury)hh.monthlyHousingCost=base.get(hh.unitId).rent;else if(hh.housingType==='house'&&houses.has(hh.unitId)&&districtAt(houses.get(hh.unitId))==='west')hh.monthlyHousingCost=Math.round(houses.get(hh.unitId).baseValue*.003);}
}
function initCityServices(){
 if(unifiedCity()){retireLegacyCitySystems(state);applyLibertyWellnessPulse(state);}
 relocateNorthCustoms(state);
 relocateNorthTower(state);
 relocateHansdrexAirport(state);
 syncDistrictHousingPrices();state.emergencyServicesEnabled=true;migrateNorthIndustry(state);publicServices.initializeCadre();urbanWorld.init();normalizeHousingCapacities(state.housing,BUILDINGS);restoreHospitalityPremises(state);sportsLuxury.init();cityVisitors.init();regionalAviation.init();civicConflict.init();residentRelationships.init();publicServices.init();
 if(!state.nationalResidenceMigration?.version){
  const beforeIds=new Set(state.flies.map(f=>f.id)),moneyBefore=liquidMoneySupply();
  if(state.flies.filter(f=>f.alive).length<1000)replenishResidents(1000,'one-time national population allocation');
  const arrivals=state.flies.filter(f=>!beforeIds.has(f.id));
  state.nationalSettlementArrivals={at:state.simulationAgeSeconds,added:arrivals.length,arrivalIds:arrivals.map(f=>f.id),externalCapital:liquidMoneySupply()-moneyBefore};
  applyNationalResidences(state,{housingHomeLocation,remember:brainRemember,targetTotal:state.flies.filter(f=>f.alive).length,targetNorth:250});
 }
 countries.init();industrialEconomy.init();nationalDefenseWorld.init();nationalServices.init();nationalDefense.init();
 settleHawaiiResidents(state,{createResident:()=>{const f=createFly(state.flies.length);seedSocioeconomicProfile(f);return f;},releaseHousingUnit,parkingPoint,liquidMoneySupply,remember:brainRemember,emit,jobs:JOBS.filter(j=>j.id.startsWith('island-'))});
 const mansion=state.urbanWorld?.buildings?.['hansdrex-mansion'];
 if(mansion&&!state.urbanWorld.projects?.some(p=>p.buildingId===mansion.id&&!['complete','cancelled'].includes(p.stage))){delete state.urbanWorld.buildings[mansion.id];for(const fire of state.urbanWorld.fires||[])if(fire.buildingId===mansion.id)fire.containedAt=state.simulationAgeSeconds||1;}
}
function specialActivity(f,clock){
  if(f.fireEngineDuty||f.onFireEngine||f.ambulanceDuty||f.onAmbulance)return urbanWorld.handleResident(f,clock);
  if(f.urbanTask&&urbanWorld.handleResident(f,clock))return true;
  if(nationalDefense.handleResident(f,clock))return true;
  if((f.taxiJobId||f.airportTaxiWait||f.airportDepartureWalk||String(f.cityService||'').startsWith('TAXI-')||f.cityService==='AIRPORT-TAXI-SHIFT')&&cityVisitors.handleResident(f,clock))return true;
  if(regionalAviation.handleResident(f,clock))return true;
  if(countries.handleResident(f,clock))return true;
  if(worldCup.handleResident(f,clock))return true;
  if(northF1.handleResident(f,clock))return true;
  if(nationalServices.handleResident(f,clock))return true;
  if(f.industrialFreightDuty)return industrialEconomy.handleResident(f,clock);
  if(residentRelationships.handleResident(f,clock))return true;
  if(civicConflict.handleResident(f,clock))return true;
  if(publicServices.handleResident(f,clock))return true;
  if(industrialEconomy.handleResident(f,clock))return true;
  if(cityVisitors.handleResident(f,clock))return true;
  return urbanWorld.handleResident(f,clock)||sportsLuxury.handleResident(f,clock);
}
function finishSpecialActivity(f,clock){
  // Committed civic work, shelter and leisure must not suspend the resident's life.
  if(f.action==='attending a community school')educationTick(f,clock,activeGameStepSeconds);
  applyPowerEffects(f,clock);updateSocialClass(f);completePregnancy(f);
  mentalHealthAndMortality(f);if(f.alive)regulateEmotions(f,clock);
  f.movementTrace=[...(f.movementTrace||[]),{x:f.x,y:f.y,z:f.z,t:state.simulationAgeSeconds}].slice(-8);
}
let tickBusy = false;
let neuralSyncBusy = false;
let lastNeuralSyncAt = 0;
let neuralSyncEnabled = true;

function snapshotLooksUsable(candidate) {
  return Boolean(
    candidate &&
    Array.isArray(candidate.flies) &&
    candidate.flies.length > 0 &&
    Number.isFinite(Number(candidate.simulationAgeSeconds)) &&
    Number(candidate.simulationAgeSeconds) >= 0
  );
}

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function location(id) {
  if(activeNativeResident){const source=nativeGeographyFor(activeNativeResident).locationFor(id,activeNativeResident);if(source)return source;}
  return LOCATIONS.find((l) => l.id === id) || LOCATIONS[0];
}
function samePhysicalVenue(a,b){
 if(a.nativeGeography||b.nativeGeography)return Boolean(a.nativeGeography&&b.nativeGeography&&a.nativeGeography.revision===b.nativeGeography.revision&&a.nativeGeography.currentId===b.nativeGeography.currentId&&!a.traveling&&!b.traveling&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<40);
 return a.currentLocationId===b.currentLocationId;
}

function homeLocations() {
  return LOCATIONS.filter((l) => l.type === "home"&&!l.id.startsWith('HAWAII-HOME-'));
}

function rand() {
  state.rngState = (Math.imul(state.rngState >>> 0, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function randRange(a, b) {
  return a + (b - a) * rand();
}

function hashText(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createBrainInstance(flyId, mother = null, father = null) {
  const serial = state.nextBrainId++;
  const id = `BRAIN-${String(serial).padStart(6, "0")}`;
  const seed = (hashText(`${WORLD_SEED}:${flyId}:${id}`) ^ (serial * 2654435761)) >>> 0;
  const parentBrains = [mother?.brain?.id, father?.brain?.id].filter(Boolean);

  const inherited = (key, fallback) => {
    const vals = [mother?.brain?.plasticity?.[key], father?.brain?.plasticity?.[key]].filter(Number.isFinite);
    const base = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : fallback;
    const mutation = (((seed >>> (serial % 16)) & 255) / 255 - 0.5) * 0.08;
    return Math.max(0.05, Math.min(0.95, base + mutation));
  };

  return {
    id,
    seed,
    rngState: seed || 1,
    lineage: {
      parentBrainIds: parentBrains,
      generation: parentBrains.length ? Math.max(mother?.generation || 1, father?.generation || 1) + 1 : 1,
    },
    bornAtSimulationSeconds: state.simulationAgeSeconds,
    plasticity: {
      learningRate: inherited("learningRate", 0.36),
      noveltyBias: inherited("noveltyBias", 0.48),
      socialBias: inherited("socialBias", 0.5),
      riskBias: inherited("riskBias", 0.42),
      persistence: inherited("persistence", 0.58),
    },
    dynamic: {
      fatigue: 0.2,
      arousal: 0.35,
      curiosity: 0.5,
      rewardExpectation: 0,
      stressLoad: 0.2,
    },
    memory: {
      episodes: [],
      locationReward: {},
      socialAffinity: {},
    },
    decisionCount: 0,
    lastDecision: "resting",
    lastConfidence: 0.5,
    fullConnectome: {
      connected: false,
      lastSyncAt: 0,
      neuralStepsTotal: 0,
      activeNeurons: 0,
      activity: 0,
      locomotionX: 0,
      locomotionZ: 0,
      approachDrive: 0,
      avoidDrive: 0,
      socialDrive: 0,
      restDrive: 0,
      exploreDrive: 0,
      consumeDrive: 0,
      motorDrive: 0,
      confidence: 0,
      fullConnectome: false,
      neurons: 0,
      edges: 0,
      steppedThisSync: false,
    },
  };
}

function brainRand(fly) {
  if (!fly.brain) fly.brain = createBrainInstance(fly.id);
  fly.brain.rngState = (Math.imul(fly.brain.rngState >>> 0, 1664525) + 1013904223) >>> 0;
  return fly.brain.rngState / 4294967296;
}

function brainRange(fly, a, b) {
  return a + (b - a) * brainRand(fly);
}

function brainRemember(fly, kind, payload = {}) {
  const episodes = fly.brain?.memory?.episodes;
  if (!episodes) return;
  episodes.push({
    t: state.simulationAgeSeconds,
    day: gameClock().day,
    kind,
    ...payload,
  });
  if (episodes.length > 32) episodes.splice(0, episodes.length - 32);
  residentSelfModel.remember(fly,kind,payload,{...gameClock(),at:state.simulationAgeSeconds});
}

function updateBrainDynamics(fly) {
  if (!fly.brain) return;
  const d = fly.brain.dynamic;
  d.fatigue = clamp((100 - fly.energy) / 100 * 0.72 + fly.stress / 100 * 0.28, 0, 1);
  d.arousal = clamp(fly.excitement / 100 * 0.58 + fly.stress / 100 * 0.42, 0, 1);
  d.stressLoad = clamp(d.stressLoad * 0.94 + fly.stress / 100 * 0.06, 0, 1);
  d.curiosity = clamp(d.curiosity * 0.992 + brainRange(fly, -0.015, 0.018), 0.05, 0.95);
}

function brainLearnFromOutcome(fly, before) {
  if (!fly.brain) return;
  const reward =
    (fly.happiness - before.happiness) * 0.08 +
    (before.stress - fly.stress) * 0.06 +
    (before.hunger - fly.hunger) * 0.04 +
    (fly.health - before.health) * 0.05;
  const key = fly.currentLocationId || "unknown";
  const lr = fly.brain.plasticity.learningRate;
  const old = Number(fly.brain.memory.locationReward[key] || 0);
  fly.brain.memory.locationReward[key] = old * (1 - lr * 0.08) + reward * lr * 0.08;
  fly.brain.dynamic.rewardExpectation =
    fly.brain.dynamic.rewardExpectation * 0.96 + reward * 0.04;
}

function pick(items) {
  return items[Math.floor(rand() * items.length)] ?? items[0];
}

function jittered(loc, radius = 3) {
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(rand()) * radius;
  return { x: loc.x + Math.cos(a) * r, z: loc.z + Math.sin(a) * r };
}

// Navigation follows the geometry used by the renderer.
const buildPedestrianRoute=pedestrianRoute;
const buildRoadRoute=vehicleRoute;
const legalDestinationPoint=entrance;
let shelterBuildingIds=new Set(),shelterBuildingCount=-1,shelterGeometryRevision=-1;
function nearestRainShelter(fly){
 if(shelterBuildingCount!==BUILDINGS.length||shelterGeometryRevision!==urbanGeometryRevision){shelterBuildingCount=BUILDINGS.length;shelterGeometryRevision=urbanGeometryRevision;shelterBuildingIds=new Set(BUILDINGS.map(b=>b.id));}
 let nearest=null,best=Infinity;
 for(const site of LOCATIONS){
  if(!shelterBuildingIds.has(site.id))continue;
  const distance=(site.x-fly.x)**2+(site.z-fly.z)**2;
  if(distance<best&&!urbanWorld.isUnavailable(site.id,fly)){nearest=site;best=distance;}
 }
 return nearest;
}
function stopForSignal(fly,end){
 if(!["car","scooter"].includes(fly.transitMode))return null;
 return signalBarrier(fly,end,state.simulationAgeSeconds/Math.max(1,GAME_SECONDS_PER_REAL_SECOND));
}
function trainedSkillsForJob(jobId,title=""){
  if(jobId==='firefighter')return {fireSafety:.9,rescue:.85,driving:.8};
  if(jobId==='paramedic')return {medicine:.9,emergencyCare:.95,driving:.8};
  if(jobId==="police") return {law:1,patrol:0.92,deescalation:0.88,arrestProcedure:0.95};
  if(jobId==="doctor"||title==="doctor") return {medicine:0.96,diagnosis:0.93,emergencyCare:0.91};
  if(String(title).includes("nurse")||String(jobId).includes("hospital")) return {medicine:0.76,emergencyCare:0.74};
  if(jobId==="riverside-school") return {teaching:.82,mentoring:.78};
  if(jobId==="vehicle-showroom") return {sales:0.85,vehicleKnowledge:0.84};
  if(String(jobId||"").startsWith("power")||jobId==="grid-dispatch") return {electrical:0.94,gridOperations:0.92,safety:0.91,maintenance:0.86};
  if(String(jobId||"").startsWith("heli-pilot")) return {aviation:0.98,flightSafety:0.96,navigation:0.94,sightseeing:0.88};
  if(String(jobId||"").startsWith("heli-ground")) return {groundOps:0.94,flightSafety:0.90,customerService:0.84};
  return {};
}
function ensureProfessionalTraining(fly){
 const baseline=trainedSkillsForJob(fly.jobId,fly.jobTitle);fly.professionSkills=fly.professionSkills||{};
 for(const [key,value]of Object.entries(baseline))fly.professionSkills[key]=Math.max(Number(fly.professionSkills[key]||0),value);
 if(fly.jobId==="police")fly.lawAwareness=Math.max(fly.lawAwareness||0,.98);
}
function recordLawViolation(fly,type,severity=1){
  fly.lawViolations=Number(fly.lawViolations||0)+1;fly.wantedUntil=state.simulationAgeSeconds+1800*severity;fly.lastViolationAt=state.simulationAgeSeconds;fly.stress=clamp(fly.stress+4*severity);fly.happiness=clamp(fly.happiness-1.5*severity);fly.criminalRecord=Array.isArray(fly.criminalRecord)?fly.criminalRecord:[];const evidence=clamp(0.46+severity*0.08+brainRange(fly,-0.08,0.12),0.25,0.98);fly.criminalRecord.push({type,severity,evidence,day:gameClock().day,time:state.simulationAgeSeconds});if(type==="murder"||severity>=5)fly.capitalCharge=true;brainRemember(fly,"law_violation",{type,severity,evidence});emit("law_violation",fly.id+" violated Hansdrex law: "+type+".",{flyId:fly.id,type,severity,evidence});
}
function lawEnforcement(fly){
  if(!fly.alive||fly.jobId==="police") return;
  if(processCriminalJustice(fly))return true;
  if(fly.arrestedUntil&&state.simulationAgeSeconds<fly.arrestedUntil){
    const station=location("police");fly.x=station.x;fly.z=station.z;fly.indoors=true;fly.onTrain=false;fly.sleeping=false;fly.currentLocationId="police";fly.targetLocationId="police";fly.routeWaypoints=[];fly.vx=fly.vz=0;fly.traveling=false;fly.action="detained at Hansdrex Police";fly.stress=clamp(fly.stress+0.03);fly.happiness=clamp(fly.happiness-0.02);return true;
  }
  if(fly.arrestedUntil&&state.simulationAgeSeconds>=fly.arrestedUntil){fly.arrestedUntil=0;fly.wantedUntil=0;fly.actionUntil=0;fly.action="released from police custody";}
  if(Number(fly.wantedUntil||0)>state.simulationAgeSeconds){
    const officers=state.flies.filter((x)=>x.alive&&x.jobId==="police");
    const officer=officers.sort((a,b)=>Math.hypot(a.x-fly.x,a.z-fly.z)-Math.hypot(b.x-fly.x,b.z-fly.z))[0];
    if(officer&&(!officer.traveling&&!officer.sleeping&&Math.hypot(officer.x-fly.x,officer.z-fly.z)<10)){
      const skill=Number(officer.professionSkills?.arrestProcedure||0.7),fine=Math.min(fly.money,20+fly.lawViolations*8);
      fly.money-=fine;state.treasury.cash+=fine;fly.arrestedUntil=state.simulationAgeSeconds+600+skill*600;fly.wantedUntil=0;fly.stress=clamp(fly.stress+18);fly.happiness=clamp(fly.happiness-8);if(fly.capitalCharge&&!fly.trialAt){fly.trialAt=state.simulationAgeSeconds+86400;fly.trialResolved=false;fly.arrestedUntil=Math.max(fly.arrestedUntil,fly.trialAt+3600);}
      officer.brainDecision=`arrested ${fly.id}`; officer.brainConfidence=skill;
      emit("arrest",`${officer.id} arrested ${fly.id}; fine ${fine.toFixed(0)} H$.`,{officerId:officer.id,flyId:fly.id,fine});
      return true;
    }
  }
  return false;
}
function professionalService(fly,gameSeconds=activeGameStepSeconds){
  if(fly.traveling||fly.sleeping||!fly.indoors||!fly.nativeGeography&&urbanWorld.isUnavailable(fly.currentLocationId,fly))return;
  if(fly.nativeGeography&&(!nativeGeographyFor(fly).isAtLocation(fly.nativeGeography.currentId,fly)||nativeGeographyFor(fly).resolve(fly.nativeGeography.currentId,fly)?.purpose!=='health'))return;
  ensureProfessionalTraining(fly);
  if(fly.nativeGeography?Number(fly.professionSkills?.medicine||0)>.5&&/^working|treating/.test(fly.action||''):fly.jobId==="doctor"&&fly.currentLocationId==="hospital-central"){
    const skill=Number(fly.professionSkills?.medicine||0.8);
    const patient=state.flies.find((p)=>p.alive&&!p.traveling&&p.indoors&&p.id!==fly.id&&(fly.nativeGeography||p.currentLocationId==="hospital-central")&&samePhysicalVenue(fly,p)&&(p.health<82||p.illness));
    if(patient){const elapsed=fly.nativeGeography?libertyPhysiologySteps(gameSeconds):1;patient.health=clamp(patient.health+0.12*skill*elapsed);patient.stress=clamp(patient.stress-0.08*skill*elapsed);if(patient.health>88&&brainRand(fly)<(fly.nativeGeography?libertyElapsedProbability(0.02*skill,gameSeconds):0.02*skill))patient.illness=null;fly.brainDecision=`treating ${patient.id}`;}
  }
}

function ensureUtilityState(){
  state.utilities=state.utilities||{powerPlant:{cash:65000,fuelReserve:18000,maintenance:0.94,generation:0,capacity:0,demand:0,gridOnline:true,lastHourKey:-1,outages:0,totalRevenue:0},householdAccounts:{},lastBillingDay:0,disconnectedHouseholds:0};
  state.utilities.powerPlant=state.utilities.powerPlant||{cash:65000,fuelReserve:18000,maintenance:0.94,generation:0,capacity:0,demand:0,gridOnline:true,lastHourKey:-1,outages:0,totalRevenue:0};
  state.utilities.householdAccounts=state.utilities.householdAccounts||{};ensureHousingState();
  // Account creation is lazy per household; do not scan every household for every resident.
}
function utilityAccount(id){
 ensureUtilityState();
 return state.utilities.householdAccounts[id] ||= {balance:0,powerOn:true,overdueDays:0,lastBilledDay:0,lastPaymentDay:0,illegalConnectionUntil:0,usage:0};
}
const GRID_JOB_IDS=new Set(['power','power-evening','power-night','grid-dispatch']);
function ensurePowerPlantStaff(){
  const staff=state.flies.filter(f=>f.alive&&f.ageYears>=18&&f.ageYears<=75&&GRID_JOB_IDS.has(f.jobId));
  // Cover three crews from existing grid employees first. Never recruit over another profession.
  const candidates=staff.length<18?state.flies.filter(f=>f.alive&&f.ageYears>=20&&f.ageYears<=68&&!f.jobId&&!f.businessId&&!f.businessEmployeeOf&&!f.facilityEmployment&&!f.urbanTask&&!f.cityService&&!f.civicDuty&&!f.fireEngineDuty&&!f.ambulanceDuty)
    .sort((a,b)=>(b.intelligence+b.traits.resilience+b.traits.ambition)-(a.intelligence+a.traits.resilience+a.traits.ambition)):[];
  while(staff.length<18&&candidates.length){
    const f=candidates.shift(),job=JOBS.find(j=>j.id===['power','power-evening','power-night'][staff.length%3]);
    f.jobId=job.id;f.jobTitle=job.title;f.wage=job.wage;f.professionSkills={...f.professionSkills,...trainedSkillsForJob(job.id,job.title)};
    brainRemember(f,'critical_infrastructure_job',{jobId:job.id});staff.push(f);
  }
  const shifts=[6,14,22],counts=new Map(shifts.map(start=>[start,0])),quotas=new Map(shifts.map((start,i)=>[start,Math.floor(staff.length/3)+(i<staff.length%3?1:0)]));
  for(const f of staff)if(f.gridRosterVersion===1&&shifts.includes(f.gridShiftStart))counts.set(f.gridShiftStart,counts.get(f.gridShiftStart)+1);
  const pending=staff.filter(f=>f.gridRosterVersion!==1||!shifts.includes(f.gridShiftStart)).sort((a,b)=>a.id.localeCompare(b.id));
  for(const f of pending){
    const preferred=f.jobId==='power-night'?22:f.jobId==='power-evening'?14:6;
    const start=counts.get(preferred)<quotas.get(preferred)?preferred:[...shifts].sort((a,b)=>counts.get(a)-counts.get(b))[0];
    f.gridPreviousSchedule||={start:f.preferredWorkStart,hours:f.preferredWorkHours};
    f.gridShiftStart=start;f.gridRosterVersion=1;f.preferredWorkStart=start;f.preferredWorkHours=8;
    counts.set(start,counts.get(start)+1);brainRemember(f,'grid_shift_rota',{start,hours:8,jobId:f.jobId});
  }
  return staff;
}
function householdMembers(hhId){const hh=state.housing?.households?.[hhId];if(!hh)return[];return(hh.members||[]).map((id)=>state.flies.find((f)=>f.id===id&&f.alive)).filter(Boolean);}
function collectElectricBill(hhId,amount){let remaining=Math.max(0,amount),paid=0;const members=householdMembers(hhId).sort((a,b)=>(b.money+b.savings)-(a.money+a.savings));for(const fly of members){if(remaining<=0)break;const p=Math.min(Math.max(0,fly.money),remaining);fly.money-=p;remaining-=p;paid+=p;}if(remaining>0)for(const fly of members){if(remaining<=0)break;const acc=state.utilities.householdAccounts[hhId];if(!(acc.overdueDays>0||fly.traits.thrift<0.62||neuralDrive(fly,"avoidDrive")>0.58))continue;const p=Math.min(Math.max(0,fly.savings),remaining);fly.savings-=p;remaining-=p;paid+=p;}if(paid>0){state.utilities.powerPlant.cash+=paid;state.utilities.powerPlant.totalRevenue+=paid;state.totalTransactions+=1;}return paid;}
function householdHasPower(fly){ensureUtilityState();const acc=utilityAccount(fly.householdId),illegal=Number(acc?.illegalConnectionUntil||0)>state.simulationAgeSeconds;return Boolean(state.utilities.powerPlant.gridOnline&&(acc?.powerOn!==false||illegal));}
function billElectricity(clock){
  ensureUtilityState();if(state.utilities.lastBillingDay===clock.day)return;state.utilities.lastBillingDay=clock.day;const level=Number(state.centralBank?.priceLevel||1);
  for(const hh of Object.values(state.housing?.households||{})){const acc=utilityAccount(hh.id),members=householdMembers(hh.id);if(!members.length)continue;const tier=Math.max(...members.map((f)=>Number(f.homeTier||0)),0),usage=(hh.housingType==="house"?7.5+tier*2.6:5.5)+Math.max(0,members.length-1)*1.25,bill=usage*0.34*level*(state.libertyGeography?1:districtProfile({x:hh.homeX,z:hh.homeZ}).living);acc.usage=usage;acc.balance+=bill;acc.lastBilledDay=clock.day;const paid=collectElectricBill(hh.id,acc.balance);acc.balance=Math.max(0,acc.balance-paid);if(acc.balance>0.5)acc.overdueDays+=1;else{acc.overdueDays=0;acc.lastPaymentDay=clock.day;}const wasOn=acc.powerOn!==false;if(acc.overdueDays>=2||acc.balance>18+members.length*4)acc.powerOn=false;if(!acc.powerOn&&acc.balance<1.5){acc.powerOn=true;acc.overdueDays=0;acc.illegalConnectionUntil=0;emit("power_reconnected","Electricity restored to household "+hh.id+".",{householdId:hh.id});}if(wasOn&&!acc.powerOn)emit("power_cut","Hansdrex Power disconnected household "+hh.id+" for unpaid debt "+acc.balance.toFixed(1)+" "+CURRENCY_CODE+".",{householdId:hh.id,debt:acc.balance});}
  state.utilities.disconnectedHouseholds=Object.values(state.utilities.householdAccounts).filter((a)=>a.powerOn===false).length;
}
function simulatePowerGrid(clock){
  ensureUtilityState();const plant=state.utilities.powerPlant,hourKey=clock.day*24+clock.hour;if(state.libertyGeography&&plant.lastHourKey===hourKey)return;const staff=ensurePowerPlantStaff();
  if(plant.lastHourKey===hourKey)return;plant.lastHourKey=hourKey;
  if(state.libertyGeography)refreshNativeWorkplaces();
  const onDuty=staff.filter(f=>!f.traveling&&!f.sleeping&&f.currentLocationId==='power'&&String(f.action||'').startsWith('working')&&f.health>30&&(!f.nativeGeography||nativeWorkStatus(f,clock).onShift&&f.nativeGeography.currentId===f.nativeGeography.workplaceId&&(()=>{const p=nativeGeographyFor(f).locationFor('power',f);return p&&Math.hypot(f.x-p.x,f.y-f.nativeGeography.groundOffset-p.y,f.z-p.z)<=3;})()));
  const activeHouseholds=new Set(state.flies.filter(f=>f.alive&&f.householdId).map(f=>f.householdId));
  const connectedIds=[...activeHouseholds].filter(id=>utilityAccount(id).powerOn!==false),connected=connectedIds.length;
  // The existing metered network also supplies North/Hawaii as paid imports.
  // A national treasury or an escrow wallet is not another physical customer.
  const premises=new Map(),sites=new Map([...LOCATIONS,...BUILDINGS,...Object.values(state.urbanWorld?.buildings||{})].map(p=>[p.id,p]));
  const financial=sector=>['escrow','national-treasury','national-trade'].includes(sector);
  for(const [id,b]of Object.entries(state.businesses||{})){
    if(financial(b.sector)||id.startsWith('treasury:')||id.includes('escrow'))continue;
    const locationId=b.locationId||id,site=sites.get(locationId);if(site)premises.set(locationId,site);
  }
  for(const b of Object.values(state.enterprises||{}))if(b.status==='operating'&&!financial(b.sector)){
    const site=sites.get(b.locationId);if(site)premises.set(b.locationId,site);
  }
  if(state.libertyGeography){premises.clear();for(const p of residentGeography.publicLocations())if(!['housing','park'].includes(p.purpose))premises.set(p.id,p);}
  plant.nationalConnections=Object.fromEntries(['hansdrex','north-city','hawaii'].map(id=>[id,{households:0,premises:0}]));
  for(const id of connectedIds){const hh=state.housing.households[id],country=economicHomeCountry(hh?.unitId,{x:hh?.homeX,z:hh?.homeZ});if(plant.nationalConnections[country])plant.nationalConnections[country].households++;}
  for(const site of premises.values()){const country=economicCountryAt(site);if(plant.nationalConnections[country])plant.nationalConnections[country].premises++;}
  if(state.libertyGeography)plant.nationalConnections={hansdrex:{households:connected,premises:premises.size},'north-city':{households:0,premises:0},hawaii:{households:0,premises:0}};
  plant.commercialPremises=premises.size;
  plant.demand=45+connected*1.35+premises.size*4.2;
  plant.onDuty=onDuty.length;plant.roster=Object.fromEntries([6,14,22].map(start=>[start,staff.filter(f=>f.gridShiftStart===start).length]));
  // Existing turbine equipment retains its original 185-unit nameplate. Further modules are paid assets.
  plant.installedCapacity=Number(plant.installedCapacity||185);
  plant.assetLedger||=[];plant.maintenance=clamp(Number(plant.maintenance??.9)-.001-weatherDanger()*.004,.38,1);
  const contractor=state.businesses['grid-engineering']||=( {cash:0,inventory:0,price:0,sector:'domestic-grid-engineering'});
  const transfer=amount=>{plant.cash-=amount;contractor.cash+=amount;state.totalTransactions++;plant.serviceSpending=Number(plant.serviceSpending||0)+amount;};
  if(onDuty.length&&plant.maintenance<.97){
    const restored=Math.min(.12,onDuty.length*.03,.98-plant.maintenance),cost=Math.ceil(restored*800+onDuty.length*2);
    if(plant.cash>=cost){transfer(cost);plant.maintenance+=restored;plant.maintenanceWorkHours=Number(plant.maintenanceWorkHours||0)+onDuty.length;
      plant.assetLedger.push({type:'overhaul',at:state.simulationAgeSeconds,workers:onDuty.map(f=>f.id),restored,cost});}
  }
  const target=Math.min(2400,Math.ceil(plant.demand*1.25/100)*100);
  if(onDuty.length>=2&&plant.installedCapacity<target){
    // Each paid turbine module needs two actual onsite operators. Independent
    // crews can commission modules in parallel instead of serializing the
    // entire expanded city's recovery behind one artificial module per hour.
    const added=Math.min(100*Math.floor(onDuty.length/2),target-plant.installedCapacity),cost=added*9+onDuty.length*2;
    if(plant.cash>=cost){transfer(cost);plant.installedCapacity+=added;plant.installationWorkHours=Number(plant.installationWorkHours||0)+onDuty.length;
      plant.assetLedger.push({type:'turbine-module',at:state.simulationAgeSeconds,workers:onDuty.map(f=>f.id),capacity:added,cost});
      emit('grid_capacity',`Grid crews commissioned ${added} units of paid generating capacity.`,{capacity:plant.installedCapacity,cost,workers:onDuty.length});}
  }
  plant.assetLedger=plant.assetLedger.slice(-48);
  if(plant.fuelReserve<1200&&plant.cash>900){plant.cash-=650;state.externalTrade||={exports:0,imports:0};state.externalTrade.imports+=650;plant.fuelReserve+=6500;emit('power_fuel','Hansdrex Power purchased fuel reserves.',{fuelReserve:plant.fuelReserve});}
  plant.fuelReserve=Math.max(0,plant.fuelReserve-Math.max(12,plant.demand*.055));
  const civicGeneration=state.libertyGeography?0:urbanWorld.serviceCapacity(clock).power;
  plant.capacity=plant.installedCapacity+civicGeneration;
  plant.civicGenerationCapacity=civicGeneration;
  // Commissioned turbine modules include controls: two operators cover full dispatch; one can run a reduced load.
  const fuelFactor=plant.fuelReserve>0?1:.25,staffFactor=.3+.7*Math.min(1,onDuty.length/2);
  plant.generation=Math.min((plant.installedCapacity*staffFactor+civicGeneration)*plant.maintenance*fuelFactor,plant.demand*1.08);
  const online=plant.maintenance>=.9&&plant.generation>=plant.demand*.72;
  if(online!==plant.gridOnline){plant.gridOnline=online;if(online)emit('grid_restored','Hansdrex electrical grid returned to stable operation.',{generation:plant.generation,demand:plant.demand,onDuty:onDuty.length});else{plant.outages=Number(plant.outages||0)+1;emit('grid_outage','Hansdrex grid entered a blackout.',{generation:plant.generation,demand:plant.demand,onDuty:onDuty.length});}}
  billElectricity(clock);
  state.utilities.disconnectedHouseholds=[...activeHouseholds].filter(id=>utilityAccount(id).powerOn===false).length;
}
function applyPowerEffects(fly,clock){if(!fly.alive||fly.traveling||!fly.indoors||fly.currentLocationId!==fly.homeId)return;const powered=householdHasPower(fly);fly.powerOn=powered;if(powered)return;const night=clock.hour>=19||clock.hour<6,elapsed=fly.nativeGeography?libertyPhysiologySteps(activeGameStepSeconds):1;fly.stress=clamp(fly.stress+(night?0.08:0.035)*elapsed);fly.happiness=clamp(fly.happiness-(night?0.035:0.012)*elapsed);if(fly.sleeping){fly.energy=clamp(fly.energy-0.04*elapsed);fly.sleepDebt=clamp(fly.sleepDebt+0.025*elapsed);}}
function simulateCrime(fly){
  if(!fly.alive||fly.traveling||fly.sleeping||fly.ageYears<18||fly.arrestedUntil)return;ensureUtilityState();const acc=state.utilities.householdAccounts?.[fly.householdId];
  if(acc?.powerOn===false&&Number(acc.illegalConnectionUntil||0)<=state.simulationAgeSeconds){const desperation=clamp((20-fly.money)/20,0,1)+fly.stress/100*0.45+fly.traits.risk*0.42+(1-fly.lawAwareness)*0.35;if(brainRand(fly)<0.00025*desperation){acc.illegalConnectionUntil=state.simulationAgeSeconds+21600;fly.brainDecision="illegally reconnecting electricity";recordLawViolation(fly,"electricity theft",1.8);emit("power_theft",fly.id+" illegally bypassed a disconnected meter.",{flyId:fly.id,householdId:fly.householdId});}}
  if(fly.money<2&&fly.hunger>72&&state.businesses?.[fly.currentLocationId]&&brainRand(fly)<0.00018*(0.5+fly.traits.risk)){const b=state.businesses[fly.currentLocationId],stolen=Math.min(Number(b.cash||0),brainRange(fly,3,18));if(stolen>0){b.cash-=stolen;fly.money+=stolen;recordLawViolation(fly,"theft",1.5);emit("crime",fly.id+" stole "+stolen.toFixed(1)+" "+CURRENCY_CODE+".",{flyId:fly.id,type:"theft",amount:stolen});}}
  const aggression=fly.stress/100*0.40+fly.traits.risk*0.32+(1-fly.traits.empathy)*0.36;if(aggression>0.83&&brainRand(fly)<0.000035){const victim=state.flies.find((v)=>v.alive&&v.id!==fly.id&&v.currentLocationId===fly.currentLocationId&&Math.hypot(v.x-fly.x,v.z-fly.z)<5);if(victim){const damage=brainRange(fly,12,42)*(0.72+fly.traits.risk*0.55);victim.health=clamp(victim.health-damage);victim.stress=clamp(victim.stress+24);if(victim.health<=1&&brainRand(fly)<0.22){victim.alive=false;victim.causeOfDeath="homicide";state.deaths+=1;recordLawViolation(fly,"murder",6);emit("homicide",fly.id+" killed "+victim.id+".",{flyId:fly.id,victimId:victim.id});}else{recordLawViolation(fly,"assault",3);emit("assault",fly.id+" assaulted "+victim.id+".",{flyId:fly.id,victimId:victim.id,damage});}}}
}
function processCriminalJustice(fly){
  if(!fly.alive)return true;const now=state.simulationAgeSeconds;if(fly.executionAt&&now>=fly.executionAt){fly.alive=false;fly.causeOfDeath="capital punishment";state.deaths+=1;state.justice.executions=Number(state.justice.executions||0)+1;emit("execution",fly.id+" was executed after a capital murder conviction.",{flyId:fly.id,sentence:fly.sentence});return true;}
  if(fly.trialAt&&now>=fly.trialAt&&!fly.trialResolved){const records=Array.isArray(fly.criminalRecord)?fly.criminalRecord:[],capital=records.filter((r)=>r.type==="murder").sort((a,b)=>b.evidence-a.evidence)[0],strongest=records.slice().sort((a,b)=>b.severity-a.severity)[0],evidence=Number((capital||strongest)?.evidence||0),convicted=evidence>=0.62;fly.trialResolved=true;if(!convicted){state.justice.acquittals=Number(state.justice.acquittals||0)+1;fly.arrestedUntil=0;fly.wantedUntil=0;fly.capitalCharge=false;fly.sentence="acquitted";emit("trial",fly.id+" was acquitted.",{flyId:fly.id,evidence});return false;}state.justice.convictions=Number(state.justice.convictions||0)+1;if(capital&&state.justice.deathPenaltyEnabled&&capital.severity>=5){fly.sentence="death sentence";fly.executionAt=now+2*86400;fly.arrestedUntil=fly.executionAt+3600;emit("capital_sentence",fly.id+" received a capital sentence after conviction for murder; a two-day appeal window applies.",{flyId:fly.id,evidence,executionAt:fly.executionAt});}else{const days=Math.max(1,Math.ceil(Number(strongest?.severity||1)*1.5));fly.sentence=days+"-day imprisonment";fly.arrestedUntil=now+days*86400;emit("conviction",fly.id+" was convicted and sentenced to "+days+" game-days.",{flyId:fly.id,evidence,sentenceDays:days});}}return false;
}

function gameClock() {
  const sec = ((state.simulationAgeSeconds % 86400) + 86400) % 86400;
  const hour = Math.floor(sec / 3600);
  const minute = Math.floor((sec % 3600) / 60);
  return {
    day: Math.floor(state.simulationAgeSeconds / 86400) + 1,
    hour,
    minute,
    text: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

function gameYears() {
  return state.simulationAgeSeconds / (86400 * DAYS_PER_YEAR);
}

function inheritedTrait(a, b, key, min = 0, max = 1) {
  if (!a || !b) return randRange(0.25, 0.8);
  const mean = ((a.traits[key] ?? 0.5) + (b.traits[key] ?? 0.5)) / 2;
  return clamp(mean + randRange(-0.08, 0.08), min, max);
}

function createFly(index, parents = null, options={}) {
  const homes = homeLocations();
  const mother = parents?.[0] || null;
  const father = parents?.[1] || null;
  const home = mother?.homeId ? location(mother.homeId) : pick(homes);
  const pos = jittered(home, 5);
  const generation = parents ? Math.max(mother.generation, father.generation) + 1 : 1;
  const initialAge = parents ? 0 : randRange(16, 72);
  const sex = rand() < 0.5 ? "F" : "M";
  const id = options.id || `FLY-${String(state.nextFlyId++).padStart(5, "0")}`;
  const brain = createBrainInstance(id, mother, father);
  const traits = {
    sociability: inheritedTrait(mother, father, "sociability"),
    risk: inheritedTrait(mother, father, "risk"),
    ambition: inheritedTrait(mother, father, "ambition"),
    empathy: inheritedTrait(mother, father, "empathy"),
    resilience: inheritedTrait(mother, father, "resilience"),
    attractiveness: inheritedTrait(mother, father, "attractiveness"),
    fertility: inheritedTrait(mother, father, "fertility", 0.05, 0.95),
    thrift: inheritedTrait(mother, father, "thrift"),
    health: inheritedTrait(mother, father, "health", 0.3, 0.98),
  };
  const job = initialAge >= 18 && initialAge <= 75 && rand() < 0.78 ? pick(JOBS.filter(j=>!j.publicOnly)) : null;
  const inheritedIntelligence = parents
    ? clamp(((Number(mother?.intelligence||0.55)+Number(father?.intelligence||0.55))/2)+randRange(-0.08,0.08),0.15,0.98)
    : clamp(0.34 + traits.ambition*0.18 + traits.resilience*0.10 + brain.plasticity.learningRate*0.25 + randRange(-0.10,0.10),0.15,0.95);
  const chronotypeRoll=brain.seed%4;
  const chronotype=chronotypeRoll===0?"early":chronotypeRoll===1?"day":chronotypeRoll===2?"late":"night";
  const preferredWorkStart=(chronotype==="early"?6:chronotype==="day"?9:chronotype==="late"?13:18)+Math.round(randRange(-1,1));
  return {
    id,
    name: options.name || `Fly ${index + 1}`,
    kind:options.visitor?"visitor":"resident",
    sex,
    generation,
    bornAtGameYears: gameYears() - initialAge,
    ageYears: initialAge,
    alive: true,
    causeOfDeath: null,
    x: pos.x,
    y: randRange(1.0, 3.8),
    z: pos.z,
    vx: 0,
    vz: 0,
    targetX: pos.x,
    targetZ: pos.z,
    homeId: home.id,
    currentLocationId: home.id,
    targetLocationId: home.id,
    action: "resting",
    actionUntil: 0,
    hunger: randRange(10, 48),
    thirst: randRange(8, 42),
    caffeine: 0,
    sleepDebt: randRange(0, 18),
    energy: randRange(45, 95),
    stress: randRange(5, 34),
    happiness: randRange(42, 82),
    excitement: randRange(10, 50),
    loneliness: randRange(5, 45),
    health: randRange(72, 100),
    money: randRange(80, 650),
    savings: randRange(0, 1000),
    debt: rand() < 0.15 ? randRange(50, 400) : 0,
    salaryEarnedToday: 0,
    salaryLifetime: 0,
    expensesLifetime: 0,
    jobId: job?.id || null,
    jobTitle: job?.title || null,
    wage: job?.wage || 0,
    partnerId: null,
    affection: 0,
    relationshipSince: null,
    familyWaitYears: null,
    familyReadiness: 0,
    flirtingWith: null,
    relationshipTrust: randRange(58, 88),
    jealousy: 0,
    infidelityCount: 0,
    lastAffairAt: -1e12,
    lastAffairWith: null,
    affairDiscovered: true,
    lastJealousyAt: -1e12,
    pregnancyBy: null,
    pregnancyDueAt: null,
    children: [],
    parents: parents ? [mother.id, father.id] : [],
    friends: [],
    vehicle: null,
    transitMode: "walk",
    transitPass: false,
    illness: null,
    sickDays: 0,
    nightlifeLastDay: -1,
    businessId: null,
    businessEquity: 0,
    creditScore: Math.round(randRange(520, 780)),
    bankLoan: 0,
    businessFailures: 0,
    businessSuccesses: 0,
    socialClass: "working",
    householdId: null,
    housingType: null,
    housingUnitId: null,
    ownsHome: false,
    homeTier: 0,
    homeEquity: 0,
    homeX: home.x + randRange(-8, 8),
    homeZ: home.z + randRange(-8, 8),
    lawAwareness: clamp(0.62 + traits.empathy * 0.20 + (1 - traits.risk) * 0.18 + randRange(-0.08,0.08),0.25,1),
    lawViolations: 0,
    wantedUntil: 0,
    arrestedUntil: 0,
    lastViolationAt: 0,
    professionSkills: trainedSkillsForJob(job?.id,job?.title),
    intelligence: inheritedIntelligence,
    learningRate: clamp(0.35 + inheritedIntelligence*0.42 + brain.plasticity.learningRate*0.25,0.2,1),
    educationLevel: parents ? 0 : clamp(Math.max(0,(initialAge-5)*5.2)*inheritedIntelligence,0,100),
    knowledge: {general:parents?0:clamp(Math.max(0,(initialAge-5)*0.052)*inheritedIntelligence,0,1),science:0,commerce:0,civic:0},
    schoolDays: 0,
    teacherId: null,
    chronotype,
    preferredWorkStart: (preferredWorkStart+24)%24,
    preferredWorkHours: clamp(6.5 + traits.ambition*2.2 - traits.risk*0.5,5,10),
    workMinutesToday: 0,
    lastEducationDay: -1,
    brainDecision: "resting",
    brainConfidence: 0.5,
    traveling: false,
    travelStartedAt: 0,
    travelLastDistance: null,
    travelStuckTicks: 0,
    travelGoalId: null,
    finalTargetX: pos.x,
    finalTargetZ: pos.z,
    routeWaypoints: [],
    routeIndex: 0,
    metroLineId: null,
    transitStage: null,
    smoking: false,
    exercising: false,
    sleeping: false,
    lastPaidDay: -1,
    lastRentDay: -1,
    lastSocialTick: 0,
    lastEventTick: 0,
    mentalHealthCrisis: false,
    brain,
    traits,
  };
}

function makeWeather(previous = null) {
  const roll = rand();
  let condition =
    roll < 0.46 ? "clear" :
    roll < 0.68 ? "cloudy" :
    roll < 0.86 ? "rain" :
    roll < 0.95 ? "heavy_rain" : "thunderstorm";

  if (previous?.condition === "thunderstorm" && rand() < 0.62) condition = "heavy_rain";
  if (previous?.condition === "heavy_rain" && rand() < 0.45) condition = "rain";

  const precipitation =
    condition === "thunderstorm" ? randRange(0.78, 1) :
    condition === "heavy_rain" ? randRange(0.55, 0.85) :
    condition === "rain" ? randRange(0.2, 0.58) : 0;
  const wind =
    condition === "thunderstorm" ? randRange(0.72, 1) :
    condition === "heavy_rain" ? randRange(0.45, 0.8) :
    condition === "rain" ? randRange(0.25, 0.6) :
    randRange(0.05, 0.34);
  const cloudCover =
    condition === "clear" ? randRange(0.02, 0.24) :
    condition === "cloudy" ? randRange(0.45, 0.75) :
    randRange(0.7, 1);
  const temperatureC = randRange(18, 34) - precipitation * 4;
  const scenicPotential = clamp((1 - cloudCover) * 0.75 + (condition === "cloudy" ? 0.22 : 0) + randRange(-0.12, 0.18), 0, 1);

  return {
    condition,
    precipitation,
    wind,
    cloudCover,
    temperatureC,
    scenicPotential,
    startedAt: state?.simulationAgeSeconds || 0,
    nextChangeAt: (state?.simulationAgeSeconds || 0) + WEATHER_UPDATE_GAME_SECONDS * randRange(0.7, 1.5),
    lightning: condition === "thunderstorm" ? randRange(0.45, 1) : 0,
  };
}

function weatherDanger() {
  const w = state?.weather;
  if (!w) return 0;
  return clamp(
    Number(w.precipitation || 0) * 0.52 +
    Number(w.wind || 0) * 0.38 +
    Number(w.lightning || 0) * 0.32,
    0,
    1,
  );
}

function weatherLabel(weather = state?.weather) {
  if (!weather) return "clear";
  return String(weather.condition || "clear").replaceAll("_", " ");
}

function isSunsetWindow(clock = gameClock()) {
  return clock.hour >= 16 && clock.hour < 20;
}

function sunsetQuality() {
  if (!isSunsetWindow()) return 0;
  const w = state.weather;
  if (!w) return 0.5;
  if (w.condition === "thunderstorm" || w.condition === "heavy_rain") return 0.05;
  return clamp(Number(w.scenicPotential || 0.5) * (1 - Number(w.precipitation || 0) * 0.7), 0, 1);
}

function updateWeather(clock) {
  if (!state.weather) state.weather = makeWeather();
  if (state.simulationAgeSeconds >= Number(state.weather.nextChangeAt || 0)) {
    const previous = state.weather.condition;
    state.weather = makeWeather(state.weather);
    emit("weather", `Hansdrex weather changed from ${String(previous).replaceAll("_"," ")} to ${weatherLabel()}.`, {
      previous,
      weather: state.weather,
    });
  }

  state.weather.sunset = {
    active: isSunsetWindow(clock),
    quality: sunsetQuality(),
  };
}


function restoreState(persistedState) {
  if(persistedState?.libertyGeography||persistedState?.libertyLifecycle||persistedState?.cityVisitors?.nativeLifecycle||persistedState?.cityVisitors?.visitors?.some(f=>f.nativeGeography)||Array.isArray(persistedState?.flies)&&persistedState.flies.some(f=>f.nativeGeography))return restoreNativeWorld(persistedState);
  if(persistedState?.libertyHandover?.status==='draining'){
   validateLibertyResidentHandover(persistedState,residentGeography);
   if(!unifiedCity()||!snapshotLooksUsable(persistedState)||persistedState.mapVersion!==MAP_VERSION||!Number.isFinite(persistedState.timeScale)||persistedState.timeScale<=0)throw Error('Incomplete legacy handover checkpoint');
   // Resume its exact obligations. Legacy migrations can clear plane/train
   // flags or normalize routes; none may run halfway through this handover.
   state=persistedState;GAME_SECONDS_PER_REAL_SECOND=state.timeScale;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;return state;
  }
  if (!snapshotLooksUsable(persistedState)) return freshState();
  // The host capability and geography loader are not rolled out yet. Refuse
  // this staged format before any old city migration can mutate a native save.
  GAME_SECONDS_PER_REAL_SECOND=DEFAULT_GAME_SECONDS_PER_REAL_SECOND;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;
  state = persistedState;
  const previousMapVersion=Number(state.mapVersion||0);
  state.timeScale = GAME_SECONDS_PER_REAL_SECOND;
  state.locations = LOCATIONS;
  state.businesses = { ...JSON.parse(JSON.stringify(BUSINESSES)), ...(state.businesses || {}) };
  state.enterprises = state.enterprises || {};
  state.nextEnterpriseId = Number(state.nextEnterpriseId || 1);
  state.bank = state.bank || { reserves: 250000, loansOutstanding: 0, defaults: 0 };
  state.treasury = state.treasury || { cash: 90000, taxRevenue: 0, spending: 0 };
  state.centralBank = state.centralBank || { inflationTarget:2, inflationRate:0, priceLevel:1, lastPolicyDay:0, lastPrintAmount:0, moneyPrintedLifetime:0, boardIds:[], lastDecision:null };
  state.politics = state.politics || { parties:[], presidentId:null, presidentPartyId:null, termStartDay:0, nextElectionDay:48, electionNumber:0, campaignActive:false, candidates:[], lastElection:null, nextPartyId:5 };
  state.economy = state.economy || { index: 1, unemployment: 0, averageNetWorth: 0, businessCount: 0, gdpToday: 0, bankruptcies: 0, lastEnterpriseHour: -1 };
  state.economy.gdpToday = Number(state.economy.gdpToday || 0);
  state.economy.bankruptcies = Number(state.economy.bankruptcies || 0);
  state.economy.lastEnterpriseHour = Number.isFinite(state.economy.lastEnterpriseHour) ? state.economy.lastEnterpriseHour : -1;
  state.economy.inflationRate=Number(state.economy.inflationRate||state.centralBank.inflationRate||0);
  state.economy.priceLevel=Number(state.economy.priceLevel||state.centralBank.priceLevel||1);
  state.economy.employed=Number(state.economy.employed||0);
  state.economy.lastLaborPulseHour=Number.isFinite(state.economy.lastLaborPulseHour)?state.economy.lastLaborPulseHour:-1;
  state.education=state.education||{teacherId:null,teacherGeneration:0,lessons:0};
  state.utilities=state.utilities||{powerPlant:{cash:65000,fuelReserve:18000,maintenance:0.94,generation:0,capacity:0,demand:0,gridOnline:true,lastHourKey:-1,outages:0,totalRevenue:0},householdAccounts:{},lastBillingDay:0,disconnectedHouseholds:0};
  state.utilities.powerPlant=state.utilities.powerPlant||{cash:65000,fuelReserve:18000,maintenance:0.94,generation:0,capacity:0,demand:0,gridOnline:true,lastHourKey:-1,outages:0,totalRevenue:0};
  state.utilities.householdAccounts=state.utilities.householdAccounts||{};
  state.justice=state.justice||{deathPenaltyEnabled:true,executions:0,convictions:0,acquittals:0};
  state.populationBootstrapVersion = Number(state.populationBootstrapVersion || 0);
  state.currency = { code: CURRENCY_CODE, name: CURRENCY_NAME };
  ensureHousingState();

  state.weather = state.weather || makeWeather();
  state.rngState = Number(state.rngState || WORLD_SEED) >>> 0;
  state.nextFlyId = Number(state.nextFlyId || (state.flies.length + 1));
  state.nextBrainId = Number(state.nextBrainId || (state.flies.length + 1));
  state.eventSeq = Number(state.eventSeq || 1);
  for (const fly of state.flies) {
    if (!fly.brain?.id) fly.brain = createBrainInstance(fly.id);
    fly.brain.memory = fly.brain.memory || { episodes: [], locationReward: {}, socialAffinity: {} };
    fly.brain.memory.episodes = fly.brain.memory.episodes || [];
    fly.brain.memory.locationReward = fly.brain.memory.locationReward || {};
    fly.brain.memory.socialAffinity = fly.brain.memory.socialAffinity || {};
    fly.brain.dynamic = fly.brain.dynamic || { fatigue: 0.2, arousal: 0.35, curiosity: 0.5, rewardExpectation: 0, stressLoad: 0.2 };
    fly.brain.plasticity = fly.brain.plasticity || { learningRate: 0.36, noveltyBias: 0.48, socialBias: 0.5, riskBias: 0.42, persistence: 0.58 };
    fly.brain.rngState = Number(fly.brain.rngState || fly.brain.seed || hashText(fly.id)) >>> 0;
    fly.brain.fullConnectome = fly.brain.fullConnectome || {
      connected: false,
      lastSyncAt: 0,
      neuralStepsTotal: 0,
      activeNeurons: 0,
      activity: 0,
      locomotionX: 0,
      locomotionZ: 0,
      approachDrive: 0,
      avoidDrive: 0,
      socialDrive: 0,
      restDrive: 0,
      exploreDrive: 0,
      consumeDrive: 0,
      motorDrive: 0,
      confidence: 0,
      fullConnectome: false,
      neurons: 0,
      edges: 0,
      steppedThisSync: false,
    };
    fly.homeTier = Number(fly.homeTier || (fly.ownsHome ? 1 : 0));
    if (!Number.isFinite(fly.homeX) || !Number.isFinite(fly.homeZ)) {
      const base = location(fly.homeId);
      const n = Number(String(fly.id).replace(/\D/g, "")) || 1;
      const ring = 7 + (n % 5) * 3.2;
      const angle = (n * 2.399963229728653) % (Math.PI * 2);
      fly.homeX = base.x + Math.cos(angle) * ring;
      fly.homeZ = base.z + Math.sin(angle) * ring;
    }
    fly.brainDecision = fly.brainDecision || fly.action || "resting";
    fly.brainConfidence = Number.isFinite(fly.brainConfidence) ? fly.brainConfidence : 0.5;
    fly.traveling = Boolean(fly.traveling);
    fly.travelStartedAt = Number(fly.travelStartedAt || 0);
    fly.travelLastDistance = Number.isFinite(fly.travelLastDistance) ? fly.travelLastDistance : null;
    fly.travelStuckTicks = Number(fly.travelStuckTicks || 0);
    fly.travelGoalId = fly.travelGoalId || fly.targetLocationId || null;
    fly.finalTargetX = Number.isFinite(fly.finalTargetX) ? fly.finalTargetX : fly.targetX;
    fly.finalTargetZ = Number.isFinite(fly.finalTargetZ) ? fly.finalTargetZ : fly.targetZ;
    fly.routeWaypoints = Array.isArray(fly.routeWaypoints) ? fly.routeWaypoints : [];
    fly.routeIndex = Number(fly.routeIndex || 0);
    fly.metroLineId = fly.metroLineId || null;
    fly.transitStage = fly.transitStage || null;
    fly.smoking = Boolean(fly.smoking);
    fly.exercising = Boolean(fly.exercising);
    fly.sleeping = Boolean(fly.sleeping);
    fly.familyWaitYears = Number.isFinite(fly.familyWaitYears) ? fly.familyWaitYears : null;
    fly.familyReadiness = Number(fly.familyReadiness || 0);
    fly.relationshipTrust = Number.isFinite(fly.relationshipTrust) ? clamp(fly.relationshipTrust,0,100) : (fly.partnerId ? 68 : 75);
    fly.jealousy = Number.isFinite(fly.jealousy) ? clamp(fly.jealousy,0,100) : 0;
    fly.infidelityCount = Number(fly.infidelityCount || 0);
    fly.lastAffairAt = Number.isFinite(fly.lastAffairAt) ? fly.lastAffairAt : -1e12;
    fly.lastAffairWith = fly.lastAffairWith || null;
    fly.affairDiscovered = fly.affairDiscovered !== false;
    fly.lastJealousyAt = Number.isFinite(fly.lastJealousyAt) ? fly.lastJealousyAt : -1e12;
    fly.thirst = Number.isFinite(fly.thirst) ? fly.thirst : 25;
    fly.caffeine = Number.isFinite(fly.caffeine) ? fly.caffeine : 0;
    fly.sleepDebt = Number.isFinite(fly.sleepDebt) ? fly.sleepDebt : 0;
    fly.transitMode = fly.transitMode || "walk";
    fly.transitPass = Boolean(fly.transitPass);
    fly.illness = fly.illness || null;
    fly.sickDays = Number(fly.sickDays || 0);
    fly.nightlifeLastDay = Number.isFinite(fly.nightlifeLastDay) ? fly.nightlifeLastDay : -1;
    fly.businessId = fly.businessId || null;
    fly.businessEquity = Number(fly.businessEquity || 0);
    fly.creditScore = Number(fly.creditScore || 650);
    fly.bankLoan = Number(fly.bankLoan || 0);
    fly.businessFailures = Number(fly.businessFailures || 0);
    fly.businessSuccesses = Number(fly.businessSuccesses || 0);
    fly.socialClass = fly.socialClass || "working";
    fly.lawAwareness = Number.isFinite(fly.lawAwareness) ? fly.lawAwareness : clamp(0.62 + (fly.traits?.empathy||0.5)*0.20 + (1-(fly.traits?.risk||0.5))*0.18,0.25,1);
    fly.lawViolations = Number(fly.lawViolations||0);fly.criminalRecord=Array.isArray(fly.criminalRecord)?fly.criminalRecord:[];fly.capitalCharge=Boolean(fly.capitalCharge);fly.trialAt=Number(fly.trialAt||0);fly.trialResolved=Boolean(fly.trialResolved);fly.executionAt=Number(fly.executionAt||0);fly.sentence=fly.sentence||null;
    fly.wantedUntil = Number(fly.wantedUntil||0);
    fly.arrestedUntil = Number(fly.arrestedUntil||0);
    fly.lastViolationAt = Number(fly.lastViolationAt||0);
    fly.professionSkills = fly.professionSkills || trainedSkillsForJob(fly.jobId,fly.jobTitle);
    ensureCognitiveProfile(fly);
    ensurePoliticalProfile(fly);
    fly.enterpriseLocationId=fly.enterpriseLocationId||null;
    fly.wageArrears=Number(fly.wageArrears||0);
    fly.lastWorkEventDay=Number.isFinite(fly.lastWorkEventDay)?fly.lastWorkEventDay:-1;
    fly.householdId = fly.householdId || null;
    fly.housingType = fly.housingType || null;
    fly.housingUnitId = fly.housingUnitId || null;
    if (!fly.householdId) {
      const hh = createHousehold(fly);
      if (fly.ownsHome) {
        if (!assignGroundHouse(fly, Math.max(1, fly.homeTier || 1), hh)) assignApartment(fly, hh);
      } else {
        assignApartment(fly, hh);
      }
    }
  }

  if(previousMapVersion<20&&state.urbanWorld){
    for(const record of Object.values(state.urbanWorld.buildings||{})){
      if(!record.id.startsWith('RIVERSIDE-'))continue;const base=BUILDINGS.find(b=>b.id===record.id);if(base)for(const key of ['x','z','w','d','h'])record[key]=base[key];
    }
    for(const project of state.urbanWorld.projects||[])if(project.buildingId?.startsWith('RIVERSIDE-')){const base=BUILDINGS.find(b=>b.id===project.buildingId);if(base)project.targetHeight=base.h;}
  }
  if(previousMapVersion<22){
    for(const [oldId,newId] of Object.entries(SKYLINE_REDEVELOPMENTS)){
      const oldBlock=state.housing.apartmentBlocks.find(block=>block.id===oldId);
      const base=APARTMENTS.find(block=>block.id===newId);
      if(oldBlock)Object.assign(oldBlock,base,{occupants:oldBlock.occupants||[]});
      for(const household of Object.values(state.housing.households)){
        if(household.unitId===oldId)household.unitId=newId;
      }
      for(const fly of state.flies){
        if(fly.housingUnitId===oldId)fly.housingUnitId=newId;
      }
      const record=state.urbanWorld?.buildings?.[oldId];
      if(record){
        delete state.urbanWorld.buildings[oldId];
        state.urbanWorld.buildings[newId]={...record,...base,id:newId};
      }
      for(const project of state.urbanWorld?.projects||[]){
        if(project.buildingId===oldId){project.buildingId=newId;project.targetHeight=base.h;}
      }
      for(const helicopter of state.sportsLuxury?.helicopters||[]){
        for(const key of ['padId','homePadId']){
          if(helicopter[key]===`PAD-${oldId}`)helicopter[key]=`PAD-${newId}`;
        }
        for(const endpoint of [helicopter.flight?.from,helicopter.flight?.to]){
          if(endpoint?.locationId===oldId)Object.assign(endpoint,{
            id:`PAD-${newId}`,locationId:newId,x:base.x,z:base.z,y:base.h+4,access:entrance(base),
          });
        }
      }
    }
    for(const helicopter of state.sportsLuxury?.helicopters||[]){
      for(const endpoint of [helicopter.flight?.from,helicopter.flight?.to]){
        const roof=endpoint?.rooftop&&BUILDINGS.find(building=>building.id===endpoint.locationId);
        if(roof)Object.assign(endpoint,{x:roof.x,z:roof.z,y:roof.h+4,access:entrance(roof)});
      }
    }
    for(const block of state.housing.apartmentBlocks){
      const base=APARTMENTS.find(item=>item.id===block.id);
      if(base)Object.assign(block,{h:base.h,luxury:Boolean(base.luxury),purchaseValue:base.purchaseValue});
    }
    for(const record of Object.values(state.urbanWorld?.buildings||{})){
      const base=BUILDINGS.find(item=>item.id===record.id);
      if(base){
        Object.assign(record,{x:base.x,z:base.z,w:base.w,d:base.d,h:base.h});
        for(const project of state.urbanWorld.projects||[]){
          if(project.buildingId===base.id)project.targetHeight=base.h;
        }
      }
    }
  }
  if(previousMapVersion<23){
    const base=APARTMENTS.find(block=>block.id==='petronas-east');
    if(base){
      const block=state.housing.apartmentBlocks.find(block=>block.id===base.id);
      if(block)Object.assign(block,base,{occupants:block.occupants||[]});
      for(const household of Object.values(state.housing.households))if(household.unitId===base.id){household.homeX=base.x;household.homeZ=base.z;}
      for(const fly of state.flies){
        if(fly.housingUnitId===base.id){
          fly.homeX=base.x;fly.homeZ=base.z;
          if(fly.indoors&&!fly.traveling&&fly.currentLocationId===fly.homeId){Object.assign(fly,{x:base.x,z:base.z,y:1.1,targetX:base.x,targetZ:base.z,finalTargetX:base.x,finalTargetZ:base.z,movementTrace:[]});}
        }
        if(fly.traveling&&fly.targetLocationId===base.id)fly.relocatedDestinationId=base.id;
      }
      for(const [oldId,newId]of Object.entries(SKYLINE_REDEVELOPMENTS))if(newId===base.id&&state.urbanWorld?.buildings?.[oldId]){
        const old=state.urbanWorld.buildings[oldId];delete state.urbanWorld.buildings[oldId];
        state.urbanWorld.buildings[base.id]={...old,...base};
        for(const project of state.urbanWorld.projects||[])if(project.buildingId===oldId){project.buildingId=base.id;project.targetHeight=base.h;}
      }
      const record=state.urbanWorld?.buildings?.[base.id];if(record)Object.assign(record,{x:base.x,z:base.z,w:base.w,d:base.d,h:base.h});
    }
  }
  if(previousMapVersion<24){
    for(const id of ['APT-33','petronas-east']){
      const base=APARTMENTS.find(block=>block.id===id);
      const block=state.housing.apartmentBlocks.find(block=>block.id===id);
      if(block)Object.assign(block,base,{occupants:block.occupants||[]});
      for(const household of Object.values(state.housing.households))if(household.unitId===id){household.homeX=base.x;household.homeZ=base.z;}
      for(const fly of state.flies){
        const atHome=fly.housingUnitId===id;
        if(atHome){
          fly.homeX=base.x;fly.homeZ=base.z;
          if(fly.displacedFrom?.buildingId===id)Object.assign(fly.displacedFrom,{homeX:base.x,homeZ:base.z});
          if(fly.alive&&fly.indoors&&!fly.traveling&&!fly.privateFlight&&(fly.currentLocationId===fly.homeId||fly.currentLocationId===id)){
            Object.assign(fly,{x:base.x,z:base.z,y:1.1,targetX:base.x,targetZ:base.z,finalTargetX:base.x,finalTargetZ:base.z,movementTrace:[]});
          }
        }
        if(fly.alive&&fly.traveling&&(fly.targetLocationId===id||atHome&&fly.targetLocationId===fly.homeId)){
          fly.relocatedDestinationId=fly.targetLocationId;fly.relocatedDestinationPoint=entrance(base);
        }
        if(fly.alive&&!fly.indoors&&!fly.onTrain&&!fly.onPlane&&!fly.onFireEngine&&!fly.onAmbulance&&!fly.taxiPassenger&&!fly.heliPassenger&&!fly.privateFlight&&!fly.onPrivateHelicopter&&contains(base,fly,.45)){
          Object.assign(fly,entrance(base),{y:1.1,movementTrace:[]});
        }
      }
      const record=state.urbanWorld?.buildings?.[id];
      if(record)Object.assign(record,{x:base.x,z:base.z,w:base.w,d:base.d,h:base.h,originalHeight:base.h});
      for(const project of state.urbanWorld?.projects||[])if(project.buildingId===id)project.targetHeight=base.h;
      for(const helicopter of state.sportsLuxury?.helicopters||[]){
        for(const endpoint of [helicopter.flight?.from,helicopter.flight?.to]){
          if(endpoint?.locationId!==id)continue;
          if(endpoint===helicopter.flight.from&&state.simulationAgeSeconds>=helicopter.flight.departure)continue;
          Object.assign(endpoint,{x:base.x,z:base.z,y:base.h+4,access:entrance(base)});
        }
      }
    }
  }
  migrateGroundHousesToSafeLots(previousMapVersion);
  const spaceportRelocation=relocateSpaceportHousing(state,APARTMENTS,{entrance});
  urbanWorld.retireBuildings(spaceportRelocation.retiredIds);
  normalizeHousingCapacities(state.housing,BUILDINGS);
  migrateResidentNavigation(previousMapVersion);
  state.mapVersion=MAP_VERSION;
  if(Number(state.airportExpansionVersion||0)<1){
    replenishResidents(RECOVERY_POPULATION,"Hansdrex airport and island expansion");
    state.airportExpansionVersion=1;
    state.helicopterFlight=null;
    delete state.heliTrial;
    for(const f of state.flies){f.heliPassenger=false;f.heliTourUntil=0;f.heliTrialRide=false;}
  }
  ensureAcademyTeacher();
  ensurePoliticalSystem();
  ensureCentralBankBoard();
  applyWelfareRecovery();
  settleRiversideResidents();
  settleExpansionResidents();
  syncDistrictHousingPrices();
  settleThousandResidents();
  initCityServices();
  migrateCountryMetroJourneys(state,{replanResident:(f,chosen)=>startJourney(f,chosen)});
  migrateMetroAccess();
  const riverUpgrade=migrateDistrictRiverJourneys(state,{replanResident:(f,chosen)=>{if(f.metroLineId&&repairResidentMetroAccess(f))return;startJourney(f,chosen);}});
  const northAccessUpgrade=relocateNorthAccessRoutes(state,{replanResident:(f,chosen)=>{if(f.metroLineId&&repairResidentMetroAccess(f))return;startJourney(f,chosen);}});
  if(riverUpgrade.trucks||northAccessUpgrade.trucks)industrialEconomy.init();
  if(previousMapVersion<22){
    const movedLandmarks=BUILDINGS.filter(b=>Object.hasOwn(SKYLINE_PLOTS,b.id));
    for(const fly of neuralActors()){
      if(!fly.traveling&&fly.currentLocationId==='rooftop'){
        Object.assign(fly,SKY_LOUNGE,{targetX:SKY_LOUNGE.x,targetZ:SKY_LOUNGE.z,movementTrace:[]});
        continue;
      }
      if(fly.onTrain||fly.onPlane||fly.onPrivateHelicopter||fly.heliPassenger)continue;
      const building=movedLandmarks.find(b=>fly.y<b.h&&contains(b,fly,.45));
      if(building&&!(fly.indoors&&fly.housingUnitId===building.id)){
        Object.assign(fly,entrance(building),{y:1.1,movementTrace:[]});
      }
    }
  }
  return state;
}

function getRawState() {
  return state;
}

function freshState() {
  GAME_SECONDS_PER_REAL_SECOND=DEFAULT_GAME_SECONDS_PER_REAL_SECOND;activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;
  const s = {
    cityName: CITY_NAME,
    currency: { code: CURRENCY_CODE, name: CURRENCY_NAME },
    worldId: WORLD_ID,
    experimentId: EXPERIMENT_ID,
    worldSeed: WORLD_SEED,
    rngState: (WORLD_SEED >>> 0) || 1,
    simulationAgeSeconds: 0,
    timeScale: GAME_SECONDS_PER_REAL_SECOND,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    paused: false,
    nextFlyId: 1,
    nextBrainId: 1,
    flies: [],
    births: 0,
    deaths: 0,
    foodReserve: 12000,
    generation: 1,
    totalTransactions: 0,
    events: [],
    eventSeq: 1,
    locations: LOCATIONS,
    businesses: JSON.parse(JSON.stringify(BUSINESSES)),
    enterprises: {},
    nextEnterpriseId: 1,
    bank: { reserves: 250000, loansOutstanding: 0, defaults: 0 },
    treasury: { cash: 90000, taxRevenue: 0, spending: 0 },
    centralBank: { inflationTarget: 2, inflationRate: 0, priceLevel: 1, lastPolicyDay: 0, lastPrintAmount: 0, moneyPrintedLifetime: 0, boardIds: [], lastDecision: null },
    politics: { parties: [], presidentId: null, presidentPartyId: null, termStartDay: 0, nextElectionDay: 48, electionNumber: 0, campaignActive: false, candidates: [], lastElection: null, nextPartyId: 5 },
    economy: { index: 1, unemployment: 0, averageNetWorth: 0, businessCount: 0, gdpToday: 0, bankruptcies: 0, lastEnterpriseHour: -1, employed:0, lastLaborPulseHour:-1, inflationRate:0, priceLevel:1 },
    education: { teacherId:null, teacherGeneration:0, lessons:0 },
    utilities: { powerPlant:{cash:65000,fuelReserve:18000,maintenance:0.94,generation:0,capacity:0,demand:0,gridOnline:true,lastHourKey:-1,outages:0,totalRevenue:0}, householdAccounts:{}, lastBillingDay:0, disconnectedHouseholds:0 },
    justice: { deathPenaltyEnabled:true, executions:0, convictions:0, acquittals:0 },
    mapVersion: MAP_VERSION,
    metroAccessVersion: METRO_ACCESS_VERSION,
    airportExpansionVersion:1,
    populationBootstrapVersion: POPULATION_BOOTSTRAP_VERSION,
    housing: null,
    weather: null,

  };
  state = s;
  state.weather = makeWeather();
  ensureHousingState();
  for (let i = 0; i < INITIAL_POPULATION; i += 1) {
    const fly = createFly(i);
    seedSocioeconomicProfile(fly);
    state.flies.push(fly);
  }
  ensureAcademyTeacher(true);
  ensurePoliticalSystem();
  ensureCentralBankBoard();
  migrateResidentNavigation(0);
  s.generation=1;
  ensureWelfare();
  state.welfare.recoveryVersion=WELFARE_VERSION;
  settleRiversideResidents();
  settleExpansionResidents();
  syncDistrictHousingPrices();
  settleThousandResidents();
  initCityServices();
  migrateCountryMetroJourneys(state);
  migrateDistrictRiverJourneys(state);
  relocateNorthAccessRoutes(state);
  return s;
}

function settleRiversideResidents(){
 if(state.riversideSettlement?.version>=1)return 0;
 const before=new Set(state.flies.map(f=>f.id)),living=state.flies.filter(f=>f.alive).length,capacity=state.housing.apartmentBlocks.filter(b=>b.x>480).reduce((n,b)=>n+Math.max(0,b.capacity-(b.occupants?.length||0)),0);
 if(capacity<100||living+100>MAX_POPULATION)throw Error('Riverside needs housing and world capacity for its 100 new residents');
 const moneyBefore=liquidMoneySupply();replenishResidents(living+100,'Riverside residential settlement');
 const arrivals=state.flies.filter(f=>!before.has(f.id)&&f.alive);
 for(const f of arrivals){
  const block=riversideApartment(),hh=state.housing.households[f.householdId];if(!block||!hh)throw Error('Riverside settlement housing unavailable');
  releaseHousingUnit(hh);block.occupants||=[];block.occupants.push(hh.id);
  Object.assign(hh,{unitId:block.id,housingType:'apartment',homeX:block.x,homeZ:block.z,monthlyHousingCost:block.rent,propertyValue:f.ownsHome?f.homeEquity:0});
  Object.assign(f,{homeDistrict:'riverside',housingType:'apartment',housingUnitId:block.id,homeX:block.x,homeZ:block.z,homeId:'riverside-homes',currentLocationId:'riverside-homes',targetLocationId:'riverside-homes',x:block.x,z:block.z,y:1.1,indoors:true,traveling:false,routeWaypoints:[],routeIndex:0,action:'settling into a Riverside apartment',actionUntil:state.simulationAgeSeconds+600});
  f.targetX=f.x;f.targetZ=f.z;f.finalTargetX=f.x;f.finalTargetZ=f.z;f.parkedCar=f.vehicle?parkingPoint(f):null;
 }
 state.riversideSettlement={version:1,added:arrivals.length,at:state.simulationAgeSeconds,arrivalIds:arrivals.map(f=>f.id),externalCapital:liquidMoneySupply()-moneyBefore};
 emit('riverside_settlement',`${arrivals.length} new residents settled permanently in Riverside homes; travel remains unrestricted.`,{added:arrivals.length});
 return arrivals.length;
}

function settleExpansionResidents(){
 return applyExpansionSettlement(state,{
  createResident:()=>{const fly=createFly(state.flies.length);seedSocioeconomicProfile(fly);return fly;},
  releaseHousingUnit,parkingPoint,liquidMoneySupply,emit,remember:brainRemember,
 });
}

function settleThousandResidents(){
 return applyThousandSettlement(state,{
  createResident:()=>{const fly=createFly(state.flies.length);seedSocioeconomicProfile(fly);return fly;},
  releaseHousingUnit,parkingPoint,liquidMoneySupply,emit,remember:brainRemember,
 });
}

function ensureWelfare() {
  state.welfare ||= { birthGrants: {}, birthGrantTotal: 0, foodSubsidies: 0, leisureSubsidies: 0, emergencyFunding: 0 };
  state.welfare.birthGrants ||= {};
  state.welfare.populationTarget=TARGET_POPULATION;
  state.welfare.immigrationThreshold=Math.floor(TARGET_POPULATION*0.9);
  return state.welfare;
}
function financialCountryAccount(countryId='hansdrex') {
  return countryId==='hansdrex'?state.treasury:countries.countryAccount(countryId);
}
function financialLocationCountry(id,point) {
  if(unifiedCity())return 'hansdrex';
  const site=point||LOCATIONS.find(l=>l.id===id);
  return economicCountryAt(site)||'hansdrex';
}
function financialHomeCountry(fly) {
  if(unifiedCity())return 'hansdrex';
  const hh=state.housing?.households?.[fly.householdId];
  return economicHomeCountry(hh?.unitId||fly.housingUnitId,{x:hh?.homeX??fly.homeX,z:hh?.homeZ??fly.homeZ});
}
function payFundedSettlementBenefit(fly,kind,requestId) {
  const countryId=financialHomeCountry(fly),policy=countries.populationPolicy(countryId),amount=kind==='housing'?policy.housingHelp:policy.immigrationSupport;
  const account=financialCountryAccount(countryId),household=state.housing?.households?.[fly.householdId];
  if(fly.nationalBenefits?.[requestId]||kind==='housing'&&household?.nationalBenefits?.[requestId]||!(amount>0)||Number(account.cash||0)<amount)return false;
  account.cash-=amount;account.spending=Number(account.spending||0)+amount;
  fly.money=Number(fly.money||0)+amount;
  fly.nationalBenefits||={};fly.nationalBenefits[requestId]={at:state.simulationAgeSeconds,kind,countryId,amount};
  if(kind==='housing'&&household){household.nationalBenefits||={};household.nationalBenefits[requestId]={...fly.nationalBenefits[requestId],recipientId:fly.id};}
  state.totalTransactions++;
  emit('population_benefit',`${countryId} paid ${fly.id} ${amount} H$ for ${kind} support.`,{flyId:fly.id,countryId,kind,amount});
  return true;
}
function fundPublicPayment(amount,countryId='hansdrex') {
  amount=Math.max(0,Number(amount)||0);
  const welfare=ensureWelfare(),account=financialCountryAccount(countryId);
  const shortage=Math.max(0,amount-Number(account.cash||0));
  if(shortage){
    if(countryId!=='hansdrex')return false;
    // Hansdrex may explicitly issue its own currency; another nation's obligations never do.
    account.cash+=shortage;
    state.centralBank.moneyPrintedLifetime=Number(state.centralBank.moneyPrintedLifetime||0)+shortage;
    welfare.emergencyFunding=Number(welfare.emergencyFunding||0)+shortage;
  }
  account.cash-=amount;
  account.spending=Number(account.spending||0)+amount;
  return true;
}
function payBirthGrant(child,parent) {
  const welfare=ensureWelfare(),requestId=`birth:${child.id}`;
  if(welfare.birthGrants[child.id]||parent.nationalBenefits?.[requestId])return false;
  const countryId=financialHomeCountry(parent),amount=countries.populationPolicy(countryId).birthGrant;
  if(!fundPublicPayment(amount,countryId))return false;
  parent.money=Number(parent.money||0)+amount;
  parent.nationalBenefits||={};parent.nationalBenefits[requestId]={at:state.simulationAgeSeconds,kind:'birth',countryId,amount};
  welfare.birthGrants[child.id]={amount,countryId,parentId:parent.id,paidAt:state.simulationAgeSeconds};
  welfare.birthGrantTotal=Number(welfare.birthGrantTotal||0)+amount;
  state.totalTransactions++;
  emit('birth_grant',`${parent.id}'s family received ${amount.toLocaleString('en-US')} H$ from ${countryId} for newborn ${child.id}.`,{childId:child.id,parentId:parent.id,countryId,amount});
  return true;
}
function replenishResidents(target,reason) {
  maintainHouseholds();
  const before=state.flies.filter(f=>f.alive).length;
  const arrivals=[];
  for(let count=before;count<Math.min(target,MAX_POPULATION);count++){
    const fly=createFly(state.flies.length);seedSocioeconomicProfile(fly);if(reason==='city population support policy')fly.lifeSkillsOnboarding=true;if(state.libertyGeography)Object.assign(fly,{currentLocationId:fly.homeId,targetLocationId:fly.homeId,traveling:false,indoors:true,routeWaypoints:[],routeIndex:0});state.flies.push(fly);arrivals.push(fly);
  }
  const added=state.flies.filter(f=>f.alive).length-before;
  if(added){
    if(state.libertyGeography){const result=residentGeography.migrate(state);if(arrivals.some(f=>!f.nativeGeography)||result.unmapped.length)throw Error('New resident has no source residence');refreshNativeWorkplaces();}else migrateResidentNavigation(0,arrivals);
    emit("migration",`${added} new residents arrived; ${before+added} now alive.`,{before,added,after:before+added,reason});
  }
  return added;
}
function applyWelfareRecovery() {
  const welfare=ensureWelfare();
  if(Number(welfare.recoveryVersion||0)>=WELFARE_VERSION)return 0;
  const added=replenishResidents(RECOVERY_POPULATION,"population recovery requested by city administrator");
  welfare.recoveryVersion=WELFARE_VERSION;
  welfare.recoveredAt=state.simulationAgeSeconds;
  welfare.recoveryAdded=added;
  restockEssentials();
  return added;
}
function maintainPopulation() {
  const welfare=ensureWelfare();
  const day=gameClock().day;
  const living=state.flies.filter(f=>f.alive).length;
  // One audited migration per game day; births and deaths still change the census.
  if(living>=8&&(living>=welfare.immigrationThreshold||welfare.lastImmigrationDay===day))return 0;
  const added=replenishResidents(TARGET_POPULATION,"city population support policy");
  welfare.lastImmigrationDay=day;
  welfare.immigrationTotal=Number(welfare.immigrationTotal||0)+added;
  return added;
}
function restockEssentials() {
  // The inherited public pantry is a finite grandfathered stock, never a population-based reset.
  // New North imports arrive only through funded physical freight into a buyer's inventory.
  const at=state.simulationAgeSeconds;
  if(state.lastEssentialDistributionAt===at)return 0;
  state.lastEssentialDistributionAt=at;
  let moved=0;
  for(const id of ['market','grocery','bakery','restaurant','night-market','riverside-market']){
    const business=state.businesses[id];if(!business)continue;
    const units=Math.min(20,Math.max(0,40-Number(business.inventory||0)),Math.max(0,Number(state.foodReserve||0)));
    if(!(units>0))continue;
    state.foodReserve-=units;business.inventory=Number(business.inventory||0)+units;moved+=units;
  }
  return moved;
}
function mortalityReport() {
  const dead=state.flies.filter(f=>!f.alive&&!f.migratedOut),byCause={},riskAtDeath={dehydrated:0,hungry:0,severeStress:0,lowHealth:0};
  for(const f of dead){
    const cause=f.causeOfDeath||"unrecorded";byCause[cause]=(byCause[cause]||0)+1;
    if(f.thirst>85)riskAtDeath.dehydrated++;
    if(f.hunger>85)riskAtDeath.hungry++;
    if(f.stress>92)riskAtDeath.severeStress++;
    if(f.health<25)riskAtDeath.lowHealth++;
  }
  return {recordedDeaths:dead.length,byCause,riskAtDeath,note:"Risk indicators may overlap; they are not proven causes of historical deaths."};
}

function appendMemoryEvent(type, text, payload = {}) {
  const e = {
    id: String(state.eventSeq++),
    time: gameClock().text,
    day: gameClock().day,
    source: "simulation",
    type,
    text,
    payload,
  };
  state.events.push(e);
  if (state.events.length > 160) state.events.splice(0, state.events.length - 160);
  for (const subscriber of eventSubscribers) {
    try { subscriber(e); } catch { eventSubscribers.delete(subscriber); }
  }
}


function emit(type, text, payload = {}) {
  appendMemoryEvent(type, text, payload);
}

function subscribeEvents(subscriber) {
  if (typeof subscriber !== "function") throw new TypeError("subscriber must be a function");
  eventSubscribers.add(subscriber);
  return () => eventSubscribers.delete(subscriber);
}

function setNeuralSyncEnabled(enabled) {
  neuralSyncEnabled = Boolean(enabled);
}

function ageOf(fly) {
  return Math.max(0, gameYears() - fly.bornAtGameYears);
}

function nearestCompatiblePartner(fly) {
  let best = null;
  let bestScore = -Infinity;
  for (const other of state.flies) {
    if (!other.alive || other.id === fly.id || other.traveling || other.sleeping || (fly.nativeGeography?!samePhysicalVenue(fly,other):other.currentLocationId!==fly.currentLocationId) || related(fly,other)) continue;
    if (other.ageYears < 18 || other.ageYears > 85 || fly.ageYears < 18 || fly.ageYears > 85) continue;
    const dx = fly.x - other.x;
    const dz = fly.z - other.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 90) continue;
    const compatibility =
      (1 - Math.abs(fly.traits.sociability - other.traits.sociability)) * 0.35 +
      (1 - Math.abs(fly.traits.empathy - other.traits.empathy)) * 0.25 +
      other.traits.attractiveness * 0.25 +
      rand() * 0.15;
    if (compatibility > bestScore) {
      bestScore = compatibility;
      best = other;
    }
  }
  return bestScore > 0.55 ? best : null;
}


function neuralDrive(fly, key) {
  const fc = fly.brain?.fullConnectome;
  if (!fc?.connected || (state.neuralBridge?.intervalMs && Date.now()-Number(fc.lastSyncAt||0)>state.neuralBridge.intervalMs*3)) return 0;
  const value = Number(fc[key] || 0);
  return Number.isFinite(value) ? clamp(value, 0, 1) : 0;
}

function applyFullConnectomeBias(fly, action, utility) {
  const fc = fly.brain?.fullConnectome;
  if (!fc?.connected || (state.neuralBridge?.intervalMs && Date.now()-Number(fc.lastSyncAt||0)>state.neuralBridge.intervalMs*3)) return utility;

  const approach = neuralDrive(fly, "approachDrive");
  const avoid = neuralDrive(fly, "avoidDrive");
  const social = neuralDrive(fly, "socialDrive");
  const rest = neuralDrive(fly, "restDrive");
  const explore = neuralDrive(fly, "exploreDrive");
  const consume = neuralDrive(fly, "consumeDrive");
  const motor = neuralDrive(fly, "motorDrive");

  let neural = 0;
  if (action.includes("food") || action.includes("meal") || action.includes("grocer")) neural += consume * 38;
  if (action.includes("social") || action.includes("cafe")) neural += social * 38;
  if (action.includes("rest") || action.includes("home") || action.includes("sleep")) neural += rest * 42;
  if (action.includes("walk") || action.includes("explor") || action.includes("exercise")) neural += explore * 30 + motor * 14;
  if (action.includes("work") || action.includes("school")) neural += approach * 28 + motor * 12;
  if (action.includes("care")) neural += avoid * 22 + approach * 10;
  if (action.includes("smoke")) neural += avoid * 15 + rest * 16;
  neural -= avoid * (action.includes("work") || action.includes("exercise") ? 10 : 0);

  return utility * 0.58 + neural;
}

function socialSignalFor(fly) {
  if (fly.partnerId) return 1;
  if (fly.flirtingWith) return 0.82;
  return clamp(1 - fly.loneliness / 130 + fly.traits.sociability * 0.35 + residentRelationships.supportSignal(fly)*.15, 0, 1);
}

function residentVisualInput(fly){
 const sight=fly.vision;if(!sight)return undefined;
 const fresh=state.simulationAgeSeconds-Number(sight.lastObservedAt||0)<=3600;
 if(!fresh||sight.available===false)return {available:false,left:0,right:0,threat:0,social:0};
 let left=0,right=0,threat=0,social=0;
 for(const o of (sight.observations||[]).slice(0,8)){
  const bearing=Math.atan2(o.x-(sight.eyeX??fly.x),o.z-(sight.eyeZ??fly.z))-Number(sight.heading||0);
  const angle=Math.atan2(Math.sin(bearing),Math.cos(bearing));
  const signal=clamp(Number(o.confidence||0))*(.15+.85*(1-clamp(Number(o.distance||0)/Math.max(1,Number(sight.range||100)))));
  if(angle<=.15)left=Math.max(left,signal);
  if(angle>=-.15)right=Math.max(right,signal);
  if(o.kind==='fire')threat=Math.max(threat,signal);
  if(o.kind==='resident')social=Math.max(social,signal);
 }
 return {available:true,left,right,threat,social};
}

function getNeuralAgents({refreshPerception=false}={}) {
  if(!state)return [];
  const clock=refreshPerception?gameClock():null;
  return neuralActors()
      .filter((fly) => fly.brain?.id)
      .map((fly) => {
        if(refreshPerception)perceiveResident(fly,clock);
        const target = fly.targetLocationId === fly.homeId
          ? { x: fly.homeX ?? fly.x, z: fly.homeZ ?? fly.z }
          : location(fly.targetLocationId);
        return {
          brain_id: fly.brain.id,
          parent_brain_ids: fly.brain.lineage?.parentBrainIds || [],
          hunger: fly.hunger,
          energy: fly.energy,
          stress: fly.stress,
          happiness: fly.happiness,
          excitement: fly.excitement,
          loneliness: fly.loneliness,
          health: fly.health,
          target_dx: (target?.x ?? fly.x) - fly.x,
          target_dz: (target?.z ?? fly.z) - fly.z,
          social_signal: socialSignalFor(fly),
          vision:residentVisualInput(fly),
          reward: clamp(fly.brain.dynamic?.rewardExpectation || 0, -1, 1),
          weather_danger: weatherDanger(),
          precipitation: Number(state.weather?.precipitation || 0),
          wind: Number(state.weather?.wind || 0),
          sunset_quality: sunsetQuality(),
          sleeping: Boolean(fly.sleeping),
        };
      });
}

function applyNeuralOutputs(outputs, metadata={}) {
    const byId = new Map(neuralActors().map((fly) => [fly.brain?.id, fly]));
    for (const output of outputs) {
      const fly = byId.get(output.brain_id);
      if (!fly?.alive || !fly.brain || !output.full_connectome || !Number.isFinite(output.neural_steps_total) || output.neural_steps_total < Number(fly.brain.fullConnectome?.neuralStepsTotal||0)) continue;
      fly.brain.fullConnectome = {
        connected: true,
        engine:output.engine||"full-flywire-rust",
        sourceSha256:output.source_sha256||null,
        lastCycleId:metadata.cycleId||output.cycle_id||null,
        stepsPerCycle:output.steps_this_batch||metadata.stepsPerCycle||0,
        spikesThisBatch:Number(output.spikes_this_batch||0),
        biologicalMsTotal:Number(output.biological_ms_total||output.neural_steps_total||0),
        lastSyncAt: Number.isFinite(output.computed_at_ms)&&output.computed_at_ms>0?Math.min(Date.now(),output.computed_at_ms):Date.now(),
        neuralStepsTotal: Number(output.neural_steps_total || 0),
        activeNeurons: Number(output.active_neurons || 0),
        activity: Number(output.activity || 0),
        locomotionX: Number(output.locomotion_x || 0),
        locomotionZ: Number(output.locomotion_z || 0),
        approachDrive: Number(output.approach_drive || 0),
        avoidDrive: Number(output.avoid_drive || 0),
        socialDrive: Number(output.social_drive || 0),
        restDrive: Number(output.rest_drive || 0),
        exploreDrive: Number(output.explore_drive || 0),
        consumeDrive: Number(output.consume_drive || 0),
        motorDrive: Number(output.motor_drive || 0),
        confidence: Number(output.confidence || 0),
        fullConnectome: Boolean(output.full_connectome),
        neurons: Number(output.neurons || 0),
        edges: Number(output.edges || 0),
        steppedThisSync: Boolean(output.stepped_this_sync),
        regionActivity: output.region_activity || [],
      };
    }
  const living=neuralActors();
  const connected=living.filter(f=>f.brain?.fullConnectome?.connected&&f.brain.fullConnectome.fullConnectome);
  const previous=state.neuralBridge||{};
  state.neuralBridge={...previous,connected:connected.length>0,error:null,topologyShared:true,independentDynamicState:true,
    engine:metadata.sourceSha256?'full-flywire-event-lif-v1':previous.engine,
    registeredBrains:connected.length,livingBrains:living.length,steppedBrains:outputs.length,
    updatedBrainsInCycle:living.filter(f=>f.brain?.fullConnectome?.lastCycleId===metadata.cycleId).length,
    schedulerCursor:metadata.completedBefore||0,lastSyncAt:Date.now(),intervalMs:metadata.intervalMs||previous.intervalMs||null,
    stepsPerCycle:metadata.stepsPerCycle||previous.stepsPerCycle||null,graphBytes:metadata.graphBytes||previous.graphBytes||null,
    sourceSha256:metadata.sourceSha256||previous.sourceSha256||null,
    ...(metadata.complete?{lastCompleteCycleAt:Date.now(),lastCompleteCycleId:metadata.cycleId,cycleDurationMs:Date.now()-Number(metadata.startedAt||Date.now())}:{}),
  };
  return getNeuralStatus();
}
function getNeuralStatus(){
  const bridge=state?.neuralBridge||{};
  const living=state?neuralActors():[];
  const freshFor=Math.max(120000,Number(bridge.intervalMs||1000)*3);
  const connected=living.filter(f=>f.brain?.fullConnectome?.connected&&f.brain.fullConnectome.fullConnectome&&Date.now()-Number(f.brain.fullConnectome.lastSyncAt||0)<=freshFor);
  const steps=connected.map(f=>Number(f.brain.fullConnectome.neuralStepsTotal||0));
  return {...bridge,connected:connected.length>0,registeredBrains:connected.length,livingBrains:living.length,
    residentBrains:living.filter(f=>f.kind!=="visitor").length,visitorBrains:living.filter(f=>f.kind==="visitor").length,
    registeredResidentBrains:connected.filter(f=>f.kind!=="visitor").length,registeredVisitorBrains:connected.filter(f=>f.kind==="visitor").length,
    allBrainsReady:living.length>0&&connected.length===living.length,
    minNeuralSteps:steps.length?Math.min(...steps):0,maxNeuralSteps:steps.length?Math.max(...steps):0,
    mode:connected.length===living.length&&living.length?'FULL_CONNECTOME':connected.length?'WARMING_FULL_CONNECTOME':'AWAITING_FULL_CONNECTOME',
    biologicalTimeScale:'Each neural step is 1 biological millisecond. CPU-budgeted batches do not run at biological real time.'};
}
function markNeuralCycleFailed(details){
  state.neuralBridge={...(state.neuralBridge||{}),error:details.error,lastErrorAt:Date.now()};
}

async function syncFullConnectomeBrains() {
  if (!state || neuralSyncBusy || Date.now() - lastNeuralSyncAt < NEURAL_SYNC_INTERVAL_MS) return;
  neuralSyncBusy = true;
  lastNeuralSyncAt = Date.now();

  try {
    const agents = getNeuralAgents({refreshPerception:true});

    if (!agents.length) return;

    const response = await fetch(`${FLYWIRE_BRAIN_URL}/civilization/brains/sync`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ agents }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`FlyWire worker HTTP ${response.status}`);
    const payload = await response.json();
    const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];

    applyNeuralOutputs(outputs);

    state.neuralBridge = {
      connected: true,
      topologyShared: Boolean(payload.topology_shared),
      independentDynamicState: Boolean(payload.independent_dynamic_state),
      registeredBrains: Number(payload.registered_brains || 0),
      steppedBrains: Number(payload.stepped_brains || 0),
      schedulerCursor: Number(payload.scheduler_cursor || 0),
      lastSyncAt: Date.now(),
    };
  } catch (error) {
    state.neuralBridge = {
      connected: false,
      error: String(error),
      lastSyncAt: Date.now(),
    };
  } finally {
    neuralSyncBusy = false;
  }
}

function isShiftHour(job, hour) {
  if (!job) return false;
  if (job.shiftStart <= job.shiftEnd) return hour >= job.shiftStart && hour < job.shiftEnd;
  return hour >= job.shiftStart || hour < job.shiftEnd;
}

function circularHourInWindow(hour,start,duration){
  const h=((hour-start)%24+24)%24;
  return h>=0 && h<duration;
}
function ensureCognitiveProfile(fly){
  if(!Number.isFinite(fly.intelligence)){
    fly.intelligence=clamp(
      0.30 + (fly.traits?.ambition||0.5)*0.16 + (fly.traits?.resilience||0.5)*0.10 +
      Number(fly.brain?.plasticity?.learningRate||0.36)*0.24 + brainRange(fly,-0.10,0.10),
      0.12,0.98
    );
  }
  fly.learningRate=Number.isFinite(fly.learningRate)
    ? fly.learningRate
    : clamp(0.35 + fly.intelligence*0.42 + Number(fly.brain?.plasticity?.learningRate||0.36)*0.25,0.2,1);
  fly.educationLevel=Number.isFinite(fly.educationLevel)
    ? fly.educationLevel
    : clamp(Math.max(0,Math.min(100,(fly.ageYears-5)*5.2))*fly.intelligence,0,100);
  fly.knowledge=fly.knowledge||{general:fly.educationLevel/100,science:0,commerce:0,civic:0};
  fly.schoolDays=Number(fly.schoolDays||0);
  fly.teacherId=fly.teacherId||null;
  fly.chronotype=fly.chronotype||(
    fly.brain?.seed%4===0?"early":
    fly.brain?.seed%4===1?"day":
    fly.brain?.seed%4===2?"late":"night"
  );
  if(!Number.isFinite(fly.preferredWorkStart)){
    const start=fly.chronotype==="early"?6:fly.chronotype==="day"?9:fly.chronotype==="late"?13:18;
    fly.preferredWorkStart=(start+Math.round(brainRange(fly,-1.5,1.5))+24)%24;
  }
  fly.preferredWorkHours=Number.isFinite(fly.preferredWorkHours)
    ? fly.preferredWorkHours
    : clamp(6.5 + fly.traits.ambition*2.2 - fly.traits.risk*0.5,5,10);
  fly.workMinutesToday=Number(fly.workMinutesToday||0);
  fly.lastEducationDay=Number.isFinite(fly.lastEducationDay)?fly.lastEducationDay:-1;
}
function residentWorkSchedule(fly,baseJob){
  ensureCognitiveProfile(fly);
  if(GRID_JOB_IDS.has(fly.jobId))return {start:Number(fly.gridShiftStart??baseJob?.shiftStart??6),hours:8};
  if(CENTRAL_DAY_JOBS.has(fly.jobId))return {start:8+(Number(fly.brain?.seed||0)%6)*.25,hours:8};
  const essential=['police','doctor','hospital-central','hospital-east','transit','firefighter','paramedic'].includes(fly.jobId);
  const baseStart=Number(baseJob?.shiftStart??fly.preferredWorkStart),brainStart=Number(fly.preferredWorkStart);
  return {start:essential?Math.round(baseStart*.72+brainStart*.28)%24:brainStart,hours:essential?Math.max(7,Number(fly.preferredWorkHours||8)):Number(fly.preferredWorkHours||8)};
}
function personalWorkWindow(fly,baseJob,hour){
  const schedule=residentWorkSchedule(fly,baseJob);return circularHourInWindow(hour,schedule.start,schedule.hours);
}
function workCommitment(fly,clock){
  if(fly.publicServiceRole)return null;
  const job=JOBS.find(j=>j.id===fly.jobId);if(!job||fly.ageYears<18||fly.ageYears>75||fly.businessEmployeeOf)return null;
  const essential=GRID_JOB_IDS.has(job.id)||['doctor','hospital-central','hospital-east','police','transit','firefighter','paramedic','school'].includes(job.id);
  const nowHour=clock.hour+clock.minute/60,onShift=personalWorkWindow(fly,job,nowHour);
  const {start,hours}=residentWorkSchedule(fly,job),until=(start-nowHour+24)%24;
  const distance=Math.hypot(location(job.locationId).x-fly.x,location(job.locationId).z-fly.z);
  const commuteHours=Math.min(4,Math.max(.5,distance/85+.5));
  const commuter=CENTRAL_DAY_JOBS.has(job.id)&&districtAt({x:fly.homeX,z:fly.homeZ})!=='main';
  return {job,onShift,essential,commuter,start,soon:(essential||commuter)&&until<=commuteHours,hoursAfterEnd:(nowHour-start-hours+24)%24,shiftEndIn:((start+hours-nowHour+24)%24)*3600};
}
function isWorkCommitted(f){
  if(libertyHandoverHolding(state,f))return true;
  if(f.f1Duty?.role==='driver'&&Number(f.f1Duty.until||0)>state.simulationAgeSeconds)return true;
  if(f.industrialFreightDuty||f.facilityEmployment||f.countryAirTrip||f.countryFlightPlan||f.internationalFreightDuty||f.nationalSupplyTask||f.nationalTrainingFlightId||f.warResponse?.active)return true;
  if(countries.isWorkCommitted(f))return true;
  if(f.nationalServiceDuty)return true;
  if(f.publicServiceRole&&(f.publicServiceDuty||f.militaryFlightId||publicServices.onShift(f,gameClock())))return true;
  const duty=workCommitment(f,gameClock());
  return Boolean(duty&&(duty.essential||duty.commuter)&&(duty.onShift||duty.soon)||f.recoveringEnergy||duty?.onShift&&(String(f.action||'').startsWith('working as')||String(f.pendingAction||'').startsWith('working as')));
}
function academyTeacher(){
  const id=state.education?.teacherId;
  return id?state.flies.find((f)=>f.id===id&&f.alive):null;
}
function ensureAcademyTeacher(force=false){
  state.education=state.education||{teacherId:null,teacherGeneration:0,lessons:0};
  let current=academyTeacher();
  if(current && !force){ensureCognitiveProfile(current);return current;}
  const adults=state.flies.filter((f)=>f.alive&&f.ageYears>=22&&f.ageYears<=72&&!f.facilityEmployment&&!f.businessId&&!f.businessEmployeeOf&&!f.publicServiceRole&&(!state.libertyGeography||!f.jobId));
  if(!adults.length)return null;
  for(const f of adults)ensureCognitiveProfile(f);
  const ranked=adults.slice().sort((a,b)=>
    (b.intelligence*0.55+b.educationLevel/100*0.22+b.traits.empathy*0.13+b.traits.sociability*0.10)-
    (a.intelligence*0.55+a.educationLevel/100*0.22+a.traits.empathy*0.13+a.traits.sociability*0.10)
  );
  const top=ranked.slice(0,Math.max(1,Math.min(8,Math.ceil(ranked.length*0.12))));
  current=top[Math.floor(rand()*top.length)]||ranked[0];
  current.intelligence=Math.max(current.intelligence,0.86);
  current.educationLevel=Math.max(current.educationLevel,82);
  current.professionSkills={...(current.professionSkills||{}),teaching:0.94,mentoring:0.88};
  current.jobId="school";
  current.jobTitle="academy teacher";
  current.wage=Math.max(Number(current.wage||0),6.4);
  current.preferredWorkStart=current.chronotype==="early"?7:8;
  current.preferredWorkHours=7.5;
  state.education.teacherId=current.id;
  state.education.teacherGeneration=Number(state.education.teacherGeneration||0)+1;
  brainRemember(current,"appointed_teacher",{generation:state.education.teacherGeneration});
  emit("education",`${current.id} was appointed Hansdrex Academy teacher for generation ${state.education.teacherGeneration}.`,{
    teacherId:current.id,intelligence:current.intelligence,educationLevel:current.educationLevel,
  });
  return current;
}
function teacherAtSchool(id,clock){
  if(id==='north-school')return nationalServices.roster('education').find(f=>f.alive&&!f.traveling&&f.nationalServiceDuty?.targetId===id&&f.currentLocationId===id);
  if(id==='school'||id==='riverside-school'){
    const teacher=id==='school'?ensureAcademyTeacher():state.flies.find(f=>f.alive&&f.jobId===id&&!f.traveling&&f.currentLocationId===id);
    return teacher?.alive&&!teacher.traveling&&teacher.indoors&&teacher.currentLocationId===id&&/teaching|^working/.test(teacher.action||'')?teacher:null;
  }
  const now=state.simulationAgeSeconds;
  return state.flies.find(f=>{
    const job=f.facilityEmployment;
    return f.alive&&!f.traveling&&f.indoors&&f.currentLocationId===id&&job?.buildingId===id&&job.wasPresent&&job.lastPaidAt>=0&&job.lastPaidAt>=now-1800&&(clock.hour-job.shiftStart+24)%24<8;
  });
}
function localSchool(fly){
  if(fly.nativeGeography){const runtime=nativeGeographyFor(fly),sites=[...new Set(['school','riverside-school','north-school',...MAIN_SCHOOL_IDS])].map(id=>runtime.locationFor(id,fly)).filter(p=>p?.purpose==='education');sites.sort((a,b)=>Math.hypot(a.x-fly.homeX,a.z-fly.homeZ)-Math.hypot(b.x-fly.homeX,b.z-fly.homeZ)||a.id.localeCompare(b.id));return sites[0]?.id||null;}
  if(economicCountryAt(fly)==='north-city')return 'north-school';
  if(fly.homeX>480)return 'riverside-school';
  const sites=MAIN_SCHOOL_IDS.map(id=>location(id)).filter(b=>!urbanWorld.isUnavailable(b.id,fly));
  return sites.reduce((best,site)=>!best||Math.hypot(site.x-fly.homeX,site.z-fly.homeZ)<Math.hypot(best.x-fly.homeX,best.z-fly.homeZ)?site:best,null)?.id||'school';
}
function educationTick(fly,clock,elapsed){
  ensureCognitiveProfile(fly);
  if(fly.ageYears<5){
    if(!fly.indoors||fly.currentLocationId!==fly.homeId||!fly.parents?.length)return;
    const guardian=fly.parents.some(id=>state.flies.some(f=>f.id===id&&f.alive&&f.indoors&&!f.traveling&&f.currentLocationId===fly.homeId&&f.householdId===fly.householdId));
    const completed=lifeSkillsLesson(fly,{now:state.simulationAgeSeconds,elapsed,schoolId:fly.homeId,supervised:guardian,earlyCare:true});
    if(completed)brainRemember(fly,'life_skills_lesson',{subject:completed,locationId:fly.homeId});
    return;
  }
  const exchangeSchool=fly.countryAirTrip?.studySchoolId;
  const communitySchool=fly.action==='attending a community school'?fly.currentLocationId:null;
  if(!exchangeSchool&&fly.ageYears>=18&&(!fly.lifeSkillsOnboarding||fly.lifeSkills?.graduatedAt))return false;
  const schoolId=exchangeSchool||communitySchool||localSchool(fly);
  if(fly.traveling||fly.currentLocationId!==schoolId||!fly.indoors||!(/studying|attending a community school/.test(fly.action||'')))return false;
  const teacher=fly.nativeGeography?state.flies.find(f=>f.alive&&!f.traveling&&!f.sleeping&&f.indoors&&Number(f.professionSkills?.teaching||0)>.5&&/^working|teaching/.test(f.action||'')&&samePhysicalVenue(fly,f)):teacherAtSchool(schoolId,clock),teacherPresent=Boolean(teacher&&samePhysicalVenue(fly,teacher)&&Math.hypot(teacher.x-fly.x,teacher.z-fly.z)<40);
  if(exchangeSchool&&!teacherPresent)return false;
  const completed=lifeSkillsLesson(fly,{now:state.simulationAgeSeconds,elapsed,schoolId,supervised:teacherPresent});
  if(completed)brainRemember(fly,'life_skills_lesson',{teacherId:teacher?.id||null,subject:completed,locationId:schoolId});
  const teacherSkill=teacher?Number(teacher.professionSkills?.teaching||0.65):0.35;
  const timeWeight=fly.nativeGeography?libertyPhysiologySteps(elapsed):1;
  const boost=(teacherPresent?1.35:0.72)*(0.65+teacherSkill*0.45)*(0.55+fly.learningRate*0.55)*timeWeight;
  fly.educationLevel=clamp(fly.educationLevel+0.0018*boost,0,100);
  fly.knowledge.general=clamp(Number(fly.knowledge.general||0)+0.000045*boost,0,1);
  fly.knowledge.civic=clamp(Number(fly.knowledge.civic||0)+0.000025*boost,0,1);
  fly.intelligence=clamp(fly.intelligence+0.0000045*boost,0.12,0.995);
  fly.energy=clamp(fly.energy-0.012*timeWeight);
  fly.stress=clamp(fly.stress+(fly.traits.resilience<0.4?0.006:-0.002)*timeWeight);
  if(fly.lastEducationDay!==clock.day){
    fly.lastEducationDay=clock.day;fly.schoolDays+=1;fly.teacherId=teacher?.id||null;
    brainRemember(fly,"school_day",{teacherId:fly.teacherId,educationLevel:fly.educationLevel});
    if(brainRand(fly)<0.16)emit("school",`${fly.id} attended ${location(schoolId).name} with teacher ${fly.teacherId||"independent study"}.`,{flyId:fly.id,teacherId:fly.teacherId});
  }
  if(teacherPresent){
    teacher.professionSkills.teaching=clamp(Number(teacher.professionSkills.teaching||0)+0.000002*timeWeight,0,1);
    state.education.lessons=Number(state.education.lessons||0)+timeWeight;
  }
  return teacherPresent;
}

function nearestTransitStation(x, z) {
  let best = null;
  let distance = Infinity;
  for (const loc of LOCATIONS) {
    if (loc.type !== "transit") continue;
    const d = Math.hypot(loc.x - x, loc.z - z);
    if (d < distance) {
      best = loc;
      distance = d;
    }
  }
  return { station: best, distance };
}

function chooseTravelMode(fly,dest){
 if(onIsland(fly)||onIsland(dest))return{mode:"walk",metro:null,route:pedestrianRoute(fly,dest)};
 const distance=Math.hypot(dest.x-fly.x,dest.z-fly.z),danger=weatherDanger(),car=readyToDrive(fly)&&String(fly.vehicle||'').includes('car'),thrifty=Number(fly.traits?.thrift||0)>=.76;
 const drive=()=>{
  const park=roadLife.destination(fly,dest),at=fly.traveling&&fly.transitMode==='car'?{x:fly.x,z:fly.z}:fly.parkedCar;
  const route=buildRoadRoute(fly,dest,'car',at,park);
  return route.some(p=>p.mode==='car')?{mode:'car',metro:null,route}:null;
 };
 if(car&&distance>(urbanDayRhythm(fly,gameClock()).active?18:35)&&fly.money+fly.savings>.3&&danger<.94&&(fly.roadDuty||!thrifty&&brainRand(fly)<.96)){const plan=drive();if(plan)return plan;}
 const metro=distance>34?planMetroRoute(fly,dest):null;
 if(metro&&(fly.transitPass||fly.money+fly.savings>=metro.fare)&&(thrifty||distance>80||!car))return{mode:'metro',metro,route:metro.waypoints};
 if(car&&distance>45&&fly.money+fly.savings>.3&&danger<.94){const plan=drive();if(plan)return plan;}
 if(readyToDrive(fly)&&fly.vehicle==='scooter'&&distance>35&&distance<170&&danger<.42)return{mode:'scooter',metro:null,route:buildRoadRoute(fly,dest,'scooter',fly.parkedCar,roadLife.destination(fly,dest))};
 return{mode:'walk',metro:null,route:buildPedestrianRoute(fly,dest)};
}

function nightlifeOpen(clock) {
  return clock.hour >= 18 || clock.hour < 3;
}

function liquidMoneySupply() {
  const residents=neuralActors().reduce((sum,f)=>sum+Math.max(0,Number(f.money||0))+Math.max(0,Number(f.savings||0)),0);
  const fixedBusinesses=Object.values(state.businesses||{}).reduce((sum,b)=>sum+Math.max(0,Number(b.cash||0)),0);
  const enterprises=Object.values(state.enterprises||{}).filter((b)=>b.status==="operating").reduce((sum,b)=>sum+Math.max(0,Number(b.cash||0)),0);
  return residents+fixedBusinesses+enterprises+northF1.liquidCash()+worldCup.liquidCash()+Math.max(0,Number(state.treasury?.cash||0))+Math.max(0,Number(state.utilities?.powerPlant?.cash||0))+Math.max(0,Number(state.bank?.reserves||0));
}

function ensurePoliticalProfile(fly) {
  if (!fly.ideology) {
    fly.ideology = {
      growth: clamp((fly.traits?.ambition||0.5)*0.58+(fly.traits?.risk||0.5)*0.16+brainRange(fly,0,0.22),0,1),
      welfare: clamp((fly.traits?.empathy||0.5)*0.66+(1-(fly.traits?.risk||0.5))*0.14+brainRange(fly,0,0.18),0,1),
      liberty: clamp((fly.traits?.risk||0.5)*0.24+(fly.traits?.sociability||0.5)*0.20+Number(fly.brain?.plasticity?.noveltyBias||0.48)*0.38+brainRange(fly,0,0.16),0,1),
      environment: clamp((fly.traits?.empathy||0.5)*0.34+Number(fly.brain?.plasticity?.noveltyBias||0.48)*0.28+brainRange(fly,0.12,0.34),0,1),
    };
  }
  fly.politicalInterest=Number.isFinite(fly.politicalInterest)?fly.politicalInterest:clamp((fly.traits?.sociability||0.5)*0.25+(fly.traits?.ambition||0.5)*0.28+(fly.intelligence||0.5)*0.18+brainRange(fly,0,0.18),0,1);
  fly.politicalRivalries=fly.politicalRivalries||{};
  fly.partyId=fly.partyId||null;
  return fly;
}
function ideologyDistance(a,b) {
  return Math.sqrt(["growth","welfare","liberty","environment"].reduce((sum,k)=>sum+Math.pow(Number(a?.[k]||0.5)-Number(b?.[k]||0.5),2),0)/4);
}
function ensurePoliticalSystem() {
  const p=state.politics||(state.politics={parties:[],presidentId:null,presidentPartyId:null,termStartDay:0,nextElectionDay:48,electionNumber:0,campaignActive:false,candidates:[],lastElection:null,nextPartyId:5});
  if (!p.parties.length) {
    p.parties=[
      {id:"PARTY-1",name:"Hansdrex Growth Party",growth:0.84,welfare:0.34,liberty:0.62,environment:0.36,founderId:null,members:0},
      {id:"PARTY-2",name:"Civic Social Party",growth:0.48,welfare:0.86,liberty:0.56,environment:0.62,founderId:null,members:0},
      {id:"PARTY-3",name:"Free Wings Party",growth:0.68,welfare:0.30,liberty:0.90,environment:0.46,founderId:null,members:0},
      {id:"PARTY-4",name:"Green City Party",growth:0.42,welfare:0.64,liberty:0.60,environment:0.92,founderId:null,members:0},
    ];
  }
  const adults=state.flies.filter((f)=>f.alive&&f.ageYears>=16);
  for(const fly of adults){
    ensurePoliticalProfile(fly);
    const nearest=p.parties.map((party)=>({party,d:ideologyDistance(fly.ideology,party)})).sort((a,b)=>a.d-b.d)[0];
    if(!fly.partyId||!p.parties.some((party)=>party.id===fly.partyId))fly.partyId=nearest?.party.id||null;
    if(fly.ageYears>=22&&fly.politicalInterest>0.72&&fly.traits.ambition>0.72&&nearest?.d>0.30&&p.parties.length<7&&brainRand(fly)<0.0009){
      const id=`PARTY-${p.nextPartyId++}`;
      const theme=fly.ideology.liberty>0.72?"Liberty":fly.ideology.environment>0.72?"Future":fly.ideology.welfare>0.72?"Community":"Prosperity";
      const party={id,name:`Hansdrex ${theme} Movement ${id.slice(-1)}`,...fly.ideology,founderId:fly.id,members:0};
      p.parties.push(party);fly.partyId=id;brainRemember(fly,"party_founded",{partyId:id});emit("party_founded",`${fly.id} founded ${party.name} after deciding the existing parties did not fit their views.`,{flyId:fly.id,party});
    }
  }
  for(const party of p.parties)party.members=adults.filter((f)=>f.partyId===party.id).length;
}
function candidateScore(fly,party) {
  ensurePoliticalProfile(fly);
  return fly.traits.ambition*0.24+fly.traits.sociability*0.19+fly.traits.empathy*0.10+(fly.intelligence||0.5)*0.17+(fly.politicalInterest||0)*0.14+neuralDrive(fly,"socialDrive")*0.10-ideologyDistance(fly.ideology,party)*0.16+brainRange(fly,-0.05,0.05);
}
function startElection(clock) {
  ensurePoliticalSystem();
  const candidates=[];
  for(const party of state.politics.parties){
    const pool=state.flies.filter((f)=>f.alive&&f.ageYears>=24&&f.ageYears<=75&&f.partyId===party.id).sort((a,b)=>candidateScore(b,party)-candidateScore(a,party));
    const c=pool[0];if(c){c.brainDecision="campaigning for president";c.stress=clamp(c.stress+3);brainRemember(c,"presidential_campaign",{partyId:party.id});candidates.push({flyId:c.id,partyId:party.id,votes:0});}
  }
  state.politics.candidates=candidates;state.politics.campaignActive=true;
  emit("election_campaign",`Hansdrex presidential campaign began: ${candidates.length} parties nominated candidates.`,{candidates});
}
function resolveElection(clock) {
  const candidates=state.politics.candidates||[];if(!candidates.length)return;
  for(const voter of state.flies.filter((f)=>f.alive&&f.ageYears>=18)){
    ensurePoliticalProfile(voter);let best=null;
    for(const c of candidates){
      const candidate=state.flies.find((f)=>f.id===c.flyId),party=state.politics.parties.find((p)=>p.id===c.partyId);if(!candidate||!party)continue;
      const affinity=1-ideologyDistance(voter.ideology,party), social=Number(voter.brain?.memory?.socialAffinity?.[candidate.id]||0);
      const score=affinity*0.67+candidate.traits.sociability*0.10+(candidate.intelligence||0.5)*0.08+social*0.07+(100-voter.stress)/100*0.03+brainRange(voter,-0.07,0.07);
      if(!best||score>best.score)best={c,score};
    }
    if(best)best.c.votes+=1;
  }
  candidates.sort((a,b)=>b.votes-a.votes);const winner=candidates[0];if(!winner)return;
  state.politics.presidentId=winner.flyId;state.politics.presidentPartyId=winner.partyId;state.politics.termStartDay=clock.day;state.politics.electionNumber=Number(state.politics.electionNumber||0)+1;state.politics.nextElectionDay=clock.day+48;state.politics.campaignActive=false;state.politics.lastElection={day:clock.day,candidates:candidates.map((c)=>({...c}))};
  const president=state.flies.find((f)=>f.id===winner.flyId);if(president){president.happiness=clamp(president.happiness+12);brainRemember(president,"elected_president",{votes:winner.votes,partyId:winner.partyId});}
  emit("election_result",`${winner.flyId} won the Hansdrex presidential election with ${winner.votes} votes.`,{winner,candidates});
}
function simulatePoliticalLife(clock) {
  ensurePoliticalSystem();
  if(!state.politics.campaignActive&&clock.day>=state.politics.nextElectionDay-3)startElection(clock);
  if(state.politics.campaignActive&&clock.day>=state.politics.nextElectionDay)resolveElection(clock);
  if(clock.minute<2&&clock.hour%6===0){
    const pool=state.flies.filter((f)=>f.alive&&f.ageYears>=18&&(f.politicalInterest||0)>0.45);
    if(pool.length>1){
      const a=pool[Math.floor(rand()*pool.length)],b=pool[Math.floor(rand()*pool.length)];
      if(a&&b&&a.id!==b.id){ensurePoliticalProfile(a);ensurePoliticalProfile(b);const disagreement=ideologyDistance(a.ideology,b.ideology),emotion=(a.stress+b.stress)/200+(2-a.traits.empathy-b.traits.empathy)*0.22;
        if(disagreement>0.35&&brainRand(a)<0.012+emotion*0.02){a.stress=clamp(a.stress+3*disagreement);b.stress=clamp(b.stress+2*disagreement);a.politicalRivalries[b.id]=Number(a.politicalRivalries[b.id]||0)+disagreement;b.politicalRivalries[a.id]=Number(b.politicalRivalries[a.id]||0)+disagreement;brainRemember(a,"political_argument",{with:b.id,disagreement});brainRemember(b,"political_argument",{with:a.id,disagreement});emit("political_argument",`${a.id} and ${b.id} had a political argument driven by personal emotion and ideological disagreement.`,{a:a.id,b:b.id,disagreement});}
      }
    }
  }
}
function ensureCentralBankBoard() {
  const cb=state.centralBank||(state.centralBank={inflationTarget:2,inflationRate:0,priceLevel:1,lastPolicyDay:0,lastPrintAmount:0,moneyPrintedLifetime:0,boardIds:[],lastDecision:null});
  const valid=(cb.boardIds||[]).map((id)=>state.flies.find((f)=>f.id===id&&f.alive&&f.ageYears>=24&&f.ageYears<=78)).filter(Boolean);
  if(valid.length>=3)return valid;
  const pool=state.flies.filter((f)=>f.alive&&f.ageYears>=24&&f.ageYears<=72).sort((a,b)=>((b.intelligence||0.5)+b.traits.thrift*0.25+b.creditScore/850*0.15)-((a.intelligence||0.5)+a.traits.thrift*0.25+a.creditScore/850*0.15));
  cb.boardIds=pool.slice(0,5).map((f)=>f.id);return cb.boardIds.map((id)=>state.flies.find((f)=>f.id===id)).filter(Boolean);
}
function updateMonetaryPolicy(clock) {
  const cb=state.centralBank;if(cb.lastPolicyDay===clock.day)return;
  cb.lastPolicyDay=clock.day;const board=ensureCentralBankBoard(),supply=Math.max(1,liquidMoneySupply()),unemployment=Number(state.economy?.unemployment||0),inflation=Number(cb.inflationRate||0),target=Number(cb.inflationTarget||2);
  const votes=board.map((f)=>{const support=unemployment*0.42+Math.max(0,target-inflation)/10*0.25+(1-f.traits.thrift)*0.18+f.traits.empathy*0.10+neuralDrive(f,"approachDrive")*0.08;const restraint=Math.max(0,inflation-target)/10*(0.30+f.traits.thrift*0.25);return {id:f.id,desiredRate:clamp(0.00015+support*0.004-restraint*0.004,0.0001,0.009)};});
  const rate=votes.length?votes.reduce((a,v)=>a+v.desiredRate,0)/votes.length:0.0005,amount=supply*rate;
  state.bank.reserves+=amount*0.60;state.treasury.cash+=amount*0.40;cb.lastPrintAmount=amount;cb.moneyPrintedLifetime=Number(cb.moneyPrintedLifetime||0)+amount;
  const outputGap=Number(state.economy?.index||1)-1,annualMoneyGrowth=rate*DAYS_PER_YEAR*100,rawInflation=annualMoneyGrowth-outputGap*7+unemployment*2.2;
  cb.inflationRate=clamp(cb.inflationRate*0.72+rawInflation*0.28,-4,28);cb.priceLevel=clamp(cb.priceLevel*(1+cb.inflationRate/100/DAYS_PER_YEAR),0.65,4.5);state.economy.inflationRate=cb.inflationRate;state.economy.priceLevel=cb.priceLevel;cb.lastDecision={day:clock.day,rate,amount,votes};
  for(const member of board)brainRemember(member,"central_bank_vote",{rate,amount,inflation:cb.inflationRate});
  emit("monetary_policy",`Hansdrex Central Bank issued ${amount.toFixed(0)} ${CURRENCY_CODE}; board decision implies ${cb.inflationRate.toFixed(1)}% inflation.`,{amount,rate,inflation:cb.inflationRate,boardIds:cb.boardIds});
}
function netWorth(fly) {
  const business = fly.businessId ? state.enterprises?.[fly.businessId] : null;
  const equity = business?.status === "operating"
    ? Math.max(0, Number(business.cash || 0) + Number(business.assetValue || 0) - Number(business.loanBalance || 0))
    : 0;
  fly.businessEquity = equity;
  return fly.money + fly.savings + fly.homeEquity + equity - fly.debt - fly.bankLoan + Number(fly.vehicleAssetValue||0) - Number(fly.vehicleLoan?.balance||0);
}

function updateSocialClass(fly) {
  const worth = netWorth(fly);
  const prev = fly.socialClass;
  fly.socialClass =
    worth < 0 ? "distressed" :
    worth < 350 ? "low income" :
    worth < 1800 ? "working" :
    worth < 6500 ? "middle" :
    worth < 18000 ? "affluent" :
    worth < 60000 ? "wealthy" : "elite";
  if (prev && prev !== fly.socialClass && brainRand(fly) < 0.08) {
    emit("class_mobility", `${fly.id} moved from ${prev} to ${fly.socialClass} class.`, {
      flyId: fly.id,
      from: prev,
      to: fly.socialClass,
      netWorth: worth,
    });
  }
  return worth;
}

function startupReadiness(fly) {
  if (fly.ageYears < 18 || fly.ageYears > 75 || fly.businessId || fly.publicServiceRole || fly.facilityEmployment || fly.industrialFreightDuty) return 0;
  const approach = neuralDrive(fly, "approachDrive");
  const avoid = neuralDrive(fly, "avoidDrive");
  const explore = neuralDrive(fly, "exploreDrive");
  const liquidity = clamp((fly.money + fly.savings) / 2200, 0, 1);
  const credit = clamp((fly.creditScore - 450) / 400, 0, 1);
  const failurePenalty = Math.min(0.35, fly.businessFailures * 0.08);
  return clamp(
    fly.traits.ambition * 0.25 +
    fly.traits.risk * 0.20 +
    approach * 0.18 +
    explore * 0.12 +
    liquidity * 0.10 +
    credit * 0.10 +
    fly.brain.plasticity.persistence * 0.08 -
    avoid * 0.16 -
    fly.stress / 100 * 0.08 -
    failurePenalty,
    0,
    1,
  );
}

function chooseStartupType(fly) {
  const scored = STARTUP_TYPES.map((type) => {
    const familiar = Number(fly.brain.memory.locationReward[type.locationId] || 0);
    const sectorRisk = type.sector === "nightlife" || type.sector === "manufacturing" ? 0.12 : 0.04;
    return {
      type,
      score:
        fly.traits.ambition * 0.22 +
        enterpriseSectorDemand(type.sector,gameClock()) * (isHospitalitySector(type.sector)?0.32:0.18) +
        fly.traits.risk * sectorRisk +
        neuralDrive(fly, "exploreDrive") * 0.18 +
        neuralDrive(fly, "approachDrive") * 0.16 +
        familiar * 0.08 +
        brainRange(fly, -0.08, 0.08),
    };
  }).sort((a, b) => b.score - a.score);
  return scored[0]?.type || STARTUP_TYPES[0];
}

function attemptStartup(fly) {
  if (fly.businessId || fly.currentLocationId !== "bank") return;
  const planned=fly.hospitalityProject&&state.urbanWorld?.projects?.find(p=>p.id===fly.hospitalityProject);
  if(planned&&!['complete','cancelled'].includes(planned.stage))return;
  const readiness = startupReadiness(fly);
  if (readiness < 0.50) return;

  const type = chooseStartupType(fly);
  let site=null;
  if(isHospitalitySector(type.sector)){
    if(hospitalityDemand(state,type.sector)<.35)return;
    site=hospitalityPremises(state,type.sector,fly).find(p=>p.fitoutCost+200<type.baseCapital);
    if(!site){
      // New commercial floors need an owner-funded construction project first.
      // The resident returns to the bank after inspection; no instant free building.
      const pending=fly.hospitalityProject&&state.urbanWorld?.projects?.find(p=>p.id===fly.hospitalityProject);
      if(pending&&!['complete','cancelled'].includes(pending.stage))return;
      if(state.simulationAgeSeconds<Number(fly.nextHospitalitySiteSearchAt||0))return;
      fly.nextHospitalitySiteSearchAt=state.simulationAgeSeconds+3600;
      for(let i=0;i<48;i++){
        const x=500+Math.floor(brainRand(fly)*170),z=-330+Math.floor(brainRand(fly)*620);
        const project=urbanWorld.develop({x,z,w:12,d:14,h:type.sector==='hotel'?30:12,usage:type.sector==='hotel'?'hotel':'restaurant'},fly.id);
        if(project){fly.hospitalityProject=project.id;brainRemember(fly,'hospitality_building_planned',{projectId:project.id,sector:type.sector});break;}
      }
      return;
    }
  }
  const ownCapital = Math.min(type.baseCapital * 0.55, fly.money + fly.savings * 0.45);
  const needed = Math.max(0, type.baseCapital - ownCapital);
  const neuralRisk = fly.traits.risk * 0.45 + neuralDrive(fly, "approachDrive") * 0.35 - neuralDrive(fly, "avoidDrive") * 0.25;
  const approvalScore =
    fly.creditScore / 850 * 0.42 +
    fly.traits.ambition * 0.16 +
    fly.traits.thrift * 0.12 +
    Math.max(0, neuralRisk) * 0.14 +
    state.economy.index * 0.10 -
    fly.debt / 5000 * 0.08;

  fly.brainDecision = `requesting Hansdrex Bank funding for ${type.sector}`;
  fly.brainConfidence = readiness;

  if (needed > 0 && (approvalScore < 0.48 || state.bank.reserves < needed)) {
    fly.creditScore = Math.max(300, fly.creditScore - 4);
    brainRemember(fly, "loan_rejected", { sector: type.sector, needed, approvalScore });
    if (brainRand(fly) < 0.18) {
      emit("loan_rejected", `${fly.id} was denied a Hansdrex Bank startup loan.`, {
        flyId: fly.id, sector: type.sector, approvalScore,
      });
    }
    return;
  }

  const takeFromCash = Math.min(fly.money, ownCapital);
  fly.money -= takeFromCash;
  const restCapital = Math.max(0, ownCapital - takeFromCash);
  fly.savings = Math.max(0, fly.savings - restCapital);
  if (needed > 0) {
    fly.bankLoan += needed;
    state.bank.reserves -= needed;
    state.bank.loansOutstanding += needed;
  }

  const id = `BIZ-${String(state.nextEnterpriseId++).padStart(5, "0")}`;
  state.enterprises[id] = {
    id,
    name: `Hansdrex ${type.sector[0].toUpperCase() + type.sector.slice(1)} ${id.slice(-3)}`,
    ownerId: fly.id,
    sector: type.sector,
    locationId: type.locationId,
    foundedDay: gameClock().day,
    cash: type.baseCapital,
    assetValue: type.baseCapital * 0.55,
    loanBalance: needed,
    employees: [],
    revenueLifetime: 0,
    expensesLifetime: 0,
    profitToday: 0,
    margin: type.margin,
    reputation: 0.5,
    status: "operating",
    badDays: 0,
  };
  if(site&&!openHospitalityPremises(state,state.enterprises[id],site))throw new Error('reserved hospitality premises became unavailable');
  fly.businessId = id;
  fly.hospitalityProject=null;
  fly.jobId = null;
  fly.jobTitle = "founder / owner";
  fly.wage = 0;
  fly.happiness = clamp(fly.happiness + 14);
  fly.stress = clamp(fly.stress + 8);
  emit("startup", `${fly.id} founded ${state.enterprises[id].name} with ${needed.toFixed(0)} ${CURRENCY_CODE} bank financing.`, {
    flyId: fly.id, businessId: id, sector: type.sector, loan: needed,
  });
}

function enterpriseSectorDemand(sector, clock) {
  if(isHospitalitySector(sector))return hospitalityDemand(state,sector);
  const living = state.flies.filter((f) => f.alive).length;
  const base = clamp(living / Math.max(40, INITIAL_POPULATION), 0.45, 1.6);
  const weather = weatherDanger();
  const night = nightlifeOpen(clock);
  const modifier =
    sector === "food" ? (1.08 + living / 900) :
    sector === "cafe" ? (0.88 + state.flies.reduce((s,f) => s + (100 - f.energy), 0) / Math.max(1,living) / 180) :
    sector === "nightlife" ? (night ? 1.42 : 0.28) :
    sector === "retail" ? 0.92 :
    sector === "logistics" ? 0.95 + state.economy.index * 0.12 :
    sector === "manufacturing" ? 0.90 + state.economy.index * 0.20 : 0.85;
  const weatherEffect =
    sector === "nightlife" ? 1 - weather * 0.46 :
    sector === "cafe" ? 1 + weather * 0.16 :
    1 - weather * 0.08;
  return clamp(base * modifier * weatherEffect, 0.18, 2.2);
}

function hireEnterpriseEmployee(business, owner) {
  const candidates = state.flies.filter((f) =>
    f.alive && f.ageYears >= 18 && f.ageYears <= 72 && f.id !== owner.id &&
    !f.businessId && !f.businessEmployeeOf && !f.publicServiceRole && !f.facilityEmployment && !f.industrialFreightDuty && !["military","police","doctor","hospital-central","hospital-east","school","power","power-evening","power-night","grid-dispatch","transit","firefighter","paramedic"].includes(f.jobId) && (!f.jobId || f.socialClass === "low income")
  );
  if (!candidates.length) return null;
  for(const f of candidates)ensureCognitiveProfile(f);
  candidates.sort((a,b) => {
    const scoreA = a.intelligence*0.18+a.educationLevel/100*0.16+a.traits.ambition*0.26+a.traits.resilience*0.18+a.health/100*0.14+brainRand(a)*0.08;
    const scoreB = b.intelligence*0.18+b.educationLevel/100*0.16+b.traits.ambition*0.26+b.traits.resilience*0.18+b.health/100*0.14+brainRand(b)*0.08;
    return scoreB-scoreA;
  });
  const worker=candidates[0];
  const role=emergentRoleForBusiness(business,owner);
  worker.businessEmployeeOf=business.id;
  worker.jobId=null;
  worker.jobTitle=role.title;
  worker.wage=Math.max(role.wage,Number(worker.wage||0)*1.04);
  worker.preferredWorkStart=(worker.preferredWorkStart+Math.round(brainRange(worker,-1,1))+24)%24;
  worker.preferredWorkHours=clamp(worker.preferredWorkHours+brainRange(worker,-0.7,0.7),5,10);
  worker.enterpriseLocationId=business.locationId;
  worker.professionSkills={...(worker.professionSkills||{}),[business.sector]:Math.max(Number(worker.professionSkills?.[business.sector]||0),0.35+worker.intelligence*0.25)};
  if(!business.employees.includes(worker.id))business.employees.push(worker.id);
  brainRemember(owner,"job_created",{businessId:business.id,title:role.title,wage:worker.wage,need:role.need});
  brainRemember(worker,"hired",{businessId:business.id,title:role.title,wage:worker.wage});
  emit("hire",`${owner.id}'s brain created a ${role.title} role at ${business.name}; ${worker.id} accepted at ${worker.wage.toFixed(1)} ${CURRENCY_CODE}/h.`,{
    businessId:business.id,ownerId:owner.id,flyId:worker.id,title:role.title,wage:worker.wage,
  });
  return worker;
}

function closeEnterprise(business, owner, reason) {
  business.status = "bankrupt";
  if(business.hospitality&&business.cash>0){
    const repayment=Math.min(business.cash,Math.max(0,Number(business.loanBalance||0)));
    business.cash-=repayment;business.loanBalance-=repayment;state.bank.reserves+=repayment;
    state.bank.loansOutstanding=Math.max(0,state.bank.loansOutstanding-repayment);
    if(owner)owner.bankLoan=Math.max(0,owner.bankLoan-repayment);
    if(owner)owner.money+=business.cash;else state.treasury.cash+=business.cash;
    business.cash=0;
  }
  const defaultLoss = Math.max(0, Number(business.loanBalance || 0));
  if (defaultLoss > 0) {
    state.bank.defaults += defaultLoss;
    state.bank.loansOutstanding = Math.max(0, state.bank.loansOutstanding - defaultLoss);
  }
  for (const employeeId of business.employees || []) {
    const employee = state.flies.find((f) => f.id === employeeId);
    if (employee) {
      employee.businessEmployeeOf = null;
      employee.jobTitle = null;
      employee.wage = 0;
      employee.stress = clamp(employee.stress + 9);
    }
  }
  if (owner) {
    owner.businessId = null;
    owner.businessEquity = 0;
    owner.businessFailures += 1;
    owner.creditScore = Math.max(300, owner.creditScore - 70);
    owner.bankLoan = Math.max(0, owner.bankLoan - defaultLoss);
    owner.stress = clamp(owner.stress + 24);
    owner.happiness = clamp(owner.happiness - 18);
    brainRemember(owner, "business_failure", { businessId: business.id, reason });
  }
  state.economy.bankruptcies += 1;
  emit("bankruptcy", `${business.name} failed: ${reason}.`, {
    businessId: business.id,
    ownerId: owner?.id,
    reason,
  });
}

function simulateEnterprises(clock) {
  const hourKey = clock.day * 24 + clock.hour;
  if (state.economy.lastEnterpriseHour === hourKey) return;
  state.economy.lastEnterpriseHour = hourKey;

  const operating = Object.values(state.enterprises || {}).filter((b) => b.status === "operating");
  let hourlyGdp = 0;

  for (const business of operating) {
    if(business.industrial||business.garmentRetail)continue;
    if(!state.libertyGeography&&(business.urbanSuspended||urbanWorld.isUnavailable(business.locationId)))continue;
    const owner = state.flies.find((f) => f.id === business.ownerId && f.alive);
    if (!owner) {
      closeEnterprise(business, owner, "owner unavailable");
      continue;
    }

    if(business.hospitality&&!state.libertyGeography&&!hospitalityReady(state,business))continue;
    const businessCountry=financialLocationCountry(business.locationId),publicAccount=financialCountryAccount(businessCountry);
    const demand = enterpriseSectorDemand(business.sector, clock);
    const neuralManagement =
      neuralDrive(owner, "approachDrive") * 0.22 +
      neuralDrive(owner, "exploreDrive") * 0.18 +
      neuralDrive(owner, "socialDrive") * 0.08 -
      neuralDrive(owner, "avoidDrive") * 0.12;
    const management = clamp(
      0.42 +
      owner.traits.ambition * 0.20 +
      owner.traits.thrift * 0.11 +
      owner.traits.resilience * 0.10 +
      owner.brain.plasticity.persistence * 0.10 +
      neuralManagement -
      owner.stress / 100 * 0.14 +
      brainRange(owner, -0.08, 0.08),
      0.12,
      1.45,
    );

    const targetEmployees =
      business.sector === "manufacturing" ? 8 :
      business.sector === "logistics" ? 6 :
      business.sector === "nightlife" ? 5 : 4;

    if ((business.employees?.length || 0) < targetEmployees &&
        business.cash > 420 &&
        management > 0.48 &&
        brainRand(owner) < 0.10 + management * 0.05) {
      hireEnterpriseEmployee(business, owner);
    }

    const employees = (business.employees || [])
      .map((id) => state.flies.find((f) => f.id === id && f.alive))
      .filter(Boolean);
    const workingEmployees=employees.filter((e)=>!e.traveling&&e.currentLocationId===business.locationId&&String(e.action||"").startsWith("working as")&&personalWorkWindow(e,null,clock.hour)&&(!e.nativeGeography||nativeGeographyFor(e).isAtLocation(business.locationId,e)&&nativeWorkStatus(e,clock).onShift));
    const employeeProductivity = workingEmployees.length
      ? workingEmployees.reduce((sum,e)=>sum+e.energy/100*e.health/100*(0.72+e.intelligence*0.22),0)/workingEmployees.length
      : 0.38;

    const receipts=business.hospitality?Math.max(0,Number(business.pendingSales||0)):0;
    const revenue = business.hospitality?receipts:
      ((!owner.traveling&&owner.currentLocationId===business.locationId&&(!owner.nativeGeography||nativeGeographyFor(owner).isAtLocation(business.locationId,owner)))||workingEmployees.length?1:0) * demand *
      (8 + workingEmployees.length * 13) *
      management *
      (0.58 + employeeProductivity * 0.62) *
      brainRange(owner, 0.76, 1.28);

    const rentUtility = business.hospitality?Number(business.lease?.hourlyRent||3)+1:
      business.sector === "manufacturing" ? 18 :
      business.sector === "nightlife" ? 13 :
      business.sector === "logistics" ? 14 : 8;
    const interest = Math.max(0, Number(business.loanBalance || 0)) * 0.00032;
    const nonPayrollCost = rentUtility + interest + (business.hospitality?0:revenue * (1 - business.margin) * 0.23);
    const paidCost=Math.min(nonPayrollCost,Math.max(0,business.cash+(business.hospitality?0:revenue)));
    business.cash += (business.hospitality?0:revenue)-paidCost;
    let stockCost=0;
    if(business.hospitality){
      business.pendingSales=0;
      if(business.sector!=='hotel'&&business.stock<24&&business.cash>30){
        const vendorId=businessCountry==='north-city'?'north-market':businessCountry==='hawaii'?'island-market':'market',vendor=state.businesses[vendorId];
        const supplied=Math.floor(Math.min(24-business.stock,Math.floor(business.cash/2),Math.max(0,Number(vendor?.inventory||0)))),cost=supplied*2;
        if(supplied>0){business.cash-=cost;vendor.cash=Number(vendor.cash||0)+cost;vendor.inventory-=supplied;business.stock+=supplied;stockCost=cost;}
      }
    }else{
      state.externalTrade=state.externalTrade||{exports:0,imports:0};state.externalTrade.exports+=revenue;
    }
    publicAccount.cash+=paidCost; // domestic rent, supplies and utilities


    let payrollPaid=0;
    for (const employee of workingEmployees) {
      ensureCognitiveProfile(employee);
      const pay=Math.min(Math.max(3.8,Number(employee.wage||4.5))*(employee.nativeGeography?1:districtProfile(location(business.locationId)).wage),Math.max(0,business.cash));
      if(pay<=0){employee.wageArrears=Number(employee.wageArrears||0)+Math.max(3.8,Number(employee.wage||4.5));continue;}
      const tax=pay*0.05,net=pay-tax;business.cash-=pay;employee.money+=net;employee.salaryLifetime+=net;employee.salaryEarnedToday+=net;payrollPaid+=pay;publicAccount.cash+=tax;publicAccount.taxRevenue=Number(publicAccount.taxRevenue||0)+tax;state.totalTransactions+=1;
      if(brainRand(employee)<0.035)emit("salary",`${business.name} paid ${employee.id} ${pay.toFixed(1)} ${CURRENCY_CODE} for this hour.`,{businessId:business.id,flyId:employee.id,amount:pay});
    }
    const operatingCost=(business.hospitality?paidCost+stockCost:nonPayrollCost)+payrollPaid;
    const profit=revenue-operatingCost;

    if(!business.hospitality)business.revenueLifetime += revenue;
    business.expensesLifetime += operatingCost;
    business.profitToday = Number(business.profitToday || 0) + profit;
    business.reputation = clamp(business.reputation + (profit >= 0 ? 0.003 : -0.006) + (management - 0.5) * 0.002, 0.05, 1);
    hourlyGdp += Math.max(0, revenue);

    if (business.loanBalance > 0 && business.cash > 950) {
      const payment = Math.min(business.loanBalance, Math.max(8, business.cash * 0.018));
      business.loanBalance -= payment;
      owner.bankLoan = Math.max(0, owner.bankLoan - payment);
      business.cash -= payment;
      state.bank.reserves += payment;
      state.bank.loansOutstanding = Math.max(0, state.bank.loansOutstanding - payment);
      owner.creditScore = Math.min(850, owner.creditScore + 0.15);
    }

    if (profit < 0) business.badDays += 0.08;
    else business.badDays = Math.max(0, business.badDays - 0.12);

    if (business.cash > business.assetValue * 1.8 && profit > 0 && brainRand(owner) < 0.12) {
      const dividend = Math.min(profit * 0.28, business.cash * 0.035);
      business.cash -= dividend;
      owner.money += dividend;
      owner.businessEquity = netWorth(owner);
    }

    const successThreshold = 3500 * (owner.businessSuccesses + 1);
    if (business.revenueLifetime > successThreshold && profit > 0 && brainRand(owner) < 0.05) {
      owner.businessSuccesses += 1;
      owner.creditScore = Math.min(850, owner.creditScore + 12);
      owner.happiness = clamp(owner.happiness + 8);
      emit("business_success", `${business.name} reached a new growth milestone under ${owner.id}.`, {
        businessId: business.id,
        ownerId: owner.id,
        revenueLifetime: business.revenueLifetime,
      });
    }

    if (business.cash < -250 || business.badDays > 4.5) {
      closeEnterprise(business, owner, business.cash < -250 ? "insolvency" : "persistent losses");
      continue;
    }

    owner.businessEquity = Math.max(0, business.cash + business.assetValue - business.loanBalance);
    owner.stress = clamp(owner.stress + (profit < 0 ? 0.16 : -0.035));
  }

  state.economy.gdpToday += hourlyGdp;
  state.economy.businessCount = Object.values(state.enterprises || {}).filter((b) => b.status === "operating").length;
  const enterpriseWorkers=state.flies.filter((f)=>f.alive&&f.businessEmployeeOf).length;
  const staticWorkers=state.flies.filter((f)=>f.alive&&f.jobId).length;
  state.economy.employed=state.flies.filter(f=>f.alive&&(f.jobId||f.businessId||f.businessEmployeeOf||f.facilityEmployment)).length;
  if(hourKey%4===0&&state.economy.lastLaborPulseHour!==hourKey){
    state.economy.lastLaborPulseHour=hourKey;
    emit("labor",`Hansdrex labor pulse: ${state.economy.employed} employed, ${enterpriseWorkers} in brain-created roles, ${state.economy.businessCount} resident-run businesses.`,{employed:state.economy.employed,enterpriseWorkers,businesses:state.economy.businessCount});
  }

  const adults = state.flies.filter((f) => f.alive && f.ageYears >= 18 && f.ageYears <= 75);
  const unemployed = adults.filter((f) => !f.jobId && !f.businessId && !f.businessEmployeeOf && !f.facilityEmployment).length;
  state.economy.unemployment = adults.length ? unemployed / adults.length : 0;
  const netWorths = state.flies.filter((f) => f.alive).map(netWorth);
  state.economy.averageNetWorth = netWorths.length ? netWorths.reduce((a,b) => a+b, 0) / netWorths.length : 0;

  // Economy expands/contracts from business health and unemployment.
  const profitable = operating.filter((b) => Number(b.profitToday || 0) > 0).length;
  const health = operating.length ? profitable / operating.length : 0.5;
  state.economy.index = clamp(
    state.economy.index * 0.994 + (0.78 + health * 0.42 - state.economy.unemployment * 0.28) * 0.006,
    0.55,
    1.65,
  );
}

function residentWorkplace(f){
  const business=state.enterprises?.[f.businessId||f.businessEmployeeOf];
  if(f.nativeGeography){const id=f.facilityEmployment?.buildingId||f.internationalWork?.locationId||business?.locationId||JOBS.find(j=>j.id===f.jobId)?.locationId||(f.publicServiceRole==='police'?'police':null);return id?nativeGeographyFor(f).locationFor(id,f):null;}
  if(f.publicServiceCountryId==='north-city'){
    const id=NORTH_PUBLIC_WORKSITES[f.nationalServiceRole||f.publicServiceRole];
    return id?location(id):null;
  }
  if(f.publicServiceRole==='army')return location('military-base');
  if(f.publicServiceRole==='police')return location('police');
  const id=f.facilityEmployment?.buildingId||f.internationalWork?.locationId||business?.locationId||JOBS.find(j=>j.id===f.jobId)?.locationId;
  return id?LOCATIONS.find(l=>l.id===id)||BUILDINGS.find(b=>b.id===id):null;
}
function hansdrexWorkforce(people,clock,includeRoles=false){
  const jobs={main:0,europe:0,west:0,north:0},roles={};
  let inboundMorning=0;
  for(const f of people){
    if(!f.alive)continue;
    const site=residentWorkplace(f);
    if(!site||economicCountryAt(site)!=='hansdrex')continue;
    const district=districtAt(site);
    jobs[district]++;
    if(includeRoles&&f.jobId)roles[f.jobId]=(roles[f.jobId]||0)+1;
    if(district==='main'&&clock.hour>=5&&clock.hour<11&&f.traveling&&f.targetLocationId===site.id&&districtAt({x:f.homeX,z:f.homeZ})!=='main')inboundMorning++;
  }
  const total=Object.values(jobs).reduce((sum,count)=>sum+count,0);
  return {jobs,total,mainShare:total?jobs.main/total:0,mainTarget:MAIN_EMPLOYMENT_TARGET,inboundMorning,...(includeRoles?{roles}:{})};
}
let centralHiringState=null,centralHiringHour=-1,centralHiring=null;
function hiringReview(clock){
  const hour=Math.floor(state.simulationAgeSeconds/3600);
  if(centralHiringState!==state||hour!==centralHiringHour){
    centralHiringState=state;centralHiringHour=hour;centralHiring=hansdrexWorkforce(state.flies,clock,true);
  }
  return centralHiring;
}
function centralApplication(f,clock,offer,record=hiringReview(clock)){
  if(f.citizenshipCountryId!=='hansdrex'||f.ageYears<19||f.ageYears>60||f.publicServiceRole||f.facilityEmployment||f.businessId||f.businessEmployeeOf||f.internationalWork||f.urbanTask||f.cityService||f.civicDuty||f.industrialFreightDuty||f.displacedFrom||f.energy<(offer?35:20)||f.health<52||f.educationLevel<10||f.jobId&&(record.roles[f.jobId]||0)<=Number(LOCAL_JOB_FLOORS[f.jobId]??Infinity))return false;
  return record.mainShare<MAIN_EMPLOYMENT_TARGET&&clock.hour>=(offer?6:7)&&clock.hour<(offer?16:22)&&(!offer||f.money+f.savings>=4);
}
function addCentralApplication(f,clock,add){
  if(f.citizenshipCountryId!=='hansdrex'||f.jobId&&!(f.jobId in LOCAL_JOB_FLOORS)||!centralApplication(f,clock,true))return;
  const jobId=f.intelligence>.64?'central-technology':'central-finance';
  const job=JOBS.find(j=>j.id===jobId);
  add(job.locationId,CENTRAL_RECRUITMENT,116+f.traits.ambition*44+Math.max(0,job.wage-Number(f.wage||0))*12);
}
function finishCentralApplication(f,clock){
  if(f.traveling||f.action!==CENTRAL_RECRUITMENT)return;
  const record=hiringReview(clock);
  const job=JOBS.find(j=>(j.id==='central-finance'||j.id==='central-technology')&&j.locationId===f.currentLocationId);
  if(!job||!centralApplication(f,clock,false,record)){f.action='reviewing career options';f.actionUntil=state.simulationAgeSeconds+1200;return;}
  if(f.jobId)record.roles[f.jobId]=(record.roles[f.jobId]||1)-1;
  else record.total++;
  if(f.jobId){const previous=residentWorkplace(f);if(previous&&economicCountryAt(previous)==='hansdrex')record.jobs[districtAt(previous)]--;else record.total++;}
  record.roles[job.id]=(record.roles[job.id]||0)+1;record.jobs.main++;record.mainShare=record.jobs.main/record.total;
  f.jobId=job.id;f.jobTitle=job.title;f.wage=job.wage;f.action='starting a new career in Main City';f.actionUntil=0;
  brainRemember(f,'job_change',{jobId:job.id,locationId:job.locationId});emit('job',`${f.id} accepted a job in Main City as ${job.title}.`,{flyId:f.id,jobId:job.id});
}
function brainChooseAction(fly, clock) {
  if(fly.nativeGeography)return nativeBrainChoice(fly,clock);
  const age = fly.ageYears;
  perceiveResident(fly,clock);
  updateBrainDynamics(fly);
  const brain = fly.brain;
  const candidates = [];
  const add = (id, action, utility) => {
    if(urbanWorld.isUnavailable(id,fly))return;
    const site=id===fly.homeId?{x:fly.homeX,z:fly.homeZ}:LOCATIONS.find(l=>l.id===id)||BUILDINGS.find(l=>l.id===id);
    if(site){const toCountry=economicCountryAt(site),cost=countries.travelCost(fly,toCountry);if(cost.closed||!cost.affordable)return;const fromCountry=economicCountryAt(fly);if(fromCountry!==toCountry&&[fromCountry,toCountry].includes('hawaii')&&!regionalJourneyBudget(fly,toCountry==='hawaii'?'island':toCountry==='north-city'?'north':'city',{priceLevel:state.centralBank?.priceLevel}).affordable)return;utility-=cost.entryFee*.4;}
    const courses=fly.lifeSkills?.completed;
    if(courses?.includes('home')&&id===fly.homeId)utility+=Math.max(0,55-Number(fly.energy||0))*.12;
    if(courses?.includes('nutrition')&&/eating|meal|food/.test(action))utility+=Math.max(0,Number(fly.hunger||0)-25)*.12;
    const learned = Number(brain.memory.locationReward[id] || 0) * 4;
    const novelty = brain.dynamic.curiosity * brain.plasticity.noveltyBias * brainRange(fly, -1.2, 2.4);
    const noise = brainRange(fly, -2.5, 2.5);
    const combined = applyFullConnectomeBias(fly, action, utility + urbanChoiceBias(fly,clock,id,action) + learned + novelty + noise)+residentSelfModel.bias(fly,id,action);
    candidates.push({ id, action, utility: combined });
  };

  addCentralApplication(fly,clock,add);
  spaceProgram.addChoices(fly,clock,add);
  northF1.addChoices(fly,clock,add);
  countries.addChoices(fly,clock,add);nationalServices.addChoices(fly,clock,add);nationalDefense.addChoices(fly,clock,add);regionalAviation.addChoices(fly,clock,add);
  urbanWorld.addChoices(fly,clock,add);sportsLuxury.addChoices(fly,clock,add);cityVisitors.addChoices(fly,clock,add);civicConflict.addChoices(fly,clock,add);residentRelationships.addChoices(fly,clock,add);publicServices.addChoices(fly,clock,add);industrialEconomy.addChoices(fly,clock,add);
  if(age>=21&&state.housing.households[fly.householdId]?.members?.[0]===fly.id&&!fly.ownsHome&&fly.money+fly.savings>100){
    const workplace=residentWorkplace(fly),current=districtAt({x:fly.homeX,z:fly.homeZ});
    for(const [district,id] of [['north','airport-gardens-homes'],['west','west-gardens-homes'],['main','apt-west'],['europe','riverside-homes']]){
      const site=location(id);if(current===district||['main','europe'].includes(district)&&economicCountryAt({x:fly.homeX,z:fly.homeZ})!=='hansdrex')continue;
      const utility=districtHousingUtility(fly,site,workplace);
      if(utility>8)add(id,`viewing a ${district} district apartment`,30+utility+fly.traits.ambition*15);
    }
  }
  const circadianSleep = clock.hour >= 22 || clock.hour < 6;
  add(fly.homeId, "sleeping", (100 - fly.energy) * 0.88 + fly.sleepDebt * 0.72 + (circadianSleep ? 82 : -12) - fly.caffeine * 0.42);
  add(fly.homeId, "resting at home", (100 - fly.energy) * 0.42 + fly.stress * 0.20 + (circadianSleep ? 20 : 0));
  for(const vendor of residentFoodChoices(fly))add(vendor.id,'buying food',fly.hunger*.9+18+(economicCountryAt(vendor)===economicCountryAt(fly)?20:0)-Math.hypot(vendor.x-fly.x,vendor.z-fly.z)*.025);
  if(economicCountryAt(fly)==='hawaii')add('island-beach','resting on the Hawaii public beach',fly.stress*.9+fly.loneliness*.2+15);
  if(economicCountryAt(fly)==='north-city'){
    add('north-cafe','socializing',fly.loneliness*.62+fly.traits.sociability*28+20);
    add('north-hospital','seeking care',(100-fly.health)*1.28+(fly.illness?72:0)+20);
  }
  if(fly.x>400||fly.homeX>480){
    add('riverside-market','buying food',fly.hunger*.9+30);
    add('riverside-cafe','drinking Hansdrex coffee',(100-fly.energy)*.58+fly.sleepDebt*.46+fly.thirst*.18+(fly.money>5?20:-30));
    add('riverside-cafe','socializing',fly.loneliness*.62+fly.traits.sociability*28+fly.excitement*.18+brain.plasticity.socialBias*12+12);
    add('riverside-clinic','seeking care',(100-fly.health)*1.28+(fly.illness?72:0));
  }
  const movingHousehold=state.housing?.households?.[fly.householdId];
  if(age>=21&&!fly.ownsHome&&movingHousehold?.members[0]===fly.id){
    const affordable=state.housing.apartmentBlocks.filter(block=>block.luxury&&
      apartmentHasVacancy(block)&&fly.money+fly.savings>=block.purchaseValue+5000);
    const block=affordable.sort((a,b)=>b.purchaseValue-a.purchaseValue)[0];
    if(block)add(block.id,'viewing a luxury apartment',85+fly.traits.ambition*25);
  }
  add("cafe", "drinking Hansdrex coffee", (100 - fly.energy) * 0.58 + fly.sleepDebt * 0.46 + fly.thirst * 0.18 + (fly.money > 5 ? 8 : -30));
  add("tea-house", "drinking tea", fly.thirst * 0.48 + fly.stress * 0.28 + fly.loneliness * 0.12);
  const ownerBusiness=fly.businessId?state.enterprises?.[fly.businessId]:null;
  if(ownerBusiness?.status==='operating'&&(!ownerBusiness.hospitality||hospitalityReady(state,ownerBusiness))&&personalWorkWindow(fly,null,clock.hour)){
    add(ownerBusiness.locationId,`managing ${ownerBusiness.name}`,110+fly.traits.ambition*24-fly.stress*.2);
  }
  for(const venue of diningVenues(state,fly).slice(0,3)){
    add(venue.id,venue.sector==='cafe'?'visiting a resident cafe':'eating at a resident restaurant',fly.hunger*.8+14+fly.traits.sociability*8-Math.hypot(venue.x-fly.x,venue.z-fly.z)*.045);
  }
  add("restaurant", "eating dinner", fly.hunger * 0.66 + fly.happiness * 0.08 + (fly.money > 12 ? 8 : -28));
  add("grocery", "shopping groceries", fly.hunger * 0.68 + fly.traits.thrift * 13);
  add("bakery", "getting a meal", fly.hunger * 0.55 + fly.excitement * 0.12);
  add("cafe", "socializing", fly.loneliness * 0.62 + fly.traits.sociability * 28 + fly.excitement * 0.18 + brain.plasticity.socialBias * 12);
  if(fly.homeX>480&&age>=59)add('riverside-park','taking a quiet walk in Riverside Gardens',44+fly.stress*.82+fly.traits.resilience*15);
  add("park", "taking a walk", fly.stress * 0.9 + fly.traits.resilience * 15 + 15);
  add("airport-park", "visiting Airport Gardens Park", fly.stress * 0.9 + fly.traits.resilience * 15 + 15);
  if(weatherDanger()<.3)add("ferris-wheel","riding the free Central Park wheel",fly.stress*.95+fly.loneliness*.2+fly.traits.sociability*18+12);
  add("gym", "exercising", fly.stress * 0.34 + (100 - fly.health) * 0.25 + fly.traits.ambition * 18);
  add("clinic", "seeking care", (100 - fly.health) * 1.05 + (fly.illness ? 55 : 0));
  add("hospital-central", "going to Hansdrex hospital", (100 - fly.health) * 1.28 + (fly.illness ? 72 : 0));
  add("corner-shop", "shopping", fly.excitement * 0.28 + Math.min(25, fly.money / 30));
  if(!fly.vehicle&&fly.ageYears>=18&&fly.money+fly.savings>15){
    const mobilityNeed=fly.traits.ambition*26+fly.excitement*0.18+neuralDrive(fly,"exploreDrive")*20+Math.min(20,fly.savings/100);
    add("vehicle-showroom","shopping for a vehicle",mobilityNeed+(fly.traits.thrift<.76?35:0));
  }

  const heliPrice=heliTourTicketPrice();
  const available=fly.money+fly.savings;
  if(age>=18&&tourism.affordable(fly,heliPrice)&&heliTourAvailable(clock)&&fly.energy>45&&state.simulationAgeSeconds-Number(fly.lastHeliAt||-86400)>86400){
    const visualCuriosity=brain.dynamic.curiosity*34+neuralDrive(fly,"exploreDrive")*28+fly.excitement*.22+fly.traits.ambition*12;
    add("heliport","taking a Hansdrex helicopter sightseeing tour",visualCuriosity+Math.min(24,available/(heliPrice*3))+18-weatherDanger()*90);
  }
  const job=JOBS.find(j=>j.id===fly.jobId);
  const offShift=fly.publicServiceRole?!publicServices.onShift(fly,clock):!job||!personalWorkWindow(fly,job,clock.hour);
  if(offShift&&clock.hour>=6&&clock.hour<17&&weatherDanger()<.22&&tourism.canHoliday(fly)&&clock.day-Number(fly.lastHolidayDay??-8)>=6){
    add("airport","taking a holiday on Hansdrex Island",48+brain.dynamic.curiosity*34+fly.stress*.35+neuralDrive(fly,"exploreDrive")*22);
  }

  ensureCognitiveProfile(fly);
  const teacher=academyTeacher();
  if (teacher?.id===fly.id && personalWorkWindow(fly,JOBS.find((j)=>j.id==="school"),clock.hour)) {
    add("school","teaching at Hansdrex Academy",106+fly.intelligence*18+fly.traits.empathy*12-fly.stress*0.16);
  } else if (fly.jobId && age >= 18 && age <= 75) {
    const job = JOBS.find((j) => j.id === fly.jobId);
    if (job && !fly.publicServiceRole && personalWorkWindow(fly,job,clock.hour)) {
      add(job.locationId,`working as ${fly.jobTitle||job.title}`,92+fly.traits.ambition*25+fly.intelligence*8-fly.stress*0.24-fly.sleepDebt*0.17);
    }
  }
  if(fly.businessEmployeeOf && age>=18 && age<=75){
    const employer=state.enterprises?.[fly.businessEmployeeOf];
    if(employer?.status==="operating" && personalWorkWindow(fly,null,clock.hour)){
      add(employer.locationId,`working as ${fly.jobTitle||"employee"} at ${employer.name}`,100+fly.traits.ambition*24+fly.intelligence*6-fly.stress*0.20-fly.sleepDebt*0.14);
    }
  }

  const danger = weatherDanger();
  if (danger > 0.46) {
    add(fly.homeId, "sheltering from bad weather", danger * 110 + fly.traits.risk * -12 + neuralDrive(fly, "avoidDrive") * 36);
    if (fly.currentLocationId !== "metro-central") {
      add("metro-central", "taking sheltered metro", danger * 72 + neuralDrive(fly, "avoidDrive") * 24);
    }
  }

  const sunset = sunsetQuality();
  if (sunset > 0.48 && !fly.illness && fly.energy > 25 && fly.stress > 22) {
    add("park", "watching Hansdrex sunset", sunset * 72 + fly.stress * 0.24 + neuralDrive(fly, "exploreDrive") * 18);
  }

  const startup = startupReadiness(fly);
  if (startup > 0.50 && fly.money + fly.savings > 180) {
    add("bank", "planning a business at Hansdrex Bank", startup * 105 + fly.traits.ambition * 18);
  }

  if (nightlifeOpen(clock) && age >= 18 && fly.money > 8 && fly.energy > 18) {
    const nightDrive = fly.stress * 0.35 + fly.loneliness * 0.32 + fly.excitement * 0.28 +
      fly.traits.sociability * 20 + neuralDrive(fly, "socialDrive") * 24 - fly.sleepDebt * 0.30;
    add("night-market", "exploring Hansdrex Night Market", nightDrive * 0.92);
    add("arcade", "playing at Hansdrex Arcade", nightDrive * 0.78 + brain.plasticity.noveltyBias * 12);
    add("music-hall", "going to a Hansdrex concert", nightDrive * 0.88 + fly.excitement * 0.12);
    add("nightclub", "nightclubbing", nightDrive + fly.traits.risk * 15);
    add("rooftop", "relaxing at Hansdrex Sky Lounge", nightDrive * 0.72 + fly.traits.ambition * 10);
    add("cinema", "watching a movie", fly.stress * 0.31 + fly.excitement * 0.24 + fly.loneliness * 0.15);
  }

  if (fly.stress > 76 && fly.traits.resilience < 0.45) {
    add("park", "smoke break", 42 + fly.stress * 0.5 + brain.plasticity.riskBias * 8);
  }

  if(age>=5&&(age<18||fly.lifeSkillsOnboarding&&!fly.lifeSkills?.graduatedAt)){
    const teacherQuality=teacher?Number(teacher.professionSkills?.teaching||0.7):0.4;
    const schoolWindow=circularHourInWindow(clock.hour,fly.chronotype==="early"?7:fly.chronotype==="late"?10:8,8);
    const familyEducation=fly.parents?.length
      ? fly.parents.map((id)=>state.flies.find((p)=>p.id===id)).filter(Boolean).reduce((a,p)=>a+Number(p.educationLevel||40),0)/Math.max(1,fly.parents.length)/100
      : 0.5;
    if(schoolWindow){
      const schoolId=localSchool(fly);
      add(schoolId,`studying practical skills at ${location(schoolId).name}`,
        (fly.lifeSkillsOnboarding&&!fly.lifeSkills?.graduatedAt?106:82)+teacherQuality*18+fly.learningRate*14+familyEducation*10+brain.dynamic.curiosity*12-fly.stress*0.14-fly.sleepDebt*0.12);
    }
    if(!schoolWindow && fly.energy>35 && (brain.dynamic.curiosity+fly.intelligence)>1.0){
      add("library","self-studying after hours",32+fly.intelligence*16+brain.dynamic.curiosity*20);
    }
  }

  const explorationDrive =
    brain.dynamic.curiosity * 36 +
    brain.plasticity.noveltyBias * 28 +
    neuralDrive(fly, "exploreDrive") * 34 +
    fly.excitement * 0.16 -
    fly.stress * 0.08 -
    Math.max(0, fly.sleepDebt || 0) * 0.14;

  if (explorationDrive > 24) {
    const eligible = LOCATIONS.filter((loc) =>
      loc.id !== fly.currentLocationId &&
      loc.id !== fly.homeId &&
      loc.type !== "home" &&loc.type !== "private-access" &&
      !(loc.type === "health" && !fly.illness && fly.health > 72) &&
      !(loc.type === "luxury" && fly.stress<55 && !["affluent","wealthy","elite"].includes(fly.socialClass) && fly.money+fly.savings<heliTourTicketPrice()*6)
    );
    const sampleCount = Math.min(7, eligible.length);
    const picked = new Set();
    for (let i = 0; i < sampleCount; i += 1) {
      const idx = Math.floor(brainRand(fly) * eligible.length);
      const loc = eligible[idx];
      if (!loc || picked.has(loc.id)) continue;
      picked.add(loc.id);
      const distance = Math.hypot(loc.x - fly.x, loc.z - fly.z);
      const learned = Number(brain.memory.locationReward[loc.id] || 0);
      const typeBonus =
        loc.type === "nightlife" && nightlifeOpen(clock) ? 14 :
        loc.type === "social" ? 8 :
        loc.type === "food" && fly.hunger > 45 ? 12 :
        loc.type === "transit" ? 2 :
        loc.type === "job" ? 1 : 4;
      add(
        loc.id,
        `exploring ${loc.name}`,
        explorationDrive + typeBonus + learned * 8 - Math.min(18, distance / 24),
      );
    }
  }

  if(!candidates.length){
    // Closed borders and exhausted local stocks cannot remove the ability to
    // rest safely in the current country. This choice grants no food or money.
    const country=economicCountryAt(fly),nearby=LOCATIONS.filter(site=>site.type!=='private-access'&&site.type!=='home'&&economicCountryAt(site)===country&&!urbanWorld.isUnavailable(site.id,fly)).sort((a,b)=>Math.hypot(a.x-fly.x,a.z-fly.z)-Math.hypot(b.x-fly.x,b.z-fly.z))[0];
    if(nearby)add(nearby.id,'resting locally',0);
  }
  candidates.sort((a, b) => b.utility - a.utility);
  const chosen = candidates[0];
  if(!chosen)return {id:fly.currentLocationId||fly.homeId,action:'waiting for a safe local destination',utility:0};
  fly.brainDecision = chosen.action;
  fly.brainConfidence = clamp((chosen.utility - (candidates[1]?.utility ?? 0) + 20) / 60, 0, 1);
  brain.decisionCount += 1;
  brain.lastDecision = chosen.action;
  brain.lastConfidence = fly.brainConfidence;
  brainRemember(fly, "decision", {
    action: chosen.action,
    destination: chosen.id,
    confidence: fly.brainConfidence,
  });
  return chosen;
}

function nativeWorkStatus(fly,clock){
 if(fly.kind==='visitor')return{id:null,site:null,job:null,onShift:false,soon:false,schedule:{start:0,hours:0},startsIn:86400,endIn:0};
 const business=state.enterprises?.[fly.businessId||fly.businessEmployeeOf],job=JOBS.find(j=>j.id===fly.jobId);
 const id=fly.facilityEmployment?.buildingId||fly.internationalWork?.locationId||business?.locationId||job?.locationId;
 const site=id?nativeGeographyFor(fly).locationFor(id,fly):null,schedule=residentWorkSchedule(fly,job),hour=clock.hour+clock.minute/60;
 const eligible=Boolean(site&&fly.ageYears>=18&&fly.ageYears<=75),onShift=eligible&&circularHourInWindow(hour,schedule.start,schedule.hours),startsIn=((schedule.start-hour+24)%24)*3600;
 let soon=false,commute=null;
 if(eligible&&!onShift&&startsIn<=6*3600){
  const atWork=site.physicalId===fly.nativeGeography.currentId&&!fly.traveling;
  commute=atWork?{gameSeconds:0,realSeconds:0,mode:'walk'}:nativeGeographyFor(fly).estimate(fly,id,state.simulationAgeSeconds,{walkingSpeed:nativeWalkingSpeed(fly)});
  // Two game minutes absorb the bounded timetable-estimate refresh; movement
  // and fares still follow a fresh physical itinerary at actual departure.
  soon=Boolean(atWork&&fly.action==='waiting for work shift'||commute&&startsIn<=commute.gameSeconds+120);
 }
 return{id,site,job,schedule,onShift,soon,commute,startsIn,endIn:((schedule.start+schedule.hours-hour+24)%24)*3600};
}
function nativeBrainChoice(fly,clock){
 perceiveResident(fly,clock);updateBrainDynamics(fly);const runtime=nativeGeographyFor(fly),brain=fly.brain,candidates=[],hour=clock.hour+clock.minute/60,now=state.simulationAgeSeconds,work=nativeWorkStatus(fly,clock);
 const add=(id,action,utility)=>{
  const site=id&&runtime.locationFor(id,fly);if(!site)return;
  if((fly.nativeGeography.unreachable||[]).some(p=>p.fromId===fly.nativeGeography.currentId&&p.targetId===site.physicalId&&p.retryAt>now))return;
  const open=libertySiteOpen(site,clock);
  if(id!==fly.homeId&&!open&&!(id===work.id&&(work.onShift||work.soon)))return;
  const courses=fly.lifeSkills?.completed||[];if(courses.includes('home')&&id===fly.homeId)utility+=Math.max(0,55-fly.energy)*.12;
  if(courses.includes('nutrition')&&/eating|meal|food/.test(action))utility+=Math.max(0,fly.hunger-25)*.12;
  const learned=Number(brain.memory.locationReward[id]||0)*4,novelty=brain.dynamic.curiosity*brain.plasticity.noveltyBias*brainRange(fly,-1.2,2.4),noise=brainRange(fly,-2.5,2.5);
  const distancePenalty=Math.min(22,Math.hypot(site.x-fly.x,site.z-fly.z)/70),combined=applyFullConnectomeBias(fly,action,utility+urbanChoiceBias(fly,clock,id,action)+learned+novelty+noise-distancePenalty)+residentSelfModel.bias(fly,id,action);
  candidates.push({id,action,utility:combined,physicalLocationId:site.physicalId});
 };
 const night=hour>=22||hour<6,rhythm=urbanDayRhythm(fly,clock),visitorRhythm=libertyVisitorRhythm(fly,now);
 add(fly.homeId,'sleeping',(100-fly.energy)*.88+fly.sleepDebt*.72+(night?82:-12)-fly.caffeine*.42);
 add(fly.homeId,'resting at home',(100-fly.energy)*.42+fly.stress*.2+(night?20:0)+(rhythm.needsRest?35:0));
 if((work.onShift||work.soon)&&!rhythm.needsRest&&fly.hunger<78&&fly.thirst<82)add(work.id,work.onShift?`working as ${fly.jobTitle||work.job?.title||'employee'}`:'waiting for work shift',145+fly.traits.ambition*25-fly.stress*.16);
 for(const site of runtime.nearby('food',fly,clock))add(site.id,'getting a meal',fly.hunger*.95+18+(fly.hunger>72?90:0)+(visitorRhythm.mealDue?120:0));
 add('cafe','drinking Hansdrex coffee',(100-fly.energy)*.58+fly.sleepDebt*.46+fly.thirst*.18+(fly.money>5?8:-30));
 add('cafe','socializing',fly.loneliness*.62+fly.traits.sociability*28+fly.excitement*.18+brain.plasticity.socialBias*12);
 add('tea-house','drinking tea',fly.thirst*.48+fly.stress*.28+fly.loneliness*.12);
 for(const id of['park','airport-park'])add(id,'taking a walk',fly.stress*.9+fly.traits.resilience*15+15+(fly.thirst>72?65:0));
 add('gym','exercising',fly.stress*.34+(100-fly.health)*.25+fly.traits.ambition*18);
 for(const site of runtime.nearby('health',fly,clock))add(site.id,'seeking care',(100-fly.health)*1.28+(fly.illness?100:0));
 for(const site of runtime.nearby('shopping',fly,clock))add(site.id,'shopping',fly.excitement*.28+Math.min(25,fly.money/30)+(visitorRhythm.shoppingDue?100:0));
 if(fly.kind!=='visitor'&&fly.ageYears>=5&&(fly.ageYears<18||fly.lifeSkillsOnboarding&&!fly.lifeSkills?.graduatedAt)&&circularHourInWindow(hour,fly.chronotype==='early'?7:fly.chronotype==='late'?10:8,8))add(localSchool(fly),'studying practical skills',106+fly.learningRate*14+brain.dynamic.curiosity*12-fly.stress*.14-fly.sleepDebt*.12);
 if(fly.kind==='visitor')for(const purpose of['park','leisure'])for(const site of runtime.nearby(purpose,fly,clock))add(site.id,'visiting a city attraction',28+fly.brain.dynamic.curiosity*28+fly.excitement*.25+(!fly.placesVisited?.includes(site.id)?24:0));
 if(nightlifeOpen(clock)&&fly.ageYears>=18&&fly.money>8&&fly.energy>18)for(const id of['night-market','arcade','music-hall','nightclub','cinema'])add(id,'visiting the city at night',fly.stress*.35+fly.loneliness*.32+fly.excitement*.28+fly.traits.sociability*20+neuralDrive(fly,'socialDrive')*24-fly.sleepDebt*.3);
 candidates.sort((a,b)=>b.utility-a.utility);const chosen=candidates[0];if(!chosen)return null;
 fly.brainDecision=chosen.action;fly.brainConfidence=clamp((chosen.utility-(candidates[1]?.utility??0)+20)/60,0,1);brain.decisionCount++;brain.lastDecision=chosen.action;brain.lastConfidence=fly.brainConfidence;
 brainRemember(fly,'decision',{action:chosen.action,destination:chosen.id,physicalLocationId:chosen.physicalLocationId,confidence:fly.brainConfidence});return chosen;
}
function chooseNativeDestination(fly,clock){
 if(!fly.alive||fly.traveling)return;const runtime=nativeGeographyFor(fly),work=nativeWorkStatus(fly,clock),now=state.simulationAgeSeconds;
 const workDue=(work.onShift||work.soon)&&(fly.currentLocationId!==work.id||work.onShift&&!String(fly.action).startsWith('working'));
 const guestIntent=libertyVisitorRhythm(fly,now),guestDue=guestIntent.mealDue||guestIntent.shoppingDue;
 if(fly.actionUntil>now&&fly.hunger<78&&fly.thirst<82&&!(String(fly.action).startsWith('working')&&!work.onShift)&&!workDue&&!guestDue)return;
 const chosen=nativeBrainChoice(fly,clock);if(!chosen){fly.action='waiting for an available city destination';fly.actionUntil=now+120;return;}
 if(chosen.physicalLocationId===fly.nativeGeography.currentId){
  fly.currentLocationId=chosen.id;fly.targetLocationId=chosen.id;fly.action=chosen.action;fly.pendingAction=null;fly.indoors=runtime.isIndoors(chosen.id,fly);fly.sleeping=chosen.id===fly.homeId&&chosen.action==='sleeping';fly.actionUntil=now+(chosen.action==='waiting for work shift'?Math.max(15,work.startsIn):chosen.action.startsWith('working')?Math.max(60,work.endIn):brainRange(fly,1200,4200));return;
 }
 if(!startJourney(fly,chosen)){
  const old=(fly.nativeGeography.unreachable||[]).filter(p=>p.retryAt>now&&p.targetId!==chosen.physicalLocationId);fly.nativeGeography.unreachable=[...old,{fromId:fly.nativeGeography.currentId,targetId:chosen.physicalLocationId,retryAt:now+3600}].slice(-16);fly.action='waiting for a reachable city destination';fly.actionUntil=now+120;
 }
}
function tickNativeResident(fly,clock){
 if(!fly.alive)return;nativeGeographyFor(fly);const previous=activeNativeResident;activeNativeResident=fly;
 try{
  if(fly.health<=0){fly.alive=false;fly.causeOfDeath='fatal injuries or illness';state.deaths++;emit('death',`${fly.id} died after health reached zero.`,{flyId:fly.id});return;}
  fly.ageYears=ageOf(fly);ensureCognitiveProfile(fly);ensureProfessionalTraining(fly);const before={happiness:fly.happiness,stress:fly.stress,hunger:fly.hunger,health:fly.health};
  chooseNativeDestination(fly,clock);const wasTraveling=fly.traveling,movement=moveFly(fly),travelGames=wasTraveling?Math.min(activeGameStepSeconds,Number(movement?.movementSeconds||0)*GAME_SECONDS_PER_REAL_SECOND):0;
  if(wasTraveling&&!fly.traveling){fly.traveling=true;try{if(travelGames>0)needsAndActivities(fly,clock,travelGames);}finally{fly.traveling=false;}if(activeGameStepSeconds>travelGames)needsAndActivities(fly,clock,activeGameStepSeconds-travelGames);}
  else needsAndActivities(fly,clock,activeGameStepSeconds);
  applyPowerEffects(fly,clock);const activitySeconds=fly.traveling?0:Math.max(0,activeGameStepSeconds-travelGames);if(activitySeconds>0)productionAndRetail(fly,clock,activitySeconds);payAndFinance(fly,clock);if(activitySeconds>0)professionalService(fly,activitySeconds);if(state.libertyLifecycle){socialLife(fly,clock);reproduction(fly);completePregnancy(fly);}updateSocialClass(fly);mentalHealthAndMortality(fly);if(fly.alive)regulateEmotions(fly,clock);brainLearnFromOutcome(fly,before);
  fly.movementTrace=[...(fly.movementTrace||[]),{x:fly.x,y:fly.y,z:fly.z,t:state.simulationAgeSeconds}].slice(-8);
 }finally{if(!fly.alive)settleResidentEstate(fly);activeNativeResident=previous;}
}
function tickNativeVisitor(fly,clock){
 if(!fly.alive||fly.departed)return;
 const runtime=nativeGeographyFor(fly),previous=activeNativeResident;activeNativeResident=fly;
 try{
  ensureCognitiveProfile(fly);fly.ageYears=ageOf(fly);
  if(fly.health<=0){fly.alive=false;fly.causeOfDeath||='fatal injuries or illness';return;}
  const before={happiness:fly.happiness,stress:fly.stress,hunger:fly.hunger,health:fly.health},now=state.simulationAgeSeconds;
  if(fly.nativeGeography.airportJourney||fly.nativeGeography.airportFlight||fly.nativeGeography.airportArrivalFlight){needsAndActivities(fly,clock,activeGameStepSeconds);mentalHealthAndMortality(fly);if(fly.alive)regulateEmotions(fly,clock);brainLearnFromOutcome(fly,before);return;}
  // Return tickets stay reserved. Airport boarding/flight handover is still
  // gated separately; reaching this source entry never removes the person.
  const returnDue=now>=fly.departAt||fly.money+fly.savings<Number(fly.returnFareReserve||0)+25;
  const bookedRoom=state.cityVisitors.hotels[fly.hotelId].rooms[fly.id];
  if(!fly.traveling&&runtime.isAtLocation(fly.homeId,fly)&&!bookedRoom.checkedIn){bookedRoom.checkedIn=true;bookedRoom.checkedInAt=now;brainRemember(fly,'source_hotel_checkin',{hotelId:fly.hotelId,physicalLocationId:fly.nativeGeography.homeId,unitId:fly.nativeGeography.homeUnitId});}
  if(returnDue&&!fly.traveling){
   if(runtime.isAtLocation('airport',fly)){fly.action='waiting for a confirmed source airport departure';fly.visitorPhase='airport-wait';fly.indoors=false;fly.sleeping=false;fly.actionUntil=now+120;}
   else startJourney(fly,{id:'airport',action:'returning to Francis Airport'});
  }else if(!returnDue&&!bookedRoom.checkedIn){if(!fly.traveling)startJourney(fly,{id:fly.homeId,action:'checking into the prepaid hotel'});}
  else if(!returnDue)chooseNativeDestination(fly,clock);
  const wasTraveling=fly.traveling,movement=moveFly(fly),travelGames=wasTraveling?Math.min(activeGameStepSeconds,Number(movement?.movementSeconds||0)*GAME_SECONDS_PER_REAL_SECOND):0;
  if(wasTraveling&&!fly.traveling){fly.traveling=true;try{if(travelGames>0)needsAndActivities(fly,clock,travelGames);}finally{fly.traveling=false;}if(activeGameStepSeconds>travelGames)needsAndActivities(fly,clock,activeGameStepSeconds-travelGames);}
  else needsAndActivities(fly,clock,activeGameStepSeconds);
  if(!fly.traveling&&runtime.isAtLocation(fly.currentLocationId,fly)){
   if(fly.nativeGeography.currentId===fly.nativeGeography.homeId){
    const room=state.cityVisitors.hotels[fly.hotelId].rooms[fly.id];if(!room.checkedIn){room.checkedIn=true;room.checkedInAt=now;brainRemember(fly,'source_hotel_checkin',{hotelId:fly.hotelId,physicalLocationId:fly.nativeGeography.homeId,unitId:fly.nativeGeography.homeUnitId});}if(!returnDue)fly.visitorPhase='staying';
   }else if(fly.currentLocationId!=='airport'){
    const id=fly.nativeGeography.currentId;fly.placesVisited||=[];if(!fly.placesVisited.includes(id)){fly.placesVisited.push(id);brainRemember(fly,'source_visitor_visit',{physicalLocationId:id,purpose:runtime.purposeFor(id)});}
   }
  }
  applyPowerEffects(fly,clock);mentalHealthAndMortality(fly);if(fly.alive)regulateEmotions(fly,clock);brainLearnFromOutcome(fly,before);
  fly.movementTrace=[...(fly.movementTrace||[]),{x:fly.x,y:fly.y,z:fly.z,t:now}].slice(-8);
 }finally{
  if(!fly.alive&&!fly.nativeVisitorEstate){const data=state.cityVisitors,estate=Math.max(0,fly.money)+Math.max(0,fly.savings);data.externalOutflow=Number(data.externalOutflow||0)+estate;data.visitorFatalities=Number(data.visitorFatalities||0)+1;fly.nativeVisitorEstate={at:state.simulationAgeSeconds,amount:estate,cause:fly.causeOfDeath};fly.money=fly.savings=0;fly.departed=true;fly.visitorPhase='fatality';fly.nativeVisitorArchivePending=true;delete data.hotels[fly.hotelId].rooms[fly.id];emit('visitor_fatality',`${fly.id} died during a visit; the prepaid room was released and their estate returned abroad.`,{visitorId:fly.id,cause:fly.causeOfDeath});}
  activeNativeResident=previous;
 }
}

function chooseDestination(fly, clock) {
  if(fly.nativeGeography)return chooseNativeDestination(fly,clock);
  if(!fly.alive)return;
  if(libertyHandoverHolding(state,fly))return;
  if(fly.onTrain||fly.onPlane||fly.onPrivateHelicopter||fly.heliPassenger||fly.onFireEngine||fly.onAmbulance)return;
  const work=workCommitment(fly,clock),healthy=fly.energy>=25&&fly.health>=45&&!fly.illness&&!fly.recoveringEnergy&&!fly.sleeping&&fly.hunger<75&&fly.thirst<80;
  if(work&&healthy&&!urbanWorld.isUnavailable(work.job.locationId,fly)){
    const action=`working as ${fly.jobTitle||work.job.title}`;
    const handover=GRID_JOB_IDS.has(fly.jobId)&&!work.onShift&&work.hoursAfterEnd<2&&fly.energy>=30&&state.flies.filter(f=>f.alive&&GRID_JOB_IDS.has(f.jobId)&&!f.traveling&&!f.sleeping&&f.currentLocationId==='power'&&personalWorkWindow(f,null,clock.hour+clock.minute/60)).length<2;
    if(!fly.traveling&&fly.currentLocationId===work.job.locationId&&(work.onShift||handover)){
      fly.action=action;fly.pendingAction=null;fly.sleeping=false;fly.recoveringEnergy=false;fly.roadDuty=false;
      if(work.job.locationId==='power')fly.indoors=true; // The custom plant renderer has a control building even without a generic map block.
      fly.actionUntil=state.simulationAgeSeconds+Math.max(60,handover?(2-work.hoursAfterEnd)*3600:work.shiftEndIn);fly.gridHandover=Boolean(handover);return;
    }
    if(fly.gridHandover&&!handover&&!work.onShift){fly.gridHandover=false;fly.actionUntil=0;}
    if((work.essential||work.commuter)&&(work.onShift||work.soon)&&!fly.onTrain&&!fly.socialTask&&!fly.civicDuty&&!fly.cityService&&!fly.urbanTask&&!fly.privateFlight&&!fly.onPlane&&!fly.heliPassenger&&!fly.fireEngineDuty&&!fly.ambulanceDuty){
      if(fly.traveling&&fly.targetLocationId===work.job.locationId){fly.pendingAction=action;return;}
      if(!fly.traveling&&fly.currentLocationId===work.job.locationId){fly.action='waiting for scheduled shift';fly.actionUntil=state.simulationAgeSeconds+Math.max(60,((work.start-clock.hour-clock.minute/60+24)%24)*3600);return;}
      // A physical reroute replaces an obsolete personal errand, never the resident's position.
      fly.roadDuty=false;fly.mobilityShopping=false;fly.actionUntil=0;
      startJourney(fly,{id:work.job.locationId,action});return;
    }
  }
  if((fly.roadDuty||fly.mobilityShopping)&&fly.traveling&&fly.hunger<92&&fly.energy>20)return;
  // Keep a real recovery episode across short action timers; exhausted shelter occupants
  // can nap indoors instead of entering an endless exhausted commute.
  if(!fly.traveling&&fly.indoors&&(fly.energy<15||fly.recoveringEnergy&&fly.energy<65||fly.sleeping&&fly.energy<75)){
    fly.recoveringEnergy=true;fly.action=fly.currentLocationId===fly.homeId?"sleeping":"resting indoors";
    fly.actionUntil=state.simulationAgeSeconds+600;return;
  }
  if(fly.recoveringEnergy){fly.recoveringEnergy=false;fly.actionUntil=0;fly.sleeping=false;}
  const rhythm=urbanDayRhythm(fly,clock);
  if(rhythm.active&&!fly.traveling&&fly.currentLocationId===fly.homeId&&fly.energy>=55&&fly.sleepDebt<45&&/sleep|rest/i.test(fly.action||'')){fly.actionUntil=0;fly.sleeping=false;}
  const distToTarget = Math.hypot(fly.targetX - fly.x, fly.targetZ - fly.z);

  // Once a fly commits to a destination, keep that decision until arrival.
  if (fly.traveling) return;
  if (!fly.traveling && fly.actionUntil > state.simulationAgeSeconds && fly.hunger<85 && fly.thirst<85) return;

  const food=residentFoodChoices(fly)[0];
  const chosen = fly.hunger>72&&food ? {id:food.id,action:"getting a subsidized meal"}
    : fly.thirst>72 ? {id:rhythm.active&&economicCountryAt(fly)==='hansdrex'?(fly.homeX< -180?'airport-park':'park'):fly.homeId,action:"drinking free water"}
    : brainChooseAction(fly, clock);
  startJourney(fly,chosen);
}

function residentFoodChoices(fly){
  const ids=new Set(['market','grocery','bakery','restaurant','night-market','riverside-market','north-market','north-restaurant','island-market','island-restaurant','island-resort']);
  const here=economicCountryAt(fly),hospitality=diningVenues(state,fly).filter(v=>v.price<=Number(fly.money||0)+Number(fly.savings||0));
  const stocked=LOCATIONS.filter(l=>ids.has(l.id)&&!urbanWorld.isUnavailable(l.id,fly)&&
    (Number(state.businesses[l.id]?.inventory||0)>=1||economicCountryAt(l)==='hansdrex'&&Number(state.foodReserve||0)>=1));
  return [...stocked,...hospitality].filter(l=>{const cost=countries.travelCost(fly,economicCountryAt(l));return cost.affordable&&!cost.closed;})
    .sort((a,b)=>(economicCountryAt(a)===here?0:10000)+Math.hypot(a.x-fly.x,a.z-fly.z)-(economicCountryAt(b)===here?0:10000)-Math.hypot(b.x-fly.x,b.z-fly.z));
}
function residentGroundTravelPlan(fly,dest,mode){
  const from=economicCountryAt(fly),to=economicCountryAt(dest),foreign=!unifiedCity()&&from!==to;
  const preview=countries.planJourney(fly,dest,{mode:mode==='walk'?'walk':'car'});
  if(!preview.allowed||preview.airportRequired)return {...preview,route:[]};
  let plan=mode==='walk'?{mode:'walk',route:buildPedestrianRoute(fly,dest)}:
    mode==='car'&&readyToDrive(fly)&&String(fly.vehicle||'').includes('car')?{mode:'car',route:buildRoadRoute(fly,dest,'car',fly.parkedCar,roadLife.destination(fly,dest))}:chooseTravelMode(fly,dest);
  const internationalMetro=!unifiedCity()&&plan.metro&&(plan.route||plan.metro.waypoints||[]).some(p=>economicCountryAt(p)!==from);
  if(internationalMetro)plan={mode:'walk',route:[]};
  if(foreign&&(plan.mode==='walk'||plan.mode==='metro'||!plan.route?.some(p=>p.mode==='car'||p.mode==='scooter'))){
    const excludedPorts=[];
    while(true){
      const walking=countries.planJourney(fly,dest,{mode:'walk',excludedPorts});
      if(!walking.allowed||!walking.portId)return {...walking,route:[]};
      const route=[];
      let at=fly,reachable=true;
      for(const target of [...walking.viaPoints,dest]){
        const leg=target.stage==='border-entry'&&clearSegment(at,target)?[{...target,mode:'walk'}]:buildPedestrianRoute(at,target);
        if(!leg.length&&Math.hypot(at.x-target.x,at.z-target.z)>.85){reachable=false;break;}
        route.push(...leg.map(p=>({...p,mode:'walk'})));
        if(target.stage&&route.length)Object.assign(route[route.length-1],{stage:target.stage,portId:target.portId});
        at=target;
      }
      if(reachable){plan={mode:'walk',route};break;}
      excludedPorts.push(walking.portId);
    }
  }else if(internationalMetro)plan={mode:'walk',route:buildPedestrianRoute(fly,dest)};
  if(!foreign&&from==='north-city'&&plan.route?.length){
    // The street graph can attach a North-side bridge walker to the exact
    // border, then reverse north again. Remove that collinear dead-end touch;
    // it is not an actual foreign visit and must not demand a second visa.
    const route=[];
    for(let i=0;i<plan.route.length;i++){
      const p=plan.route[i],a=route.at(-1)||fly,b=plan.route[i+1];
      const boundary=Math.abs(p.z+570)<1e-7||Math.abs(p.x-430)<1e-7;
      if(boundary&&b&&economicCountryAt(p)!==from&&economicCountryAt(a)===from&&economicCountryAt(b)===from&&
         p.mode==='walk'&&b.mode==='walk'&&Math.abs((p.x-a.x)*(b.z-p.z)-(p.z-a.z)*(b.x-p.x))<1e-6&&clearSegment(a,b))continue;
      route.push(p);
    }
    plan={...plan,route};
  }
  return {...plan,allowed:true};
}
function startJourney(fly,chosen) {
  if(libertyHandoverHolding(state,fly))return false;
  if(fly.nativeGeography){const result=nativeGeographyFor(fly).start(fly,chosen,state.simulationAgeSeconds,{walkingSpeed:nativeWalkingSpeed(fly)});return result.started;}
  if(unifiedCity()&&/north-f1|grand-prix|paddock/i.test(chosen?.id||''))return false;
  if(fly.onTrain||fly.onPlane||fly.onPrivateHelicopter||fly.heliPassenger||fly.onFireEngine||fly.onAmbulance)return false;
  if(urbanWorld.isUnavailable(chosen.id,fly)){
    if(!fly.traveling){fly.action="waiting outside an unsafe destination";fly.actionUntil=state.simulationAgeSeconds+600;}
    return;
  }
  if(!fly.traveling&&fly.indoors&&fly.currentLocationId===chosen.id&&
     (chosen.id!==fly.homeId||economicCountryAt(fly)===economicCountryAt({x:fly.homeX,z:fly.homeZ}))){
    fly.action=chosen.action;fly.pendingAction=null;
    fly.sleeping=chosen.action==='sleeping'&&chosen.id===fly.homeId;
    fly.actionUntil=state.simulationAgeSeconds+brainRange(fly,1200,4200);return true;
  }
  if(!chosen.skipAirportTaxi&&!fly.traveling&&(chosen.id==='airport'||fly.currentLocationId==='airport')&&(cityVisitors.requestAirportTaxi(fly,chosen.id)||fly.airportTaxiWait))return true;
  const dest=chosen.id===fly.homeId?{...location(fly.homeId),x:fly.homeX??location(fly.homeId).x,z:fly.homeZ??location(fly.homeId).z}:location(chosen.id);
  const p=legalDestinationPoint(dest),departure=fly.indoors?entrance(fly):{x:fly.x,z:fly.z};
  const traveler={...fly,...departure,indoors:false},preview=countries.planJourney(traveler,p,{mode:chosen.mode==='walk'?'walk':'car'});
  if(!preview.allowed){
    fly.countryTravelDenied={at:state.simulationAgeSeconds,countryId:economicCountryAt(p),reason:preview.reason};
    if(!fly.traveling){fly.action='remaining locally because foreign entry is unavailable';fly.actionUntil=state.simulationAgeSeconds+300;}
    return false;
  }
  if(preview.airportRequired){
    const to=economicCountryAt(p),airportId=to==='hawaii'?'island':to==='north-city'?'north':'city';
    if(!regionalJourneyBudget(fly,airportId,{priceLevel:state.centralBank?.priceLevel}).affordable){fly.countryTravelDenied={at:state.simulationAgeSeconds,countryId:to,reason:'insufficient funds for a reserved regional return journey'};return false;}
    return regionalAviation.request(fly,airportId,{destinationId:chosen.id,action:chosen.action});
  }
  const travelPlan=residentGroundTravelPlan(traveler,p,chosen.mode);
  if(!travelPlan.allowed||!travelPlan.route?.length){if(!fly.traveling){fly.action='waiting for a reachable lawful route';fly.actionUntil=state.simulationAgeSeconds+600;}return false;}
  fly.destinationParking=traveler.destinationParking;
  if(fly.indoors){const door=entrance(fly);fly.x=door.x;fly.z=door.z;fly.y=1.1;fly.movementTrace=[];}
  fly.onTrain=false;fly.metroBoardingsThisTrip=0;fly.metroTrainId=null;fly.metroTrainDirection=null;fly.metroPlatformCheckedAt=null;fly.metroTrainCheckedAt=null;
  fly.targetLocationId = chosen.id;
  fly.action = chosen.action;
  fly.pendingAction=chosen.action;fly.indoors=false;
  fly.smoking = chosen.action === "smoke break";
  fly.exercising = chosen.action === "exercising";
  fly.sleeping = false;

  fly.finalTargetX = p.x;
  fly.finalTargetZ = p.z;
  fly.countryBorderHold=null;fly.countryTravelDenied=null;fly.countryGroundMode=travelPlan.mode;
  fly.transitMode = travelPlan.mode;
  fly.routeWaypoints = travelPlan.route || travelPlan.metro?.waypoints || [];
  fly.routeIndex = 0;
  fly.metroLineId = travelPlan.metro?.lineId || null;
  fly.transitStage = travelPlan.metro ? "station-entry" : travelPlan.mode;
  if (fly.routeWaypoints.length) {
    fly.targetX = fly.routeWaypoints[0].x;
    fly.targetZ = fly.routeWaypoints[0].z;
    fly.transitMode = fly.routeWaypoints[0].mode;
  } else {
    fly.targetX = p.x;
    fly.targetZ = p.z;
  }
  if(!fly.routeWaypoints.length){fly.traveling=false;fly.pendingAction=null;fly.action="waiting for a reachable route";fly.actionUntil=state.simulationAgeSeconds+600;fly.targetX=fly.x;fly.targetZ=fly.z;return;}
  fly.transitStage=fly.routeWaypoints[0].stage;
  fly.traveling = true;
  fly.travelStartedAt = state.simulationAgeSeconds;
  fly.travelLastDistance = Math.hypot(fly.targetX - fly.x, fly.targetZ - fly.z);
  fly.travelStuckTicks = 0;
  fly.travelGoalId = chosen.id;
  fly.actionUntil = 0;
  return true;
}

function pinResidentMetroTrain(fly){
  const line=METRO_LINES.find(l=>l.id===fly.metroLineId);if(!line)return;
  const seconds=state.simulationAgeSeconds/GAME_SECONDS_PER_REAL_SECOND,trains=trainStates(line,seconds);
  const entry=(fly.routeWaypoints||[]).slice(0,(fly.routeIndex||0)+1).reverse().find(p=>p.stage==='station-entry');
  const direction=fly.metroTrainDirection||entry?.direction;
  const pinned=trains.find(t=>t.id===fly.metroTrainId&&(!direction||t.direction===direction))||trains.find(t=>t.direction===direction)||trains.reduce((a,b)=>Math.hypot(b.x-fly.x,b.z-fly.z)<Math.hypot(a.x-fly.x,a.z-fly.z)?b:a);
  fly.metroTrainId=pinned.id;fly.metroTrainCheckedAt=seconds;fly.metroTrainDirection=pinned.direction;
}
function repairResidentMetroAccess(fly){
  const destination=Number.isFinite(fly.finalTargetX)&&Number.isFinite(fly.finalTargetZ)?{x:fly.finalTargetX,z:fly.finalTargetZ}:legalDestinationPoint(fly.targetLocationId===fly.homeId?{...location(fly.homeId),x:fly.homeX,z:fly.homeZ}:location(fly.targetLocationId));
  const repaired=repairMetroRoute(fly,destination);if(!repaired?.waypoints.length)return false;
  fly.routeWaypoints=repaired.waypoints;fly.routeIndex=0;
  if(fly.onTrain)fly.metroExitWaypoint=repaired.exitWaypoint;
  else{const next=repaired.waypoints[0];fly.targetX=next.x;fly.targetZ=next.z;fly.transitMode=next.mode;fly.transitStage=next.stage;fly.metroLineId=next.lineId||fly.metroLineId;}
  fly.metroPlatformCheckedAt=null;fly.travelStuckTicks=0;fly.travelLastDistance=null;fly.metroAccessVersion=METRO_ACCESS_VERSION;
  return true;
}
function migrateMetroAccess(){
  if(Number(state.metroAccessVersion||0)>=METRO_ACCESS_VERSION)return;
  for(const fly of [...state.flies,...(state.cityVisitors?.visitors||[])]){
    if(!fly.alive||!fly.traveling)continue;
    const remaining=(fly.routeWaypoints||[]).slice(fly.routeIndex||0),metro=fly.onTrain||remaining.some(p=>p.stage==='station-entry'||p.stage==='station-stairs-down');
    if(!metro)continue;
    if(fly.onTrain)pinResidentMetroTrain(fly);
    const canonical=remaining.filter(p=>p.stage==='station-entry'||p.stage==='station-exit'||p.stage?.startsWith('station-stairs')).every(p=>p.metroAccessVersion===METRO_ACCESS_VERSION);
    if(canonical)fly.metroAccessVersion=METRO_ACCESS_VERSION;
    else repairResidentMetroAccess(fly);
  }
  state.metroAccessVersion=METRO_ACCESS_VERSION;
}
function validBoardingPlatform(waypoint,lineId){
  const line=METRO_LINES.find(l=>l.id===(waypoint.lineId||lineId));
  if(!line?.points[waypoint.stationIndex]||!line.points[waypoint.exitIndex]||waypoint.stationIndex===waypoint.exitIndex||lineId!==line.id||waypoint.direction!==Math.sign(waypoint.exitIndex-waypoint.stationIndex))return false;
  const platform=metroStationGeometry(line,waypoint.stationIndex,waypoint.direction).platform;
  return Math.hypot(waypoint.x-platform.x,waypoint.z-platform.z,(waypoint.y??0)-platform.y)<.01;
}
function residentCountryAdmission(fly,next){
  const driving=['car','scooter'].includes(fly.transitMode);
  if(isNorthF1TrackClosed(state)&&northF1MovementBlocked(fly,next,driving?1.5:.32)){
    fly.vx=fly.vz=0;fly.motionSpeed=0;
    fly.trafficStatus='waiting outside the closed Grand Prix circuit';
    fly.trafficHoldUntil=state.simulationAgeSeconds+activeGameStepSeconds;
    fly.travelStuckTicks=0;
    return false;
  }
  const admission=countries.interceptMovement(fly,fly,next,{mode:['car','scooter'].includes(fly.transitMode)?fly.transitMode:'walk'});
  if(admission.allowed){fly.countryBorderHold=null;return true;}
  fly.vx=fly.vz=0;fly.travelStuckTicks=0;
  const reason=admission.reason||'foreign entry unavailable';
  if(reason==='border closed during conflict'){
    fly.countryBorderHold={at:state.simulationAgeSeconds,reason};fly.action='waiting at the closed national border';
  }else{
    fly.countryTravelDenied={at:state.simulationAgeSeconds,reason,countryId:economicCountryAt(next)};
    fly.traveling=false;fly.routeWaypoints=[];fly.routeIndex=0;fly.targetX=fly.x;fly.targetZ=fly.z;fly.pendingAction=null;
    // A failed trip is outdoors at the border, not still inside its old park
    // or workplace. Keeping that stale label restarts remote park wandering.
    fly.currentLocationId=null;fly.indoors=false;fly.sleeping=false;
    fly.action='remaining locally until lawful entry is available';fly.actionUntil=state.simulationAgeSeconds+120;
  }
  return false;
}
function nativeWalkingSpeed(fly){const fc=fly.brain?.fullConnectome,neuralMotor=fc?.connected?clamp(Number(fc.motorDrive||0),0,1):.5;return Math.max(.08,(1.8+fly.energy/150+neuralMotor*.65)*(1-weatherDanger()*.58));}
function moveFly(fly,waypointHops=0,movementSeconds=activeGameStepSeconds/GAME_SECONDS_PER_REAL_SECOND) {
  if(fly.nativeGeography){
    const speed=nativeWalkingSpeed(fly),result=nativeGeographyFor(fly).advance(fly,movementSeconds,speed,{now:state.simulationAgeSeconds,
     onFare:ride=>{if(ride.transfer||fly.transitPass)return true;const fare=.5,recipient=state.businesses.transit||state.treasury;if(Number(fly.money||0)+Number(fly.savings||0)<fare||!recipient)return false;if(fly.money<fare){const withdrawal=fare-fly.money;fly.savings-=withdrawal;fly.money+=withdrawal;}if(!spend(fly,fare,recipient))return false;brainRemember(fly,'metro_fare',{lineId:ride.lineId,trainId:ride.trainId,physicalLocationId:ride.fromStation,fare,at:ride.at});return true;},
     onBoard:ride=>{fly.metroBoardingsThisTrip=Number(fly.metroBoardingsThisTrip||0)+1;state.transit||={boardings:0,completedTrips:0};state.transit.boardings=Number(state.transit.boardings||0)+1;if(ride.transfer)state.transit.transfers=Number(state.transit.transfers||0)+1;brainRemember(fly,'metro_boarding',{lineId:ride.lineId,trainId:ride.trainId,physicalLocationId:ride.fromStation,at:ride.at});},
     onAlight:ride=>{state.transit||={boardings:0,completedTrips:0};state.transit.completedTrips=Number(state.transit.completedTrips||0)+1;brainRemember(fly,'metro_alighting',{lineId:ride.lineId,trainId:ride.trainId,physicalLocationId:ride.toStation,at:ride.at});}
    });
    if(result.arrived){fly.actionUntil=state.simulationAgeSeconds+brainRange(fly,1200,4200);brainRemember(fly,'arrived',{locationId:fly.currentLocationId,physicalLocationId:fly.nativeGeography.currentId,action:fly.action,transitMode:result.completedMode||'walk'});}
    return {...result,movementSeconds:result.movementSeconds??result.moved/speed};
  }
  if(fly.northAccessRouteReplan&&resumeNorthAccessJourney(fly,{replanResident:(f,chosen)=>startJourney(f,chosen)}))return;
  if(!fly.traveling){fly.vx=fly.vz=0;return;}
  const boarding=fly.routeWaypoints?.[fly.routeIndex];
  if(!fly.onTrain&&boarding?.stage==='station-entry'&&(!validBoardingPlatform(boarding,fly.metroLineId)||fly.targetX!==boarding.x||fly.targetZ!==boarding.z)){
    repairResidentMetroAccess(fly);return;
  }
  // A passenger occupies an actual scheduled train, including its station dwell.
  if(fly.onTrain){
    if(!fly.metroTrainId)pinResidentMetroTrain(fly);
    const line=METRO_LINES.find(l=>l.id===fly.metroLineId),seconds=state.simulationAgeSeconds/GAME_SECONDS_PER_REAL_SECOND,t=trainById(line,seconds,fly.metroTrainId);
    if(!t)return;
    const oldX=fly.x,oldZ=fly.z;fly.x=t.x;fly.z=t.z;fly.y=t.y;fly.vx=fly.x-oldX;fly.vz=fly.z-oldZ;
    const exitVisit=(t.alighting??t.dwelling)&&t.from===fly.metroExitIndex?t:metroServiceBetween(line,Number.isFinite(fly.metroTrainCheckedAt)?fly.metroTrainCheckedAt:seconds,seconds,{stationIndex:fly.metroExitIndex,trainId:fly.metroTrainId,alighting:true});
    fly.metroTrainCheckedAt=seconds;
    if(exitVisit){
      fly.x=exitVisit.x;fly.z=exitVisit.z;
      const platformDirection=exitVisit.platformDirection||exitVisit.runDirection;
      if(fly.metroTrainDirection!==platformDirection){fly.metroTrainDirection=platformDirection;repairResidentMetroAccess(fly);}
      fly.onTrain=false;fly.routeIndex=fly.metroExitWaypoint;fly.transitMode="walk";
      const next=fly.routeWaypoints[fly.routeIndex];fly.targetX=next.x;fly.targetZ=next.z;
      fly.y=Number.isFinite(next?.y)?next.y:t.y+.25;
      fly.action=`alighting metro ${fly.metroLineId}`;
      state.transit=state.transit||{boardings:0,completedTrips:0};state.transit.completedTrips++;
    }
    return;
  }
  const dx = fly.targetX - fly.x;
  const dz = fly.targetZ - fly.z;
  const routeTarget=fly.routeWaypoints?.[fly.routeIndex],dy=Number.isFinite(routeTarget?.y)?routeTarget.y-fly.y:0;
  const dist = Math.hypot(dx, dz,fly.transitMode==='walk'?dy:0);

  if (dist <= 0.85) {
    if(vehicleHeadway&&['car','scooter'].includes(fly.transitMode)&&vehicleHeadway(fly,{x:fly.targetX,z:fly.targetZ})<Math.hypot(dx,dz)-.001){fly.vx=fly.vz=0;fly.trafficStatus='queuing behind traffic';return;}
    const barrier=stopForSignal(fly,{x:fly.targetX,z:fly.targetZ});
    if(barrier&&!fly.signalEncounter?.permit&&barrier.distance<dist-.001){fly.vx=fly.vz=0;fly.trafficStatus="waiting at red light";return;}
    const next={x:fly.targetX,z:fly.targetZ,y:routeTarget?.y??fly.y},stationAccess=fly.transitMode==='walk'&&(routeTarget?.stage?.startsWith('station-')||routeTarget?.stage==='interchange-walk');
    const clear=stationAccess?clearMetroAccessSegment(fly,next):clearSegment(fly,next);
    if(!clear){fly.vx=fly.vz=0;fly.traveling=false;fly.action='replanning a blocked route';fly.actionUntil=0;return;}
    if(!residentCountryAdmission(fly,next))return;
    fly.vx = 0;
    fly.vz = 0;
    fly.x = fly.targetX;
    fly.z = fly.targetZ;
    const reached=fly.routeWaypoints?.[fly.routeIndex];if(Number.isFinite(reached?.y))fly.y=reached.y;

    if (fly.routeWaypoints?.length && fly.routeIndex < fly.routeWaypoints.length - 1) {
      const currentWp=fly.routeWaypoints[fly.routeIndex];
      if(currentWp?.stage==="station-entry"){
        fly.metroTrainDirection=currentWp.direction;
        if(!validBoardingPlatform(currentWp,fly.metroLineId)||Math.hypot(fly.x-currentWp.x,fly.z-currentWp.z,fly.y-currentWp.y)>.85){repairResidentMetroAccess(fly);return;}
        const line=METRO_LINES.find(l=>l.id===fly.metroLineId),seconds=state.simulationAgeSeconds/GAME_SECONDS_PER_REAL_SECOND,currentTrain=trainState(line,seconds,currentWp.direction);
        if(line.points.some(p=>economicCountryAt({x:p[0],z:p[1]})!==economicCountryAt(fly))){fly.traveling=false;fly.pendingAction=null;fly.action='waiting for a domestic metro route';fly.actionUntil=state.simulationAgeSeconds+120;return;}
        const t=currentTrain.active&&currentTrain.dwelling&&currentTrain.from===currentWp.stationIndex?currentTrain:metroServiceBetween(line,Number.isFinite(fly.metroPlatformCheckedAt)?fly.metroPlatformCheckedAt:seconds,seconds,{stationIndex:currentWp.stationIndex,direction:currentWp.direction});
        fly.metroPlatformCheckedAt=seconds;
        fly.y=Number.isFinite(currentWp.y)?currentWp.y:line.height+.25;
        if(!t?.active||!t.dwelling||t.from!==currentWp.stationIndex||t.runDirection!==currentWp.direction){
          fly.action=`waiting on ${fly.metroLineId} platform`;
          fly.transitStage="platform-wait";
          return;
        }
        const fare=Number(fly.metroBoardingsThisTrip||0)>0?0:0.5;
        if(!fly.transitPass){
          if(fly.money<fare&&fly.money+fly.savings>=fare){const withdrawal=fare-fly.money;fly.savings-=withdrawal;fly.money+=withdrawal;}
          if(!spend(fly,fare,state.businesses.transit||state.treasury)){fly.traveling=false;fly.actionUntil=0;fly.pendingAction=null;return;}
        }
        fly.metroBoardingsThisTrip=Number(fly.metroBoardingsThisTrip||0)+1;
        if(fly.metroBoardingsThisTrip>1){state.transit=state.transit||{};state.transit.transfers=Number(state.transit.transfers||0)+1;emit("metro_transfer",`${fly.id} changed to ${fly.metroLineId} at an interchange.`,{flyId:fly.id,lineId:fly.metroLineId});}
        fly.metroTrainId=t.id;fly.metroTrainCheckedAt=t.at??seconds;fly.metroPlatformCheckedAt=null;fly.metroTrainDirection=currentWp.direction;fly.onTrain=true;fly.action=`riding metro ${fly.metroLineId}`;fly.transitStage="on-train";fly.y=t.y;
        state.transit=state.transit||{boardings:0,completedTrips:0};state.transit.boardings++;
        fly.metroExitIndex=currentWp.exitIndex;
        fly.metroExitWaypoint=fly.routeWaypoints.findIndex((p,i)=>i>fly.routeIndex&&p.stage==="station-exit");
        emit("metro_boarding",`${fly.id} boarded ${fly.metroLineId} after waiting on the platform.`,{flyId:fly.id,lineId:fly.metroLineId,fare});
        return;
      }
      if(currentWp?.stage==="parking"){fly.parkedCar=fly.destinationParking||roadLife.park(fly);fly.carPosition=null;fly.destinationParking=null;}
      fly.routeIndex += 1;
      const next = fly.routeWaypoints[fly.routeIndex];
      fly.targetX = next.x;
      fly.targetZ = next.z;
      fly.transitMode = next.mode;
      if(!fly.onTrain){
        if(next.stage==="station-stairs-up")fly.action=`climbing stairs to ${fly.metroLineId}`;
        else if(next.stage==="station-stairs-down")fly.action=`leaving ${fly.metroLineId} station`;
        else if(next.stage==="station-exit")fly.action=`walking off ${fly.metroLineId} platform`;
        else if(next.mode!=="metro")fly.action=`traveling to ${location(fly.targetLocationId).name}`;
      }
      fly.transitStage = next.stage;
      if(next.stage==='station-entry')fly.metroPlatformCheckedAt=null;
      fly.metroLineId = next.lineId || fly.metroLineId;
      fly.travelLastDistance = Math.hypot(fly.targetX-fly.x,fly.targetZ-fly.z,next.mode==='walk'?(next.y??1.1)-fly.y:0);
      fly.travelStuckTicks = 0;
      // Close curve samples are bookkeeping, not a whole extra simulation second per point.
      if(waypointHops<64&&((movementSeconds>1.001||waypointHops>0)&&['walk','car','scooter'].includes(next.mode)||['car','scooter'].includes(next.mode)&&['road','underpass','parking'].includes(currentWp?.stage)))moveFly(fly,waypointHops+1,movementSeconds);
      return;
    }

    if(fly.targetLocationId==='rooftop'||fly.relocatedDestinationId===fly.targetLocationId){
      const door=fly.relocatedDestinationPoint||entrance(fly.targetLocationId==='rooftop'?SKY_LOUNGE:location(fly.targetLocationId));
      if(Math.hypot(fly.x-door.x,fly.z-door.z)>1){
        // An older itinerary may finish at the former Empire site. Keep its
        // completed transit legs and walk to the new entrance before arrival.
        const route=pedestrianRoute(fly,door);
        if(route.length){
          const next=route[0];
          Object.assign(fly,{routeWaypoints:route,routeIndex:0,targetX:next.x,targetZ:next.z,
            finalTargetX:door.x,finalTargetZ:door.z,transitMode:'walk',transitStage:next.stage,
            travelStuckTicks:0,travelLastDistance:null});
        }else{
          fly.traveling=false;
          fly.actionUntil=0;
        }
        return;
      }
    }
    fly.currentLocationId = fly.targetLocationId;
    fly.relocatedDestinationId=null;
    fly.relocatedDestinationPoint=null;
    if (fly.traveling) {
      const completedMode = fly.metroLineId ? `metro ${fly.metroLineId}` : fly.transitMode;
      fly.traveling = false;
      roadLife.arrived(fly);
      fly.action=fly.pendingAction||fly.action;
      fly.pendingAction=null;
      fly.indoors=fly.currentLocationId===fly.homeId||BUILDINGS.some(b=>b.id===fly.currentLocationId)||["rooftop","heliport"].includes(fly.currentLocationId);
      fly.sleeping=fly.action==="sleeping"&&fly.currentLocationId===fly.homeId&&fly.indoors;
      if(fly.indoors){
        const room=fly.currentLocationId===fly.homeId?{x:fly.homeX,z:fly.homeZ}:location(fly.currentLocationId);
        fly.x=room.x;fly.z=room.z;fly.targetX=room.x;fly.targetZ=room.z;
      }
      fly.y=fly.currentLocationId==="rooftop"?SKY_LOUNGE.y:1.1;
      if(fly.vehicle&&!fly.parkedCar)fly.parkedCar=parkingPoint(fly);
      if(brainRand(fly)<.18)emit("arrival",`${fly.id} arrived: ${fly.action}.`,{flyId:fly.id,locationId:fly.currentLocationId});
      fly.travelGoalId = null;
      fly.travelLastDistance = null;
      fly.travelStuckTicks = 0;
      fly.routeWaypoints = [];
      fly.routeIndex = 0;
      fly.transitStage = null;
      fly.actionUntil = state.simulationAgeSeconds + brainRange(fly, 1200, 4200);
      brainRemember(fly, "arrived", {
        locationId: fly.currentLocationId,
        action: fly.action,
        transitMode: completedMode,
      });
      fly.metroLineId = null;
    }
    return;
  }

  if(['car','scooter'].includes(fly.transitMode)){
    const previous=fly.routeWaypoints?.[Math.max(0,fly.routeIndex-1)];
    const manoeuvre=previous?.mode!=='car'||routeTarget?.stage==='parking';
    fly.vehicleHeading=manoeuvre?Number((routeTarget?.stage==='parking'?fly.vehicleHeading:fly.parkedCar?.heading)??Math.atan2(dx,dz)):Math.atan2(dx,dz);
  }
  if(fly.transitMode==="car"&&roadLife.stepDriver(fly)){fly.vx=fly.vz=0;fly.trafficStatus="traffic inspection after an incident";return;}
  const vehicleBoost =
    fly.transitMode === "metro" ? 8.8 :
    fly.transitMode === "car" ? 4.6 :
    fly.transitMode === "scooter" ? 3.2 : 1;

  const fc = fly.brain?.fullConnectome;
  const neuralMotor = fc?.connected ? clamp(Number(fc.motorDrive || 0), 0, 1) : 0.5;
  const baseSpeed = (1.8 + fly.energy / 150 + neuralMotor * 0.65) * (fly.transitMode==='car'?.55+.45*Number(fly.vehicleCondition??100)/100:1) * vehicleBoost * motorwaySpeedMultiplier(fly,fly.transitMode) * (fly.transitMode==="car"&&fly.brain?.driving?.style==="reckless"?1.28:1);
  const danger = weatherDanger();
  const weatherFactor =
    fly.transitMode === "metro" ? 1 :
    fly.transitMode === "car" ? (1 - danger * 0.18) :
    fly.transitMode === "scooter" ? (1 - danger * 0.42) :
    (1 - danger * 0.58);

  const ux = dx / dist;
  const uz = dz / dist;
  fly.motionSpeed=routeTarget?.stage==='station-lift'?8:Math.max(0.08,baseSpeed*weatherFactor);
  let step = Math.min(fly.motionSpeed*Math.max(0,movementSeconds), dist);
  const barrier=stopForSignal(fly,{x:fly.x+ux*step,z:fly.z+uz*step});
  if(barrier){
    const key=`${barrier.id}:${barrier.axis}:${Math.sign(dx||dz)}`;
    if(fly.signalEncounter?.key!==key){
      // One decision per encounter: routine waiting must not reroll a violation every tick.
      const reckless=fly.brain?.driving?.style==="reckless";
      fly.signalEncounter={key,permit:reckless&&fly.traits.risk>.8&&fly.lawAwareness<.35&&brainRand(fly)<.005};
      if(fly.signalEncounter.permit)recordLawViolation(fly,"running a red light",1.1);
    }
    if(!fly.signalEncounter.permit){step=Math.min(step,barrier.distance);fly.trafficStatus="waiting at red light";}
  }else{fly.signalEncounter=null;fly.trafficStatus=null;}
  if(vehicleHeadway&&["car","scooter"].includes(fly.transitMode)){const limit=vehicleHeadway(fly,{x:fly.x+ux*step,z:fly.z+uz*step});if(limit<step){step=limit;fly.trafficStatus="queuing behind traffic";}}
  const movedX=ux*step,movedZ=uz*step;
  fly.vx=movedX/Math.max(.001,movementSeconds);fly.vz=movedZ/Math.max(.001,movementSeconds);
  const nextPosition={x:fly.x+movedX,z:fly.z+movedZ};
  const activeWp=fly.routeWaypoints?.[fly.routeIndex];
  const targetY=Number.isFinite(activeWp?.y)?activeWp.y:1.1;
  const yBlend=dist>0?Math.min(1,step/dist):1;
  const nextY=fly.y+(targetY-fly.y)*yBlend;
  const stationAccess=fly.transitMode==='walk'&&(activeWp?.stage?.startsWith('station-')||activeWp?.stage==='interchange-walk');
  const clear=stationAccess?clearMetroAccessSegment(fly,{...nextPosition,y:nextY}):clearSegment(fly,nextPosition);
  if(!clear){if(fly.transitMode==="car"){roadLife.park(fly);fly.carPosition=null;roadLife.arrived(fly);}fly.vx=fly.vz=0;fly.traveling=false;fly.actionUntil=0;fly.action="replanning a blocked route";return;}
  if(!residentCountryAdmission(fly,{...nextPosition,y:nextY}))return;
  fly.x=nextPosition.x;fly.z=nextPosition.z;fly.y=nextY;
  if(["car","scooter"].includes(fly.transitMode))fly.carPosition={x:fly.x,z:fly.z};

  const remaining = Math.hypot(fly.targetX-fly.x,fly.targetZ-fly.z,fly.transitMode==='walk'?(routeTarget?.y??1.1)-fly.y:0);
  const timeLeft=movementSeconds-step/Math.max(.001,fly.motionSpeed);
  // A sampled background tick must use the same travel time as many ordinary
  // ticks, validating each remaining segment instead of jumping over corners.
  if((movementSeconds>1.001||waypointHops>0)&&remaining<.01&&timeLeft>.001&&waypointHops<64&&fly.routeWaypoints?.length){moveFly(fly,waypointHops+1,timeLeft);return;}
  if(step<.001&&fly.trafficStatus){fly.travelStuckTicks=0;fly.travelLastDistance=remaining;return;}
  if (Number.isFinite(fly.travelLastDistance)) {
    if (remaining >= fly.travelLastDistance - 0.02) fly.travelStuckTicks += 1;
    else fly.travelStuckTicks = 0;
  }
  fly.travelLastDistance = remaining;

  if (fly.travelStuckTicks >= 8) {
    brainRemember(fly, "route_recovery", {
      goal: fly.travelGoalId,
      remaining,
      mode: fly.transitMode,
    });
    const dest = fly.targetLocationId === fly.homeId
      ? { ...location(fly.homeId), x: fly.homeX ?? location(fly.homeId).x, z: fly.homeZ ?? location(fly.homeId).z }
      : location(fly.targetLocationId);
    const p=legalDestinationPoint(dest);
    const plan=residentGroundTravelPlan(fly,p,fly.countryGroundMode);
    if(!plan.allowed||!plan.route?.length){fly.traveling=false;fly.actionUntil=state.simulationAgeSeconds+120;fly.action='waiting for a lawful route';return;}
    fly.routeWaypoints=plan.route||plan.metro?.waypoints||[];
    fly.routeIndex=0;fly.metroLineId=plan.metro?.lineId||null;fly.transitMode=plan.mode;fly.transitStage=plan.metro?"station-entry":plan.mode;
    if(fly.routeWaypoints.length){fly.targetX=fly.routeWaypoints[0].x;fly.targetZ=fly.routeWaypoints[0].z;}else{fly.targetX=p.x;fly.targetZ=p.z;}
    fly.travelLastDistance=Math.hypot(fly.targetX-fly.x,fly.targetZ-fly.z);
    fly.travelStuckTicks=0;
  }
}

function productionAndRetail(fly, clock, gameSeconds=activeGameStepSeconds) {
  if (!fly.alive || fly.traveling || !fly.nativeGeography&&urbanWorld.isUnavailable(fly.currentLocationId,fly)) return;
  if(fly.nativeGeography&&!nativeGeographyFor(fly).isAtLocation(fly.currentLocationId,fly))return;
  const business = state.businesses?.[fly.currentLocationId];let creditedWorkSeconds=0;

  if(String(fly.action||"").startsWith("working as") || String(fly.action||"").includes("teaching at Hansdrex Academy")){
    const workLoc=fly.nativeGeography?nativeWorkStatus(fly,clock).id:fly.businessEmployeeOf?state.enterprises?.[fly.businessEmployeeOf]?.locationId:(fly.jobId?JOBS.find((j)=>j.id===fly.jobId)?.locationId:null);
    const physicallyWorking=!fly.nativeGeography||nativeGeographyFor(fly).isAtLocation(workLoc,fly)&&nativeWorkStatus(fly,clock).onShift;
    if(workLoc && fly.currentLocationId===workLoc&&physicallyWorking){
      const credited=fly.nativeGeography?nativeGeographyFor(fly).recordWork(state,fly,gameSeconds,state.simulationAgeSeconds):gameSeconds;
      creditedWorkSeconds=credited;
      fly.workMinutesToday=Number(fly.workMinutesToday||0)+credited/60;
      if(fly.lastWorkEventDay!==clock.day){fly.lastWorkEventDay=clock.day;brainRemember(fly,"shift_started",{job:fly.jobTitle,locationId:workLoc});if(brainRand(fly)<0.25)emit("work",`${fly.id} started work as ${fly.jobTitle||"worker"} on a self-chosen schedule.`,{flyId:fly.id,jobTitle:fly.jobTitle,start:fly.preferredWorkStart});}
    }
  }
  educationTick(fly,clock,gameSeconds);
  finishCentralApplication(fly,clock);
  spaceProgram.finishApplication(fly);

  if (fly.jobId === "farm" && fly.currentLocationId === "farm" && String(fly.action).startsWith("working")) {
    const elapsed=fly.nativeGeography?libertyPhysiologySteps(creditedWorkSeconds):1;
    state.businesses.farm.inventory += 0.08 * (0.5 + fly.traits.ambition)*elapsed;
    if (state.businesses.farm.inventory > 80 && rand() < (fly.nativeGeography?libertyElapsedProbability(0.025,creditedWorkSeconds):0.025)) {
      const moved = Math.min(35, state.businesses.farm.inventory);
      state.businesses.farm.inventory -= moved;
      state.businesses.market.inventory += moved * 0.45;
      state.businesses.grocery.inventory += moved * 0.35;
      state.businesses.bakery.inventory += moved * 0.20;
    }
  }

}

function payAndFinance(fly, clock=gameClock()) {
  const day = clock.day;
  const financeNow=(day-1)*86400+clock.hour*3600+clock.minute*60;
  const previous=Number.isFinite(fly.financeClockSeconds)?Math.min(financeNow,fly.financeClockSeconds):financeNow-activeGameStepSeconds;
  fly.financeClockSeconds=financeNow;
  const crossed=hour=>{const at=Math.floor((financeNow-hour*3600)/86400)*86400+hour*3600;return at>previous&&at<=financeNow;};
  const sourceEmployment=fly.nativeGeography&&state.libertyFacilities?.employment[fly.id],nativePayroll=Boolean(sourceEmployment?.physicalId),staticJob=fly.jobId?JOBS.find((j)=>j.id===fly.jobId):null,salaryJob=(staticJob&&(!nativePayroll||sourceEmployment.contractId===staticJob.locationId)?staticJob:null)||(nativePayroll&&!fly.businessId&&!fly.businessEmployeeOf&&(fly.publicServicePayrollManaged||fly.facilityEmployment||fly.internationalWork)?{locationId:sourceEmployment.contractId}:null);
  if (salaryJob && !fly.businessEmployeeOf && (!fly.publicServicePayrollManaged||nativePayroll) && (!fly.internationalWork||nativePayroll) && !fly.internationalFreightDuty) {
    ensureCognitiveProfile(fly);
    const schedule=fly.nativeGeography?residentWorkSchedule(fly,salaryJob):null,payHour=schedule?(schedule.start+schedule.hours)%24:Math.floor((fly.preferredWorkStart+fly.preferredWorkHours)%24);
    if(crossed(payHour)&&fly.lastPaidDay!==day&&fly.ageYears>=18&&fly.ageYears<=75){
      const workedHours=Math.min(12,Number(fly.workMinutesToday||0)/60);
      if(workedHours>=1){
        const base=fly.wage*workedHours*(fly.nativeGeography?1:districtProfile(location(salaryJob.locationId)).wage);
        const bonus=base*fly.traits.ambition*randRange(0,0.14);
        const countryId=financialLocationCountry(salaryJob.locationId),account=salaryJob.employerId&&state.businesses[salaryJob.employerId]||financialCountryAccount(countryId),gross=base+bonus,available=Math.max(0,Number(account.cash||0)),paid=Math.min(gross,available),tax=paid*0.07,net=paid-tax;
        account.cash-=paid;account.spending=Number(account.spending||0)+paid;const taxAccount=salaryJob.employerId?financialCountryAccount(countryId):account;
        taxAccount.taxRevenue=Number(taxAccount.taxRevenue||0)+tax;taxAccount.cash+=tax;
        fly.wageArrears=Number(fly.wageArrears||0)+gross-paid;
        fly.money+=net;fly.salaryEarnedToday+=net;fly.salaryLifetime+=net;fly.happiness=clamp(fly.happiness+(paid>=gross?2.5:-2));state.totalTransactions+=1;
        emit("salary",`${fly.id} earned ${net.toFixed(1)} ${CURRENCY_CODE} after tax for ${workedHours.toFixed(1)}h worked.`,{flyId:fly.id,countryId,amount:net,hours:workedHours,tax});
      }
      fly.lastPaidDay=day;fly.workMinutesToday=0;
    }
  }

  const homeCountry=financialHomeCountry(fly);
  if(!unifiedCity()&&fly.ageYears>=18&&fly.citizenshipCountryId&&fly.citizenshipCountryId!==homeCountry&&
     fly.countryPresence?.countryId===homeCountry&&fly.currentLocationId===fly.homeId&&!fly.traveling&&
     economicCountryAt(fly)===homeCountry){
    payFundedSettlementBenefit(fly,'immigration',`immigration:${homeCountry}`);
  }

  if (crossed(0) && fly.lastRentDay !== day) {
    const hh = state.housing?.households?.[fly.householdId];
    if(hh&&hh.lastRentDay!==day){
      const expense=Math.max(0,Number(hh.monthlyHousingCost||18))/30;
      const adults=householdMembers(hh.id).filter(f=>f.ageYears>=18),payers=adults.length?adults:[fly];
      const homeAccount=financialCountryAccount(financialHomeCountry(fly));
      let remaining=expense;
      for(const payer of payers){const payment=Math.min(Math.max(0,payer.money),remaining);payer.money-=payment;payer.expensesLifetime+=payment;homeAccount.cash+=payment;remaining-=payment;}
      hh.rentArrears=Number(hh.rentArrears||0)+remaining;hh.lastRentDay=day;
      if(remaining>0)for(const member of payers)member.stress=clamp(member.stress+2);
    }
    fly.lastRentDay=day;

    const saveTarget = Math.max(0, fly.money * fly.traits.thrift * 0.22);
    fly.money -= saveTarget;
    fly.savings += saveTarget;

    if (fly.debt > 0 && fly.savings > 60) {
      const payment = Math.min(fly.debt, fly.savings * 0.15);
      fly.debt -= payment;
      fly.savings -= payment;
      state.bank.reserves+=payment;
    }

    if (!fly.nativeGeography&&fly.homeDistrict!=='riverside' && !fly.ownsHome && fly.ageYears >= 21 && fly.creditScore >= 610 &&
        fly.money + fly.savings > 2500 &&
        brainRand(fly) < 0.012 + fly.traits.ambition * 0.012 + neuralDrive(fly, "approachDrive") * 0.008) {
      const freeLots = state.housing?.houseLots?.filter((lot) => !lot.ownerHouseholdId) || [];
      if (freeLots.length) {
        freeLots.sort((a,b) => a.baseValue - b.baseValue);
        const affordable = freeLots.filter((lot) => {
          const deposit = lot.baseValue * 0.35;
          return fly.money + fly.savings >= deposit;
        });
        const lot = affordable[Math.floor(brainRand(fly) * Math.max(1, affordable.length))];
        if (lot) {
          const deposit = lot.baseValue * 0.35;
          const loan = lot.baseValue - deposit;
          const approval =
            fly.creditScore / 850 * 0.48 +
            fly.traits.thrift * 0.14 +
            fly.traits.ambition * 0.10 +
            neuralDrive(fly, "approachDrive") * 0.12 -
            neuralDrive(fly, "avoidDrive") * 0.12 -
            fly.debt / 6000 * 0.08;
          if (approval > 0.48 && state.bank.reserves > loan) {
            const fromCash = Math.min(fly.money, deposit);
            fly.money -= fromCash;
            fly.savings -= Math.max(0, deposit - fromCash);
            const hh = state.housing.households[fly.householdId] || createHousehold(fly);
            releaseHousingUnit(hh);
  lot.ownerHouseholdId = hh.id;
            hh.housingType = "house";
            hh.unitId = lot.id;
            hh.homeX = lot.x;
            hh.homeZ = lot.z;
            hh.monthlyHousingCost = Math.round(lot.baseValue * 0.003);
            hh.propertyValue = lot.baseValue;
            fly.housingType = "house";
            fly.housingUnitId = lot.id;
            fly.homeX = lot.x;
            fly.homeZ = lot.z;
            fly.ownsHome = true;
            fly.homeTier = 1;
            fly.homeEquity = lot.baseValue;
            fly.bankLoan += loan;
            state.bank.reserves -= loan;
            financialCountryAccount(financialLocationCountry(lot.id,lot)).cash+=lot.baseValue;
            for(const member of householdMembers(hh.id)){const oldHomeId=member.homeId,returningHome=member.targetLocationId===oldHomeId;member.homeId=housingHomeLocation(lot);member.homeX=lot.x;member.homeZ=lot.z;member.housingType='house';member.housingUnitId=lot.id;member.actionUntil=0;if(member.indoors){member.indoors=false;const door=entrance(member);member.x=door.x;member.z=door.z;member.currentLocationId=null;}if(returningHome){member.traveling=false;member.routeWaypoints=[];member.targetLocationId=member.homeId;}}
            state.bank.loansOutstanding += loan;
            payFundedSettlementBenefit(fly,'housing',`housing:${hh.id}`);
            emit("home_purchase", `${fly.id} bought a ground house for ${lot.baseValue.toFixed(0)} H$ with Hansdrex Bank financing.`, {
              flyId: fly.id, lotId: lot.id, value: lot.baseValue, loan,
            });
          }
        }
      }
    }

    if (fly.ownsHome && fly.homeTier < 3 && fly.savings >= 3200 + fly.homeTier * 3600 && rand() < 0.08) {
      const upgradeCost = 3200 + fly.homeTier * 3600;
      fly.savings -= upgradeCost;
      financialCountryAccount(financialHomeCountry(fly)).cash+=upgradeCost;
      fly.homeEquity += upgradeCost;
      fly.homeTier += 1;
      emit("home_upgrade", `${fly.id} expanded their home to tier ${fly.homeTier}.`, { flyId: fly.id, tier: fly.homeTier });
    }

  }
}

function ensureHeliTourStaff(){
  const ids=new Set(["heli-pilot-day","heli-pilot-evening","heli-ground","heli-ground-evening"]);
  const staff=state.flies.filter((f)=>f.alive&&ids.has(f.jobId));
  if(staff.length>=4)return staff;
  const slots=["heli-pilot-day","heli-pilot-evening","heli-ground","heli-ground-evening"];
  const candidates=state.flies
    .filter((f)=>f.alive&&f.ageYears>=23&&f.ageYears<=66&&!f.businessId&&!f.businessEmployeeOf&&!f.facilityEmployment&&!f.publicServiceRole&&!f.publicServicePayrollManaged&&!f.nationalServiceDuty&&!f.internationalWork&&!f.internationalFreightDuty&&!f.countryAirTrip&&!f.countryFlightPlan&&!ids.has(f.jobId)&&!["doctor","police","military","power","power-evening","power-night","grid-dispatch","school"].includes(f.jobId))
    .sort((a,b)=>(b.intelligence+b.traits.resilience+b.traits.ambition)-(a.intelligence+a.traits.resilience+a.traits.ambition));
  while(staff.length<4&&candidates.length){
    const fly=candidates.shift(),job=JOBS.find((j)=>j.id===slots[staff.length]);
    if(!fly||!job)break;
    fly.jobId=job.id;fly.jobTitle=job.title;fly.wage=job.wage;
    fly.preferredWorkStart=job.shiftStart;fly.preferredWorkHours=(job.shiftEnd-job.shiftStart+24)%24||8;
    fly.professionSkills=trainedSkillsForJob(job.id,job.title);
    fly.brainDecision="accepted Hansdrex Heli Tours aviation job";
    brainRemember(fly,"aviation_job",{jobId:job.id});
    staff.push(fly);
  }
  return staff;
}

function simulateParkWheel(fly){
 const now=state.simulationAgeSeconds;
 // Legacy saves placed disembarking riders inside the reservoir at (15,-80).
 // Let only those stranded wheel visitors wade to the nearest dry bank at walking speed.
 const pond=!fly.wheelRideUntil&&fly.currentLocationId==='ferris-wheel'&&PARK_PONDS.find(p=>contains(p,fly,.25));
 if(fly.wheelExitRecovery||pond){
  if(!fly.wheelExitRecovery){
   const candidates=[{x:pond.x+pond.w/2+1,z:fly.z},{x:pond.x-pond.w/2-1,z:fly.z},{x:fly.x,z:pond.z+pond.d/2+1},{x:fly.x,z:pond.z-pond.d/2-1}].filter(p=>!blocked(p));
   fly.wheelExitRecovery=candidates.sort((a,b)=>Math.hypot(a.x-fly.x,a.z-fly.z)-Math.hypot(b.x-fly.x,b.z-fly.z))[0];
   if(!fly.wheelExitRecovery)return false;
   fly.traveling=false;fly.routeWaypoints=[];fly.routeIndex=0;fly.pendingAction=null;fly.indoors=false;fly.sleeping=false;
   brainRemember(fly,'wheel_exit_recovery',{from:{x:fly.x,z:fly.z},bank:fly.wheelExitRecovery});
  }
  const p=fly.wheelExitRecovery,dx=p.x-fly.x,dz=p.z-fly.z,distance=Math.hypot(dx,dz),step=Math.min(distance,2*activeGameStepSeconds/GAME_SECONDS_PER_REAL_SECOND);
  if(distance>0){fly.x+=dx/distance*step;fly.z+=dz/distance*step;}fly.y=1.1;fly.targetX=p.x;fly.targetZ=p.z;
  fly.action='wading to the park bank';fly.actionUntil=now+600;
  if(distance<=step+.01){fly.wheelExitRecovery=null;fly.currentLocationId='park';fly.action='leaving the park wheel';fly.actionUntil=now;}
  return true;
 }
 if(fly.wheelRideUntil){
  if(now>=fly.wheelRideUntil){
   const exit=location('ferris-wheel');
   fly.wheelRideUntil=0;fly.wheelSeat=null;fly.x=exit.x;fly.y=1.1;fly.z=exit.z;fly.targetX=fly.x;fly.targetZ=fly.z;
   fly.action="relaxing after the free park wheel";fly.actionUntil=now+1800;
   fly.stress=clamp(fly.stress-24);fly.happiness=clamp(fly.happiness+12);fly.loneliness=clamp(fly.loneliness-8);
   state.parkLeisure.completedRides++;
   emit("park_ride",`${fly.id} finished a free Central Park wheel ride.`,{flyId:fly.id,ticket:0});
   return true;
  }
  Object.assign(fly,wheelCabin(now,fly.wheelSeat));fly.vx=fly.vz=0;fly.sleeping=false;fly.indoors=false;
  fly.action="riding the free Central Park wheel";fly.stress=clamp(fly.stress-.18);return true;
 }
 if(fly.traveling||fly.currentLocationId!=="ferris-wheel"||fly.action!=="riding the free Central Park wheel")return false;
 if(weatherDanger()>=.3){fly.action="park wheel closed for weather";fly.actionUntil=now+1200;return false;}
 const occupied=new Set(state.flies.filter(f=>f.alive&&f.wheelRideUntil>now).map(f=>f.wheelSeat));
 const seat=Array.from({length:FERRIS_WHEEL.seats},(_,i)=>i).sort((a,b)=>wheelCabin(now,a).y-wheelCabin(now,b).y)[0];
 if(occupied.has(seat))return false;
 fly.wheelSeat=seat;fly.wheelRideUntil=now+FERRIS_WHEEL.period;fly.traveling=false;fly.indoors=false;fly.sleeping=false;
 state.parkLeisure||={boardings:0,completedRides:0};state.parkLeisure.boardings++;
 return true;
}

function heliTourTicketPrice(){return tourismFares(state.centralBank?.priceLevel).helicopter;}
function heliTourAvailable(clock){
  if(state.helicopterFlight?.destroyed||weatherDanger()>.22||clock.hour<8||clock.hour>=20)return false;
  const staff=ensureHeliTourStaff();
  return staff.some(p=>String(p.jobId||"").startsWith("heli-pilot")&&!p.traveling&&p.currentLocationId==="heliport");
}
function simulateHeliTour(fly,clock){
  const now=state.simulationAgeSeconds,pad=AIRPORT.helipad;
  if(fly.heliPassenger&&fly.heliTourUntil){
    if(now>=fly.heliTourUntil){
      Object.assign(fly,{heliPassenger:false,heliTourUntil:0,heliTourStartedAt:0,transitMode:"walk",transitStage:null,
        currentLocationId:"heliport",targetLocationId:"heliport",x:AIRPORT.heliAccess.x,z:AIRPORT.heliAccess.z,y:1.1,
        traveling:false,indoors:true,action:"finished Hansdrex airport helicopter tour",actionUntil:now+1800});
      fly.targetX=fly.x;fly.targetZ=fly.z;fly.happiness=clamp(fly.happiness+10);fly.stress=clamp(fly.stress-12);
      emit("heli_landing",`${fly.id} landed at Hansdrex Airport after a paid skyline tour.`,{flyId:fly.id,ticket:fly.lastHeliTicket});
      return true;
    }
    const pose=now<fly.heliTourStartedAt?{x:pad.x,y:3,z:pad.z}:helicopterPose(now,fly.heliTourStartedAt,fly.heliTourUntil);
    Object.assign(fly,{x:pose.x,y:pose.y,z:pose.z,traveling:false,indoors:false,sleeping:false,vx:0,vz:0,transitMode:"helicopter",transitStage:now<fly.heliTourStartedAt?"boarding":"sightseeing-flight"});
    fly.action=now<fly.heliTourStartedAt?"boarding helicopter at Hansdrex Airport":"helicopter sightseeing over Hansdrex";
    return true;
  }
  if(fly.currentLocationId!=="heliport"||fly.traveling||fly.action!=="taking a Hansdrex helicopter sightseeing tour")return false;
  const active=neuralActors().filter(f=>f.alive&&f.heliPassenger&&f.heliTourUntil>now).length;
  if(active>=AVIATION.heliSeats||(state.helicopterFlight&&now>=state.helicopterFlight.startsAt&&now<state.helicopterFlight.endsAt)){
    fly.action="waiting for the next airport helicopter";fly.actionUntil=now+900;return true;
  }
  const price=heliTourTicketPrice();
  if(!heliTourAvailable(clock)||!tourism.affordable(fly,price)){
    fly.action="helicopter unavailable · protecting essential savings";fly.actionUntil=now+1800;return true;
  }
  const flight=!state.helicopterFlight||now>=state.helicopterFlight.endsAt?{startsAt:now+600,endsAt:now+600+AVIATION.heliSeconds}:state.helicopterFlight;
  const clearance=countries.requestAirClearance({flightId:tourHelicopterFlightId(flight),operatorCountryId:'hansdrex',countries:['hansdrex'],kind:'sightseeing'});
  if(!clearance.allowed){fly.action='helicopter waiting for airspace clearance';fly.actionUntil=now+1800;return true;}
  const cash=Math.min(fly.money,price);fly.money-=cash;fly.savings-=price-cash;
  state.businesses["heli-tour"].cash+=price;fly.expensesLifetime+=price;state.totalTransactions++;
  state.helicopterFlight=flight;
  Object.assign(fly,{lastHeliTicket:price,lastHeliAt:now,heliTourStartedAt:state.helicopterFlight.startsAt,heliTourUntil:state.helicopterFlight.endsAt,
    heliPassenger:true,transitMode:"helicopter",transitStage:"boarding",action:"boarding helicopter at Hansdrex Airport"});
  emit("heli_boarding",`${fly.id} paid ${price.toFixed(0)} H$ for an airport skyline helicopter tour.`,{flyId:fly.id,price});
  rememberHeliPurchase(fly,price);
  return true;
}
function rememberHeliPurchase(fly,price){brainRemember(fly,"heli_tour_purchase",{price,location:"airport"});}

function vehicleShopping(fly) {
 if(fly.traveling||fly.vehicle||fly.currentLocationId!=="vehicle-showroom"||!String(fly.action||"").includes("vehicle"))return;
 const thrifty=Number(fly.traits?.thrift||0)>=.76;
 if(!thrifty&&brainRand(fly)<.55)roadLife.buy(fly,'compact car',true);
 else if(thrifty&&fly.savings>900&&brainRand(fly)<.06)roadLife.buy(fly,'scooter',false);
}
function romanceUtility(a, b) {
  const neuralA = neuralDrive(a, "socialDrive") * 0.20 + neuralDrive(a, "approachDrive") * 0.12 - neuralDrive(a, "avoidDrive") * 0.10;
  const compatibility =
    (1 - Math.abs(a.traits.sociability - b.traits.sociability)) * 0.18 +
    (1 - Math.abs(a.traits.empathy - b.traits.empathy)) * 0.22 +
    b.traits.attractiveness * 0.18 +
    a.traits.sociability * 0.10 +
    a.traits.empathy * 0.10 +
    (a.loneliness / 100) * 0.10 +
    (a.excitement / 100) * 0.06 +
    neuralA;
  const stressPenalty = (a.stress / 100) * 0.22;
  return clamp(compatibility - stressPenalty, 0, 1);
}

function endRelationship(a,b,reason="relationship ended") {
  if(!a||!b)return false;
  const linked=a.partnerId===b.id||b.partnerId===a.id;
  if(!linked)return false;
  for(const person of [a,b]){
    person.partnerId=null;
    person.relationshipSince=null;
    person.familyWaitYears=null;
    person.familyReadiness=0;
    person.flirtingWith=null;
    person.affection=0;
    person.relationshipTrust=clamp(Number(person.relationshipTrust||50)-8,0,100);
    person.jealousy=clamp(Number(person.jealousy||0)-12,0,100);
    person.happiness=clamp(person.happiness-12);
    person.loneliness=clamp(person.loneliness+16);
  }
  emit("breakup",`${a.id} and ${b.id} ended their relationship: ${reason}.`,{flyId:a.id,partnerId:b.id,reason});
  return true;
}

function revealInfidelity(actor,betrayed) {
  if(!actor||!betrayed||!actor.alive||!betrayed.alive)return false;
  actor.affairDiscovered=true;
  betrayed.jealousy=clamp(Number(betrayed.jealousy||0)+38+(betrayed.traits?.risk||0.5)*14,0,100);
  betrayed.relationshipTrust=clamp(Number(betrayed.relationshipTrust||65)-34,0,100);
  actor.relationshipTrust=clamp(Number(actor.relationshipTrust||65)-18,0,100);
  betrayed.affection=clamp(betrayed.affection-16);
  actor.affection=clamp(actor.affection-10);
  betrayed.stress=clamp(betrayed.stress+22);
  actor.stress=clamp(actor.stress+10);
  betrayed.happiness=clamp(betrayed.happiness-14);
  brainRemember(betrayed,"infidelity_discovered",{partnerId:actor.id,with:actor.lastAffairWith});
  brainRemember(actor,"infidelity_discovered",{partnerId:betrayed.id,with:actor.lastAffairWith});
  emit("infidelity_discovered",`${betrayed.id} discovered that partner ${actor.id} had been unfaithful.`,{flyId:actor.id,partnerId:betrayed.id,otherId:actor.lastAffairWith});
  return true;
}

function recordInfidelity(actor,other,betrayed,discovered=false) {
  if(!actor?.alive||!other?.alive||!betrayed?.alive||actor.partnerId!==betrayed.id||related(actor,other))return false;
  actor.infidelityCount=Number(actor.infidelityCount||0)+1;
  actor.lastAffairAt=state.simulationAgeSeconds;
  actor.lastAffairWith=other.id;
  actor.affairDiscovered=false;
  actor.excitement=clamp(actor.excitement+12);
  other.excitement=clamp(other.excitement+9);
  actor.stress=clamp(actor.stress+(actor.traits?.empathy||0.5)*6);
  actor.affection=clamp(actor.affection-5);
  brainRemember(actor,"infidelity",{with:other.id,partnerId:betrayed.id});
  brainRemember(other,"affair",{with:actor.id,partnerId:betrayed.id});
  if(discovered) return revealInfidelity(actor,betrayed);
  emit("infidelity",`${actor.id} secretly crossed a relationship boundary with ${other.id} while partnered with ${betrayed.id}.`,{flyId:actor.id,partnerId:betrayed.id,otherId:other.id});
  return true;
}

function nearestAffairCandidate(fly,partner) {
  let best=null,bestScore=-Infinity;
  for(const other of state.flies){
    if(!other.alive||other.id===fly.id||other.id===partner?.id||other.partnerId||other.traveling||other.sleeping||other.currentLocationId!==fly.currentLocationId||related(fly,other))continue;
    if(other.ageYears<18||other.ageYears>85||fly.ageYears<18||fly.ageYears>85)continue;
    const d=Math.hypot(other.x-fly.x,other.z-fly.z);if(d>9.5)continue;
    const score=romanceUtility(fly,other)*0.52+romanceUtility(other,fly)*0.28+(other.traits?.risk||0.5)*0.12+brainRand(fly)*0.08;
    if(score>bestScore){best=other;bestScore=score;}
  }
  return bestScore>0.53?best:null;
}

function maybeJealousyConflict(fly,partner) {
  if(!fly?.alive||!partner?.alive||fly.partnerId!==partner.id)return false;
  const jealousy=Number(fly.jealousy||0);
  if(jealousy<12||state.simulationAgeSeconds-Number(fly.lastJealousyAt||-1e12)<1800)return false;
  fly.lastJealousyAt=state.simulationAgeSeconds;
  const intensity=clamp(jealousy/100*0.48+fly.stress/100*0.24+(1-Number(fly.relationshipTrust||60)/100)*0.28,0,1);
  fly.stress=clamp(fly.stress+4+intensity*8);
  partner.stress=clamp(partner.stress+3+intensity*6);
  fly.affection=clamp(fly.affection-(2+intensity*7));
  partner.affection=clamp(partner.affection-(1+intensity*5));
  fly.jealousy=clamp(jealousy-(5+fly.traits.empathy*5));
  emit("relationship_conflict",`${fly.id} confronted partner ${partner.id} over jealousy and trust.`,{flyId:fly.id,partnerId:partner.id,intensity});
  const aggression=intensity*0.46+fly.traits.risk*0.22+(1-fly.traits.empathy)*0.22+fly.stress/100*0.18;
  if(aggression>0.76&&brainRand(fly)<0.045+intensity*0.045){
    const damage=brainRange(fly,2,10)*(0.7+fly.traits.risk*0.5);
    partner.health=clamp(partner.health-damage);
    partner.stress=clamp(partner.stress+12);
    recordLawViolation(fly,"assault",2.4);
    emit("assault",`${fly.id} assaulted partner ${partner.id} during a jealousy conflict.`,{flyId:fly.id,victimId:partner.id,damage,relationshipConflict:true});
  }
  if((Number(fly.relationshipTrust||50)<18||fly.affection<12)&&brainRand(fly)<0.12+intensity*0.20){
    return endRelationship(fly,partner,"trust collapsed after repeated conflict");
  }
  return false;
}

function socialLife(fly, clock) {
  if (!fly.alive||fly.traveling||fly.sleeping) return;
  if (fly.nativeGeography?!["food","leisure","park"].includes(nativeGeographyFor(fly).resolve(fly.currentLocationId,fly)?.purpose):!["social", "food", "nightlife"].includes(location(fly.currentLocationId).type)) return;
  if (state.simulationAgeSeconds - fly.lastSocialTick < 600) return;
  fly.lastSocialTick = state.simulationAgeSeconds;

  const partner = fly.partnerId ? state.flies.find((f) => f.id === fly.partnerId && f.alive) : null;

  if (partner) {
    const partnerPresent=!partner.traveling&&!partner.sleeping&&(fly.nativeGeography?samePhysicalVenue(fly,partner):partner.currentLocationId===fly.currentLocationId)&&Math.hypot(partner.x-fly.x,partner.z-fly.z)<=10;
    if(partnerPresent){
      if(fly.lastAffairWith&&!fly.affairDiscovered&&state.simulationAgeSeconds-fly.lastAffairAt>600){
        const discoveryChance=0.035+partner.traits.sociability*0.045+Math.min(0.06,Number(fly.infidelityCount||0)*0.012);
        if(brainRand(partner)<discoveryChance)revealInfidelity(fly,partner);
      }
      const closeness = 4 + fly.traits.empathy * 5 - Number(fly.jealousy||0)*0.025;
      fly.affection = clamp(fly.affection + randRange(-2, closeness), 0, 100);
      fly.relationshipTrust=clamp(Number(fly.relationshipTrust||65)+0.15*fly.traits.empathy-(fly.jealousy||0)*0.001,0,100);
      fly.loneliness = clamp(fly.loneliness - 8);
      fly.happiness = clamp(fly.happiness + 2.5);
      fly.excitement = clamp(fly.excitement + randRange(-3, 5));
      if(maybeJealousyConflict(fly,partner))return;
      if ((fly.affection < 12 || Number(fly.relationshipTrust||50)<10) && fly.stress > 70 && rand() < 0.08) {
        endRelationship(fly,partner,"affection and trust fell too low");
      }
      return;
    }

    if(fly.ageYears>=18&&fly.ageYears<=85&&state.simulationAgeSeconds-Number(fly.lastAffairAt||-1e12)>7200){
      const candidate=nearestAffairCandidate(fly,partner);
      if(candidate){
        const desireA=romanceUtility(fly,candidate),desireB=romanceUtility(candidate,fly);
        const commitment=fly.affection/100*0.24+Number(fly.relationshipTrust||65)/100*0.24+fly.traits.empathy*0.18+(1-fly.traits.risk)*0.12;
        const nightlife=location(fly.currentLocationId).type==="nightlife"?0.10:0;
        const temptation=clamp(fly.traits.risk*0.24+fly.loneliness/100*0.18+fly.excitement/100*0.12+neuralDrive(fly,"approachDrive")*0.18+nightlife-commitment,0,1);
        const mutual=clamp(desireB*0.56+candidate.traits.risk*0.14+candidate.loneliness/100*0.12+neuralDrive(candidate,"approachDrive")*0.18,0,1);
        const chance=Math.max(0,0.001+temptation*0.012+(desireA-0.55)*0.008);
        if(desireA>0.58&&mutual>0.50&&brainRand(fly)<chance){
          const witnessed=brainRand(fly)<0.10+candidate.traits.sociability*0.08;
          recordInfidelity(fly,candidate,partner,witnessed);
        }
      }
    }
    return;
  }

  if (fly.ageYears < 18 || fly.ageYears > 85) return;
  const candidate = nearestCompatiblePartner(fly);
  if (!candidate || candidate.partnerId) return;
  fly.flirtingWith = candidate.id;
  candidate.flirtingWith = fly.id;
  fly.excitement = clamp(fly.excitement + 9);
  candidate.excitement = clamp(candidate.excitement + 7);

  const desireA = romanceUtility(fly, candidate);
  const desireB = romanceUtility(candidate, fly);
  fly.brainDecision = `evaluating romance with ${candidate.id}`;
  fly.brainConfidence = desireA;
  candidate.brainDecision = `evaluating romance with ${fly.id}`;
  candidate.brainConfidence = desireB;

  if (rand() < 0.08 + Math.max(desireA, desireB) * 0.12) {
    emit("flirt", `${fly.id} and ${candidate.id} are flirting at ${location(fly.currentLocationId).name}.`, { flyId: fly.id, otherId: candidate.id, desireA, desireB });
  }

  if (desireA > 0.54 && desireB > 0.54 && rand() < 0.04 + ((desireA + desireB) / 2) * 0.09) {
    fly.partnerId = candidate.id;
    candidate.partnerId = fly.id;
    fly.affection = candidate.affection = randRange(45, 72);
    fly.relationshipTrust=candidate.relationshipTrust=randRange(58,82);
    fly.jealousy=candidate.jealousy=0;
    fly.relationshipSince = candidate.relationshipSince = gameYears();

    const waitPreference = (person, other) => {
      const approach = neuralDrive(person, "approachDrive");
      const avoid = neuralDrive(person, "avoidDrive");
      const social = neuralDrive(person, "socialDrive");
      const rest = neuralDrive(person, "restDrive");
      const security = clamp((person.money + person.savings - person.debt) / 4000, 0, 1);
      const patience = person.brain.plasticity.persistence;
      const risk = person.traits.risk;
      const familyDrive = clamp(
        person.traits.empathy * 0.18 +
        person.traits.fertility * 0.17 +
        social * 0.16 +
        approach * 0.15 +
        security * 0.12 +
        person.happiness / 100 * 0.10 -
        avoid * 0.15 -
        person.stress / 100 * 0.10,
        0,
        1,
      );
      const baseWait = 0.06 + patience * 0.42 + (1 - risk) * 0.18 + (1 - familyDrive) * 0.42 + rest * 0.08;
      return clamp(baseWait + brainRange(person, -0.06, 0.10), 0.03, 1.15);
    };
    fly.familyWaitYears = waitPreference(fly, candidate);
    candidate.familyWaitYears = waitPreference(candidate, fly);
    fly.familyReadiness = candidate.familyReadiness = 0;
    fly.flirtingWith = candidate.flirtingWith = null;
    fly.happiness = clamp(fly.happiness + 15);
    candidate.happiness = clamp(candidate.happiness + 15);
    fly.loneliness = clamp(fly.loneliness - 30);
    candidate.loneliness = clamp(candidate.loneliness - 30);
    fly.brainDecision = `chose relationship with ${candidate.id}`;
    candidate.brainDecision = `chose relationship with ${fly.id}`;
    brainRemember(fly,'partnered',{partnerId:candidate.id,locationId:fly.currentLocationId});
    brainRemember(candidate,'partnered',{partnerId:fly.id,locationId:candidate.currentLocationId});
    emit("relationship", `${fly.id} and ${candidate.id} mutually chose a relationship.`, { flyId: fly.id, partnerId: candidate.id, desireA, desireB });
  } else if ((desireA < 0.38 || desireB < 0.38) && rand() < 0.18) {
    fly.flirtingWith = null;
    candidate.flirtingWith = null;
    fly.brainDecision = `did not choose relationship with ${candidate.id}`;
    candidate.brainDecision = `did not choose relationship with ${fly.id}`;
    emit("romance_rejected", `${fly.id} and ${candidate.id} did not mutually choose a relationship.`, { flyId: fly.id, otherId: candidate.id, desireA, desireB });
  }
}

function reproduction(fly) {
  if (!fly.alive || fly.traveling || fly.sleeping || fly.sex !== "F" || fly.pregnancyDueAt) return;
  if (!fly.partnerId || fly.ageYears < 18 || fly.ageYears > 52) return;
  const partner = state.flies.find((f) => f.id === fly.partnerId && f.alive);
  if (!partner || partner.traveling || partner.sleeping || partner.householdId!==fly.householdId || !fly.indoors || !partner.indoors || fly.currentLocationId!==fly.homeId || partner.currentLocationId!==partner.homeId || related(fly,partner) || partner.sex !== "M" || partner.ageYears < 18 || partner.ageYears > 75) return;
  if (state.flies.filter((f) => f.alive).length >= MAX_POPULATION) return;

  const relationshipYears = Math.max(0, gameYears() - Number(fly.relationshipSince ?? gameYears()));
  const waitA = Number(fly.familyWaitYears ?? 0.25);
  const waitB = Number(partner.familyWaitYears ?? 0.25);
  const mutualWait = Math.max(waitA, waitB);

  const financialSecurity = clamp(
    ((fly.money + fly.savings - fly.debt) + (partner.money + partner.savings - partner.debt) + 1000) / 6500,
    0,
    1,
  );
  const housingSecurity = (fly.ownsHome || partner.ownsHome) ? 1 : 0.35;
  const affection = clamp((fly.affection + partner.affection) / 200, 0, 1);
  const health = clamp((fly.health + partner.health) / 200, 0, 1);
  const stressPenalty = clamp((fly.stress + partner.stress) / 200, 0, 1);
  const fertility = clamp((fly.traits.fertility + partner.traits.fertility) / 2, 0, 1);

  const neuralA =
    neuralDrive(fly, "socialDrive") * 0.24 +
    neuralDrive(fly, "approachDrive") * 0.22 -
    neuralDrive(fly, "avoidDrive") * 0.24 +
    neuralDrive(fly, "restDrive") * 0.05;
  const neuralB =
    neuralDrive(partner, "socialDrive") * 0.24 +
    neuralDrive(partner, "approachDrive") * 0.22 -
    neuralDrive(partner, "avoidDrive") * 0.24 +
    neuralDrive(partner, "restDrive") * 0.05;

  const timeMaturity = clamp(relationshipYears / Math.max(0.03, mutualWait), 0, 1.4);
  const readinessA = clamp(
    timeMaturity * 0.24 +
    affection * 0.20 +
    financialSecurity * 0.12 +
    housingSecurity * 0.07 +
    health * 0.10 +
    fertility * 0.08 +
    neuralA -
    stressPenalty * 0.16 -
    fly.children.length * 0.04,
    0,
    1,
  );
  const readinessB = clamp(
    timeMaturity * 0.24 +
    affection * 0.20 +
    financialSecurity * 0.12 +
    housingSecurity * 0.07 +
    health * 0.10 +
    fertility * 0.08 +
    neuralB -
    stressPenalty * 0.16 -
    partner.children.length * 0.04,
    0,
    1,
  );

  fly.familyReadiness = readinessA;
  partner.familyReadiness = readinessB;

  if (relationshipYears < mutualWait || readinessA < 0.58 || readinessB < 0.58) return;
  if (fly.health < 42 || partner.health < 42 || fly.stress > 88 || partner.stress > 88) return;

  fly.brainDecision = `considering a child with ${partner.id}`;
  partner.brainDecision = `considering a child with ${fly.id}`;
  fly.brainConfidence = readinessA;
  partner.brainConfidence = readinessB;

  const conceptionChance =
    0.00016 *
    (0.45 + fertility) *
    (0.50 + (readinessA + readinessB) / 2) *
    (0.65 + Math.min(0.7, relationshipYears));

  if (brainRand(fly) < (fly.nativeGeography?libertyElapsedProbability(conceptionChance,activeGameStepSeconds):conceptionChance) && brainRand(partner) < 0.55 + readinessB * 0.35) {
    fly.pregnancyBy = partner.id;
    fly.pregnancyDueAt = gameYears() + 0.72;
    brainRemember(fly, "family_decision", {
      partnerId: partner.id,
      relationshipYears,
      waitYears: mutualWait,
      readiness: readinessA,
    });
    brainRemember(partner, "family_decision", {
      partnerId: fly.id,
      relationshipYears,
      waitYears: mutualWait,
      readiness: readinessB,
    });
    emit("pregnancy", `${fly.id} and ${partner.id} mutually chose to start a family after ${relationshipYears.toFixed(2)} relationship years.`, {
      flyId: fly.id,
      partnerId: partner.id,
      relationshipYears,
      mutualWait,
      readinessA,
      readinessB,
    });
  }
}

function completePregnancy(fly) {
  if (!fly.pregnancyDueAt || gameYears() < fly.pregnancyDueAt) return;
  if(fly.nativeGeography&&!nativeGeographyFor(fly).hasHomeCapacity(state,fly,1))return;
  const father = state.flies.find((f) => f.id === fly.pregnancyBy);
  fly.pregnancyDueAt = null;
  const fatherId = fly.pregnancyBy;
  fly.pregnancyBy = null;
  if (!father || state.flies.filter((f) => f.alive).length >= MAX_POPULATION) return;

  const litter = rand() < 0.14 ? 2 : 1;
  for (let i = 0; i < litter && state.flies.filter((f) => f.alive).length < MAX_POPULATION; i += 1) {
    if(fly.nativeGeography&&!nativeGeographyFor(fly).hasHomeCapacity(state,fly,1))break;
    const child = createFly(state.flies.length, [fly, father]);
    if(fly.nativeGeography){child.money=0;child.savings=0;}
    inheritHousehold(child, fly);
    child.lifeSkillsOnboarding=true;
    state.flies.push(child);
    if(fly.nativeGeography){const result=residentGeography.migrate(state);if(!child.nativeGeography||result.unmapped.length)throw Error('New child has no source residence');}
    fly.children.push(child.id);
    father.children.push(child.id);
    brainRemember(fly,'child_born',{otherId:child.id,locationId:fly.currentLocationId});
    if(father.alive)brainRemember(father,'child_born',{otherId:child.id,locationId:father.currentLocationId});
    state.births += 1;
    payBirthGrant(child, fly);
    state.generation = Math.max(state.generation, child.generation);
    emit("birth", `${child.id} / ${child.brain.id} was born to ${fly.id} and ${fatherId} with a new independent brain instance.`, {
      childId: child.id,
      childBrainId: child.brain.id,
      motherId: fly.id,
      fatherId,
      parentBrainIds: child.brain.lineage.parentBrainIds,
    });
  }
}

function mentalHealthAndMortality(fly) {
  if (!fly.alive) return;
  const elapsed=fly.nativeGeography?libertyPhysiologySteps(activeGameStepSeconds):1;
  const chance=p=>fly.nativeGeography?libertyElapsedProbability(Math.min(1,Math.max(0,p)),activeGameStepSeconds):p;
  const oldStress = fly.stress;
  const support = (fly.partnerId ? 22 : 0) + Math.min(25, fly.friends.length * 4);
  const debtPressure = Math.min(25, fly.debt / 80);
  const unemploymentPressure = fly.kind!=='visitor' && !fly.jobId && fly.ageYears >= 18 && fly.ageYears <= 70 ? 5 : 0;

  fly.stress = clamp(
    fly.stress +
    (fly.hunger * 0.0016 +
    debtPressure * 0.003 +
    unemploymentPressure * 0.002 -
    fly.traits.resilience * 0.07 -
    support * 0.002)*elapsed,
  );
  fly.happiness = clamp(
    fly.happiness +
    ((fly.partnerId ? 0.025 : -0.01) +
    fly.excitement * 0.0004 -
    fly.stress * 0.0007 -
    fly.loneliness * 0.0005)*elapsed,
  );
  fly.loneliness = clamp(fly.loneliness + ((fly.partnerId ? -0.03 : 0.018) - fly.traits.sociability * 0.008)*elapsed);
  fly.excitement = clamp(fly.excitement - 0.02*elapsed);

  fly.mentalHealthCrisis = fly.stress > 92 && fly.happiness < 12 && fly.loneliness > 70;

  if (fly.mentalHealthCrisis && rand() < chance(0.000006) && fly.traits.resilience < 0.55 && support < 18) {
    fly.alive = false;
    fly.causeOfDeath = "suicide";
    if(fly.kind!=='visitor')state.deaths += 1;
    emit("death", `${fly.id} died after a severe mental-health crisis.`, { flyId: fly.id, cause: "suicide" });
    return;
  }

  const riskAge=fly.ageYears+Number(fly.environmentalAgePenalty||0);
  const ageRisk = riskAge > 82 ? (riskAge - 82) * 0.000004 : 0;
  const healthRisk = fly.health < 25 ? (25 - fly.health) * 0.000006 : 0;
  if (riskAge >= 100 || rand() < chance(ageRisk + healthRisk)) {
    fly.alive = false;
    fly.causeOfDeath = riskAge >= 100 ? "old age" : "natural causes";
    if(fly.kind!=='visitor')state.deaths += 1;
    emit("death", `${fly.id} died at age ${fly.ageYears.toFixed(1)}.`, { flyId: fly.id, cause: fly.causeOfDeath });
    return;
  }

  const danger = weatherDanger();
  if (fly.traveling && danger > 0.35 && fly.transitMode !== "metro") {
    const exposure =
      fly.transitMode === "car" ? 0.22 :
      fly.transitMode === "scooter" ? 1.0 : 0.72;
    const weatherAccidentRisk = danger * exposure * 0.0000055;
    if (brainRand(fly) < chance(weatherAccidentRisk)) {
      const severe = brainRand(fly) < 0.08 + danger * 0.16 + fly.traits.risk * 0.08;
      if (severe) {
        fly.alive = false;
        fly.causeOfDeath = state.weather?.condition === "thunderstorm"
          ? "storm accident"
          : "weather-related accident";
        if(fly.kind!=='visitor')state.deaths += 1;
        emit("weather_death", `${fly.id} died in a ${weatherLabel()} travel accident.`, {
          flyId: fly.id,
          cause: fly.causeOfDeath,
          weather: state.weather,
        });
        return;
      }
      fly.health = clamp(fly.health - brainRange(fly, 12, 38));
      fly.stress = clamp(fly.stress + 18);
      startJourney(fly,{id:"hospital-central",action:"seeking emergency care"});
      emit("weather_injury", `${fly.id} was injured while traveling in ${weatherLabel()}.`, {
        flyId: fly.id,
        weather: state.weather,
      });
    }
  }

  if ((Math.abs(fly.vx) + Math.abs(fly.vz)) > 0.02) {
    const trafficRisk = fly.vehicle ? 0.0000035 : 0.0000008;
    const stressRisk = fly.stress > 80 ? 0.0000012 : 0;
    if (rand() < chance(trafficRisk + stressRisk)) {
      if (rand() < 0.18 + fly.traits.risk * 0.12) {
        fly.alive = false;
        fly.causeOfDeath = "traffic accident";
        if(fly.kind!=='visitor')state.deaths += 1;
        emit("accident", `${fly.id} died in a traffic accident.`, { flyId: fly.id, cause: "traffic accident" });
        return;
      }
      fly.health = clamp(fly.health - randRange(18, 48));
      fly.stress = clamp(fly.stress + 20);
      startJourney(fly,{id:"clinic",action:"seeking emergency care"});
      fly.action = "injured";
      emit("accident", `${fly.id} was injured in a traffic accident.`, { flyId: fly.id });
    }
  }

  if (oldStress < 90 && fly.stress >= 90 && rand() < 0.1) {
    emit("crisis", `${fly.id} entered a severe stress crisis.`, { flyId: fly.id, stress: fly.stress });
  }
}

function regulateEmotions(fly, clock) {
  const elapsed=fly.nativeGeography?libertyPhysiologySteps(activeGameStepSeconds):1;
  const blend=alpha=>fly.nativeGeography?libertyElapsedProbability(alpha,activeGameStepSeconds):alpha;
  // Happiness is slow-moving life satisfaction; stress is acute pressure.
  // They may coexist, but sustained 100/100 states are intentionally unstable.
  const atHome = fly.currentLocationId === fly.homeId && !fly.traveling;
  const partnered = fly.partnerId ? 1 : 0;
  const debtPressure = Math.min(24, Math.max(0, Number(fly.debt || 0)) / Math.max(120, Number(fly.money || 0) + Number(fly.savings || 0) + 120) * 28);
  const healthPressure = Math.max(0, 72 - Number(fly.health || 0)) * 0.24;
  const deprivation =
    Number(fly.hunger || 0) * 0.11 +
    Number(fly.thirst || 0) * 0.07 +
    Number(fly.sleepDebt || 0) * 0.20 +
    Number(fly.loneliness || 0) * 0.09;

  let stressTarget =
    9 +
    deprivation +
    healthPressure +
    debtPressure +
    weatherDanger() * 13 -
    Number(fly.traits?.resilience || 0.5) * 12 -
    (atHome ? 4 : 0) -
    (fly.sleeping ? 9 : 0) -
    Math.max(0, Number(fly.happiness || 0) - 65) * 0.075;
  stressTarget = clamp(stressTarget, 0, 94);

  let happinessTarget =
    38 +
    Number(fly.traits?.resilience || 0.5) * 17 +
    Number(fly.traits?.empathy || 0.5) * 4 +
    partnered * 5 +
    Number(fly.health || 0) * 0.10 -
    Number(fly.loneliness || 0) * 0.15 -
    Number(fly.hunger || 0) * 0.10 -
    Number(fly.sleepDebt || 0) * 0.11 -
    Number(fly.stress || 0) * 0.25;
  happinessTarget = clamp(happinessTarget, 4, 92);

  // Mean-revert gently so events still matter, but saturated values do not stay forever.
  fly.stress = clamp(Number(fly.stress || 0) + (stressTarget - Number(fly.stress || 0)) * blend(0.006));
  fly.happiness = clamp(Number(fly.happiness || 0) + (happinessTarget - Number(fly.happiness || 0)) * blend(0.0045));

  // Severe stress and maximum happiness can happen briefly, but not remain locked together.
  // Excess positive arousal is represented as excitement instead of 100/100 stress+happiness.
  if (fly.stress > 80) {
    const happinessCeiling = 100 - (fly.stress - 80) * 0.75;
    if (fly.happiness > happinessCeiling) {
      const excess = fly.happiness - happinessCeiling;
      const transfer = Math.min(excess, (0.32 + excess * 0.08)*elapsed);
      fly.happiness = clamp(fly.happiness - transfer);
      fly.excitement = clamp(Number(fly.excitement || 0) + transfer * 0.42);
    }
  }

  if (fly.happiness > 82 && fly.stress > 55 && !fly.mentalHealthCrisis) {
    fly.stress = clamp(fly.stress - (fly.happiness - 82) * 0.0025 * (0.6 + Number(fly.traits?.resilience || 0.5))*elapsed);
  }

  fly.emotionalValence = clamp((fly.happiness - fly.stress) / 100, -1, 1);
  fly.emotionalArousal = clamp((Number(fly.excitement || 0) * 0.55 + fly.stress * 0.45) / 100, 0, 1);
}

function parkRoamTarget(fly,park=PARK){
  // Brain-driven park roaming may cross grass/meadows; lakes and structures remain blocked.
  for(let attempt=0;attempt<14;attempt++){
    const x=park.x-park.w/2+7+brainRand(fly)*(park.w-14);
    const z=park.z-park.d/2+7+brainRand(fly)*(park.d-14);
    if(!blocked({x,z}))return{x,z,y:1.1};
  }
  return{x:park.x,z:park.z,y:1.1};
}

function maybeRoamInsidePark(fly){
 if(libertyHandoverHolding(state,fly))return false;
  if(!fly.alive||fly.traveling||fly.socialTask||!['park','airport-park'].includes(fly.currentLocationId)||fly.wheelRideUntil>state.simulationAgeSeconds)return false;
  if(state.simulationAgeSeconds-Number(fly.lastParkRoamAt||0)<480)return false;
  const locationId=fly.currentLocationId,park=locationId==='airport-park'?AIRPORT_PARK:PARK;
  if(!contains(park,fly)||economicCountryAt(fly)!==economicCountryAt(park)||fly.sleeping||fly.recoveringEnergy||Number(fly.energy??100)<25||Number(fly.hunger||0)>70||Number(fly.thirst||0)>75)return false;
  const target=parkRoamTarget(fly,park);
  const route=buildPedestrianRoute({x:fly.x,z:fly.z},target);
  if(route.length<2)return false;
  fly.lastParkRoamAt=state.simulationAgeSeconds;
  fly.routeWaypoints=route.map((p)=>({...p,y:1.1,mode:"walk",stage:"park-roam"}));
  fly.routeIndex=0;fly.targetX=fly.routeWaypoints[0].x;fly.targetZ=fly.routeWaypoints[0].z;
  fly.finalTargetX=target.x;fly.finalTargetZ=target.z;fly.targetLocationId=locationId;
  fly.pendingAction=fly.action&&fly.action!=="idle"?fly.action:"strolling through Central Park";
  fly.action=locationId==='airport-park'?'strolling through Airport Gardens Park':'strolling through Central Park';fly.traveling=true;fly.transitMode="walk";fly.transitStage="park-roam";
  fly.travelStartedAt=state.simulationAgeSeconds;fly.travelLastDistance=Math.hypot(fly.targetX-fly.x,fly.targetZ-fly.z);fly.travelStuckTicks=0;fly.travelGoalId=locationId;
  return true;
}

function needsAndActivities(fly, clock=gameClock(), gameSeconds=activeGameStepSeconds) {
  if(!fly.nativeGeography)applyDistrictExposure(fly,state,DAYS_PER_YEAR);
  const elapsed=fly.nativeGeography?libertyPhysiologySteps(gameSeconds):Math.max(0,gameSeconds)/GAME_SECONDS_PER_REAL_SECOND;
  const chance=p=>fly.nativeGeography?libertyElapsedProbability(Math.min(1,Math.max(0,p)),gameSeconds):p;
  fly.hunger = clamp(fly.hunger + 0.055*elapsed);
  fly.thirst = clamp(fly.thirst + 0.082*elapsed);
  fly.caffeine = clamp(fly.caffeine - 0.075*elapsed);
  const atHome = fly.currentLocationId === fly.homeId && !fly.traveling;
  const sleeping = Boolean(!fly.traveling && fly.indoors && (fly.action==="sleeping"&&atHome||fly.action==="resting indoors"&&fly.recoveringEnergy));
  fly.sleeping = sleeping;

  if (sleeping) {
    fly.energy = clamp(fly.energy + 0.25*elapsed);
    fly.sleepDebt = clamp(fly.sleepDebt - 0.22*elapsed);
    fly.stress = clamp(fly.stress - 0.045*elapsed);
    fly.excitement = clamp(fly.excitement - 0.055*elapsed);
  } else {
    const caffeineBoost = Math.min(0.04, fly.caffeine * 0.00055);
    fly.energy = clamp(fly.energy + (-0.043 + caffeineBoost)*elapsed);
    const late = clock.hour >= 23 || clock.hour < 5;
    fly.sleepDebt = clamp(fly.sleepDebt + (late ? 0.035 : 0.006)*elapsed);
  }

  if (fly.thirst > 85) {
    fly.energy = clamp(fly.energy - 0.05*elapsed);
    fly.stress = clamp(fly.stress + 0.045*elapsed);
    fly.health = clamp(fly.health - 0.012*elapsed);
  }

  if(fly.traveling)return;
  if(fly.nativeGeography&&!nativeGeographyFor(fly).isAtLocation(fly.currentLocationId,fly))return;
  if(!fly.nativeGeography&&['park','airport-park'].includes(fly.currentLocationId)&&maybeRoamInsidePark(fly))return;
  // Tap water is free in homes, indoor public places and park fountains.
  if(fly.thirst>35&&(fly.indoors||atHome||['park','airport-park'].includes(fly.currentLocationId))){
    fly.thirst=clamp(fly.thirst-55);fly.stress=clamp(fly.stress-2);
    if(fly.currentLocationId==="tea-house")fly.action="drinking tea and water";
  }
  const foodPlaces=['market','grocery','bakery','restaurant','night-market','riverside-market','north-market','north-restaurant','island-market','island-restaurant'];
  const nativeSite=fly.nativeGeography?nativeGeographyFor(fly).resolve(fly.currentLocationId,fly):null,nativeOpen=nativeSite?libertySiteOpen(nativeSite,clock):false,nativeFood=Boolean(nativeOpen&&nativeSite?.purpose==='food');
  if(!fly.traveling&&fly.hunger>40&&(!fly.nativeGeography||nativeFood)&&purchaseHospitalityMeal(state,fly,fly.currentLocationId)){
    brainRemember(fly,'resident_restaurant_meal',{locationId:fly.currentLocationId});
    if(fly.nativeGeography&&fly.kind==='visitor'){fly.nativeGeography.mealsConsumed=Number(fly.nativeGeography.mealsConsumed||0)+1;fly.nativeGeography.lastMealSiteId=nativeSite.id;fly.nativeGeography.lastMealAt=state.simulationAgeSeconds;}
  }
  const workLocation=fly.internationalWork?.locationId||(fly.businessEmployeeOf?state.enterprises?.[fly.businessEmployeeOf]?.locationId:JOBS.find(j=>j.id===fly.jobId)?.locationId);
  const workplaceMeal=String(fly.action||'').startsWith('working')&&fly.currentLocationId===workLocation&&(fly.nativeGeography||!urbanWorld.isUnavailable(workLocation,fly))&&(fly.indoors||workLocation==='power');
  const nativeGuest=Boolean(fly.nativeGeography&&fly.kind==='visitor'),guestReserve=nativeGuest?Math.max(0,Number(fly.returnFareReserve||0)):0;
  const physicallyAtFood=!fly.nativeGeography||nativeFood;
  // A metro journey can outlast the lunch window. Honor its dining intention
  // on physical arrival rather than requiring the window to remain open.
  const scheduledGuestMeal=nativeGuest&&nativeFood&&fly.action==='getting a meal'&&fly.hunger>15&&(!Number.isFinite(fly.nativeGeography.lastMealAt)||state.simulationAgeSeconds-fly.nativeGeography.lastMealAt>=3*3600);
  if(physicallyAtFood&&(nativeFood||foodPlaces.includes(fly.currentLocationId)||atHome||fly.action==='sheltering from bad weather'||fly.action==='temporary disaster shelter'||workplaceMeal)&&(fly.hunger>45||scheduledGuestMeal)){
    const countryId=financialLocationCountry(fly.currentLocationId,fly),vendorId=nativeFood?(state.businesses[fly.currentLocationId]&&foodPlaces.includes(fly.currentLocationId)?fly.currentLocationId:'market'):foodPlaces.includes(fly.currentLocationId)?fly.currentLocationId:countryId==='north-city'?'north-market':countryId==='hawaii'?'island-market':'market';
    const business=state.businesses[vendorId];
    if(countryId==='hansdrex'&&business&&Number(business.inventory||0)<1)restockEssentials();
    if(business&&Number(business.inventory||0)>=1){
      const price=!fly.nativeGeography&&districtAt(fly)==='west'?.065:.1;
      let paid=nativeGuest?(fly.money>=4+guestReserve?4:0):Math.min(price,Math.max(0,fly.money)),subsidy=nativeGuest?0:4-paid;
      const funded=nativeGuest?false:fundPublicPayment(subsidy,countryId);
      if(!nativeGuest&&!funded&&Number(fly.money||0)>=4){paid=4;subsidy=0;}
      if(funded||paid===4){
        if(paid>0)spend(fly,paid,business);
        business.cash=Number(business.cash||0)+subsidy;ensureWelfare().foodSubsidies+=subsidy;
        business.inventory-=1;
        if(nativeFood){const activity=state.libertyFacilities.activity[nativeSite.id]||={workSeconds:0,lastWorkAt:null};activity.mealsServed=Number(activity.mealsServed||0)+1;activity.customerPayments=Number(activity.customerPayments||0)+paid;activity.foodSubsidies=Number(activity.foodSubsidies||0)+subsidy;activity.foodFinanceContractId=vendorId;activity.lastMealAt=state.simulationAgeSeconds;}
        if(nativeGuest){fly.nativeGeography.mealsConsumed=Number(fly.nativeGeography.mealsConsumed||0)+1;fly.nativeGeography.lastMealSiteId=nativeSite.id;fly.nativeGeography.lastMealAt=state.simulationAgeSeconds;brainRemember(fly,'source_visitor_meal',{physicalLocationId:nativeSite.id,price:paid});}
        fly.hunger=clamp(fly.hunger-60);fly.thirst=clamp(fly.thirst-30);fly.happiness=clamp(fly.happiness+2);
      }
    }
  }
  if(nativeOpen&&nativeSite.purpose==='shopping'&&fly.action==='shopping'&&(!Number.isFinite(fly.nativeGeography.lastShoppingAt)||state.simulationAgeSeconds-fly.nativeGeography.lastShoppingAt>=21600)){
    const merchant=state.businesses['corner-shop'],price=Number(merchant?.price);
    if(merchant&&Number(merchant.inventory)>=1&&price>0&&Number.isFinite(price)&&fly.money>=price+guestReserve&&spend(fly,price,merchant)){
      merchant.inventory--;fly.nativeGeography.lastShoppingAt=state.simulationAgeSeconds;fly.nativeGeography.lastShoppingSiteId=nativeSite.id;fly.possessions||={};fly.possessions.generalGoods=Number(fly.possessions.generalGoods||0)+1;fly.happiness=clamp(fly.happiness+3);fly.stress=clamp(fly.stress-1);
      const activity=state.libertyFacilities.activity[nativeSite.id]||={workSeconds:0,lastWorkAt:null};activity.goodsSold=Number(activity.goodsSold||0)+1;activity.customerPayments=Number(activity.customerPayments||0)+price;activity.retailFinanceContractId='corner-shop';activity.lastSaleAt=state.simulationAgeSeconds;
      brainRemember(fly,'source_shop_purchase',{physicalLocationId:nativeSite.id,financialContractId:'corner-shop',price});
    }
  }
  if(fly.indoors&&fly.hunger<55&&fly.thirst<55&&fly.stress<80){
    fly.health=clamp(fly.health+(sleeping?0.025:0.008)*elapsed);
  }

  if ((!fly.nativeGeography||nativeOpen)&&["cafe","riverside-cafe"].includes(fly.currentLocationId) && fly.action === "drinking Hansdrex coffee" &&
      state.simulationAgeSeconds - fly.lastCoffeeAt > 2700 && fly.money >= 5) {
    const cafe=state.businesses[fly.currentLocationId],cost=(cafe?.price||5)*(fly.nativeGeography?1:districtProfile(fly).food);
    if(!spend(fly,cost,cafe))return;
    fly.caffeine = clamp(fly.caffeine + 58);
    fly.energy = clamp(fly.energy + 16);
    fly.excitement = clamp(fly.excitement + 8);
    fly.thirst = clamp(fly.thirst - 24);
    fly.stress = clamp(fly.stress - 2);
    fly.lastCoffeeAt = state.simulationAgeSeconds;


    if (clock.hour >= 18 || clock.hour < 4) {
      fly.sleepDebt = clamp(fly.sleepDebt + 9);
      fly.stress = clamp(fly.stress + 1.5);
    }
    brainRemember(fly, "coffee", { hour: clock.hour, caffeine: fly.caffeine, cost });
  }

  if ((fly.nativeGeography?nativeOpen&&nativeSite.purpose==='health':["hospital-central","hospital-east","clinic","riverside-clinic"].includes(fly.currentLocationId)) &&
      (fly.health < 78 || fly.illness) && fly.money >= 12 && brainRand(fly) < chance(0.055)) {
    const clinician=state.flies.some(f=>f.alive&&!f.traveling&&!f.sleeping&&(fly.nativeGeography?f.id!==fly.id&&/^working|treating/.test(f.action||''):f.currentLocationId===fly.currentLocationId)&&samePhysicalVenue(fly,f)&&Number(f.professionSkills?.medicine||0)>.5);
    if(!clinician)return;
    const cost = fly.currentLocationId.startsWith("hospital") ? 26 : 12;
    if(!spend(fly,cost,state.businesses[fly.currentLocationId]||state.treasury))return;
    fly.health = clamp(fly.health + brainRange(fly, 10, 26));
    fly.stress = clamp(fly.stress - 10);
    fly.illness = brainRand(fly) < 0.82 ? null : fly.illness;
  }

  if (!fly.illness && fly.health < 82 && brainRand(fly) < chance(0.00022 + fly.sleepDebt * 0.0000025)) {
    fly.illness = brainRand(fly) < 0.55 ? "viral fatigue" : "respiratory illness";
    fly.sickDays += 1;
    fly.stress = clamp(fly.stress + 8);
    fly.energy = clamp(fly.energy - 10);
    emit("illness", `${fly.id} became ill with ${fly.illness}.`, { flyId: fly.id, illness: fly.illness });
  }

  if (fly.currentLocationId === "gym" && fly.action === "exercising") {
    fly.stress = clamp(fly.stress - 0.22*elapsed);
    fly.health = clamp(fly.health + 0.025*elapsed);
    fly.energy = clamp(fly.energy - 0.06*elapsed);
    fly.thirst = clamp(fly.thirst + 0.09*elapsed);
  }

  if (location(fly.currentLocationId).type === "nightlife" && nightlifeOpen(clock) && !fly.action.startsWith("working")) {
    if(fly.currentLocationId==="rooftop"&&!state.flies.some(f=>f.alive&&!f.traveling&&f.currentLocationId==="rooftop"&&f.jobId==="rooftop"))return;
    if (state.simulationAgeSeconds - fly.lastLeisureAt > 1800 && fly.money >= 4) {
      const place = state.businesses?.[fly.currentLocationId];
      const spend = (place?.price || brainRange(fly, 4, 10))*(fly.nativeGeography?1:districtProfile(fly).food);
      if(fly.money<spend)return;
      fly.money-=spend;fly.expensesLifetime+=spend;
      fly.stress = clamp(fly.stress - brainRange(fly, 5, 12));
      fly.happiness = clamp(fly.happiness + brainRange(fly, 4, 10));
      fly.excitement = clamp(fly.excitement + brainRange(fly, 7, 16));
      fly.loneliness = clamp(fly.loneliness - brainRange(fly, 4, 12));
      fly.energy = clamp(fly.energy - brainRange(fly, 3, 8));
      fly.sleepDebt = clamp(fly.sleepDebt + brainRange(fly, 2, 7));
      fly.lastLeisureAt = state.simulationAgeSeconds;
      (place||state.treasury).cash+=spend;
      state.totalTransactions += 1;
    }
  }

  if (['park','airport-park'].includes(fly.currentLocationId)) {
    const sunset = sunsetQuality();
    fly.stress = clamp(fly.stress - (sunset > 0.48 ? 0.24 : 0.18)*elapsed);
    fly.excitement = clamp(fly.excitement + (sunset > 0.48 ? 0.09 : 0.015)*elapsed);
    fly.happiness = clamp(fly.happiness + 0.055*elapsed);
    fly.loneliness=clamp(fly.loneliness-0.035*elapsed);
  }
  if (["cafe","riverside-cafe"].includes(fly.currentLocationId)) {
    fly.loneliness = clamp(fly.loneliness - 0.04*elapsed);
    fly.happiness = clamp(fly.happiness + 0.025*elapsed);
  }
  if (fly.smoking && fly.action === "smoke break") {
    fly.stress = clamp(fly.stress - 0.16*elapsed);
    fly.health = clamp(fly.health - 0.018*elapsed);
  }
}

function spend(fly,amount,recipient) {
 if(!Number.isFinite(amount)||amount<0||fly.money<amount||!recipient)return false;
 fly.money-=amount;recipient.cash=Number(recipient.cash||0)+amount;fly.expensesLifetime+=amount;state.totalTransactions++;return true;
}
function related(a,b){
 const ap=a.parents||[],bp=b.parents||[];
 return ap.includes(b.id)||bp.includes(a.id)||ap.some(id=>bp.includes(id));
}
function settleResidentEstate(f){
 if(f.alive||f.estateSettled)return;
 const heir=state.flies.find(h=>h.alive&&(h.id===f.partnerId||(f.children||[]).includes(h.id)));
 const estate=Math.max(0,Number(f.money||0))+Math.max(0,Number(f.savings||0));
 if(heir)heir.savings=Number(heir.savings||0)+estate;else state.treasury.cash+=estate;
 f.money=f.savings=0;f.estateSettled=true;
}
function maintainHouseholds(){
 for(const hh of Object.values(state.housing.households)){
   hh.members=hh.members.filter(id=>state.flies.some(f=>f.id===id&&f.alive));
   if(!hh.members.length){releaseHousingUnit(hh);delete state.housing.households[hh.id];}
 }
 for(const f of state.flies){
  settleResidentEstate(f);
  if(f.alive&&f.partnerId&&!state.flies.some(p=>p.id===f.partnerId&&p.alive)){
    const partner=state.flies.find(p=>p.id===f.partnerId);
    if(partner?.alive===false&&!partner.migratedOut||state.ancestors?.[f.partnerId])brainRemember(f,'lost_partner',{partnerId:f.partnerId,locationId:f.currentLocationId});
    f.partnerId=null;f.relationshipSince=null;f.affection=0;
  }
  if(!f.alive||!f.partnerId||f.id>f.partnerId||f.affection<55||f.traveling)continue;
  const partner=state.flies.find(p=>p.id===f.partnerId&&p.alive);
  if(!partner||partner.traveling||partner.householdId===f.householdId||gameYears()-Number(f.relationshipSince??gameYears())<.03)continue;
  const home=state.housing.households[f.householdId],old=state.housing.households[partner.householdId];
  if(!home||!old||old.members.length>1||partner.ownsHome||partner.homeDistrict==='riverside'&&home.homeX<480||f.nativeGeography||partner.nativeGeography)continue;
  old.members=old.members.filter(id=>id!==partner.id);releaseHousingUnit(old);delete state.housing.households[old.id];
  home.members.push(partner.id);partner.householdId=home.id;partner.housingUnitId=home.unitId;partner.housingType=home.housingType;partner.homeId=f.homeId;partner.homeX=home.homeX;partner.homeZ=home.homeZ;partner.actionUntil=0;
  emit("household",`${f.id} and ${partner.id} chose to share a home.`,{householdId:home.id});
 }
}

function riversideApartment(){
  return state.housing?.apartmentBlocks?.filter(b=>!b.luxury&&b.x>480&&apartmentHasVacancy(b)&&!urbanWorld.isUnavailable(b.id)).sort((a,b)=>occupiedHouseholdCount(a)-occupiedHouseholdCount(b))[0]||null;
}
function completeDistrictMove(f){
 const match=/^viewing a (north|west|main|europe) district apartment$/.exec(f.action||'');
 if(!match||f.traveling)return false;
 const district=match[1],viewId={north:'airport-gardens-homes',west:'west-gardens-homes',main:'apt-west',europe:'riverside-homes'}[district];
 const hh=state.housing.households[f.householdId];
 if(f.currentLocationId!==viewId||!hh||hh.members[0]!==f.id||f.ownsHome||hh.housingType!=='apartment')return false;
 const block=state.housing.apartmentBlocks.filter(b=>!b.luxury&&districtAt(b)===district&&apartmentHasVacancy(b)&&!urbanWorld.isUnavailable(b.id)).sort((a,b)=>a.rent-b.rent||occupiedHouseholdCount(a)-occupiedHouseholdCount(b))[0];
 if(!block||f.money+f.savings<block.rent*3+20)return false;
 const fee=Math.min(20,Math.max(0,f.money));if(fee&&!spend(f,fee,state.treasury))return false;
 const old=hh.unitId;releaseHousingUnit(hh);block.occupants||=[];block.occupants.push(hh.id);
 Object.assign(hh,{unitId:block.id,housingType:'apartment',homeX:block.x,homeZ:block.z,monthlyHousingCost:block.rent,propertyValue:0});
 for(const member of householdMembers(hh.id)){Object.assign(member,{homeId:housingHomeLocation(block),homeDistrict:district==='main'?'central':district==='europe'?'riverside':district,housingUnitId:block.id,homeX:block.x,homeZ:block.z,housingType:'apartment',actionUntil:0});brainRemember(member,'household_moved',{from:old,to:block.id,district,reason:'cost, commute and environmental preferences'});}
 if(f.indoors){Object.assign(f,entrance(f));f.indoors=false;}f.actionUntil=0;
 startJourney(f,{id:f.homeId,action:'moving into a district apartment'});
 emit('household_moved',`${f.id} chose a home in ${DISTRICT_PROFILES[district].name}.`,{flyId:f.id,buildingId:block.id,district});return true;
}
function completeRiversideMove(f){
  if(f.traveling||f.action!=='viewing a Riverside apartment'||f.currentLocationId!=='riverside-homes')return false;
  const hh=state.housing?.households?.[f.householdId],block=riversideApartment();
  if(!hh||hh.housingType!=='apartment'||f.ownsHome||!block||f.homeX>480||hh.members[0]!==f.id)return false;
  const old=hh.unitId;releaseHousingUnit(hh);block.occupants||=[];block.occupants.push(hh.id);
  Object.assign(hh,{unitId:block.id,housingType:'apartment',homeX:block.x,homeZ:block.z,monthlyHousingCost:block.rent,propertyValue:0});
  for(const member of householdMembers(hh.id)){
    Object.assign(member,{homeId:'riverside-homes',homeX:block.x,homeZ:block.z,housingUnitId:block.id,housingType:'apartment'});
    brainRemember(member,'household_moved',{from:old,to:block.id,district:'Riverside'});
  }
  // The household chose a lease after physically viewing the district; walk to the actual unit.
  if(f.indoors){const door=entrance(f);f.x=door.x;f.z=door.z;}f.indoors=false;f.actionUntil=0;
  startJourney(f,{id:f.homeId,action:'moving into a Riverside apartment'});
  emit('household_move',`${hh.id} chose ${block.id} in Riverside; its members retain their wealth and jobs.`,{householdId:hh.id,from:old,to:block.id});
  return true;
}
function tickFly(fly, clock) {
  if(fly.nativeGeography)return fly.kind==='visitor'?tickNativeVisitor(fly,clock):tickNativeResident(fly,clock);
  if (!fly.alive) return;
  if(fly.health<=0){fly.alive=false;fly.causeOfDeath="fatal injuries or illness";state.deaths++;emit("death",`${fly.id} died after health reached zero.`,{flyId:fly.id});return;}
  fly.ageYears = ageOf(fly);
  if(libertyHandoverHolding(state,fly)){
   // Continue finite needs, on-site production/pay and mortality while this
   // resident waits briefly for the remaining paid services to finish.
   needsAndActivities(fly,clock);applyPowerEffects(fly,clock);productionAndRetail(fly,clock);payAndFinance(fly,clock);updateSocialClass(fly);completePregnancy(fly);mentalHealthAndMortality(fly);if(fly.alive)regulateEmotions(fly,clock);return;
  }
  if(fly.playerTaxi){
   if(fly.playerTaxi.expiresAt<=state.simulationAgeSeconds)fly.playerTaxi=null;
   else{fly.action=fly.playerTaxi.status==='aboard'?'passenger in player taxi':'waiting for player taxi';needsAndActivities(fly,clock);payAndFinance(fly,clock);mentalHealthAndMortality(fly);return;}
  }
  if(lawEnforcement(fly)) return;
  if(specialActivity(fly,clock)){finishSpecialActivity(fly,clock);return;}
  if(simulateParkWheel(fly))return;
  if(simulateIslandHoliday(fly,clock))return;
  if(simulateHeliTour(fly,clock)) return;
  ensureCognitiveProfile(fly);
  ensureProfessionalTraining(fly);
  const before = {
    happiness: fly.happiness,
    stress: fly.stress,
    hunger: fly.hunger,
    health: fly.health,
  };
  fly.ageYears = ageOf(fly);
  if (fly.ageYears < 18) {
    if(fly.businessEmployeeOf)fly.businessEmployeeOf=null;
    fly.jobId = null;
    fly.jobTitle = null;
    fly.wage = 0;
  } else if (!fly.jobId && !fly.businessId && !fly.businessEmployeeOf && !fly.facilityEmployment && fly.ageYears <= 75 && rand() < 0.00025 * (0.4 + fly.traits.ambition)) {
    const job = pick(JOBS.filter(j=>!j.publicOnly));
    fly.jobId = job.id;
    fly.jobTitle = job.title;
    fly.wage = job.wage;
    emit("job", `${fly.id} found work as a ${job.title}.`, { flyId: fly.id, job: job.title });
  }

  if (fly.ageYears > 75 && fly.jobId) {
    fly.jobId = null;
    fly.jobTitle = "retired";
    fly.wage = 0;
    emit("retirement", `${fly.id} retired at age ${fly.ageYears.toFixed(1)}.`, { flyId: fly.id });
  }

  // A committed station approach, staircase or transfer already leads to sheltered transit.
  // Replacing it with a ground route while elevated sends passengers back down on every shower.
  const committedMetro=fly.traveling&&fly.metroLineId&&(fly.routeWaypoints||[]).slice(fly.routeIndex||0).some(p=>p.mode==='metro'||p.stage?.startsWith('station-')||p.stage==='interchange-walk');
  if(!committedMetro&&!String(fly.pendingAction||'').startsWith('working as')&&!fly.roadDuty&&!fly.mobilityShopping&&fly.transitMode!=="car"&&!fly.onTrain&&!fly.heliPassenger&&!fly.indoors&&Number(state.weather?.precipitation||0)>.32&&fly.pendingAction!=="sheltering from bad weather"&&fly.action!=="sheltering from bad weather"){
    const shelter=nearestRainShelter(fly);
    const route=shelter?buildPedestrianRoute(fly,shelter):[];
    if(route.length){fly.targetLocationId=shelter.id;fly.pendingAction="sheltering from bad weather";fly.action="walking to shelter";fly.routeWaypoints=route;fly.routeIndex=0;fly.targetX=route[0].x;fly.targetZ=route[0].z;fly.traveling=true;fly.transitMode="walk";fly.metroLineId=null;}
  }
  if(fly.indoors&&Number(state.weather?.precipitation||0)>.32&&fly.action==="sheltering from bad weather")fly.actionUntil=state.simulationAgeSeconds+600;
  if(!fly.traveling&&fly.action==='viewing a luxury apartment'){
    purchaseLuxuryApartment(fly,fly.currentLocationId);
  }
  if(completeDistrictMove(fly)||completeRiversideMove(fly)){needsAndActivities(fly,clock);payAndFinance(fly,clock);finishSpecialActivity(fly,clock);return;}
  chooseDestination(fly, clock);
  moveFly(fly);
  if(specialActivity(fly,clock)){finishSpecialActivity(fly,clock);return;}
  if(simulateParkWheel(fly))return;
  if(simulateIslandHoliday(fly,clock))return;
  if(simulateHeliTour(fly,clock)) return;
  needsAndActivities(fly, clock);
  applyPowerEffects(fly,clock);
  productionAndRetail(fly,clock);
  payAndFinance(fly,clock);
  simulateCrime(fly);
  vehicleShopping(fly);
  if (!fly.traveling && fly.currentLocationId === "bank" && fly.action.includes("business")) {
    attemptStartup(fly);
  }
  updateSocialClass(fly);
  socialLife(fly, clock);
  reproduction(fly);
  completePregnancy(fly);
  professionalService(fly);
  mentalHealthAndMortality(fly);
  if (fly.alive) regulateEmotions(fly, clock);
  brainLearnFromOutcome(fly, before);
  fly.movementTrace=[...(fly.movementTrace||[]),{x:fly.x,y:fly.y,z:fly.z,t:state.simulationAgeSeconds}].slice(-8);
}

function nativeGeographySummary(g){if(!g)return null;const{walkRoute,metroItinerary,metroClock,metroEvents,unreachable,...marker}=g;return marker;}
function compactFly(f) {
  return {
    nativeGeography:nativeGeographySummary(f.nativeGeography),
    ...(f.nativeGeography?{homeId:f.nativeGeography.homeId}:{}),
    playerTaxi:f.playerTaxi||null,
    citizenshipCountryId:f.citizenshipCountryId||null,residencyCountryId:f.residencyCountryId||null,legalResidency:f.legalResidency||null,countryAirTrip:f.countryAirTrip||null,
    nationalServiceDuty:f.nationalServiceDuty||null,publicServiceRole:f.publicServiceRole||null,publicServiceCountryId:f.publicServiceCountryId||null,warResponse:f.warResponse||null,
    heliTourStartedAt:Number(f.heliTourStartedAt||0),
    onPlane:Boolean(f.onPlane),
    airTrip:f.airTrip?{phase:f.airTrip.phase,outbound:f.airTrip.outbound,inbound:f.airTrip.inbound,cost:f.airTrip.cost}:null,
    onFireEngine:Boolean(f.onFireEngine),onAmbulance:Boolean(f.onAmbulance),homeDistrict:f.homeDistrict||null,kind:f.kind||"resident",taxiPassenger:Boolean(f.taxiPassenger),onPrivateHelicopter:Boolean(f.onPrivateHelicopter),privateHelicopterId:f.privateHelicopterId||null,sportsProfile:f.sportsProfile||null,urbanTask:f.urbanTask||null,displacedFrom:f.displacedFrom||null,
    id: f.id,
    name: f.name,
    sex: f.sex,
    ageYears: Number(f.ageYears.toFixed(2)),
    generation: f.generation,
    alive: f.alive,
    causeOfDeath: f.causeOfDeath,
    x: Number(f.x.toFixed(2)),
    y: Number(f.y.toFixed(2)),
    z: Number(f.z.toFixed(2)),
    vx: Number(f.vx.toFixed(3)),
    vz: Number(f.vz.toFixed(3)),
    action: f.action,
    traveling:Boolean(f.traveling),indoors:Boolean(f.indoors),onTrain:Boolean(f.onTrain),
    parkedCar:f.parkedCar||null,
    movementTrace:f.movementTrace||[],
    vehicleCondition:f.vehicleCondition??100,vehicleHeading:f.vehicleHeading,
    trafficSignalPermit:Boolean(f.signalEncounter?.permit),
    currentLocationId: f.nativeGeography?.currentId||f.currentLocationId,
    targetLocationId: f.nativeGeography?f.nativeGeography.targetId:f.targetLocationId,
    hunger: Number(f.hunger.toFixed(1)),
    thirst: Number((f.thirst || 0).toFixed(1)),
    caffeine: Number((f.caffeine || 0).toFixed(1)),
    sleepDebt: Number((f.sleepDebt || 0).toFixed(1)),
    sleeping: Boolean(f.sleeping),
    energy: Number(f.energy.toFixed(1)),
    stress: Number(f.stress.toFixed(1)),
    happiness: Number(f.happiness.toFixed(1)),
    excitement: Number(f.excitement.toFixed(1)),
    emotionalValence: Number((f.emotionalValence ?? ((f.happiness-f.stress)/100)).toFixed(3)),
    emotionalArousal: Number((f.emotionalArousal ?? ((f.excitement*0.55+f.stress*0.45)/100)).toFixed(3)),
    loneliness: Number(f.loneliness.toFixed(1)),
    health: Number(f.health.toFixed(1)),
    money: Number(f.money.toFixed(1)),
    savings: Number(f.savings.toFixed(1)),
    debt: Number(f.debt.toFixed(1)),
    utilityDebt:Number((state.utilities?.householdAccounts?.[f.householdId]?.balance||0).toFixed(1)),
    powerOn:householdHasPower(f),
    criminalRecordCount:Array.isArray(f.criminalRecord)?f.criminalRecord.length:0,
    sentence:f.sentence||null,
    capitalCharge:Boolean(f.capitalCharge),
    militaryShipId:f.militaryShipId||null,militaryRank:f.militaryRank||null,militaryCommanderId:f.militaryCommanderId||null,weaponSkill:Number(f.professionSkills?.marksmanship||0),
    jobTitle: f.facilityEmployment ? `${state.urbanWorld?.buildings?.[f.facilityEmployment.buildingId]?.name||'Civic facility'} staff` : f.jobTitle,
    facilityEmployment:f.facilityEmployment?{...f.facilityEmployment}:null,
    partnerId: f.partnerId,
    affection: Number(f.affection.toFixed(1)),
    relationshipTrust: Number((f.relationshipTrust || 0).toFixed(1)),
    jealousy: Number((f.jealousy || 0).toFixed(1)),
    infidelityCount: Number(f.infidelityCount || 0),
    lastAffairWith: f.lastAffairWith || null,
    affairDiscovered: f.affairDiscovered !== false,
    relationshipYears: f.relationshipSince == null ? null : Number(Math.max(0, gameYears() - f.relationshipSince).toFixed(3)),
    familyWaitYears: f.familyWaitYears == null ? null : Number(f.familyWaitYears.toFixed(3)),
    familyReadiness: Number((f.familyReadiness || 0).toFixed(3)),
    flirtingWith: f.flirtingWith,
    pregnant: Boolean(f.pregnancyDueAt),
    children: f.children,
    parents: f.parents,
    vehicle: f.vehicle,
    vehicleLoan:f.vehicleLoan?{balance:f.vehicleLoan.balance,dailyPayment:f.vehicleLoan.dailyPayment,annualRate:0,paid:f.vehicleLoan.paid}:null,
    drivingStyle:f.brain?.driving?.style||"careful",drivingExperiences:f.brain?.driving?.experiences||0,drivingFines:f.brain?.driving?.fines||0,
    carPosition:f.carPosition||null,metroTransfers:Math.max(0,Number(f.metroBoardingsThisTrip||0)-1),
    transitMode: f.transitMode || "walk",
    transitStage: f.transitStage || null,
    metroLineId: f.metroLineId || null,
    metroTrainId:f.metroTrainId||null,metroTrainDirection:f.metroTrainDirection||null,
    heliPassenger:Boolean(f.heliPassenger),
    heliTourUntil:Number(f.heliTourUntil||0),
    wheelRideUntil:Number(f.wheelRideUntil||0),wheelSeat:f.wheelSeat??null,
    illness: f.illness || null,
    socialClass: f.socialClass || "working",
    householdId: f.householdId || null,
    housingType: f.housingType || null,
    housingUnitId: f.nativeGeography?.homeUnitId||f.housingUnitId || null,
    businessId: f.businessId || null,
    businessEmployeeOf: f.businessEmployeeOf || null,
    businessEquity: Number(f.businessEquity || 0),
    creditScore: Number(f.creditScore || 0),
    bankLoan: Number(f.bankLoan || 0),
    businessFailures: Number(f.businessFailures || 0),
    businessSuccesses: Number(f.businessSuccesses || 0),
    ownsHome: f.ownsHome,
    homeTier: f.homeTier || 0,
    district:f.nativeGeography?nativeGeographyFor(f).resolve(f.homeId,f)?.district:districtAt({x:f.homeX,z:f.homeZ}),localAirQuality:f.localAirQuality??null,pollutionExposureYears:Number(f.pollutionExposureYears||0),environmentalAgePenalty:Number(f.environmentalAgePenalty||0),
    homeX: f.homeX,
    homeZ: f.homeZ,
    brainId: f.brain?.id,
    brainSeed: f.brain?.seed,
    brainParentIds: f.brain?.lineage?.parentBrainIds || [],
    brainDecisionCount: Number(f.brain?.decisionCount || 0),
    brainMemoryCount: Number(f.brain?.memory?.episodes?.length || 0),
    recentActions:(f.brain?.memory?.episodes||[]).slice(-12).map(e=>({at:e.t,kind:e.kind,action:e.action||e.locationId||e.choice||e.destination||e.subjectId||null})),
    fullConnectome: f.brain?.fullConnectome ? {
      connected: Boolean(f.brain.fullConnectome.connected && (!state.neuralBridge?.intervalMs || Date.now()-Number(f.brain.fullConnectome.lastSyncAt||0)<=state.neuralBridge.intervalMs*3)),
      fullConnectome: Boolean(f.brain.fullConnectome.fullConnectome),
      neurons: Number(f.brain.fullConnectome.neurons || 0),
      edges: Number(f.brain.fullConnectome.edges || 0),
      neuralStepsTotal: Number(f.brain.fullConnectome.neuralStepsTotal || 0),
      activeNeurons: Number(f.brain.fullConnectome.activeNeurons || 0),
      activity: Number(f.brain.fullConnectome.activity || 0),
      confidence: Number(f.brain.fullConnectome.confidence || 0),
      steppedThisSync: Boolean(f.brain.fullConnectome.steppedThisSync),
      approachDrive: Number(f.brain.fullConnectome.approachDrive || 0),
      avoidDrive: Number(f.brain.fullConnectome.avoidDrive || 0),
      socialDrive: Number(f.brain.fullConnectome.socialDrive || 0),
      restDrive: Number(f.brain.fullConnectome.restDrive || 0),
      exploreDrive: Number(f.brain.fullConnectome.exploreDrive || 0),
      consumeDrive: Number(f.brain.fullConnectome.consumeDrive || 0),
      motorDrive: Number(f.brain.fullConnectome.motorDrive || 0),
      engine:f.brain.fullConnectome.engine||null,
      sourceSha256:f.brain.fullConnectome.sourceSha256||null,
      stepsPerCycle:f.brain.fullConnectome.stepsPerCycle||0,
      spikesThisBatch:f.brain.fullConnectome.spikesThisBatch||0,
      lastSyncAt:Number(f.brain.fullConnectome.lastSyncAt||0),
      regionActivity: f.brain.fullConnectome.regionActivity || [],
    } : null,
    brainDynamic: f.brain ? {
      fatigue: Number((f.brain.dynamic?.fatigue ?? 0).toFixed(3)),
      arousal: Number((f.brain.dynamic?.arousal ?? 0).toFixed(3)),
      curiosity: Number((f.brain.dynamic?.curiosity ?? 0).toFixed(3)),
      rewardExpectation: Number((f.brain.dynamic?.rewardExpectation ?? 0).toFixed(3)),
      stressLoad: Number((f.brain.dynamic?.stressLoad ?? 0).toFixed(3)),
    } : null,
    brainDecision: f.brainDecision,
    brainConfidence: Number((f.brainConfidence ?? 0).toFixed(2)),
    smoking: Boolean(f.smoking),
    exercising: Boolean(f.exercising),
    mentalHealthCrisis: f.mentalHealthCrisis,
    traits: f.traits,
    lawAwareness: Number(f.lawAwareness||0),
    lawViolations: Number(f.lawViolations||0),
    wanted: Number(f.wantedUntil||0)>state.simulationAgeSeconds,
    arrested: Number(f.arrestedUntil||0)>state.simulationAgeSeconds,
    professionSkills: f.professionSkills||{},
    intelligence: Number((f.intelligence||0).toFixed(3)),
    learningRate: Number((f.learningRate||0).toFixed(3)),
    educationLevel: Number((f.educationLevel||0).toFixed(2)),
    lifeSkills:f.lifeSkills?.completed||[],
    knowledge: f.knowledge||{},
    teacherId: f.teacherId||null,
    schoolDays: Number(f.schoolDays||0),
    chronotype: f.chronotype||"day",
    preferredWorkStart: Number(f.preferredWorkStart||0),
    preferredWorkHours: Number(f.preferredWorkHours||0),
    workMinutesToday:Number(f.workMinutesToday||0),
    partyId:f.partyId||null,
    ideology:f.ideology||null,
    politicalInterest:Number(f.politicalInterest||0),
  };
}

function motionPlan(f,compact=false){
 if(f.airportMotion&&!f.onPlane&&!f.onTrain&&state.simulationAgeSeconds<f.airportMotion.points.at(-1)?.at)return f.airportMotion;
 if(!f.traveling||f.onTrain||f.onPlane||f.heliPassenger||f.onPrivateHelicopter||f.taxiPassenger)return null;
 const current=f.routeWaypoints?.[f.routeIndex];
 const points=[{x:current?.x??f.targetX,y:current?.y??f.y,z:current?.z??f.targetZ}];
 for(const p of (f.routeWaypoints||[]).slice(Number(f.routeIndex||0)+1,Number(f.routeIndex||0)+16)){
  if(p.mode!==f.transitMode||p.stage==='station-entry'||p.stage==='parking')break;
  points.push({x:p.x,y:p.y??1.1,z:p.z});
 }
 if(compact)for(const point of points){
  point.x=Math.round(point.x*100)/100;point.y=Math.round(point.y*100)/100;point.z=Math.round(point.z*100)/100;
 }
 return {at:state.simulationAgeSeconds,speed:Number(f.motionSpeed||Math.hypot(f.vx,f.vz)||2.5),mode:f.transitMode,points,blocked:Number(f.trafficHoldUntil||0)>state.simulationAgeSeconds,signalPermit:Boolean(f.signalEncounter?.permit)};
}
function observerFly(f,selectedId,compactObserver=false){
 if(f.id===selectedId)return {...compactFly(f),ownsHome:Boolean(ownsCountryHome(state,f,f.residencyCountryId)),relationships:f.kind==='visitor'?null:residentRelationships.profile(f),awareness:f.selfModel?residentSelfModel.snapshot(f):null,vision:f.vision||null,motion:motionPlan(f),movementTrace:(f.movementTrace||[]).slice(-8)};
 const record={brainId:f.brain?.id,...(f.nativeGeography?{nativeGeography:nativeGeographySummary(f.nativeGeography)}:{})};
 for(const key of ['playerTaxi','onFireEngine','onAmbulance','homeDistrict','kind','visitorPhase','arrivalFlightId','airportFlightId','entryAirportId','taxiPassenger','onPrivateHelicopter','privateHelicopterId','id','name','sex','ageYears','generation','alive','x','y','z','vx','vz','action','traveling','indoors','onTrain','onPlane','sleeping','vehicle','vehicleCondition','vehicleHeading','transitMode','transitStage','currentLocationId','targetLocationId','metroLineId','metroTrainId','metroTrainDirection','heliPassenger','heliTourStartedAt','heliTourUntil','wheelRideUntil','wheelSeat','money','savings','health','hunger','energy','stress','happiness','excitement','loneliness','illness','mentalHealthCrisis','smoking','exercising','flirtingWith','householdId','housingUnitId','homeId','facilityEmployment','militaryRank','militaryCommanderId','militaryShipId','citizenshipCountryId','residencyCountryId','publicServiceRole','publicServiceCountryId']){
  const value=f[key];
  if(compactObserver&&value===null)continue;
  record[key]=typeof value==='number'?Math.round(value*100)/100:value;
 }
 const motion=motionPlan(f,compactObserver);
 if(f.nativeGeography){record.currentLocationId=f.nativeGeography.currentId;record.targetLocationId=f.nativeGeography.targetId;record.homeId=f.nativeGeography.homeId;record.housingUnitId=f.nativeGeography.homeUnitId;}
 if(!compactObserver||motion)record.motion=motion;
 record.onFireEngine=Boolean(f.onFireEngine);record.onAmbulance=Boolean(f.onAmbulance);record.homeDistrict=f.homeDistrict||null;record.trafficStatus=f.trafficStatus||null;record.trafficSignalPermit=Boolean(f.signalEncounter?.permit);
 record.parkedCar=f.parkedCar?{x:f.parkedCar.x,z:f.parkedCar.z,heading:f.parkedCar.heading}:null;
 // The viewer uses traces only as a fallback when no route is available.
 if(!compactObserver||f.traveling&&!motion&&!f.onTrain&&!f.onPlane&&!f.taxiPassenger&&!f.onFireEngine&&!f.onAmbulance){
  record.movementTrace=(f.movementTrace||[]).slice(compactObserver?-3:-8).map(p=>({x:Math.round(p.x*100)/100,y:Math.round((p.y||1.1)*100)/100,z:Math.round(p.z*100)/100,t:p.t}));
 }
 return record;
}
function visitorSnapshot(options){
 const data=cityVisitors.snapshot();
 if(state.cityVisitors.nativeAirport)data.airportTraffic={...(data.airportTraffic||{}),flights:state.cityVisitors.nativeAirport.flights,landed:state.cityVisitors.nativeAirport.flights.filter(f=>f.parkedAt<=state.simulationAgeSeconds).length,departed:state.cityVisitors.nativeAirport.flights.filter(f=>f.exitAt<=state.simulationAgeSeconds).length,waiting:state.cityVisitors.visitors.filter(v=>v.alive&&v.visitorPhase==='airport-wait').length};
 data.visitors=cityVisitors.visitors().map(f=>({...observerFly(f,options.selectedId,options.compactObserver),kind:'visitor',taxiPassenger:Boolean(f.taxiPassenger),departAt:f.departAt,hotelId:f.hotelId}));
 return data;
}
function mainlandStats(living){
  const make=()=>({residents:0,working:0,traveling:0,indoors:0,students:0,graduates:0,fires:0,projects:0});
  const result={hansdrex:make(),'north-city':make()};
  for(const f of living){
    const nation=result[financialHomeCountry(f)];if(!nation)continue;
    nation.residents++;
    if(f.traveling)nation.traveling++;
    if(f.indoors)nation.indoors++;
    if(f.jobId||f.businessId||f.businessEmployeeOf||f.facilityEmployment)nation.working++;
    if(f.ageYears>=5&&f.ageYears<18||f.lifeSkillsOnboarding&&!f.lifeSkills?.graduatedAt)nation.students++;
    if(f.lifeSkills?.graduatedAt)nation.graduates++;
  }
  const urban=state.urbanWorld;
  for(const [rows,key] of [[urban?.fires,'fires'],[urban?.projects,'projects']]){
    for(const row of rows||[]){
      if(row.containedAt||['complete','cancelled'].includes(row.stage))continue;
      const b=urban.buildings[row.buildingId];
      const nation=result[b?.countryId||economicCountryAt(b)];if(nation)nation[key]++;
    }
  }
  return result;
}
function getState(options={}) {
  const living = state.flies.filter((f) => f.alive);
  const housingCounts=housingOccupancy(state.housing,living);
  const moneySupply = liquidMoneySupply();
  const clock = gameClock();
  const selected = options.selectedId?neuralActors().find(f=>f.id===options.selectedId)||living[0]||null:living[0]||null;
  return {
    authoritative: true,
    mainlandStats:mainlandStats(living),
    spaceProgram:spaceProgram.snapshot(),
    libertyWellness:state.libertyWellness||null,cityProfile:unifiedCity()?'liberty':'legacy',northF1:northF1.snapshot(),worldCup:worldCup.snapshot(),
    simulationStatus: "SYNTHETIC_CIVILIZATION_LIVE",
    modelDisclosure: "Each living fly is assigned the complete 139,255-neuron, 15,091,983-edge FlyWire LIF graph. Shared topology is packed losslessly; membrane voltage, refractory and synaptic states and spikes are checkpointed independently per brain. Actual neural activity biases city decisions and movement through a synthetic sensory/behavior interface. The neuralBridge reports measured connection and step counters; disconnected or stale brains are not counted as running. Neural batches are CPU-budgeted and are not biological real time. The model remains an approximate LIF and city model, not a validated biological city simulation.",
    worldId: WORLD_ID,
    experimentId: EXPERIMENT_ID,
    worldSeed: String(WORLD_SEED),
    serverTime: new Date().toISOString(),
    simulationTime: state.simulationAgeSeconds,
    simulationAgeSeconds: state.simulationAgeSeconds,
    timeScale: state.timeScale,
    day: clock.day,
    gameClock: clock.text,
    gameHour: clock.hour,
    gameMinute: clock.minute,
    population: living.length,
    generation: state.generation,
    births: state.births,
    deaths: state.deaths,
    mortality: mortalityReport(),
    simulationFaults:state.simulationFaults||{total:0,lastAt:null,recent:[]},
    welfare: {...ensureWelfare(),birthGrants:undefined,birthGrantPerChild:1000,essentialMealPrice:0.1,freeWater:true,freeStressRelief:true},
    foodReserve: state.foodReserve,
    moneySupply,
    currency: state.currency,
    totalTransactions: state.totalTransactions,
    economy: {
      ...(state.economy || {}),
      bankReserves: Number(state.bank?.reserves || 0),
      loansOutstanding: Number(state.bank?.loansOutstanding || 0),
      defaults: Number(state.bank?.defaults || 0),
      operatingBusinesses: Object.values(state.enterprises || {}).filter((b) => b.status === "operating").length,
      employed: Number(state.economy?.employed||0),
    },
    education:{
      teacherId:state.education?.teacherId||null,
      teacherGeneration:Number(state.education?.teacherGeneration||0),
      lessons:Number(state.education?.lessons||0),
      students:living.filter((f)=>f.ageYears>=5&&f.ageYears<18).length,
    },
    centralBank:{
      inflationTarget:Number(state.centralBank?.inflationTarget||2),
      inflationRate:Number(state.centralBank?.inflationRate||0),
      priceLevel:Number(state.centralBank?.priceLevel||1),
      lastPrintAmount:Number(state.centralBank?.lastPrintAmount||0),
      moneyPrintedLifetime:Number(state.centralBank?.moneyPrintedLifetime||0),
      boardIds:state.centralBank?.boardIds||[],
      lastDecision:state.centralBank?.lastDecision||null,
    },
    treasury:state.treasury,
    politics:state.politics,
    utilities:{powerPlant:state.utilities?.powerPlant||null,disconnectedHouseholds:Number(state.utilities?.disconnectedHouseholds||0),householdAccounts:Object.keys(state.utilities?.householdAccounts||{}).length},
    justice:state.justice,
    mapVersion:MAP_VERSION,
    hansdrexEmployment:hansdrexWorkforce(living,gameClock()),
    districtEconomy:Object.values(DISTRICT_PROFILES).map(profile=>({...profile,residents:living.filter(f=>districtAt({x:f.homeX,z:f.homeZ})===profile.id).length})),
    districts:{riverside:{residents:state.flies.filter(f=>f.alive&&f.homeX>480).length,settlersAdded:state.riversideSettlement?.added||0},
      airport:{residents:living.filter(f=>f.housingUnitId?.startsWith('AIRPORT-APT-')).length,settlersAdded:(state.expansionSettlement?.airport?.added||0)+(state.thousandSettlement?.north?.added||0)},
      west:{residents:living.filter(f=>f.housingUnitId?.startsWith('WEST-')).length,settlersAdded:(state.expansionSettlement?.west?.added||0)+(state.thousandSettlement?.west?.added||0)}},urbanWorld:urbanWorld.snapshot(),sportsLuxury:sportsLuxury.snapshot(),cityVisitors:visitorSnapshot(options),civicConflict:civicConflict.snapshot(),residentRelationships:residentRelationships.snapshot(),publicServices:publicServices.snapshot(),industrialEconomy:industrialEconomy.snapshot(),
    transit:{...(state.transit||{boardings:0,completedTrips:0}),passengers:living.filter(f=>f.onTrain).length,waiting:living.filter(f=>String(f.action||"").includes("platform")&&String(f.action||"").includes("waiting")).length},
    parkLeisure:{...(state.parkLeisure||{boardings:0,completedRides:0}),passengers:living.filter(f=>f.wheelRideUntil>state.simulationAgeSeconds).length,ticket:0},
    aviation:aviationSummary(),regionalAviation:regionalAviation.snapshot(),international:countries.snapshot(),nationalServices:nationalServices.snapshot(),nationalDefense:nationalDefense.snapshot(),
    roadTraffic:roadLife.summary(),
    activity:{working:living.filter(f=>!f.traveling&&f.action?.startsWith("working")).length,sleeping:living.filter(f=>f.sleeping).length,indoors:living.filter(f=>f.indoors).length,traveling:living.filter(f=>f.traveling).length},
    housing: {
      capacityUnit:'households',
      apartmentBlocks: state.housing?.apartmentBlocks?.map((b) => ({
        id: b.id,
        x: b.x,
        z: b.z,
        ...housingCounts.apartments.get(b.id),
        occupants: occupiedHouseholdCount(b),
        rent: b.rent,
        luxury: Boolean(b.luxury),
        purchaseValue: b.purchaseValue,
      })) || [],
      groundHouses:state.housing?.houseLots?.map(lot=>({id:lot.id,x:lot.x,z:lot.z,...housingCounts.houses.get(lot.id)}))||[],
      occupiedGroundHouses: state.housing?.houseLots?.filter((x) => x.ownerHouseholdId).length || 0,
      totalGroundHouseLots: state.housing?.houseLots?.length || 0,
    },
    weather: {
      ...(state.weather || {}),
      danger: weatherDanger(),
      label: weatherLabel(),
      sunset: state.weather?.sunset || { active: false, quality: 0 },
    },
    neuralBridge: getNeuralStatus(),
    daysPerYear: DAYS_PER_YEAR,
    locations: state.libertyGeography&&residentGeography?residentGeography.publicLocations():LOCATIONS,
    ...(state.libertyFacilities&&residentGeography?{facilities:residentGeography.publicFacilities(state,clock)}:{}),
    flies: living.map(f=>options.observer?observerFly(f,options.selectedId,options.compactObserver):compactFly(f)),
    selectedFly: selected ? {
      id: selected.id,
      brainId: selected.brain?.id,
      sensorySummary: selected.action,
      motorSummary: selected.vehicle ? `moving with ${selected.vehicle}` : "walking/flying",
      neuralActivity: Array.from({ length: 100 }, (_, i) => {
        const band = i % 5;
        if (band === 0) return selected.stress / 100;
        if (band === 1) return selected.hunger / 100;
        if (band === 2) return selected.excitement / 100;
        if (band === 3) return selected.happiness / 100;
        return selected.energy / 100;
      }),
    } : null,
    events: state.events.slice(-40),
    versions: VERSION,
  };
}

function recordSimulationFault(source,error,flyId=null){
 const faults=state.simulationFaults||={total:0,lastAt:null,recent:[]};
 const message=String(error?.message||error).slice(0,180),at=state.simulationAgeSeconds;
 faults.total++;faults.lastAt=at;
 const prior=faults.recent.find(f=>f.source===source&&f.flyId===flyId&&f.message===message);
 if(prior&&at-prior.at<3600){prior.count++;return;}
 faults.recent.push({source,flyId,message,at,count:1});faults.recent=faults.recent.slice(-24);
 console.error('[civilization] isolated simulation fault',{source,flyId,message,at});
}
/** Source-city lifecycle: actual canonical resident routines, facilities,
 * household finance and shared economy. Retired old-map spatial controllers
 * do not receive source coordinates. Large elapsed calls use physical steps. */
async function tickNativeWorld(options={}){
 if(!residentGeography||!state.libertyLifecycle)throw Error('Source-native city lifecycle handover is not activated');
 if(state.libertyLifecycle.version!==LIBERTY_NATIVE_LIFECYCLE_VERSION||state.libertyLifecycle.revision!==residentGeography.revision)throw Error('Source-native lifecycle revision mismatch');
 if(activeLibertyVisitors(state).length&&(!residentGeography.visitors||state.libertyLifecycle.visitorVersion!==LIBERTY_NATIVE_VISITOR_VERSION||state.cityVisitors.nativeLifecycle?.version!==LIBERTY_NATIVE_VISITOR_VERSION))throw Error('Source visitor lifecycle is not activated');
 if(tickBusy&&!options.serialized)return;
 const elapsed=Number(options.gameSeconds??GAME_SECONDS_PER_REAL_SECOND);if(!Number.isFinite(elapsed)||elapsed<=0||elapsed>86400)throw Error('Invalid source-city elapsed time');
 tickBusy=true;
 try{
  if(state.paused)return;
  for(let remaining=elapsed;remaining>1e-8;){
   const seconds=Math.min(residentGeography.timeScale,remaining);remaining-=seconds;activeGameStepSeconds=seconds;state.simulationAgeSeconds+=seconds;const clock=gameClock(),hourKey=Math.floor(state.simulationAgeSeconds/3600);
   updateWeather(clock);
   if(state.libertyLifecycle.lastEmploymentHour!==hourKey){ensureAcademyTeacher();ensurePowerPlantStaff();refreshNativeWorkplaces();state.libertyLifecycle.lastEmploymentHour=hourKey;}
   for(const f of [...state.flies])tickFly(f,clock);
   for(const visitor of activeLibertyVisitors(state))tickNativeVisitor(visitor,clock);
   tickLibertyNativeAirport(state,residentGeography,{remember:brainRemember,emit});
   tickLibertyNativeArrivals(state,residentGeography,{createGuest:createSourceGuest,remember:brainRemember,emit});
   const population=nativeFacilityPopulation();residentGeography.sampleFacilities(population,seconds,state.simulationAgeSeconds);state.libertyFacilities=population.libertyFacilities;
   simulateEnterprises(clock);simulatePowerGrid(clock);updateMonetaryPolicy(clock);simulatePoliticalLife(clock);
   if(state.libertyLifecycle.lastHouseholdHour!==hourKey){maintainHouseholds();state.libertyLifecycle.lastHouseholdHour=hourKey;}
   if(state.foodReserve<2000)restockEssentials();
   maintainPopulation();cleanupPastWorld(state);state.libertyLifecycle.steps++;
  }
  if(neuralSyncEnabled&&options.syncBrain!==false)void syncFullConnectomeBrains();
 }finally{activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;tickBusy=false;}
}
async function tick(options = {}) {
  if(!tickBusy||options.serialized)processNativeResidentHandover();
  if(state?.libertyGeography||state?.libertyLifecycle||state?.cityVisitors?.nativeLifecycle||state?.cityVisitors?.visitors?.some(f=>f.nativeGeography)||state?.flies.some(f=>f.nativeGeography))return tickNativeWorld(options);
  // Durable Object callers already serialize access through their object queue.
  if ((tickBusy && !options.serialized) || !state) return;
  tickBusy = true;
  try {
    if (!state.paused) {
      const gameSeconds = Math.max(1, Number(options.gameSeconds || GAME_SECONDS_PER_REAL_SECOND));
      activeGameStepSeconds=gameSeconds;
      state.simulationAgeSeconds += gameSeconds;
      const clock = gameClock();
      updateWeather(clock);
      ensureAcademyTeacher();
      ensureHeliTourStaff();
      if(!state.flies.some(f=>f.alive&&f.jobId==="rooftop")){
       const host=state.flies.find(f=>f.alive&&f.ageYears>=21&&f.ageYears<65&&!f.jobId&&!f.businessEmployeeOf&&!f.businessId&&!f.facilityEmployment);
       if(host){host.jobId="rooftop";host.jobTitle="sky bar host";host.wage=5.3;host.preferredWorkStart=17;host.preferredWorkHours=8;}
      }
      roadLife.normalizeParking();
      for(const [name,service]of [['countries',countries],['nationalServices',nationalServices],['urban',urbanWorld],['sports',sportsLuxury],['northF1',northF1],['worldCup',worldCup],['visitors',cityVisitors],['civic',civicConflict],['relationships',residentRelationships],['publicServices',publicServices],['industry',industrialEconomy],['spaceProgram',spaceProgram]]){try{service.tick(gameSeconds,clock);}catch(error){recordSimulationFault(name,error);}}
      try{updateResidentPerception(clock,options.perceptionBudget);}catch(error){recordSimulationFault('perception',error);}
      vehicleHeadway=unifiedCity()?null:createVehicleIndex(trafficActors(state),(f,other,impact)=>roadLife.recordCollision(f,other,impact));
      for(const fly of state.flies){try{tickFly(fly,clock);}catch(error){recordSimulationFault('resident',error,fly.id);}}
      vehicleHeadway=null;
      roadLife.tick();
      aviationTick();
      try{regionalAviation.tick();nationalDefense.tick();}catch(error){recordSimulationFault('nationalAviationDefense',error);}
      simulateEnterprises(clock);
      simulatePowerGrid(clock);
      updateMonetaryPolicy(clock);
      simulatePoliticalLife(clock);
      const householdHour=Math.floor(state.simulationAgeSeconds/3600);
      if(state.lastHouseholdMaintenanceHour!==householdHour){maintainHouseholds();state.lastHouseholdMaintenanceHour=householdHour;}
      if (neuralSyncEnabled && options.syncBrain !== false) void syncFullConnectomeBrains();

      // periodic city-wide events
      if (clock.hour === 6 && clock.minute < 2 && rand() < 0.12) {
        emit("weather", "A new simulated day begins across Hansdrex City of Fruit Fly.", { day: clock.day });
      }

      if(state.foodReserve<2000)restockEssentials();
      // Archived deaths must never disable the emergency population floor.
      maintainPopulation();cleanupPastWorld(state);
      if(state.libertyHandover?.status==='draining')updateLibertyResidentHandover(state);
    }
  } catch (error) {
    console.error("[civilization] tick failed", error);
  } finally {
    activeGameStepSeconds=GAME_SECONDS_PER_REAL_SECOND;
    tickBusy = false;
  }
}


function getSimulationConfig() {
  return {
    worldId: WORLD_ID,
    experimentId: EXPERIMENT_ID,
    worldSeed: WORLD_SEED,
    gameSecondsPerRealSecond: GAME_SECONDS_PER_REAL_SECOND,
    initialPopulation: INITIAL_POPULATION,
    maxPopulation: MAX_POPULATION,
    daysPerYear: DAYS_PER_YEAR,
  };
}

// Runtime-neutral engine exports. Node/Railway and Cloudflare adapters both use these.
const playerTaxiCommand=createPlayerTaxiService({state:()=>state,location:id=>LOCATIONS.find(l=>l.id===id)||null,spend,remember:brainRemember,canOffer:(person,destination)=>{const duty=workCommitment(person,gameClock());return taxiLeisureEligible(person)&&!(duty&&(duty.onShift||duty.soon))&&['social','food','shop','shopping','nightlife','park'].includes(destination.type)&&(unifiedCity()||economicCountryAt(person)===economicCountryAt(destination));},offerTrip:(person,id)=>startJourney(person,{id,action:'visiting the city by player taxi'})});
export {
  playerTaxiCommand,
  simulateParkWheel,applyWelfareRecovery,maintainPopulation,replenishResidents,payBirthGrant,completePregnancy,mortalityReport,
  simulateHeliTour,bookIslandHoliday,simulateIslandHoliday,aviationSummary,spend,related,maintainHouseholds,startJourney,
  needsAndActivities,payAndFinance,productionAndRetail,professionalService,reproduction,socialLife,recordInfidelity,revealInfidelity,
  endRelationship,freshState,restoreState,getRawState,getState,tick,tickFly,gameClock,chooseDestination,moveFly,
  planMetroRoute,maybeRoamInsidePark,assignApartment,assignGroundHouse,inheritHousehold,liquidMoneySupply,
  migrateGroundHousesToSafeLots,migrateResidentNavigation,snapshotLooksUsable,subscribeEvents,setNeuralSyncEnabled,
  countries,nationalServices,nationalDefense,regionalAviation,publicServices,industrialEconomy,urbanWorld,sportsLuxury,cityVisitors,civicConflict,residentRelationships,northF1,worldCup,neuralActors,settleRiversideResidents,settleExpansionResidents,settleThousandResidents,
  attemptStartup,simulateEnterprises,startupReadiness,chooseStartupType,purchaseLuxuryApartment,ensurePowerPlantStaff,simulatePowerGrid,personalWorkWindow,roadLife,chooseTravelMode,vehicleShopping,getSimulationConfig,getNeuralAgents,applyNeuralOutputs,getNeuralStatus,markNeuralCycleFailed
};
