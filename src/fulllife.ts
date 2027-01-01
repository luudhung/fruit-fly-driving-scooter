import{LibertyDayNight}from'./liberty-day-night.ts';
import {CITY_ACTOR_SCALE,actorVisualY} from './city-actor-scale.ts';
import {buildWestPedestrianPaths} from './west-pedestrian-paths.ts';
import {regionalAircraftVisibleUntil} from '../worker/regional-empty-rotation.mjs';
import {updateAviationBeacons} from './aviation-beacons.ts';
import {buildFruitFarm} from './fruit-farm.ts';
import {LocalCitySession} from './local-city-session.ts';
import {LibertyReleaseGuard} from './liberty-release-guard.ts';
import {ResidentAwarenessUI,ResidentEyeSession,residentEyeVerticalFov,type ResidentVision,type ResidentAwareness} from './resident-awareness-ui.ts';
import {createCityLabelSprite,setCityLabelText} from './city-label-texture.ts';
import {HansdrexStorefrontRenderer} from './hansdrex-storefront-renderer.ts';
import {NorthF1Renderer,type NorthF1View} from './north-f1-renderer.ts';
import {buildCivicFacility} from './civic-facility-renderer.ts';
import {MAIN_SCHOOL_CAMPUSES} from '../worker/education-map.mjs';
import {SpaceportRenderer,type SpaceProgramView} from './spaceport-renderer.ts';
import {CountryUI,type CountrySnapshot,type CountryPerson} from './country-ui.ts';
import {NationalDefenseRenderer} from './national-defense-renderer.ts';
import {InternationalLandmarks} from './international-landmarks.ts';
import {militaryCrewPose,type MilitaryShip} from '../worker/military-life.mjs';
import {cityRiverSurfaces,buildDistrictRiverInfrastructure} from './district-river-renderer.ts';
import {spatialInstanceCells} from './spatial-instances.ts';
import {CityFrameRenderer} from './city-frame-renderer.ts';
import {subtractRects} from './surface-rectangles.ts';
import {buildRoadSurfaceLayout} from './road-surface-layout.ts';
import {buildRoadSurfaceMeshes} from './road-surface-renderer.ts';
import {AIRPORT_ROAD_EXCLUSIONS} from './airport-ground-layout.ts';
import {districtProfile} from '../worker/district-economy.mjs';
import {IndustrialDistrictRenderer} from './industrial-district.ts';
import type {IndustrialSnapshot} from '../worker/industrial-economy.mjs';
import type {SocialTie,SocialProfile} from '../worker/resident-relationships.mjs';
import {TrafficSignals} from './traffic-signals.ts';
import {FrameStats} from './frame-stats.ts';
import {IdleSnapshotCache} from './idle-snapshot-cache.ts';
import {CityBoxBatches} from './city-box-batches.ts';
import {RenderTimings} from './render-timings.ts';
import {batchStaticBoxes,batchStaticMeshes} from './static-box-batches.ts';
import {createRoadMaterial,updateRoadLighting} from './road-lighting.ts';
import {buildMarinaBay} from './marina-bay.ts';
import {MetroRenderer} from './metro-renderer.ts';
import {LibertyMetroLiftControls} from './liberty-metro-lift-controls.ts';
import {AirportTerminalTrains} from './airport-terminal-trains.ts';
import {NewYorkArchitecture} from './new-york-architecture.ts';
import {buildAirportGardens} from './airport-gardens.ts';
import {buildMotorway} from './motorway.ts';
import {GovernmentDistrictRenderer} from './government-district.ts';
import type {PublicServicesSnapshot} from '../worker/public-services.mjs';
import {buildKhalifa,updateKhalifaLighting} from './khalifa.ts';
import {buildContactShadows} from './city-contact-shadows.ts';
import {CityWater} from './city-water.ts';
import {buildFireStation,FireServiceRenderer} from './fire-service-renderer.ts';
import {groundWithUnderpassOpenings,surfaceRoadPieces,buildUnderpasses} from "./road-infrastructure.ts";
import {buildParisBuilding} from "./paris-district.ts";
import {CivicConflictRenderer} from "./civic-conflict-renderer.ts";
import type {CivicSnapshot} from "../worker/civic-conflict.mjs";
import {UrbanWorldRenderer,type UrbanWorldSnapshot} from "./urban-world-renderer.ts";
import {SportsLuxuryRenderer} from "./sports-luxury-renderer.ts";
import type {SportsLuxurySnapshot} from "../worker/sports-luxury.mjs";
import {CityVisitorsRenderer} from "./city-visitors-renderer.ts";
import {VisitorAviationRenderer} from "./visitor-aviation-renderer.ts";
import {RegionalAviationRenderer} from "./regional-aviation-renderer.ts";
import type {VisitorAircraft} from "../worker/visitor-aviation.mjs";
import {ResidentPhotoAlbum,type ResidentPhotoRecord} from "./city-photo-album.ts";
import {ResidentCamera} from "./resident-camera.ts";
import {buildRiverBridges,buildSportsDistrict,updateBridgeLighting} from "./city-district.ts";
import {CityMotion,CITY_ROUTE_PREDICTION_SECONDS,type MotionPlan} from "./city-motion.ts";
import {CitySky,skyLight,citySkyPalette,cityFogRange,sunDirection} from "./city-sky.ts";
import {INTERSECTIONS} from "../worker/traffic.mjs";
import {PersonalCars,type RoadIncident} from "./personal-cars.ts";
import {showResidentBody} from './actor-transport.ts';
import {selectResidentView,airportPassengerPosition,isAirportPedestrian} from './airport-arrival-view.ts';
import {readCitySnapshot} from "./read-city-snapshot.ts";
import {ConnectionHealth,OBSERVER_TIMEOUT_MS,requestCitySnapshot} from "./connection-health.ts";
import {CityClock,CITY_VIEW_PREDICTION_SECONDS} from "./city-clock.ts";
import * as THREE from "three";
import {HARBOR_CAUSEWAYS} from "../worker/city-map.mjs";
import {InstancedResidents} from "./instanced-residents";
import {bindTouchControls,touchButtonSize,blockBrowserGestures} from "./touch-controls.ts";
import { CameraSprint } from "./camera-sprint";
import {SceneViewBudget} from './view-budget.ts';
import {PlayerCar,PlayerCarVisual,PLAYER_CAR_WORLD} from "./player-car.ts";
import {PlayerController,PLAYER_EYE,setPlayerHelipads} from "./player-controller.ts";
import {buildHansdrexTower,buildHansdrexEmpire,buildAirportAndIsland,updateLandmarkLighting} from "./city-landmarks";
import {buildPetronasTowers,updatePetronasLighting} from "./petronas-towers";
import {flightPose,helicopterPose,type Flight} from "../worker/aviation.mjs";
import { createResidentDirectory } from "./resident-directory";
import { MAP_VERSION, SKYLINE_PLOTS, SKY_LOUNGE, PETRONAS_TOWERS, WORLD_HALF, AIRPORT, ISLAND, PARK, PARK_PATHS, PARK_PONDS, FERRIS_WHEEL, wheelCabin, RIVER, HARBOR, WATER, ROADS, BRIDGES, AVENUES, STREETS, BUILDINGS, METRO_LINES, WALKWAYS, contains, clearSegment, type Building } from "../worker/city-map.mjs";

let libertyView:import('./liberty-city-view.ts').LibertyCityView|null=null;
let libertyLiftControls:LibertyMetroLiftControls|null=null;
let libertyTaxi:import('./liberty-taxi.ts').LibertyTaxiController|null=null;
const publicGtaOnly=import.meta.env.VITE_GTA_ONLY==='1';
const importedMapRequested=publicGtaOnly||new URLSearchParams(location.search).get('map')==='liberty';
if(importedMapRequested)document.getElementById('country-settings')?.remove();
const worldMapSelect=document.getElementById('world-map') as HTMLSelectElement|null;
if(worldMapSelect){
 worldMapSelect.value=importedMapRequested?'liberty':'legacy';
 if(publicGtaOnly){worldMapSelect.querySelector('option[value=legacy]')?.remove();worldMapSelect.disabled=true;const note=worldMapSelect.parentElement?.querySelector('.settings-note');if(note)note.textContent='Liberty City';}
 worldMapSelect.addEventListener('change',()=>{const next=new URL(location.href);if(worldMapSelect.value==='liberty')next.searchParams.set('map','liberty');else next.searchParams.delete('map');location.assign(next.href);});
}
const viewerBootStarted=performance.now();
const militaryCrewShips=new Map<string,MilitaryShip>();
type FlyState = CountryPerson & {
  playerTaxi?:import('./liberty-life-projection.ts').LibertyTaxiRide|null;
  vision?:ResidentVision|null;awareness?:ResidentAwareness|null;selfModel?:ResidentAwareness|null;residentSelf?:ResidentAwareness|null;
  militaryShipId?:string|null;militaryRank?:{id:string;name:string;level:number}|null;militaryCommanderId?:string|null;
  facilityEmployment?:{buildingId:string;shiftStart:number;wage:number;suspended?:boolean}|null;
  district?:string;localAirQuality?:number;pollutionExposureYears?:number;environmentalAgePenalty?:number;
  relationships?:{friends:string[];ties:SocialTie[];profile:SocialProfile;task:{kind:string;targetId:string}|null}|null;
  onFireEngine?:boolean;onAmbulance?:boolean;
  kind?:"resident"|"visitor"; visitorPhase?:string; taxiPassenger?:boolean; onPrivateHelicopter?:boolean;
  motion?:MotionPlan|null;
  id: string;
  name: string;
  sex: "F" | "M";
  ageYears: number;
  generation: number;
  alive: boolean;
  traveling?:boolean; indoors?:boolean; onTrain?:boolean; metroLineId?:string; metroTrainId?:string; metroTrainDirection?:number; transitStage?:string|null; householdId?:string; housingUnitId?:string; housingType?:string;
  wheelRideUntil?:number;
  wheelSeat?:number|null;
  parkedCar?:{x:number;z:number;heading?:number}|null;
  vehicleLoan?:{balance:number;dailyPayment:number;annualRate:number};
  drivingStyle?:string;drivingExperiences?:number;drivingFines?:number;metroTransfers?:number;
  movementTrace?:Array<{x:number;y:number;z:number;t:number}>;
  causeOfDeath?: string | null;
  x: number; y: number; z: number;
  vx: number; vz: number;
  action: string;
  currentLocationId: string;
  targetLocationId: string;
  hunger: number;
  thirst?: number;
  caffeine?: number;
  sleepDebt?: number;
  sleeping?: boolean;
  energy: number;
  stress: number;
  happiness: number;
  excitement: number;
  loneliness: number;
  health: number;
  money: number;
  savings: number;
  debt: number;
  utilityDebt?: number; powerOn?: boolean; criminalRecordCount?: number; sentence?: string|null; capitalCharge?: boolean;
  jobTitle?: string | null;
  partnerId?: string | null;
  affection: number;
  relationshipTrust?: number;
  jealousy?: number;
  infidelityCount?: number;
  lastAffairWith?: string | null;
  affairDiscovered?: boolean;
  relationshipYears?: number | null;
  familyWaitYears?: number | null;
  familyReadiness?: number;
  flirtingWith?: string | null;
  pregnant?: boolean;
  children: string[];
  parents: string[];
  vehicle?: string | null;
  vehicleCondition?:number;
  transitMode?: string;
  onPlane?:boolean;
  airTrip?:{phase:string;cost:number;outbound?:Flight;inbound?:Flight};
  countryAirTrip?:{phase:string;cost:number;from:string;to:string;outbound:Flight;inbound:Flight};
  heliTourStartedAt?:number;
  heliPassenger?: boolean;
  heliTourUntil?: number;
  illness?: string | null;
  socialClass?: string;
  businessId?: string | null;
  businessEquity?: number;
  creditScore?: number;
  bankLoan?: number;
  ownsHome: boolean;
  brainId?: string;
  brainSeed?: number;
  brainParentIds?: string[];
  brainDecisionCount?: number;
  brainMemoryCount?: number;
  recentActions?:Array<{at:number;kind:string;action?:string|null}>;
  fullConnectome?: {
    connected: boolean;
    fullConnectome: boolean;
    neurons: number;
    edges: number;
    neuralStepsTotal: number;
    activeNeurons: number;
    activity: number;
    confidence: number;
    steppedThisSync: boolean;
    approachDrive: number;
    avoidDrive: number;
    socialDrive: number;
    restDrive: number;
    exploreDrive: number;
    consumeDrive: number;
    motorDrive: number;
    regionActivity?: number[];
    engine?:string;stepsPerCycle?:number;spikesThisBatch?:number;lastSyncAt?:number;
  } | null;
  brainDynamic?: {
    fatigue: number;
    arousal: number;
    curiosity: number;
    rewardExpectation: number;
    stressLoad: number;
  } | null;
  homeTier?: number;
  homeX?: number;
  homeZ?: number;
  brainDecision?: string;
  brainConfidence?: number;
  smoking?: boolean;
  exercising?: boolean;
  mentalHealthCrisis: boolean;
  traits: Record<string, number>;
  lawAwareness?: number;
  lawViolations?: number;
  wanted?: boolean;
  arrested?: boolean;
  professionSkills?: Record<string, number>;
  intelligence?: number; learningRate?: number; educationLevel?: number; lifeSkills?: string[]; knowledge?: Record<string,number>; teacherId?: string|null; schoolDays?: number;
  chronotype?: string; preferredWorkStart?: number; preferredWorkHours?: number; workMinutesToday?: number;
  partyId?: string | null; ideology?: Record<string,number> | null; politicalInterest?: number;
};

type LocationState = {
  id: string;
  type: string;
  name: string;
  x: number;
  z: number;
};

type WeatherState = {
  condition?: string;
  label?: string;
  precipitation?: number;
  wind?: number;
  cloudCover?: number;
  temperatureC?: number;
  scenicPotential?: number;
  lightning?: number;
  danger?: number;
  sunset?: { active?: boolean; quality?: number };
};

type NationalSummary = {residents:number;working:number;traveling:number;indoors:number;students:number;graduates:number;fires:number;projects:number};
type CivilizationSnapshot = {
  runtime?:{platform?:string;sampledCatchup?:{snapshotAgeSeconds?:number}};
  spaceProgram?:SpaceProgramView|null;
  worldCup?:{matches:number;nextAt:number;hostingRevenue:number;revenue:number;charterDepartures?:number;foreignVisitors:FlyState[];event:null|{id:string;startsAt:number;endsAt:number;status:string;score:number[];players:number;foreignFans:number;localFans:number}};
  northF1?:(NorthF1View & {foreignVisitors?:FlyState[]})|null;
  mainlandStats?:Record<'hansdrex'|'north-city',NationalSummary>;
  international?:CountrySnapshot['international'] & {economy?:{fruitFarm?:{workers:number;capacity:number;inventory:number};farm?:{workers:number;stock?:{rice?:number;vegetables?:number;seeds?:number}};trucks?:Array<{id:string;x:number;y:number;z:number;heading:number;phase:string;driverId:string|null;orderId:string|null;speed:number;routeWaypoints:Array<{x:number;z:number;y?:number}>}>}};
  nationalDefense?:Parameters<NationalDefenseRenderer['sync']>[0];
  nationalServices?:Parameters<NationalDefenseRenderer['sync']>[1];
  publicServices?:PublicServicesSnapshot;
  industrialEconomy?:IndustrialSnapshot;
  hansdrexEmployment?:{mainShare:number;mainTarget:number;inboundMorning:number};
  districtEconomy?:Array<{id:string;name:string;focus:string;wage:number;housing:number;food:number;living:number;pollution:number;amenities:number;residents:number}>;
  housing?:{capacityUnit?:'households';apartmentBlocks:Array<{id:string;capacity:number;occupants:number;occupiedHouseholds?:number;residentCount?:number;overCapacityHouseholds?:number}>;groundHouses?:Array<{id:string;capacity:number;occupiedHouseholds:number;residentCount:number}>};
  districts?:{riverside:{residents:number;settlersAdded:number};airport?:{residents:number;settlersAdded:number};west?:{residents:number;settlersAdded:number}};
  civicConflict?:CivicSnapshot;
  urbanWorld?:UrbanWorldSnapshot;
  sportsLuxury?:SportsLuxurySnapshot;
  cityVisitors?:(Parameters<CityVisitorsRenderer["sync"]>[0]&{visitors:FlyState[];totalArrivals:number;totalDepartures:number;taxiCompleted:number;reputation:number;photoCount:number;airportTraffic?:{flights:VisitorAircraft[];landed:number;departed:number;waiting:number;airline?:{name:string;oneWayFare:number;roundTripFare:number;arrivalVisa:number;revenue:number}};photos?:ResidentPhotoRecord[];hotelRooms:Array<{id:string;capacity:number;occupied:number}>});
  authoritative: boolean;
  mapVersion?:number;
  roadTraffic?:{drivingCars:number;targetDrivingCars:number;carOwners:number;parkedCars:number;recklessDrivers:number;chaosActive:boolean;incidents:RoadIncident[]};
  transit?:{boardings:number;completedTrips:number;passengers:number;waiting:number};
  activity?:{working:number;sleeping:number;indoors:number;traveling:number};
  simulationStatus?: string;
  modelDisclosure?: string;
  worldId: string;
  experimentId: string;
  worldSeed: number | string;
  serverTime: string;
  simulationTime: number;
  simulationAgeSeconds: number;
  timeScale: number;
  day: number;
  gameClock: string;
  gameHour: number;
  gameMinute: number;
  population: number;
  generation: number;
  births: number;
  deaths: number;
  mortality?:{byCause:Record<string,number>};
  welfare?:{birthGrantPerChild:number;essentialMealPrice:number;populationTarget?:number;immigrationThreshold?:number};
  parkLeisure?:{passengers:number;completedRides:number};
  aviation?:{fares:{roundTrip:number;oneWay:number;resortNight:number;helicopter:number;beachActivity:number};seats:number;heliSeats:number;nextCityFlight:{departure:number};nextIslandFlight:{departure:number};weatherClosed:boolean;passengers:number;holidaymakers:number;completedHolidays:number;helicopterGuests:number;legacyFlights?:Flight[]};
  regionalAviation?:Parameters<RegionalAviationRenderer['sync']>[0]&{northSportsVisits?:number;exchangeStudents?:number;completedExchanges?:number};
  foodReserve: number;
  moneySupply: number;
  currency?: { code?: string; name?: string };
  economy?: { employed?: number; inflationRate?: number; priceLevel?: number; [key:string]: unknown };
  centralBank?: { inflationRate?: number; priceLevel?: number; lastPrintAmount?: number; boardIds?: string[] };
  politics?: { presidentId?: string | null; presidentPartyId?: string | null; campaignActive?: boolean; nextElectionDay?: number; parties?: Array<{id:string;name:string}> };
  education?: { teacherId?: string | null; teacherGeneration?: number; lessons?: number; students?: number };
  utilities?: { powerPlant?: { gridOnline?: boolean; generation?: number; demand?: number; capacity?: number; fuelReserve?: number; maintenance?: number }; disconnectedHouseholds?: number; householdAccounts?: number };
  justice?: { deathPenaltyEnabled?: boolean; executions?: number; convictions?: number; acquittals?: number };
  totalTransactions?: number;
  weather?: WeatherState;
  daysPerYear?: number;
  neuralBridge?: {
    connected?: boolean;
    allBrainsReady?:boolean;livingBrains?:number;intervalMs?:number;stepsPerCycle?:number;minNeuralSteps?:number;lastCompleteCycleAt?:number;
    topologyShared?: boolean;
    independentDynamicState?: boolean;
    registeredBrains?: number;registeredResidentBrains?:number;registeredVisitorBrains?:number;
    steppedBrains?: number;
    schedulerCursor?: number;
    lastSyncAt?: number;
    error?: string;
  };
  locations?: LocationState[];
  flies?: FlyState[];
  selectedFly?: {
    id: string;
    neuralActivity?: number[];
    sensorySummary?: string;
    motorSummary?: string;
  } | null;
  events: Array<{ id?: string; time?: string; day?: number; text: string; source?: "simulation" | "human"; type?: string }>;
  versions?: Record<string, string>;
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const connection = $("connection");
const connectionLabel = $("connection-label");
const worldAge = $("world-age");
const population = $("population");
const generation = $("generation");
const speed = $("speed");
const births = $("births");
const deaths = $("deaths");
const food = $("food");
const money = $("money");
const inflationEl = $("inflation");
const employedEl = $("employed");
const presidentEl = $("president");
const academyTeacherEl = $("academy-teacher");
const powerGridEl = $("power-grid");
const powerCutsEl = $("power-cuts");
const events = $("events");
const brainGrid = $("brain-grid");
const brainNote = $("brain-note");
const gameClockEl = $("game-clock");
const gameDayEl = $("game-day");
const weatherIconEl = $("weather-icon");
const weatherLabelEl = $("weather-label");
const weatherRiskEl = $("weather-risk");
const temperatureEl = $("temperature");

const flyIdEl = $("fly-id");
const flyBrainIdEl = $("fly-brain-id");
const flyBrainHistoryEl = $("fly-brain-history");
const flyConnectomeEl = $("fly-connectome");
const flyNeuralStepsEl = $("fly-neural-steps");
const flyAgeEl = $("fly-age");
const flyActionEl = $("fly-action");
const flyBrainEl = $("fly-brain");
const flyJobEl = $("fly-job");
const flyHomeEl = $("fly-home");
const flyPartnerEl = $("fly-partner");
const flyChildrenEl = $("fly-children");
const flyMoneyEl = $("fly-money");
const flyDebtEl = $("fly-debt");
const flySleepEl = $("fly-sleep");
const flyNeedsEl = $("fly-needs");
const flyRelationshipEl = $("fly-relationship");
const flyFamilyEl = $("fly-family");
const flyClassEl = $("fly-class");
const flyBusinessEl = $("fly-business");
const flyLawEl = $("fly-law");
const flyLearningEl = $("fly-learning");
const flyScheduleEl = $("fly-schedule");
const flyStressEl = $("fly-stress");
const flyHappyEl = $("fly-happy");
const flyExciteEl = $("fly-excite");
const flyHealthEl = $("fly-health");
const stressMeter = $("stress-meter");
const happyMeter = $("happy-meter");
const exciteMeter = $("excite-meter");
const healthMeter = $("health-meter");

type GraphicsPreset = "low" | "medium" | "high" | "ultra";
const GRAPHICS_PROFILES = {
  low:    { pixelRatio: 0.82, maxFlies: 132, maxHomes: 24,  rain: 260,  treeScale: 0.30, streetTreeStep: 78, windowStride: 4, metroDetail: 0, trafficStride: 4 },
  medium: { pixelRatio: 1.00, maxFlies: 132, maxHomes: 48,  rain: 520,  treeScale: 0.52, streetTreeStep: 52, windowStride: 3, metroDetail: 1, trafficStride: 3 },
  high:   { pixelRatio: 1.18, maxFlies: 132, maxHomes: 72,  rain: 900,  treeScale: 0.76, streetTreeStep: 38, windowStride: 2, metroDetail: 2, trafficStride: 2 },
  ultra:  { pixelRatio: 1.50, maxFlies: 132, maxHomes: 100, rain: 1500, treeScale: 1.00, streetTreeStep: 28, windowStride: 1, metroDetail: 3, trafficStride: 1 },
} as const;
const MOBILE_GRAPHICS_PROFILES = {
  low:    { ...GRAPHICS_PROFILES.low,    pixelRatio:0.66, rain:180, treeScale:0.24 },
  medium: { ...GRAPHICS_PROFILES.medium, pixelRatio:0.78, rain:300, treeScale:0.40 },
  high:   { ...GRAPHICS_PROFILES.high,   pixelRatio:0.90, rain:480, treeScale:0.56 },
  ultra:  { ...GRAPHICS_PROFILES.ultra,  pixelRatio:1.00, rain:650, treeScale:0.68 },
} as const;
const savedGraphics = localStorage.getItem("fulllife_graphics");
const coarseDevice = matchMedia("(pointer:coarse)").matches || /iPad|iPhone|iPod|Android/i.test(navigator.userAgent);
const graphicsPreset: GraphicsPreset =
  savedGraphics === "low" || savedGraphics === "medium" || savedGraphics === "high" || savedGraphics === "ultra" ? savedGraphics : "medium";
// Mobile keeps the user's chosen quality, but uses Safari-safe budgets instead of silently forcing Low.
const graphics = coarseDevice ? MOBILE_GRAPHICS_PROFILES[graphicsPreset] : GRAPHICS_PROFILES[graphicsPreset];

const graphicsSelect = document.getElementById("graphics-preset") as HTMLSelectElement | null;
if (graphicsSelect) {
  graphicsSelect.value = graphicsPreset;
  graphicsSelect.addEventListener("change", () => {
    localStorage.setItem("fulllife_graphics", graphicsSelect.value);
    location.reload();
  });
}
let visualLighting:string='auto';
const lightingSelect=document.getElementById('visual-lighting') as HTMLSelectElement|null;
lightingSelect?.addEventListener('change',()=>{visualLighting=lightingSelect.value;lastSkyMinute=-1;});
const renderedHour=(hour:number)=>visualLighting==='auto'?hour:Number(visualLighting);
type VisualWeather='auto'|'sunny'|'rain';
let visualWeather:VisualWeather='auto';
try{const saved=localStorage.getItem('fulllife_visual_weather');if(saved==='sunny'||saved==='rain')visualWeather=saved;}catch{}
const weatherSelect=document.getElementById('visual-weather') as HTMLSelectElement|null;
if(weatherSelect){
 weatherSelect.value=visualWeather;
 weatherSelect.addEventListener('change',()=>{
  visualWeather=weatherSelect.value==='sunny'?'sunny':weatherSelect.value==='rain'?'rain':'auto';
  try{localStorage.setItem('fulllife_visual_weather',visualWeather);}catch{}
  lastSkyMinute=-1;
 });
}
function renderedWeather(weather:WeatherState):WeatherState{
 if(visualWeather==='sunny')return {...weather,condition:'clear',precipitation:0,cloudCover:.04,lightning:0};
 if(visualWeather==='rain')return {...weather,condition:'rain',precipitation:.6,cloudCover:.78,lightning:0};
 return weather;
}
const touchSizeInput=document.getElementById("touch-button-size") as HTMLInputElement|null;
const touchSizeValue=document.getElementById("touch-button-size-value");
let preferredTouchSize=72;
try{const saved=localStorage.getItem("fulllife_touch_button_size");if(saved!==null)preferredTouchSize=Number(saved);}catch{}
function applyTouchSize(){
 const {size,maximum}=touchButtonSize(preferredTouchSize,innerWidth);
 document.documentElement.style.setProperty("--touch-size",`${size}px`);
 document.body.classList.toggle("touch-controls-stacked",size*4+66>innerWidth);
 if(touchSizeInput){touchSizeInput.max=String(maximum);touchSizeInput.value=String(size);}
 if(touchSizeValue)touchSizeValue.textContent=`${size} px`;
}
touchSizeInput?.addEventListener("input",()=>{
 preferredTouchSize=Number(touchSizeInput.value);applyTouchSize();
 try{localStorage.setItem("fulllife_touch_button_size",String(preferredTouchSize));}catch{}
});
addEventListener("resize",applyTouchSize);applyTouchSize();
const settingsWrap = document.getElementById("settings-wrap");
const cityToolbar=document.querySelector<HTMLElement>(".topbar");
if(cityToolbar){
  const fitToolbar=()=>document.documentElement.style.setProperty("--toolbar-bottom",`${Math.ceil(cityToolbar.getBoundingClientRect().bottom)}px`);
  new ResizeObserver(fitToolbar).observe(cityToolbar);fitToolbar();
}
document.getElementById("settings-button")?.addEventListener("click", (event) => {
  event.stopPropagation();
  const open=settingsWrap?.classList.toggle("open");
  (event.currentTarget as HTMLElement).setAttribute("aria-expanded",String(Boolean(open)));
});
document.addEventListener("click", (event) => {
  if (settingsWrap && !settingsWrap.contains(event.target as Node)){settingsWrap.classList.remove("open");document.getElementById("settings-button")?.setAttribute("aria-expanded","false");}
});
document.querySelectorAll<HTMLButtonElement>(".panel-toggle").forEach((button) => {
  button.addEventListener("click", () => {
    const card = document.getElementById(button.dataset.panel || "");
    if (!card) return;
    const collapsed = card.classList.toggle("collapsed");
    button.textContent = collapsed ? "+" : "−";
  });
});

for (let i = 0; i < 100; i += 1) {
  const cell = document.createElement("div");
  cell.className = "neuron";
  brainGrid.appendChild(cell);
}

function num(value: number, digits = 0): string {
  return Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)
    : "—";
}

function formatAge(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "—";
  const days = Math.floor(totalSeconds / 86400);
  return `Day ${days + 1}`;
}

function setConnection(state: "authoritative" | "offline" | "connecting", label: string) {
  connection.dataset.state = state;
  const visitors=libertyView?.visitors?.stats;connectionLabel.textContent=label.replace(/\s*▾$/, "")+(visitors?` · ${visitors.visitors} KHÁCH${visitors.incomingSeats?` + ${visitors.incomingSeats} ĐANG ĐẾN`:""}`:"");
}

function extensionOrigin(error:unknown){
 const stack=String((error as {stack?:unknown}|null)?.stack||'');
 const firstFrame=stack.split('\n').find(line=>/^\s*at\s/.test(line))||'';
 return /(?:chrome|moz|safari)-extension:\/\//.test(firstFrame);
}
window.addEventListener("error",(event)=>{
  if(/^(?:chrome|moz|safari)-extension:\/\//.test(event.filename||'')||extensionOrigin(event.error))return;
  console.error("[fulllife] runtime error",event.error||event.message);
  if(connection.dataset.state==="connecting")setConnection("connecting","GRAPHICS ERROR · CENSUS RETRYING ▾");
});
window.addEventListener("unhandledrejection",(event)=>{
  if(extensionOrigin(event.reason))return;
  console.error("[fulllife] unhandled rejection",event.reason);
  if(connection.dataset.state==="connecting")setConnection("connecting","APP ERROR · CENSUS RETRYING ▾");
});

const apiBase = (import.meta.env.VITE_CIVILIZATION_API || "https://fruit-fly-civilization-free.luuhungdocs.workers.dev").replace(/\/$/, "");
const countryUI=importedMapRequested?null:new CountryUI({apiBase,onRefresh:()=>{void fetchSnapshot();}});
// On a tablet, avoid decoding a private world while roads/navigation and GPU
// resources are being initialized. The compact public census remains available.
let deviceHostReady=!importedMapRequested||!coarseDevice;
let mapStartupLabel='ĐANG MỞ BẢN ĐỒ 3D';
const mapStartupAt=performance.now();
const connectionHealth=new ConnectionHealth();
const localCity=new LocalCitySession(apiBase,value=>{
 const incoming=value as CivilizationSnapshot;
 if(!usableSnapshot(incoming))return;
 connectionHealth.accepted(incoming.simulationAgeSeconds,Date.now(),0);
 renderSnapshot(incoming);
 refreshConnectionHealth();
},undefined,importedMapRequested?'liberty':'default');
let lastLiveConnection:{state:"authoritative"|"offline"|"connecting";label:string;title:string}|null=null;
function refreshConnectionHealth(){
 if(localCity.updateRequired){
  const {reloadBlocked,recovery}=localCity.updateRequired;
  setConnection('connecting',reloadBlocked?recovery?.unsaved&&!recovery.saved?'UPDATE REQUIRED · UNSAVED PROGRESS':'CITY UPDATE REQUIRED · RELOAD PAGE':'UPDATING CITY');
  connection.title=recovery?.unsaved
   ? recovery.saved?'Your unsaved city document was retained on this device before the code update. It is not automatically merged over the current server owner.'
    :'Unsaved progress remains in this page because its recovery copy could not be saved. Automatic reload was stopped to avoid silently discarding it.'
   :'This page uses an older city map. One automatic reload loads the current simulator; repeated reload loops are disabled.';
  return;
 }
 if(Date.now()<localCity.quotaUntil){
  const resume=new Date(localCity.quotaUntil).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  if(localCity.active){
   const alive=snapshot?.flies?.filter(f=>f.alive).length||0;
   setConnection('connecting',`${alive} ALIVE · DEVICE RUNNING · CLOUD PAUSED`);
   connection.title=`Cloudflare Free daily duration is exhausted until ${resume}. This device continues simulating; latest private progress is ${localCity.localRecovery?.saved?'backed up on this device':'waiting for a local backup'}. It is not saved to the cloud yet.`;
  }else{
   setConnection('connecting',`CLOUD FREE LIMIT · RESUMES ${resume}`);
   connection.title='Cloudflare Free has reached its daily compute duration limit. The last confirmed city view stays visible. Requests resume automatically after the provider resets its quota.';
  }
  return;
 }
 if(localCity.active){
  const alive=snapshot?.flies?.filter(f=>f.alive).length||0;
  setConnection('authoritative',`${alive} ALIVE · RUNNING ON THIS DEVICE${localCity.syncing?' · SAVE PENDING':''}`);
  connection.title=localCity.lastError?'Chưa lưu được tiến trình: '+localCity.lastError:'Simulation runs in a worker on this device. Durable progress saves every 5 real seconds.';
  return;
 }
 if(localCity.preparing){
  const stage=localCity.startupStage==='download'?`ĐANG ĐỌC CƯ DÂN · ${(localCity.startupBytes/1048576).toFixed(1)} MB`:localCity.startupStage==='restore'?'ĐANG KHỞI TẠO CƯ DÂN':localCity.startupStage==='resident-geography'?'ĐANG NẠP LỊCH CƯ DÂN':localCity.startupStage==='catchup'?'ĐANG ĐỒNG BỘ NHỊP SỐNG':'ĐANG KẾT NỐI THÀNH PHỐ';
  setConnection('connecting',`${stage} · ${localCity.startupSeconds}s`);
  connection.title=localCity.lastError||'Đang tải bản lưu mới nhất. Nếu chậm, cảnh và cư dân công khai vẫn được cập nhật trong lúc chờ; tiến trình riêng được giữ nguyên.';
  return;
 }
 if(!deviceHostReady){setConnection('connecting',`${mapStartupLabel} · ${Math.floor((performance.now()-mapStartupAt)/1000)}s`);return;}
 const health=connectionHealth.view(Date.now(),navigator.onLine!==false);
 if(health.reason!=="live"){
  const alive=snapshot?.flies?.filter(f=>f.alive).length||residentDirectory.count||0;
  const label=health.reason==='delayed'?`SYNC DELAY · RETRYING · ${alive} ALIVE`
    :health.reason==='stale'?`STALE SNAPSHOT · ${health.reachable?'CITY REACHABLE':'RETRYING'} · ${alive} ALIVE`
    :health.reason==='offline'?alive?`OFFLINE · LAST GOOD ${alive} ALIVE · RETRYING`:'OFFLINE · RETRYING'
    :health.reachable?'CITY REACHABLE · CENSUS RETRYING':health.failures?'CONNECTING · CENSUS RETRYING':'CONNECTING · LOADING CENSUS';
  setConnection(health.reason==='stale'&&health.reachable?'connecting':health.state,label);
  if(health.state==='offline')residentDirectory.offline();
 }else if(lastLiveConnection)setConnection(lastLiveConnection.state,lastLiveConnection.label);
 const title=lastLiveConnection?.title||connection.title.split('\nSnapshot status:')[0];
 connection.title=`${title}\nSnapshot status: ${health.detail}${localCity.lastError?`\nDevice startup: ${localCity.lastError}`:""}`;
 connection.dataset.authoritativeSimulationSeconds=health.simulationTime===null?'unknown':String(health.simulationTime);
 connection.dataset.snapshotAgeSeconds=health.advanceAgeMs===null?'unknown':String(Math.floor(health.advanceAgeMs/1000));
}
window.setInterval(refreshConnectionHealth,1000);
const SNAPSHOT_CACHE_KEY = "fulllife:last-good-civilization-snapshot:v1";
const recoveryCache=new IdleSnapshotCache<CivilizationSnapshot>({
 write:value=>localStorage.setItem(SNAPSHOT_CACHE_KEY,JSON.stringify(value)),
 canWrite:()=>!document.hidden&&!playerCar.active,
 schedule:job=>{if(typeof requestIdleCallback==='function')requestIdleCallback(()=>job(),{timeout:1000});else window.setTimeout(job,0);},
});
const presentationClock=new CityClock(CITY_VIEW_PREDICTION_SECONDS);
let snapshot: CivilizationSnapshot | null = null;
let selectedFlyId: string | null = null;
const residentEyeSession=new ResidentEyeSession();
let latestFlyStates = new Map<string, FlyState>();
const eventHistory=new Map<string,CivilizationSnapshot["events"][number]>();
const residentActionHistory=new Map<string,Array<{at:number;action:string}>>();

function usableSnapshot(candidate: CivilizationSnapshot | null | undefined) {
  return Boolean(
    candidate &&
    Array.isArray(candidate.flies) &&
    candidate.flies.some((fly) => fly.alive) &&
    Number.isFinite(Number(candidate.simulationAgeSeconds)) &&
    Number(candidate.simulationAgeSeconds) >= 0
  );
}

function loadCachedSnapshot(): CivilizationSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as CivilizationSnapshot;
    return usableSnapshot(cached) ? cached : null;
  } catch {
    return null;
  }
}

function saveCachedSnapshot(value: CivilizationSnapshot) {
  if (!usableSnapshot(value)) return;
  recoveryCache.offer(value);
}

const residentDirectory=createResidentDirectory(id=>focusResident(id,true));
const residentAwarenessHost=document.querySelector<HTMLElement>('#fly-card .inspector');
const residentAwarenessUI=residentAwarenessHost?new ResidentAwarenessUI(residentAwarenessHost,()=>toggleResidentEyes()):null;
function focusResident(id:string,moveCamera=false){
 const visitor=libertyView?.visitors?.person(id),fly=latestFlyStates.get(id)||visitor;if(!fly?.alive)return;
 if(residentEyeSession.actorId)leaveResidentEyes();
 document.body.classList.remove('scenic-view','show-city-log');
 selectedFlyId=id;followSelected=false;if(visitor)renderVisitorInspector(visitor);else renderInspector(latestFlyStates.get(id)||null);void fetchSnapshot();
 if(moveCamera){
  if(playerCar.active){playerCar.stop();syncCarButton();}
  const visual=flyVisuals.get(id),target=libertyView?.active?libertyView.position(id)?.clone():visual?.current.clone()||new THREE.Vector3(fly.x||0,Math.max(1,fly.y||0),fly.z||0);
  if(!target)return;
  const position=libertyView?.active?libertyView.residentViewpoint(target):target.clone().add(new THREE.Vector3(-14,11,17));
  if(!libertyView?.active)for(const b of BUILDINGS)if(contains(b,{x:position.x,z:position.z},.6)&&position.y<b.h+3)position.y=b.h+5;
  player.teleport(position.x,position.y,position.z,true);freePosition.copy(position);cameraSprint.reset();
  const direction=target.sub(position).normalize();cameraYaw=Math.atan2(direction.x,direction.z);cameraPitch=Math.asin(direction.y);camera.fov=60;camera.updateProjectionMatrix();
 }
 document.getElementById('fly-card')?.classList.remove('collapsed');
 if(matchMedia('(max-width:980px), (pointer:coarse)').matches){document.body.classList.add('mobile-inspector-open');mobileInspectorToggle?.setAttribute('aria-expanded','true');if(mobileInspectorToggle)mobileInspectorToggle.textContent='CLOSE INFO';}
 for(const[fid,visual]of flyVisuals)visual.halo.visible=fid===id;
}
function closeSettings(){settingsWrap?.classList.remove('open');document.getElementById('settings-button')?.setAttribute('aria-expanded','false');}
document.getElementById('settings-residents')?.addEventListener('click',()=>{closeSettings();residentDirectory.open();});
document.getElementById('settings-events')?.addEventListener('click',()=>{closeSettings();document.body.classList.toggle('show-city-log');document.getElementById('events-card')?.classList.remove('collapsed');});

function renderVisitorInspector(guest:import('./liberty-session-tourism.ts').LibertySessionGuest){
 renderInspector(null);flyIdEl.textContent=guest.name||guest.id;flyBrainIdEl.textContent=guest.brain.id;
 flyBrainHistoryEl.textContent=`${guest.brain.decisionCount} quyết định · ${guest.brain.memory.episodes.length} ký ức`;
 flyConnectomeEl.textContent='Hành vi du khách trong phiên';flyAgeEl.textContent=`${guest.ageYears} tuổi`;flyActionEl.textContent=guest.action||guest.phase;flyBrainEl.textContent=guest.brain.lastDecision;
 flyHomeEl.textContent=guest.hotelId?libertyView?.visitors?.place(guest.hotelId)?.name||'Khách sạn':'Khách tham quan trong ngày';flyJobEl.textContent='Du khách';flyMoneyEl.textContent=guest.money.toFixed(2)+' H$';flyHealthEl.textContent=String(guest.health);
 flyNeedsEl.textContent=`Đói ${Math.round(guest.hunger)} · khát ${Math.round(guest.thirst)} · năng lượng ${Math.round(guest.energy)}`;
 flyScheduleEl.textContent=`${libertyView?.visitors?.place(guest.currentLocationId||'')?.name||'Francis Airport'} → ${libertyView?.visitors?.place(guest.targetLocationId||'')?.name||'Đang chọn điểm đến'}`;
 flyLearningEl.textContent=`${guest.visits} lần tới nơi · chi tiêu ${guest.expenses.toFixed(2)} H$`;
}
function renderInspector(fly: FlyState | null) {
  countryUI?.syncSelected(fly);
  residentAwarenessUI?.sync(fly,snapshot?.simulationAgeSeconds||0,residentEyeSession.actorId===fly?.id);
  if (!fly) {
    flyIdEl.textContent = "click a fly";
    flyBrainIdEl.textContent = "—";
    flyBrainHistoryEl.textContent = "—";
    flyConnectomeEl.textContent = "—";
    flyNeuralStepsEl.textContent = "—";
    const social=document.getElementById('fly-social-life');if(social)social.textContent='—';
    flyAgeEl.textContent = flyActionEl.textContent = flyJobEl.textContent = flyPartnerEl.textContent =
      flyChildrenEl.textContent = flyMoneyEl.textContent = flyDebtEl.textContent = flyBrainEl.textContent = flyHomeEl.textContent =
      flySleepEl.textContent = flyNeedsEl.textContent = flyRelationshipEl.textContent = flyFamilyEl.textContent =
      flyClassEl.textContent = flyBusinessEl.textContent = flyLawEl.textContent = flyLearningEl.textContent = flyScheduleEl.textContent = flyStressEl.textContent = flyHappyEl.textContent = flyExciteEl.textContent = flyHealthEl.textContent = "—";
    for (const el of [stressMeter, happyMeter, exciteMeter, healthMeter]) el.style.width = "0%";
    return;
  }
  const social=document.getElementById('fly-social-life');
  if(social){const r=fly.relationships;social.textContent=r?`${r.friends.length} bạn · ${r.friends.slice(0,3).join(', ')||'chưa thân'} · chăm sóc ${Math.round(r.profile.careMinutes)} phút${r.task?` · ${r.task.kind==='care'?'đang chăm':'đang thăm'} ${r.task.targetId}`:''}`:'—';}
  flyIdEl.textContent = fly.id + (fly.pregnant ? " · pregnant" : "");
  const itineraryVisitor=fly.kind==='visitor'&&!fly.brainId;
  flyBrainIdEl.textContent = fly.brainId || (itineraryVisitor?'Visitor travel itinerary':"legacy brain pending");
  flyBrainHistoryEl.textContent = `${num(fly.brainDecisionCount || 0)} decisions · ${num(fly.brainMemoryCount || 0)} memories`;
  const fc = fly.fullConnectome;
  flyConnectomeEl.textContent = fc?.connected && fc.fullConnectome
    ? `${num(fc.neurons)} neurons · ${num(fc.edges)} edges`
    : itineraryVisitor?'Travel and spending model':"connecting…";
  flyNeuralStepsEl.textContent = fc?.connected
    ? `${num(fc.neuralStepsTotal)} · ${num(fc.activeNeurons)} active${fc.steppedThisSync ? " · stepped" : " · cached"}`
    : "—";
  flyAgeEl.textContent = `${fly.ageYears.toFixed(1)}y · ${fly.sex} · Gen ${fly.generation}`;
  flyActionEl.textContent = fly.action + (fly.mentalHealthCrisis ? " · crisis" : "");
  flyBrainEl.textContent = `${fly.brainDecision || fly.action} · ${Math.round((fly.brainConfidence ?? 0) * 100)}%`;
  flyJobEl.textContent = fly.militaryRank?`${fly.militaryRank.name}${fly.militaryCommanderId?' · đơn vị '+fly.militaryCommanderId:''}`:fly.jobTitle || (fly.ageYears < 18 ? "child" : fly.ageYears > 75 ? "retired" : "unemployed");
  const homeBuilding=BUILDINGS.find(building=>building.id===fly.housingUnitId);
  flyHomeEl.textContent=homeBuilding?.luxury
    ? `${homeBuilding.id} · ${fly.ownsHome?'sở hữu':'cư trú'} · giá căn hộ ${num(homeBuilding.purchaseValue||0)} H$`
    : fly.ownsHome ? `owned · tier ${fly.homeTier || 1}` : "rented unit";
  const housingInfo=snapshot?.housing?.apartmentBlocks.find(building=>building.id===fly.housingUnitId)||snapshot?.housing?.groundHouses?.find(building=>building.id===fly.housingUnitId);
  if(homeBuilding){
    const capacity=housingInfo?.capacity??homeBuilding.capacity??(homeBuilding.kind==='house'?1:10);
    flyHomeEl.textContent+=` · ${homeBuilding.id} · ${housingInfo?.occupiedHouseholds??(housingInfo&&'occupants'in housingInfo?housingInfo.occupants:0)}/${capacity} hộ${housingInfo?.residentCount!==undefined?` · ${housingInfo.residentCount} cư dân`:''}`;
  }
  flyHomeEl.textContent+=` · ${districtProfile(fly.district||{x:fly.homeX,z:fly.homeZ}).name}${fly.localAirQuality!=null?` · không khí ${fly.localAirQuality}/100`:''}`;
  flyPartnerEl.textContent = fly.partnerId || (fly.flirtingWith ? `flirting: ${fly.flirtingWith}` : "single");
  flyChildrenEl.textContent = String(fly.children?.length || 0);
  flyMoneyEl.textContent = `${num(fly.money, 1)} / ${num(fly.savings, 1)} H$`;
  flyDebtEl.textContent = `${num(fly.debt + (fly.bankLoan || 0),1)} H$ + power ${num(fly.utilityDebt||0,1)} · ${fly.powerOn===false?"POWER CUT":"powered"} · ${fly.vehicle||fly.transitMode||"walk"}${fly.vehicle&&Number(fly.vehicleCondition??100)<100?` · xe ${num(fly.vehicleCondition??100,0)}%`:""}${fly.vehicleLoan?` · trả góp ${num(fly.vehicleLoan.balance,1)} H$ còn lại (${fly.vehicleLoan.dailyPayment}/ngày, 0%)`:""}${fly.vehicle?.includes("car")&&fly.drivingStyle?` · ${fly.drivingStyle==="reckless"?"lái liều":"lái cẩn thận"} · ${fly.drivingExperiences||0} kinh nghiệm · ${fly.drivingFines||0} lần phạt`:""}${fly.metroTransfers?` · ${fly.metroTransfers} lần đổi tuyến`:""}`;
  flySleepEl.textContent = `${fly.sleeping ? "sleeping 💤" : "awake"} · caffeine ${num(fly.caffeine || 0)} · sleep debt ${num(fly.sleepDebt || 0)}`;
  flyNeedsEl.textContent = `hunger ${num(fly.hunger)} · thirst ${num(fly.thirst || 0)}`;
  flyRelationshipEl.textContent = fly.partnerId
    ? `${fly.partnerId} · ${num(fly.relationshipYears || 0, 2)}y · trust ${num(fly.relationshipTrust || 0)}% · jealousy ${num(fly.jealousy || 0)}% · affairs ${fly.infidelityCount || 0}${fly.lastAffairWith && fly.affairDiscovered===false ? " · secret" : ""}`
    : (fly.flirtingWith ? `flirting ${fly.flirtingWith}` : "single");
  flyFamilyEl.textContent = fly.partnerId
    ? `${Math.round((fly.familyReadiness || 0) * 100)}% ready · wait ${num(fly.familyWaitYears || 0, 2)}y`
    : "—";
  flyClassEl.textContent = fly.socialClass || "working";
  flyBusinessEl.textContent = fly.businessId
    ? `${fly.businessId} · equity ${num(fly.businessEquity || 0)} H$`
    : `no business · credit ${num(fly.creditScore || 0)}`;
  const skillNames = Object.entries(fly.professionSkills || {}).filter(([,v]) => Number(v) > 0.45).map(([k]) => k).slice(0,2);
  flyLawEl.textContent = `${Math.round((fly.lawAwareness||0)*100)}% aware · ${fly.lawViolations||0} violations · ${fly.criminalRecordCount||0} charges${fly.sentence?" · "+fly.sentence:fly.arrested?" · DETAINED":fly.wanted?" · WANTED":""}${skillNames.length?" · "+skillNames.join("/"):""}`;
  flyLearningEl.textContent = `IQ-like ${Math.round((fly.intelligence || 0) * 100)} · edu ${num(fly.educationLevel || 0,1)} · ${fly.schoolDays || 0} school days${fly.teacherId ? " · teacher " + fly.teacherId : ""}`;
  flyScheduleEl.textContent = `${fly.chronotype || "day"} · start ${String(Math.round(fly.preferredWorkStart || 0)).padStart(2,"0")}:00 · ${num(fly.preferredWorkHours || 0,1)}h · ${fly.partyId || "no party"}`;
  flyStressEl.textContent = `${num(fly.stress, 1)}%`;
  flyHappyEl.textContent = `${num(fly.happiness, 1)}%`;
  flyExciteEl.textContent = `${num(fly.excitement, 1)}%`;
  flyHealthEl.textContent = `${num(fly.health, 1)}%`;
  stressMeter.style.width = `${fly.stress}%`;
  happyMeter.style.width = `${fly.happiness}%`;
  exciteMeter.style.width = `${fly.excitement}%`;
  healthMeter.style.width = `${fly.health}%`;

  const modeledActivity = [
    fly.stress / 100,
    fly.hunger / 100,
    fly.excitement / 100,
    fly.happiness / 100,
    fly.energy / 100,
  ];
  const measured=Boolean(fc?.connected&&fc.fullConnectome);
  const activity=measured?(fc?.regionActivity||[]).map(v=>1-Math.exp(-v*95)):modeledActivity;
  const title=document.getElementById("brain-card-title");if(title)title.textContent=measured?'Measured FlyWire activity':'Modeled activity · brain pending';
  ([...brainGrid.children] as HTMLElement[]).forEach((cell, i) => {
    const a = activity[i % activity.length] ?? 0;
    cell.style.background = `rgba(102,227,157,${0.05 + a * 0.9})`;
    cell.style.boxShadow = a > 0.72 ? `0 0 8px rgba(102,227,157,${a * 0.65})` : "none";
  });
  brainNote.textContent = measured
    ? `${fly.brainId}: ${num(fc!.neurons)} neurons · ${num(fc!.edges)} connections · ${num(fc!.neuralStepsTotal)} LIF steps measured. The grid shows regional spike rates. Each step is 1 biological millisecond; budgeted batches run slower than biological real time.`
    : `${fly.brainId||'Brain'}: awaiting a full-connectome checkpoint. These bands show city-state inputs, not measured neuronal spikes.`;
}

function renderSnapshot(s: CivilizationSnapshot) {
  presentationClock.setLocalMode(s.runtime?.platform==='browser-worker');
  if(!presentationClock.accept(s.simulationAgeSeconds,performance.now(),s.timeScale||120))return;
  snapshot = s;
  const clockScale=document.getElementById('city-time-scale');if(clockScale)clockScale.textContent=`1 giây thật = ${s.timeScale||120} giây trong thành phố`;
  militaryCrewShips.clear();for(const ship of s.publicServices?.military?.ships||[])for(const id of ship.crewIds)militaryCrewShips.set(id,ship);
  snapshotReceivedAt=performance.now();
  const neuralLive = Boolean(s.neuralBridge?.allBrainsReady && s.neuralBridge?.independentDynamicState);
  const living=(s.flies||[]).filter(f=>f.alive);
  residentDirectory.update(living,s.deaths,s.births,s.mortality?.byCause);
  setConnection(s.authoritative?"authoritative":"offline",`${living.length} ALIVE · ${s.authoritative?(neuralLive?"FULL CONNECTOME":"CITY LIVE"):"LAST KNOWN"} ▾`);
  if(s.mapVersion!==MAP_VERSION)setConnection("connecting",`${living.length} ALIVE · ${Number(s.mapVersion)>MAP_VERSION?'CÓ BẢN MỚI · TẢI LẠI TRANG':'ĐANG CẬP NHẬT MÁY CHỦ'} ▾`);
  const residentBrains=s.neuralBridge?.registeredResidentBrains??s.neuralBridge?.registeredBrains??0;
  connection.title=`${living.length} living residents. ${residentBrains}/${living.length} resident brains and ${s.neuralBridge?.registeredVisitorBrains||0} visitor brains have fresh measured checkpoints.`;
  const neuralCensus=document.getElementById("neural-census"),neuralCadence=document.getElementById("neural-cadence");
  if(neuralCensus)neuralCensus.textContent=`${residentBrains} / ${living.length} · ${neuralLive?'FULL GRAPH':'WARMING'}`;
  if(neuralCadence)neuralCadence.textContent=s.neuralBridge?.intervalMs?`${s.neuralBridge.stepsPerCycle||0} steps / ${Math.round(s.neuralBridge.intervalMs/60000)} min · ${s.neuralBridge.error?'retrying':'CPU budgeted'}`:'Preparing full FlyWire…';
  if(!s.authoritative)residentDirectory.offline();
  const policy=document.getElementById("welfare-policy");
  if(policy)policy.textContent=s.welfare?`Birth grant ${s.welfare.birthGrantPerChild.toLocaleString()} H$ / child · meals ${s.welfare.essentialMealPrice} H$ · water & park rides free · population target ${s.welfare.populationTarget||500} (immigration below ${s.welfare.immigrationThreshold||450}) · wheel ${s.parkLeisure?.passengers||0} riding / ${s.parkLeisure?.completedRides||0} completed`:'Awaiting public-support policy update';
  const air=s.aviation;
  const airBoard=document.getElementById("aviation-board");
  const fareBoard=document.getElementById("aviation-fares");
  const flightTime=(t:number)=>new Date(t*1000).toISOString().slice(11,16);
  if(airBoard&&air)airBoard.textContent=`${air.weatherClosed?'WEATHER HOLD':'FLIGHTS OPERATING'} · HCA → HIA ${flightTime(air.nextCityFlight.departure)} · HIA → HCA ${flightTime(air.nextIslandFlight.departure)} · ${air.passengers}/${air.seats} airborne · ${air.holidaymakers} on holiday · ${air.completedHolidays} returned`;
  if(fareBoard&&air)fareBoard.textContent=`Island return ${air.fares.roundTrip.toFixed(0)} H$ · full-board night ${air.fares.resortNight.toFixed(0)} H$ · kayak ${air.fares.beachActivity.toFixed(0)} H$ · skyline helicopter ${air.fares.helicopter.toFixed(0)} H$ / ${air.heliSeats} guests. Check in 30 game-min early. Return seat reserved; weather cancellations refunded.`;
  worldAge.textContent = formatAge(s.simulationAgeSeconds);
  population.textContent = `${num(living.length)} flies`;
  generation.textContent = num(s.generation);
  speed.textContent = "1s = 2m";
  for(const id of ['hansdrex','north-city'] as const){
    const board=document.getElementById(`${id}-stats`);
    const data=s.mainlandStats?.[id], nation=s.international?.countries?.find(c=>c.id===id);
    if(board&&nation){
      const sportsVisits=id==='north-city'&&s.regionalAviation?.northSportsVisits!=null?`${num(s.regionalAviation.northSportsVisits)} lượt khách Hansdrex tới khu thể thao`:'';
      const finances=`Ngân sách ${num(nation.cash??0)} H$ · Trợ cấp sinh ${num(nation.populationPolicy?.birthGrant??0)} H$`;
      const residents=`${num(data?.residents??nation.residents??0)} cư dân${data?` · ${num(data.working)} có việc`:''}`;
      const workforce=id==='hansdrex'?s.hansdrexEmployment:null;
      const jobs=workforce?`Main City · ${num(workforce.mainShare*100,1)}% việc làm (mục tiêu ${num(workforce.mainTarget*100)}%) · ${num(workforce.inboundMorning)} người đang đi làm vào trung tâm sáng nay`:'';
      const exchanges=id==='hansdrex'&&s.regionalAviation?`5 trường Main City · ${num(s.regionalAviation.exchangeStudents??0)} học viên North City đã vào lớp`:'';
      const f1=id==='north-city'?s.northF1:null;
      const leader=f1?.activeRace?Math.min(f1.activeRace.totalLaps,1+Math.floor(Math.max(0,...f1.activeRace.cars.map(c=>c.progress??0)))):0;
      const race=f1?f1.activeRace?`Grand Prix · vòng ${leader}/${f1.activeRace.totalLaps} · ${num(f1.activeRace.cars.length)} xe đang đua · ${num(f1.trackCrowd?.total??0)} khán giả đã vào sân`
        :`Grand Prix · ${num(f1.races)} cuộc đua · kỳ tới ngày ${Math.floor(f1.nextAt/86400)} lúc ${flightTime(f1.nextAt)}`:'';
      const trackClosed=f1?.trackClosure&&s.simulationAgeSeconds>=f1.trackClosure.startsAt&&s.simulationAgeSeconds<f1.trackClosure.endsAt
        ?'Đường đua đang đóng với xe và người đi bộ':'';
      const raceFinances=f1?`Doanh thu vé Grand Prix ${num(f1.revenue)} H$ · ${num(f1.charterArrivals)} khách charter đã tới / ${num(f1.charterDepartures)} đã về`:'';
      const farming=s.international?.economy;
      const agriculture=id==='hansdrex'&&farming?.fruitFarm?`Trang trại trái cây · ${num(farming.fruitFarm.workers)}/${num(farming.fruitFarm.capacity)} nhân viên · ${num(farming.fruitFarm.inventory)} quả trong kho · giữ 1/10 để trồng lại`
        :id==='north-city'&&farming?.farm?`Nông trại · ${num(farming.farm.workers)} nhân viên · ${num((farming.farm.stock?.rice??0)+(farming.farm.stock?.vegetables??0))} suất gạo/rau · ${num(farming.farm.stock?.seeds??0)} giống`:'';
      board.textContent=[residents,finances,jobs,exchanges,agriculture,race,trackClosed,raceFinances,data?`${num(data.students)} người học · ${num(data.graduates)} tốt nghiệp`:'',data?`${num(data.fires)} đám cháy · ${num(data.projects)} công trình`:'',sportsVisits].filter(Boolean).join('\n');
    }
  }
  const space=document.getElementById('spaceworks-activity');
  if(space&&s.spaceProgram){
    const program=s.spaceProgram,mission=program.active;
    const status=mission?(s.simulationAgeSeconds<mission.departure?'Đếm ngược':'Đang phóng'):'Chuẩn bị';
    space.textContent=`Hansdrex Spaceworks · ${num(program.employees)} nhân viên · ${num(program.missions)} nhiệm vụ · ${status}`;
  }
  const activity=document.getElementById("city-activity");if(activity)activity.textContent=s.activity?`${s.activity.working} working · ${s.activity.traveling} traveling · ${s.activity.indoors} indoors`:"Awaiting activity telemetry";
  const transit=document.getElementById("transit-activity");if(transit)transit.textContent=s.transit?`${s.transit.passengers} aboard · ${s.transit.waiting} waiting · ${s.transit.completedTrips} completed trips${s.roadTraffic?` · ${s.roadTraffic.drivingCars} ô tô đang chạy · ${s.roadTraffic.parkedCars} đỗ sát lề`:""}`:"Awaiting transit telemetry";
  births.textContent = num(s.births);
  deaths.textContent = num(s.deaths);
  food.textContent = num(s.foodReserve);
  money.textContent = `${num(s.moneySupply, 0)} ${s.currency?.code || "H$"}`;
  inflationEl.textContent = `${num(s.centralBank?.inflationRate ?? s.economy?.inflationRate ?? 0, 1)}%`;
  employedEl.textContent = num(Number(s.economy?.employed || 0));
  presidentEl.textContent = s.politics?.presidentId || (s.politics?.campaignActive ? "campaigning…" : "—");
  academyTeacherEl.textContent = s.education?.teacherId || "—";
  const grid=s.utilities?.powerPlant;
  powerGridEl.textContent=grid ? `${grid.gridOnline===false?"BLACKOUT":"ONLINE"} · ${num(grid.generation||0)} / ${num(grid.demand||0)}` : "—";
  powerCutsEl.textContent=num(Number(s.utilities?.disconnectedHouseholds||0));
  gameClockEl.textContent = s.gameClock || "--:--";
  gameDayEl.textContent = `DAY ${s.day || 1}`;
  const weather = s.weather || {};
  const condition = weather.condition || "clear";
  const weatherIcon =
    condition === "thunderstorm" ? "⛈️" :
    condition === "heavy_rain" ? "🌧️" :
    condition === "rain" ? "🌦️" :
    condition === "cloudy" ? "☁️" :
    weather.sunset?.active && (weather.sunset?.quality || 0) > 0.45 ? "🌇" : "☀️";
  weatherIconEl.textContent = weatherIcon;
  weatherLabelEl.textContent = (weather.label || condition).toUpperCase().replaceAll("_", " ");
  weatherRiskEl.textContent = `${Math.round((weather.danger || 0) * 100)}%`;
  temperatureEl.textContent = `${num(weather.temperatureC || 0, 1)}°C`;

  for(const e of s.events||[])eventHistory.set(e.id||`${e.day}:${e.time}:${e.type}:${e.text}`,e);
  while(eventHistory.size>100)eventHistory.delete(eventHistory.keys().next().value!);
  const rows=[...eventHistory.values()].slice(-40).reverse();
  events.replaceChildren(...rows.map((e) => {
    const row = document.createElement("div");
    const icon =
      e.type === "birth" ? "🐣 " :
      e.type === "relationship" ? "❤ " :
      e.type === "flirt" ? "✨ " :
      e.type === "breakup" ? "💔 " :
      e.type === "accident" ? "⚠ " :
      e.type === "weather" ? "🌦 " :
      e.type === "weather_injury" ? "🌧 " :
      e.type === "weather_death" ? "⛈ " :
      e.type === "death" ? "† " :
      e.type === "job" || e.type === "work" || e.type === "hire" || e.type === "labor" ? "▣ " :
      e.type === "school" || e.type === "education" ? "🎓 " :
      e.type === "salary" ? "$ " :
      e.type === "monetary_policy" ? "🏦 " :
      e.type === "grid_outage" || e.type === "power_cut" ? "⚡ " :
      e.type === "grid_restored" || e.type === "power_reconnected" ? "💡 " :
      e.type === "crime" || e.type === "assault" || e.type === "homicide" || e.type === "power_theft" ? "🚨 " :
      e.type === "capital_sentence" || e.type === "execution" ? "⚖ " :
      e.type === "election_campaign" || e.type === "election_result" || e.type === "party_founded" ? "🗳 " :
      e.type === "political_argument" ? "💬 " :
      e.type === "infidelity" || e.type === "infidelity_discovered" ? "💔 " :
      e.type === "relationship_conflict" || e.type === "breakup" ? "⚠ " :
      e.type === "metro_boarding" ? "🚇 " :
      e.type === "heli_boarding" || e.type === "heli_trial_ticket" || e.type === "heli_trial_batch" ? "🚁 " :
      e.type === "heli_landing" || e.type === "heli_trial_complete" ? "🚁 " :
      e.type === "vehicle_purchase" ? "◆ " : "";
    row.textContent = `D${e.day ?? s.day} ${e.time || ""} · ${icon}${e.text}`;
    return row;
  }));
  if (!rows.length) events.textContent = "Civilization is running; no recent events.";

  const actors=[...(s.flies||[]),...(s.cityVisitors?.visitors||[]),...(importedMapRequested?[]:s.northF1?.foreignVisitors||[]),...(importedMapRequested?[]:s.worldCup?.foreignVisitors||[])];
  latestFlyStates = new Map(actors.map((fly) => [fly.id, fly]));
  libertyView?.sync(actors,s.simulationAgeSeconds,s.timeScale||120);
  libertyView?.syncFlights(s.cityVisitors?.airportTraffic?.flights);
  if(importedMapRequested)photoAlbum.sync(s.cityVisitors?.photos||[]);
  if(!importedMapRequested){
  syncFlyMeshes(actors);
  updateHeliTourState(actors);
  updateMetroStationOccupancy(actors);
  personalCars.sync(actors,s.roadTraffic?.incidents);
  if(s.urbanWorld){urbanVisuals.sync(s.urbanWorld);refreshStreetSurfaceLayout();newYorkVisuals.sync(s.urbanWorld.buildings);storefrontVisuals.sync(s.urbanWorld.buildings);cityFacadeBatches.sync();}
  if(s.urbanWorld?.fireService)emergencyVisuals.sync(s.urbanWorld.fireService);
  if(s.civicConflict)civicVisuals.sync(s.civicConflict);
  governmentVisuals.sync(s.publicServices);
  }
  const publicBoard=document.getElementById('public-service-activity');if(publicBoard&&s.publicServices)publicBoard.textContent=`Quân đội ${s.publicServices.army.count}/${s.publicServices.army.target} · Cảnh sát ${s.publicServices.police.count}/${s.publicServices.police.target} · ${s.publicServices.trainingFlights} chuyến huấn luyện`;
  const industryBoard=document.getElementById('industry-activity');if(industryBoard&&s.industrialEconomy)industryBoard.textContent=`Công nghiệp: ${s.industrialEconomy.companies.length}/${s.industrialEconomy.plants.length} xưởng hoạt động · ${s.industrialEconomy.delivered+(s.industrialEconomy.regionalFreight?.delivered||0)} đơn hàng đã giao · ${s.industrialEconomy.regionalFreight?.driving||0} xe tải liên vùng đang chạy`;
  const districtBoard=document.getElementById('district-economy');if(districtBoard&&s.districtEconomy)districtBoard.textContent=s.districtEconomy.map(d=>`${d.name}: ${d.residents} dân · lương ${Math.round(d.wage*100)}% · thuê nhà ${Math.round(d.housing*100)}% · không khí ${Math.round((1-d.pollution)*100)}/100`).join('\n');
  if(!importedMapRequested){
  if(s.industrialEconomy)industrialVisuals.sync({...s.industrialEconomy,trucks:[...(s.international?.economy?.trucks||[]).map(t=>({...t,motionSpeed:t.speed,at:s.simulationAgeSeconds})),...s.industrialEconomy.trucks]});
  if(s.sportsLuxury){
    const roofs = new Map(BUILDINGS.map(building => [building.id, building]));
    const pads = s.sportsLuxury.pads.filter(pad => {
      if (!pad.rooftop) return true;
      const building = roofs.get(pad.locationId);
      return s.mapVersion===MAP_VERSION && building?.kind!=='landmark' && building && !['cleared','collapsed','construction'].includes(building.urbanStage ?? '');
    });
    sportsVisuals.sync({...s.sportsLuxury,pads});
    sportsVisuals.syncWorldCup(s.worldCup?.event||null);
    setPlayerHelipads(pads);
  }
  if(s.cityVisitors){visitorVisuals.sync(s.cityVisitors,actors);visitorAircraft.sync(s.cityVisitors.airportTraffic?.flights);photoAlbum.sync(s.cityVisitors.photos||[]);}
  regionalAircraft.sync(s.regionalAviation);
  northF1Visuals.sync(s.northF1);
  nationalDefenseVisuals.sync(s.nationalDefense,s.nationalServices);
  }
  countryUI?.sync(s);
  updateSocietyBoard(s);
  // The animation frame owns lighting and signals. A delayed snapshot must not
  // repaint a past signal phase between frames using the presentation clock.
  lastSkyMinute=-1;

  if(selectedFlyId&&libertyView?.visitors?.person(selectedFlyId)){renderVisitorInspector(libertyView.visitors.person(selectedFlyId)!);}
  else if (selectedFlyId && latestFlyStates.has(selectedFlyId)) {
    renderInspector(latestFlyStates.get(selectedFlyId) || null);
  } else {
    const firstLiving = (s.flies || []).find((f) => f.alive) || null;
    if (firstLiving && !selectedFlyId) selectedFlyId = firstLiving.id;
    renderInspector(firstLiving);
  }
}

function updateHeliTourState(flies:FlyState[]){
  const riders=flies.filter((f)=>f.alive&&f.heliPassenger);
  heliGuestCount=riders.length;
  updateSpriteText(heliOccupancy,`HELI TOUR · ${heliGuestCount} GUEST${heliGuestCount===1?"":"S"}`);
  if(riders.length){
    const lead=riders[0];
    heliTarget.set(lead.x,Math.max(lead.y,3),lead.z);
    heliOccupancy.visible=true;
  }else{
    heliTarget.copy(heliPadCenter).add(new THREE.Vector3(0,2.2,0));
    heliOccupancy.visible=graphics.metroDetail>=1;
  }
}

let nextHealthProbeAt=0;
async function probeCityHealth(){
  if(document.hidden||navigator.onLine===false||Date.now()<nextHealthProbeAt||Date.now()<localCity.quotaUntil)return;
  nextHealthProbeAt=Date.now()+45_000;
  try{
    await requestCitySnapshot(`${apiBase}/health?view=brief`,{
      read:response=>response.json() as Promise<{ok?:boolean;worldId?:string;simulationAgeSeconds?:number}>,
      usable:value=>value?.ok===true&&typeof value.worldId==='string'&&Number.isFinite(value.simulationAgeSeconds),
    });
    connectionHealth.reachable(Date.now());
    refreshConnectionHealth();
  }catch(error){
    const quota=error as {code?:string;retryAt?:number};
    if(quota?.code==='cloudflare_free_duration_exhausted')localCity.deferQuota(Number(quota.retryAt));
    // A lightweight probe never turns a failed census into a live snapshot.
  }
}

function restoreCachedSnapshot(){
  if(snapshot&&usableSnapshot(snapshot))return;
  const cached=loadCachedSnapshot();
  if(!cached)return;
  connectionHealth.cached(Date.parse(cached.serverTime));
  try{renderSnapshot({...cached,authoritative:false});}
  catch(error){console.error('[fulllife] cached snapshot render failed',error);}
}

async function fetchSnapshotOnce() {
  if(Date.now()<localCity.quotaUntil){restoreCachedSnapshot();refreshConnectionHealth();return;}
  if(localCity.updateRequired){refreshConnectionHealth();return;}
  const privateSelectedId=selectedFlyId?.startsWith('SVIS:')?null:selectedFlyId;localCity.select(privateSelectedId);
  if(localCity.active)return;
  if(deviceHostReady)localCity.start(privateSelectedId);
  // Avoid duplicate downloads during a normal handoff. A stalled startup may
  // resume a compact public view every 30s without discarding its private worker.
  if(localCity.preparing&&!localCity.pollObserverDuringStartup()){refreshConnectionHealth();void probeCityHealth();return;}
  // The civilization keeps running without a viewer; hidden tabs do not poll/render it.
  if (document.hidden) return;
  refreshConnectionHealth();
  let payload: CivilizationSnapshot;
  const probeTimer=setTimeout(()=>{void probeCityHealth();},12_000);
  try {
    payload = await requestCitySnapshot(`${apiBase}/api/civilization/state?view=observer&transport=compact${importedMapRequested?'&profile=liberty':''}${privateSelectedId?`&selected=${encodeURIComponent(privateSelectedId)}`:""}`, {
      read:async response=>await readCitySnapshot(response) as CivilizationSnapshot,
      usable:usableSnapshot,
      deadlineMs:OBSERVER_TIMEOUT_MS,
    });
  } catch (error) {
    const quota=error as {code?:string;retryAt?:number};
    if(quota?.code==='cloudflare_free_duration_exhausted')localCity.deferQuota(Number(quota.retryAt));
    connectionHealth.failed();
    console.error("[fulllife] civilization fetch failed", error);
    restoreCachedSnapshot();
    void probeCityHealth();
    refreshConnectionHealth();
    if (!snapshot) events.textContent = "Waiting for the city census. The last confirmed view will stay visible during retries.";
    return;
  }finally{clearTimeout(probeTimer);}
  if(localCity.active)return;
  if(payload.authoritative&&snapshot&&!snapshot.authoritative)presentationClock.reset();
  else if(snapshot&&payload.simulationAgeSeconds<snapshot.simulationAgeSeconds){refreshConnectionHealth();return;}
  if(payload.authoritative)connectionHealth.accepted(payload.simulationAgeSeconds,Date.now(),Number(payload.runtime?.sampledCatchup?.snapshotAgeSeconds)*1_000);
  else connectionHealth.failed();
  try{saveCachedSnapshot(payload);}catch(error){console.error("[fulllife] snapshot recovery cache failed",error);}
  try {
    renderSnapshot(payload);
  } catch (error) {
    // A WebGL/UI problem must never be reported as a dead civilization server.
    console.error("[fulllife] snapshot visual render failed", error);
    const living = (payload.flies || []).filter((f) => f.alive).length;
    setConnection(payload.authoritative ? "authoritative" : "connecting", `${living} ALIVE · CITY LIVE · VISUAL DEGRADED ▾`);
  }
  lastLiveConnection={state:connection.dataset.state as "authoritative"|"offline"|"connecting",label:connectionLabel.textContent||'',title:connection.title.split('\nSnapshot status:')[0]};
  refreshConnectionHealth();
}

// ---------- Three.js city ----------
const host = $("world");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x93b8cf);
const initialFog=cityFogRange();
scene.fog = new THREE.Fog(0x93b8cf, initialFog.near, initialFog.far);

let snapshotFetchPending=false;
async function fetchSnapshot(){
 if(snapshotFetchPending||document.hidden)return;
 snapshotFetchPending=true;try{await fetchSnapshotOnce();}finally{snapshotFetchPending=false;}
}
addEventListener("visibilitychange",()=>{if(document.hidden)localCity.release();else void fetchSnapshot();});
addEventListener('pagehide',()=>localCity.release());
addEventListener("online",()=>{refreshConnectionHealth();void fetchSnapshot();});
addEventListener("offline",refreshConnectionHealth);

const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.08, 7000);
// The scene has its own MSAA target; the fullscreen output needs neither
// default-framebuffer MSAA nor depth. The compatibility path keeps native AA.
function createViewerRenderer(){
 const attributes:WebGLContextAttributes={alpha:false,powerPreference:graphicsPreset==='low'?'low-power':'high-performance'};
 if(importedMapRequested){
  // Lightweight imported-map mode: a single native framebuffer. Log depth
  // retains world-scale precision without a floating HDR/MSAA target or an
  // extra full-screen output pass. Both native and offscreen AA stay disabled.
  const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{...attributes,antialias:false,depth:true});
  return new THREE.WebGLRenderer({canvas,context:context||undefined,antialias:false,logarithmicDepthBuffer:true,powerPreference:attributes.powerPreference,precision:'highp'});
 }
 let canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{...attributes,antialias:false,depth:false});
 const supportsMSAA=(format:number)=>Boolean((context?.getInternalformatParameter(context.RENDERBUFFER,format,context.SAMPLES) as Int32Array|null)?.includes(4));
 const reverseDepth=new URLSearchParams(location.search).get('depth')!=='log'&&Boolean(context?.getExtension('EXT_clip_control')&&context.getExtension('EXT_color_buffer_float')&&supportsMSAA(context.DEPTH_COMPONENT32F)&&(supportsMSAA(context.R11F_G11F_B10F)||supportsMSAA(context.RGBA16F)));
 if(!reverseDepth){
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  canvas=document.createElement('canvas');context=canvas.getContext('webgl2',{...attributes,antialias:true,depth:true});
 }
 return new THREE.WebGLRenderer({canvas,context:context||undefined,antialias:!reverseDepth,logarithmicDepthBuffer:!reverseDepth,reversedDepthBuffer:reverseDepth,powerPreference:attributes.powerPreference,precision:'highp'});
}
const renderer=createViewerRenderer();
const renderTimings=new RenderTimings(renderer.getContext());
// Limit oversized Retina framebuffers while keeping all Ultra geometry and materials.
const renderPixelRatio=()=>Math.min(devicePixelRatio,importedMapRequested?1:graphics.pixelRatio,Math.sqrt((importedMapRequested?1_300_000:2_200_000)/Math.max(1,innerWidth*innerHeight)));
renderer.setPixelRatio(renderPixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = graphicsPreset === "ultra" ? 1.18 : graphicsPreset === "high" ? 1.14 : graphicsPreset === "medium" ? 1.10 : 1.06;
renderer.domElement.style.cursor = "grab";
host.appendChild(renderer.domElement);
const cityFrame=new CityFrameRenderer(renderer);
renderer.info.autoReset=false;
renderer.domElement.dataset.depthMode=renderer.capabilities.reversedDepthBuffer?'reversed-z-float32':'logarithmic-highp';
renderer.domElement.dataset.sceneSamples=String(cityFrame.target?.samples||0);
renderer.domElement.dataset.sceneColor=cityFrame.target?.texture.type===THREE.UnsignedInt101111Type?'r11g11b10-hdr':'rgba';
renderer.domElement.dataset.postProcessing=cityFrame.target?'hdr-output':'off';
renderer.domElement.dataset.defaultAntialias=String(renderer.getContext().getContextAttributes()?.antialias);
renderer.domElement.addEventListener("webglcontextlost",(event)=>{
  event.preventDefault();
  console.error("[fulllife] WebGL context lost");
  setConnection("connecting","GRAPHICS RECOVERING · CITY STILL RUNNING ▾");
  if(!sessionStorage.getItem("fulllife_gpu_retry")){
    sessionStorage.setItem("fulllife_gpu_retry","1");
    localStorage.setItem("fulllife_graphics","low");
    window.setTimeout(()=>location.reload(),250);
  }
});

const hemi = new THREE.HemisphereLight(0xeaf7ff, 0x465a43, 1.85);
scene.add(hemi);
// Cheap "fake sun": one fixed warm key light + hemisphere fill, no shadows and no astronomical tracking.
const sun = new THREE.DirectionalLight(0xffe0aa, 2.6);
sun.position.set(-170, 230, 140);
sun.castShadow = false;
scene.add(sun);
const sunFill = new THREE.DirectionalLight(0xffc98f, 0.42);
sunFill.position.set(190, 120, -160);
sunFill.castShadow = false;
scene.add(sunFill);
const moon = new THREE.DirectionalLight(0xa9c3ff, 0.35);
moon.position.set(130, 120, -150);
scene.add(moon);
const libertyEnvironment=importedMapRequested?new LibertyDayNight(scene,hemi,sun,sunFill):null;
const citySky=importedMapRequested?{update(..._args:Parameters<CitySky['update']>){},setWorldRadius(_radius:number){}}:new CitySky(scene,coarseDevice?500:900);
let visualPalette=citySkyPalette(12);

const weatherFlash = new THREE.PointLight(0xdce8ff, 0, 420, 1.4);
weatherFlash.position.set(0, 120, 0);
scene.add(weatherFlash);

const rainCount = graphics.rain;
const rainPositions = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i += 1) {
  rainPositions[i * 3] = (Math.random() - 0.5) * 240;
  rainPositions[i * 3 + 1] = Math.random() * 120;
  rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 240;
}
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
const rainMaterial = new THREE.PointsMaterial({
  color: 0xb9d8e8,
  size: 0.18,
  transparent: true,
  opacity: 0,
  depthWrite: false,
});
const rain = new THREE.Points(rainGeometry, rainMaterial);
rain.visible = false;
scene.add(rain);
const atmosphereRoots=new Set(scene.children);
let activeWeather: WeatherState = {};
let nextLightningAt = 0;

function seeded(n: number) {
  const x = Math.sin(n * 9283.17 + 17.13) * 43758.5453;
  return x - Math.floor(x);
}

const windowMaterials: THREE.MeshBasicMaterial[] = [];
const residentCamera=new ResidentCamera(renderer,scene,camera,(record,origin,photoCamera)=>{
 const previousLighting=visualLighting,previousWeather=activeWeather,previousVisualWeather=visualWeather,at=record.at%86400/3600;
 visualLighting='auto';visualWeather='auto';const photoWeather={...previousWeather,condition:record.weather||'clear',cloudCover:record.weather==='clear'?0:record.weather==='cloudy'?.4:.8,precipitation:/rain|storm/.test(record.weather||'')?.6:0};
 updateDayNight(Math.floor(at),(at%1)*60,photoWeather,Math.floor(record.at/86400));citySky.update(at,origin,photoWeather.cloudCover,Math.floor(record.at/86400));
 if(!importedMapRequested)cityWater.update(record.at/120,visualPalette.daylight,photoWeather.cloudCover,visualPalette.zenith,visualPalette.horizon,sunDirection(at),visualPalette.sunColor);
 return()=>{visualLighting=previousLighting;visualWeather=previousVisualWeather;const hour=presentationClock.read(performance.now())%86400/3600;updateDayNight(Math.floor(hour),(hour%1)*60,previousWeather);citySky.update(renderedHour(hour),camera.position,activeWeather.cloudCover||0,Math.floor(presentationClock.read(performance.now())/86400));};
},(scene,view)=>cityFrame.draw(scene,view));
const photoAlbum=new ResidentPhotoAlbum(residentCamera.capture,()=>!document.hidden&&!playerCar.active);
document.getElementById('resident-photo-album')?.addEventListener('click',closeSettings);

function updateSocietyBoard(s:CivilizationSnapshot){
 const urban=document.getElementById("urban-activity"),visitors=document.getElementById("visitor-activity"),sports=document.getElementById("sports-activity");
 const district=document.getElementById("riverside-residents");if(district&&s.districts)district.textContent=`Tiểu khu châu Âu: ${s.districts.riverside.residents} dân · Phía Bắc: ${s.districts.airport?.residents||0} dân · Phía Tây: ${s.districts.west?.residents||0} dân`;
 if(urban)urban.textContent=s.urbanWorld?`🔥 ${s.urbanWorld.fires.length} đám cháy · ${s.urbanWorld.projects.length} công trình · ${s.urbanWorld.completedProjects||0} hoàn thành · ${s.urbanWorld.floods.length} vùng ngập${s.urbanWorld.workforce?` · Thợ ${s.urbanWorld.workforce.assigned}/${s.urbanWorld.workforce.target} (${s.urbanWorld.workforce.onsite} tại công trường)`:""}`:"Đang kết nối cứu hỏa & xây dựng…";
  if(visitors)visitors.textContent=s.cityVisitors?`Du lịch: ${s.cityVisitors.visitors.length+(s.northF1?.foreignVisitors?.length||0)+(s.worldCup?.foreignVisitors?.length||0)} khách · ${s.cityVisitors.totalDepartures+(s.northF1?.charterDepartures||0)+(s.worldCup?.charterDepartures||0)} đã về · taxi ${s.cityVisitors.taxiCompleted} chuyến · ${s.cityVisitors.hotelRooms.reduce((n,h)=>n+h.occupied,0)} phòng có khách · ${s.cityVisitors.photoCount} ảnh cư dân`:"Đang kết nối du lịch…";
  const airline=s.cityVisitors?.airportTraffic?.airline;
  if(visitors&&airline)visitors.textContent+=`\n${airline.name} · ${num(airline.oneWayFare)} H$/chiều · khứ hồi + nhập cảnh ${num(airline.roundTripFare+airline.arrivalVisa)} H$ · doanh thu ${num(airline.revenue)} H$`;
 const civic=document.getElementById("civic-activity");if(civic)civic.textContent=s.civicConflict?`Xã hội: ${s.civicConflict.active.length} cuộc tập hợp · ${s.civicConflict.peacefulResolutions} hòa giải · niềm tin ${s.civicConflict.confidence}%`:"";
 if(sports)sports.textContent=s.sportsLuxury?`Thể thao: ${s.sportsLuxury.matchesCompleted} trận · ${s.sportsLuxury.tennisSessions} lượt tennis · ${s.sportsLuxury.helicopters.length} trực thăng riêng · ${s.sportsLuxury.privateFlights} chuyến`:"Đang kết nối thể thao…";
 if(sports&&s.sportsLuxury?.clubs)for(const club of s.sportsLuxury.clubs)sports.textContent+=`\n${club.kind.toUpperCase()} CLUB · ${club.members} hội viên · ${club.event?.playing.length||0} thi đấu · ${club.event?.spectators.length||0} khán giả · vé ${num(club.ticketRevenue)} H$ · thưởng ${num(club.prizes)} H$`;
 if(sports&&s.worldCup)sports.textContent+=`\nWORLD CUP · ${s.worldCup.matches} trận · ${s.worldCup.event?.score.join('–')||'chưa bắt đầu'} · ${s.worldCup.event?.players||0} cầu thủ quốc tế · ${s.worldCup.event?.foreignFans||0}/350 khách · ${s.worldCup.event?.localFans||0}/150 cư dân · vé ${num(s.worldCup.revenue)} H$ · phí đăng cai ${num(s.worldCup.hostingRevenue)} H$`;
}

function createLegacyScene(){
const cityRoot = new THREE.Group();
const urbanVisuals=new UrbanWorldRenderer(cityRoot);
const sportsVisuals=new SportsLuxuryRenderer(scene,makeCanvasSprite);
const visitorVisuals=new CityVisitorsRenderer(scene);
const visitorAircraft=new VisitorAviationRenderer(scene);
const regionalAircraft=new RegionalAviationRenderer(scene);
const nationalDefenseVisuals=new NationalDefenseRenderer(scene);
const civicVisuals=new CivicConflictRenderer(scene);
const emergencyVisuals=new FireServiceRenderer(scene);
scene.add(cityRoot);


const riverX = RIVER.x;
const riverWidth = RIVER.w;
const harborZ = HARBOR.z;
const harborDepth = HARBOR.d;

const ground = new THREE.Mesh(
  groundWithUnderpassOpenings(),
  new THREE.MeshStandardMaterial({ color: 0x7c8b72, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.05;
cityRoot.add(ground);

const cityWater=new CityWater();
const waterMat=cityWater.material;
for(const piece of cityRiverSurfaces()){
 const surface=new THREE.Mesh(new THREE.PlaneGeometry(piece.w,piece.d),waterMat);surface.rotation.x=-Math.PI/2;surface.position.set(piece.x,.03,piece.z);cityRoot.add(surface);
}

const roadMat = createRoadMaterial(0x242a2e);
const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xb6b5ad, roughness: 1 });
const laneMat = new THREE.MeshBasicMaterial({
  color: 0xe9dfb1,
  toneMapped: false,
});
const parkMat = new THREE.MeshStandardMaterial({ color: 0x4f8459, roughness: 1 });
const plazaMat = new THREE.MeshStandardMaterial({ color: 0xc7c3b8, roughness: 1 });

const avenueXs = AVENUES;
const streetZs = STREETS;
const roadSurfaceRoot=new THREE.Group();cityRoot.add(roadSurfaceRoot);

const authoredRoads=ROADS.map(r=>({...r}));
const streetSurfaceRoads=authoredRoads.filter(r=>!r.motorway&&!r.motorwayAccess).flatMap(r=>surfaceRoadPieces(r).map(piece=>({...piece,axis:r.w>=r.d?'x' as const:'z' as const})));
const streetSurfaceExclusions=[...AIRPORT_ROAD_EXCLUSIONS,...authoredRoads.filter(r=>r.motorway||r.motorwayAccess)];
const harborFoundations=HARBOR_CAUSEWAYS.map(deck=>({...deck,height:.22,centerY:-.055}));
let streetLayout=buildRoadSurfaceLayout(streetSurfaceRoads,{allRoads:ROADS,exclusions:streetSurfaceExclusions});
let streetSurfaces=buildRoadSurfaceMeshes(roadSurfaceRoot,streetLayout,{sidewalk:sidewalkMat,asphalt:roadMat,markings:laneMat},harborFoundations);
let streetSurfaceRevision='';
function refreshStreetSurfaceLayout(){
 const key=ROADS.filter(r=>'stage' in r).map(r=>`${r.x},${r.z},${r.w},${r.d}`).join('|');if(key===streetSurfaceRevision)return;streetSurfaceRevision=key;
 streetSurfaces.dispose();streetLayout=buildRoadSurfaceLayout(streetSurfaceRoads,{allRoads:ROADS,exclusions:streetSurfaceExclusions});
 streetSurfaces=buildRoadSurfaceMeshes(roadSurfaceRoot,streetLayout,{sidewalk:sidewalkMat,asphalt:roadMat,markings:laneMat},harborFoundations);
}

const roadSurfaceDrawsBefore=roadSurfaceRoot.children.length;
batchStaticBoxes(roadSurfaceRoot);
buildWestPedestrianPaths(cityRoot,streetLayout.sidewalks);
buildUnderpasses(cityRoot);
buildMotorway(cityRoot,makeCanvasSprite);

// The full set of signals and crossings shares four instanced draw batches.
const trafficPoleMat = new THREE.MeshStandardMaterial({ color:0x303638, roughness:0.72, metalness:0.42 });
const trafficSignals=new TrafficSignals(cityRoot,INTERSECTIONS,graphics.trafficStride,p=>streetSurfaceRoads.some(r=>Math.abs(p.x-r.x)<=r.w/2&&Math.abs(p.z-r.z)<=r.d/2)&&!streetSurfaceExclusions.some(r=>Math.abs(p.x-r.x)<r.w/2&&Math.abs(p.z-r.z)<r.d/2));
function updateTrafficSignals(seconds:number){trafficSignals.update(seconds);}

buildRiverBridges(cityRoot);
buildDistrictRiverInfrastructure(cityRoot,streetLayout.sidewalks);
buildSportsDistrict(cityRoot,makeCanvasSprite);

// Central Park is a long protected Manhattan-style district with reservoirs, meadows and a highly visible wheel.
const centralPark=new THREE.Mesh(new THREE.BoxGeometry(PARK.w,.10,PARK.d),parkMat);
centralPark.position.set(PARK.x,.09,PARK.z);cityRoot.add(centralPark);
buildAirportGardens(cityRoot,makeCanvasSprite,{waterMaterial:cityWater.material,treeScale:graphics.treeScale});
const pathMat=new THREE.MeshStandardMaterial({color:0xd9c6a3,roughness:1});
const parkPaths=PARK_PATHS;
for(const r of parkPaths){const m=new THREE.Mesh(new THREE.BoxGeometry(r.w,.12,r.d),pathMat);m.position.set(r.x,.17,r.z);cityRoot.add(m);}
for(const p of PARK_PONDS){
 const pond=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.12,32),waterMat);
 pond.scale.set(p.w/2,1,p.d/2);pond.position.set(p.x,.19,p.z);cityRoot.add(pond);
}
const meadowMat=new THREE.MeshStandardMaterial({color:0x69a665,roughness:1});
for(const [x,z,w,d] of [[-16,-215,30,26],[50,-145,34,34],[-10,-55,42,24]] as const){
 const meadow=new THREE.Mesh(new THREE.BoxGeometry(w,.06,d),meadowMat);meadow.position.set(x,.15,z);cityRoot.add(meadow);
}
const benchMat=new THREE.MeshStandardMaterial({color:0x9b7045,roughness:.8});
const lampMat=new THREE.MeshStandardMaterial({color:0xffe4a0,emissive:0xffd173,emissiveIntensity:1.4});
for(const z of [-282,-242,-202,-162,-122,-82,-52])for(const x of [-43,73]){
 const bench=new THREE.Mesh(new THREE.BoxGeometry(2.8,.35,.75),benchMat);bench.position.set(x,.65,z);cityRoot.add(bench);
 const back=new THREE.Mesh(new THREE.BoxGeometry(2.8,.75,.18),benchMat);back.position.set(x,1.1,z+.32);cityRoot.add(back);
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.09,3,6),trafficPoleMat);pole.position.set(x,1.5,z-2);cityRoot.add(pole);
 const bulb=new THREE.Mesh(new THREE.SphereGeometry(.24,8,6),lampMat);bulb.position.set(x,3,z-2);cityRoot.add(bulb);
}
const parkSign=makeCanvasSprite("HANSDREX CENTRAL PARK",34,2.0);parkSign.position.set(PARK.x,5,PARK.z+PARK.d/2-5);cityRoot.add(parkSign);

// Giant Great Wheel: large enough to remain obvious from the city overview.
const wheelRoot=new THREE.Group();wheelRoot.position.set(FERRIS_WHEEL.x,FERRIS_WHEEL.y,FERRIS_WHEEL.z);cityRoot.add(wheelRoot);
const wheelRotor=new THREE.Group();wheelRoot.add(wheelRotor);
const wheelMetal=new THREE.MeshStandardMaterial({color:0xe1ebe4,metalness:.58,roughness:.30});
const wheelGlow=new THREE.MeshStandardMaterial({color:0xb8fff0,emissive:0x4fcfb2,emissiveIntensity:1.35,roughness:.22});
for(const z of [-1.7,1.7]){
 const ring=new THREE.Mesh(new THREE.TorusGeometry(FERRIS_WHEEL.radius,.34,8,graphics.metroDetail>=2?96:56),wheelGlow);ring.position.z=z;wheelRotor.add(ring);
}
const hub=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.25,4.2,14),wheelMetal);hub.rotation.x=Math.PI/2;wheelRotor.add(hub);
for(const side of [-1,1])for(const z of [-2.6,2.6]){
 const end=new THREE.Vector3(side*FERRIS_WHEEL.radius*.58,-(FERRIS_WHEEL.y-1),z),mid=end.clone().multiplyScalar(.5);
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.55,.82,end.length(),7),wheelMetal);beam.position.copy(mid);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.normalize());wheelRoot.add(beam);
}
const wheelCabins:THREE.Group[]=[];
const cabinGeometry=new THREE.BoxGeometry(2.8,2.5,3.4);
for(let i=0;i<FERRIS_WHEEL.seats;i++){
 const a=i/FERRIS_WHEEL.seats*Math.PI*2;
 const spoke=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,FERRIS_WHEEL.radius,6),wheelMetal);spoke.position.set(Math.cos(a)*FERRIS_WHEEL.radius/2,Math.sin(a)*FERRIS_WHEEL.radius/2,0);spoke.rotation.z=a-Math.PI/2;wheelRotor.add(spoke);
 const cabin=new THREE.Group(),body=new THREE.Mesh(cabinGeometry,new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL(i/FERRIS_WHEEL.seats,.62,.55),metalness:.28,roughness:.34}));body.position.y=-.9;cabin.add(body);
 const window=new THREE.Mesh(new THREE.BoxGeometry(2.35,1.0,3.45),wheelGlow);window.position.y=-.5;cabin.add(window);wheelRoot.add(cabin);wheelCabins.push(cabin);
}
const wheelSign=makeCanvasSprite("HANSDREX GREAT WHEEL · FREE",34,2.1);wheelSign.position.set(FERRIS_WHEEL.x,8,FERRIS_WHEEL.z+FERRIS_WHEEL.radius+9);cityRoot.add(wheelSign);
function updateParkWheel(now:number){
 const seconds=presentationClock.read(now);
 wheelRotor.rotation.z=seconds/FERRIS_WHEEL.period*Math.PI*2;
 wheelCabins.forEach((cab,i)=>{const p=wheelCabin(seconds,i);cab.position.set(p.x-FERRIS_WHEEL.x,p.y-FERRIS_WHEEL.y,0);});
 for(const f of latestFlyStates.values()){if(!f.wheelRideUntil||f.wheelSeat==null)continue;const v=flyVisuals.get(f.id);if(v){const p=wheelCabin(seconds,f.wheelSeat);v.group.position.set(p.x,p.y-.5,p.z);}}
}

const treeTransforms:Array<{x:number;z:number;scale:number}>=[];
function addTree(x:number,z:number,scale=1){
 const p={x,z};
 const wheelZone={x:FERRIS_WHEEL.x,z:FERRIS_WHEEL.z,w:FERRIS_WHEEL.radius*2+18,d:22};
 if(ROADS.some(r=>contains(r,p,2.8))||WATER.some(r=>contains(r,p,1))||BUILDINGS.some(r=>contains(r,p,1))||parkPaths.some(r=>contains(r,p,1.3))||contains(wheelZone,p,2))return;
 treeTransforms.push({x,z,scale});
}
for(let i=0;i<Math.round(820*graphics.treeScale);i++){
 const x=PARK.x-PARK.w/2+6+seeded(i+20)*(PARK.w-12);
 const z=PARK.z-PARK.d/2+6+seeded(i+820)*(PARK.d-12);
 addTree(x,z,1.35+seeded(i+140)*1.25);
}
for(let i=0;i<Math.round(95*graphics.treeScale);i++)addTree(-150+seeded(i+1500)*300,190+seeded(i+1600)*24,1.0+seeded(i+1700)*.45);
function buildTrees(){
 const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.13,.22,1.8,6),new THREE.MeshStandardMaterial({color:0x674a34}),treeTransforms.length);
 const crowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.05,graphics.metroDetail>=2?1:0),new THREE.MeshStandardMaterial({color:0x3b7250,roughness:1}),treeTransforms.length);
 const d=new THREE.Object3D();treeTransforms.forEach((t,i)=>{d.scale.setScalar(t.scale);d.position.set(t.x,.9*t.scale,t.z);d.updateMatrix();trunks.setMatrixAt(i,d.matrix);d.position.y=2.3*t.scale;d.updateMatrix();crowns.setMatrixAt(i,d.matrix);});trunks.name="Park tree trunks";crowns.name="Park tree crowns";spatialInstanceCells(trunks,cityRoot);spatialInstanceCells(crowns,cityRoot);
}

function addBuilding(
  x: number, z: number, w: number, d: number, h: number, seed: number,
  options: { glass?: boolean; sign?: string; residential?: boolean; batchWindows?: boolean; pitchedRoof?: number } = {},
) {
  const group = new THREE.Group();
  const wallPalette = options.glass
    ? [0x536b7b, 0x637f8e, 0x71828e]
    : options.residential
      ? [0xbcae9d, 0xc7b9a5, 0xa9b6ad, 0xbba9a4]
      : h<50?[0x90675a,0x77534b,0xa57d62,0x92796a,0xb09d80]:[0xa5aaa6, 0xb9b3a7, 0x909b97, 0xb7a59d];
  const wallColor = wallPalette[Math.floor(seeded(seed) * wallPalette.length)];
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: wallColor,
      roughness: options.glass ? 0.35 : 0.82,
      metalness: options.glass ? 0.26 : 0.03,
    }),
  );
  const wallMaterial=body.material as THREE.MeshStandardMaterial;
  wallMaterial.userData.cityFacade=true;
  wallMaterial.userData.normalizedFacade=true;
  wallMaterial.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float vFacadeHeight;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFacadeHeight=position.y+.5;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFacadeHeight;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.72,1.,smoothstep(0.,.45,vFacadeHeight));');};
  wallMaterial.customProgramCacheKey=()=>'city-facade-normalized-v2';
  body.scale.set(w,h,d);
  body.position.y = h / 2;
  group.add(body);

  if (options.pitchedRoof) {
    const roofHeight = options.pitchedRoof;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry((w + .75) / Math.SQRT2, roofHeight, 4),
      new THREE.MeshStandardMaterial({color: 0x985445, roughness: .94}),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + roofHeight / 2;
    group.add(roof);
  } else {
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + .35, .35, d + .35),
      new THREE.MeshStandardMaterial({color: 0x4c5558, roughness: .9}),
    );
    roof.position.y = h + .18;
    group.add(roof);
  }
  if(h>55){
    const cap=new THREE.Mesh(new THREE.BoxGeometry(w*.65,3.2,d*.65),new THREE.MeshStandardMaterial({color:0x718993,roughness:.4,metalness:.4}));cap.position.y=h+1.6;group.add(cap);
    const trim=new THREE.Mesh(new THREE.BoxGeometry(w+.12,.16,d+.12),new THREE.MeshBasicMaterial({color:options.residential?0xe0be88:0x86b9c4}));trim.position.y=h-.5;group.add(trim);
  }


  // Windows are fixed façade pixels: unlit/basic material means camera/light direction cannot make
  // them "slide" over the wall. A small physical offset also removes z-fighting shimmer.
  const windowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  windowMat.userData.cityWindow=true;
  if(!options.batchWindows)windowMaterials.push(windowMat);
  const floors=Math.max(2,Math.floor(h/3.1)), colsX=Math.max(2,Math.floor(w/2.7)), colsZ=Math.max(2,Math.floor(d/2.7));
  const matrices:THREE.Matrix4[]=[]; const dummy=new THREE.Object3D();
  for(let floor=0;floor<floors;floor+=graphics.windowStride){
    const wy=1.8+floor*2.9; if(wy>h-0.65) continue;
    for(let col=0;col<colsX;col+=graphics.windowStride){const wx=-w/2+1.25+col*((w-2.5)/Math.max(1,colsX-1));for(const face of [-1,1]){dummy.position.set(wx,wy,face*(d/2+0.09));dummy.scale.set(0.92,1.12,0.025);dummy.updateMatrix();matrices.push(dummy.matrix.clone());}}
    for(let col=0;col<colsZ;col+=graphics.windowStride){const wz=-d/2+1.25+col*((d-2.5)/Math.max(1,colsZ-1));for(const face of [-1,1]){dummy.position.set(face*(w/2+0.09),wy,wz);dummy.scale.set(0.025,1.12,0.92);dummy.updateMatrix();matrices.push(dummy.matrix.clone());}}
  }
  const windows=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),windowMat,matrices.length);
  matrices.forEach((m,i)=>{windows.setMatrixAt(i,m);const v=seeded(seed+i*17.31);windows.setColorAt(i,new THREE.Color(v<.18?0x263e51:v<.30?0xb2d2db:v<.67?0xffdca0:0xe8bf89));}); windows.instanceMatrix.needsUpdate=true; group.add(windows);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 2.45, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x40362f, roughness: 0.75 }),
  );
  door.position.set(0, 1.23, d / 2 + 0.07);
  group.add(door);

  if (options.sign) {
    const sign = makeCanvasSprite(options.sign, 25, 1.25);
    sign.position.set(0, Math.min(h + 2.8, 15), d / 2 + 0.45);
    group.add(sign);
  }

  group.position.set(x, 0, z);
  cityRoot.add(group);
  return group;
}

// Building topology is authoritative city data and MUST NOT change with graphics quality.
const renderableCityBuildings=BUILDINGS.filter(b=>b.kind==="block"||b.kind==="apartment");
const batchableFacades:THREE.Group[]=[];
for(const b of renderableCityBuildings){const paris=b.x>480&&b.x<880&&Math.abs(b.z)<260;const g=paris?buildParisBuilding(b,graphics.windowStride):addBuilding(b.x,b.z,b.w,b.d,b.h,Math.abs(b.x*17+b.z),{glass:b.h>40,residential:b.kind==="apartment",batchWindows:true});g.userData.buildingId=b.id;if(paris)cityRoot.add(g);else batchableFacades.push(g);urbanVisuals.registerBuilding(b.id,g);}
// The detached houses are part of the physical map, including vacant lots.
for (const house of BUILDINGS.filter(building => building.kind === 'house')) {
  const roofHeight = 2.2;
  const group = addBuilding(house.x, house.z, house.w - 1, house.d - 1, house.h - roofHeight,
    Math.abs(house.x + house.z), {residential: true, batchWindows: true, pitchedRoof: roofHeight});
  batchableFacades.push(group);
  group.userData.buildingId=house.id;
  urbanVisuals.registerBuilding(house.id, group);
}

// Hansdrex iconic skyline — stylized landmark references on reserved central plots.
const landmarkWarm=new THREE.MeshStandardMaterial({color:0xe6c98d,emissive:0xffc85a,emissiveIntensity:1.15,roughness:0.35});
const landmarkCool=new THREE.MeshStandardMaterial({color:0x8db9d0,emissive:0x3c9fd4,emissiveIntensity:0.95,roughness:0.28});
const landmarkMetal=new THREE.MeshStandardMaterial({color:0xaeb6b9,roughness:0.38,metalness:0.58});
const empireRoot=buildHansdrexEmpire(cityRoot,makeCanvasSprite);
buildHansdrexTower(cityRoot,makeCanvasSprite);
const aviationVisual=buildAirportAndIsland(cityRoot,makeCanvasSprite);
const internationalVisuals=new InternationalLandmarks(cityRoot,makeCanvasSprite);
const fruitFarmVisuals=buildFruitFarm(cityRoot,makeCanvasSprite);
for(const [id,group] of fruitFarmVisuals.buildings)urbanVisuals.registerBuilding(id,group);
const spaceportVisuals=new SpaceportRenderer(cityRoot,makeCanvasSprite);
for(const [id,group] of spaceportVisuals.buildings)urbanVisuals.registerBuilding(id,group);
const northF1Visuals=new NorthF1Renderer(cityRoot,makeCanvasSprite);
for(const [id,group] of northF1Visuals.buildings)urbanVisuals.registerBuilding(id,group);
for(const campus of MAIN_SCHOOL_CAMPUSES){
  const group=buildCivicFacility(campus);
  if(!group)continue;
  const sign=makeCanvasSprite(campus.name,24,7);
  sign.position.set(0,campus.h+1.3,0);group.add(sign);
  cityRoot.add(group);urbanVisuals.registerBuilding(campus.id,group);
}
for(const [id,group]of internationalVisuals.buildings)urbanVisuals.registerBuilding(id,group);

const heliPadCenter=new THREE.Vector3(AIRPORT.helipad.x,AIRPORT.helipad.y,AIRPORT.helipad.z);
const heliTourGroup=new THREE.Group();
const heliBodyMat=new THREE.MeshStandardMaterial({color:0x1f292f,roughness:.28,metalness:.54});
const heliAccentMat=new THREE.MeshStandardMaterial({color:0xd8aa48,roughness:.32,metalness:.45});
const heliGlassMat=new THREE.MeshStandardMaterial({color:0x6d9db0,roughness:.12,metalness:.22,transparent:true,opacity:.78});
const heliBody=new THREE.Mesh(new THREE.SphereGeometry(2.2,12,8),heliBodyMat);heliBody.scale.set(1.35,.82,1.85);heliTourGroup.add(heliBody);
const heliCabin=new THREE.Mesh(new THREE.SphereGeometry(1.45,10,7),heliGlassMat);heliCabin.scale.set(1.15,.72,1.2);heliCabin.position.set(0,.35,-1.45);heliTourGroup.add(heliCabin);
const heliTail=new THREE.Mesh(new THREE.BoxGeometry(.55,.55,6.4),heliBodyMat);heliTail.position.set(0,.25,4.5);heliTourGroup.add(heliTail);
const heliTailFin=new THREE.Mesh(new THREE.BoxGeometry(.16,2.2,1.2),heliAccentMat);heliTailFin.position.set(0,1.25,7.2);heliTourGroup.add(heliTailFin);
const heliSkidMat=new THREE.MeshStandardMaterial({color:0x15191b,metalness:.72,roughness:.35});
for(const sx of [-1,1]){const skid=new THREE.Mesh(new THREE.BoxGeometry(.18,.18,5.2),heliSkidMat);skid.position.set(sx*1.55,-1.45,.2);heliTourGroup.add(skid);}
const heliRotor=new THREE.Mesh(new THREE.BoxGeometry(10.5,.08,.22),heliAccentMat);heliRotor.position.y=2.05;heliTourGroup.add(heliRotor);
const heliRotorCross=new THREE.Mesh(new THREE.BoxGeometry(.22,.08,10.5),heliAccentMat);heliRotorCross.position.y=2.05;heliTourGroup.add(heliRotorCross);
const heliTailRotor=new THREE.Mesh(new THREE.BoxGeometry(.10,3.1,.18),heliAccentMat);heliTailRotor.position.set(0,1.1,7.25);heliTourGroup.add(heliTailRotor);
const heliOccupancy=makeCanvasSprite("HELI TOUR · 0 GUESTS",17,.9);heliOccupancy.position.set(0,4.4,0);heliTourGroup.add(heliOccupancy);
heliTourGroup.position.copy(heliPadCenter).add(new THREE.Vector3(0,2.2,0));cityRoot.add(heliTourGroup);
const heliTarget=heliTourGroup.position.clone();
let heliGuestCount=0;

const twinTowers=buildPetronasTowers(PETRONAS_TOWERS,makeCanvasSprite);
cityRoot.add(twinTowers);
urbanVisuals.registerBuilding("petronas",twinTowers);

const khalifaPlot=SKYLINE_PLOTS['burj-khalifa'];
const khalifa=buildKhalifa({...khalifaPlot,h:190},makeCanvasSprite);
cityRoot.add(khalifa);urbanVisuals.registerBuilding('burj-khalifa',khalifa);

const marinaBay=buildMarinaBay(cityRoot,makeCanvasSprite);urbanVisuals.registerBuilding('marina-bay',marinaBay);
// Distinct shopfronts: glazed windows, colored awnings and readable destination signs.
for(const b of BUILDINGS.filter(b=>b.kind==="destination")){
 if(b.id==="power"||b.id==="firestation")continue;
 const paris=b.x>480&&b.x<880&&Math.abs(b.z)<260;
 const g=paris?buildParisBuilding(b,graphics.windowStride):addBuilding(b.x,b.z,b.w,b.d,b.h,Math.abs(b.x*17+b.z),{glass:b.h>25,sign:b.name?.toUpperCase()});
 g.userData.buildingId=b.id;if(!paris)batchableFacades.push(g);
 if(paris){cityRoot.add(g);const label=makeCanvasSprite(b.name||b.id,18,2);label.position.set(0,3.3,b.d/2+.3);g.add(label);}
 urbanVisuals.registerBuilding(b.id,g);
 if(["food","social","shop","nightlife"].includes(b.type||"")){
  const color=b.type==="food"?0xb84a39:b.type==="shop"?0x467984:0xcca154;
  const awning=new THREE.Mesh(new THREE.BoxGeometry(b.w+.2,.3,1.3),new THREE.MeshStandardMaterial({color}));awning.position.set(0,3.1,b.d/2+.4);g.add(awning);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(b.w*.72,2,.12),new THREE.MeshStandardMaterial({color:0x5c94a3,metalness:.3,roughness:.2}));glass.position.set(0,1.6,b.d/2+.1);g.add(glass);
 }
}
const cityFacadeBatches=new CityBoxBatches(cityRoot,batchableFacades,0,material=>{if(material.userData.cityWindow)windowMaterials.push(material as THREE.MeshBasicMaterial);});
cityFacadeBatches.enableStaticFacades();
renderer.domElement.dataset.facadeSourceDraws=String(cityFacadeBatches.stats.sourceDraws);
renderer.domElement.dataset.facadeBatchDraws=String(cityFacadeBatches.stats.batchDraws);
renderer.domElement.dataset.facadeBoxInstances=String(cityFacadeBatches.stats.instances);
renderer.domElement.dataset.roadSourceDraws=String(roadSurfaceDrawsBefore);
renderer.domElement.dataset.roadBatchDraws=String(roadSurfaceRoot.children.length);

const industrialVisuals=new IndustrialDistrictRenderer(cityRoot,makeCanvasSprite);
for(const [id,group] of industrialVisuals.buildings)urbanVisuals.registerBuilding(id,group);
const governmentVisuals=new GovernmentDistrictRenderer(cityRoot,makeCanvasSprite);
for(const [id,group] of governmentVisuals.buildings)urbanVisuals.registerBuilding(id,group);
const fireStation=buildFireStation(cityRoot,makeCanvasSprite);urbanVisuals.registerBuilding('firestation',fireStation);
// Sky Lounge uses the same local coordinates on the Empire after relocation.
const skyDeck=new THREE.Mesh(new THREE.BoxGeometry(10,.4,10),landmarkMetal);
skyDeck.position.set(0,SKY_LOUNGE.y-1,0);empireRoot.add(skyDeck);
for(const x of [-4,4])for(const z of [-3.5,3.5]){
 const table=new THREE.Mesh(new THREE.CylinderGeometry(.65,.65,.15,10),landmarkWarm);
 table.position.set(x,SKY_LOUNGE.y,z);empireRoot.add(table);
}
const bar=new THREE.Mesh(new THREE.BoxGeometry(5,1.1,1.3),landmarkWarm);
bar.position.set(0,SKY_LOUNGE.y-.2,-3.5);empireRoot.add(bar);
const skySign=makeCanvasSprite("EMPIRE SKY BAR",22,1.3);
skySign.position.set(0,SKY_LOUNGE.y+4,4.5);empireRoot.add(skySign);
urbanVisuals.registerBuilding("empire",empireRoot);

function addShowroomCar(x:number,z:number,color:number){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.65,4.2),new THREE.MeshStandardMaterial({color,roughness:0.42,metalness:0.28}));body.position.y=0.62;g.add(body);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.75,0.62,2.0),new THREE.MeshStandardMaterial({color:0x5d7582,roughness:0.2,metalness:0.18}));cabin.position.set(0,1.15,-0.15);g.add(cabin);
  g.position.set(x,0,z);cityRoot.add(g);
}
if(graphics.metroDetail>=1){addShowroomCar(-137,-63.5,0xc94d4d);addShowroomCar(-130,-63.5,0xd5d8d2);addShowroomCar(-123,-63.5,0x3d668c);}

function addPowerPlant(x:number,z:number){
  const g=new THREE.Group();
  const concrete=new THREE.MeshStandardMaterial({color:0x6f7476,roughness:.78,metalness:.18});
  const dark=new THREE.MeshStandardMaterial({color:0x323a3d,roughness:.52,metalness:.52});
  const copper=new THREE.MeshStandardMaterial({color:0xb9854d,roughness:.4,metalness:.55});
  const glow=new THREE.MeshStandardMaterial({color:0xffd36e,emissive:0xffaa33,emissiveIntensity:1.05,roughness:.35});
  const hall=new THREE.Mesh(new THREE.BoxGeometry(24,16,20),concrete);hall.position.y=8;g.add(hall);
  const turbine=new THREE.Mesh(new THREE.BoxGeometry(19,7,11),dark);turbine.position.set(0,18,0);g.add(turbine);
  for(const sx of [-10,10]){const stack=new THREE.Mesh(new THREE.CylinderGeometry(2.1,2.8,34,12),concrete);stack.position.set(sx,25,-6);g.add(stack);const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2,.18,6,14),glow);ring.rotation.x=Math.PI/2;ring.position.set(sx,40,-6);g.add(ring);}
  for(let i=-2;i<=2;i++){const transformer=new THREE.Mesh(new THREE.BoxGeometry(4.2,3.2,4.8),copper);transformer.position.set(i*4.2,2.1,8);g.add(transformer);const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,8,6),dark);pole.position.set(i*4.2,6,8);g.add(pole);}
  const sign=makeCanvasSprite("HANSDREX POWER PLANT · 24/7",20,1.25);sign.position.set(0,22,13);g.add(sign);
  g.position.set(x,0,z);batchStaticMeshes(g);cityRoot.add(g);
}
const powerBuilding=BUILDINGS.find(b=>b.id==="power") || {x:-285,z:-75};
addPowerPlant(powerBuilding.x,powerBuilding.z);

// Hansdrex Farm in a reserved agricultural district.
const farmSoil=new THREE.MeshStandardMaterial({color:0x6e5738,roughness:1}),cropMat=new THREE.MeshStandardMaterial({color:0x6f8f45,roughness:1});
for(let row=0;row<7;row+=1){const z=108+row*5.3,soil=new THREE.Mesh(new THREE.BoxGeometry(42,0.08,2.2),farmSoil);soil.position.set(-285,0.08,z);cityRoot.add(soil);const crops=new THREE.Mesh(new THREE.BoxGeometry(40,0.42,0.9),cropMat);crops.position.set(-285,0.31,z);cityRoot.add(crops);}
// Street trees and lights along main avenues.
for (const x of avenueXs) {
  for (let z = -330; z <= 330; z += graphics.streetTreeStep) {
    if (x > 95 && Math.abs(x - riverX) < 25) continue;
    addTree(x + 7.2, z + 4, 0.72);
  }
}

// ---------- elevated metro network: two tracks and two physical trains per line ----------
const metroVisuals=new MetroRenderer(cityRoot,makeCanvasSprite,updateSpriteText,graphics.metroDetail);
const metroTrains=metroVisuals.trains;
const airportTerminalTrains=new AirportTerminalTrains(cityRoot,makeCanvasSprite);
renderer.domElement.dataset.metroTracks=String(METRO_LINES.length*2);
renderer.domElement.dataset.metroTrains=String(metroTrains.length);
renderer.domElement.dataset.metroPlatforms=String(metroVisuals.stations.length);
buildTrees();
buildContactShadows(cityRoot,BUILDINGS.filter(b=>b.kind!=="house"));
const newYorkVisuals=new NewYorkArchitecture(cityRoot,BUILDINGS);
const storefrontVisuals=new HansdrexStorefrontRenderer(cityRoot);
renderer.domElement.dataset.streetLights='0';
renderer.domElement.dataset.realStreetLights='0';
renderer.domElement.dataset.roadLighting='material';

// Identity scene transform stays fixed; only moving branches update world matrices.
scene.updateMatrix();scene.matrixAutoUpdate=false;
cityRoot.traverse(obj=>{obj.updateMatrix();obj.matrixAutoUpdate=Boolean(obj.userData.dynamicCity);});
for(const train of metroTrains) train.group.matrixAutoUpdate=true;
// These parts move every frame and must not inherit the static-city matrix freeze.
wheelRotor.matrixAutoUpdate=true;
for(const cabin of wheelCabins)cabin.matrixAutoUpdate=true;
aviationVisual.plane.matrixAutoUpdate=true;
for(const prop of aviationVisual.propellers)prop.matrixAutoUpdate=true;
heliTourGroup.matrixAutoUpdate=true;
heliRotor.matrixAutoUpdate=true;
heliRotorCross.matrixAutoUpdate=true;
heliTailRotor.matrixAutoUpdate=true;

return {urbanVisuals,refreshStreetSurfaceLayout,newYorkVisuals,storefrontVisuals,cityFacadeBatches,emergencyVisuals,civicVisuals,governmentVisuals,industrialVisuals,sportsVisuals,visitorVisuals,visitorAircraft,regionalAircraft,northF1Visuals,nationalDefenseVisuals,heliGuestCount,heliOccupancy,heliTarget,heliPadCenter,cityWater,metroVisuals,airportTerminalTrains,internationalVisuals,updateTrafficSignals,spaceportVisuals,updateParkWheel,aviationVisual,heliTourGroup,heliRotor,heliRotorCross,heliTailRotor};
}
let {urbanVisuals,refreshStreetSurfaceLayout,newYorkVisuals,storefrontVisuals,cityFacadeBatches,emergencyVisuals,civicVisuals,governmentVisuals,industrialVisuals,sportsVisuals,visitorVisuals,visitorAircraft,regionalAircraft,northF1Visuals,nationalDefenseVisuals,heliGuestCount,heliOccupancy,heliTarget,heliPadCenter,cityWater,metroVisuals,airportTerminalTrains,internationalVisuals,updateTrafficSignals,spaceportVisuals,updateParkWheel,aviationVisual,heliTourGroup,heliRotor,heliRotorCross,heliTailRotor}=importedMapRequested?{} as ReturnType<typeof createLegacyScene>:createLegacyScene();

let snapshotReceivedAt=0;
function updateMetroStationOccupancy(flies:FlyState[]){metroVisuals.syncOccupancy(flies);}
function updateMetroTrains(now:number){if(importedMapRequested)return;metroVisuals.update(presentationClock.read(now)/Math.max(1,snapshot?.timeScale||120));airportTerminalTrains.update(presentationClock.read(now)/Math.max(1,snapshot?.timeScale||120));}

// ---------- fly rendering ----------
type FlyVisual = {
  motion:CityMotion;hasMotion:boolean;
  group: THREE.Group;
  target: THREE.Vector3;
  current: THREE.Vector3;
  halo: THREE.Mesh;
  status: THREE.Sprite;
  route:THREE.Vector3[];lastTraceTime:number;stationary:boolean;
};


function makeCanvasSprite(text:string,fontSize=54,scale=2.2):THREE.Sprite {
 return createCityLabelSprite(text,fontSize,scale);
}

function updateSpriteText(sprite:THREE.Sprite,text:string){
 setCityLabelText(sprite,text);
}

function flyStatusEmoji(fly: FlyState) {
  if (fly.mentalHealthCrisis) return "⚠️";
  if (fly.sleeping || fly.action === "sleeping") return "💤";
  if (fly.illness) return "🤒";
  if (fly.transitMode === "metro" && fly.action && fly.action !== "resting") return "🚇";
  if (fly.transitMode === "car" && fly.action && fly.action !== "resting") return "🚗";
  if (fly.action?.includes("coffee")) return "☕";
  if (fly.smoking) return "🚬";
  if (fly.exercising) return "🏃";
  if (fly.action === "working") return "💼";
  if (fly.action?.includes("sunset")) return "🌇";
  if (fly.flirtingWith) return "💕";
  if (fly.action?.includes("relationship") || fly.action?.includes("romance")) return "❤️";
  if (fly.action?.includes("food") || fly.action?.includes("meal") || fly.action?.includes("dinner")) return "🍎";
  if (fly.action?.includes("home") || fly.action?.includes("rest")) return "🏠";
  if (fly.action?.includes("storm") || fly.action?.includes("weather")) return "🌧️";
  return "";
}

const MAX_RENDERED_FLIES = 180;
const residentView=new SceneViewBudget({enterDistance:360,leaveDistance:410,frustumMargin:18,retainedMargin:35});
// Airport passengers stay visible across the apron from wide city/airport views.
// They share the existing 180 low-poly bodies, without loading more residents.
const airportPassengerView=new SceneViewBudget({enterDistance:1300,leaveDistance:1380,frustumMargin:18,retainedMargin:35});
let nextResidentViewAt=0;
const flyVisuals = new Map<string, FlyVisual>();
governmentVisuals?.setMemberPositionSource(id=>{const v=flyVisuals.get(id);return v?.group.visible?v.current:null;});
const residentBodies=new InstancedResidents(scene,640);
const flyPickables=residentBodies.pickables;

function createFlyVisual(id: string): FlyVisual {
  const group = new THREE.Group();
  group.scale.setScalar(CITY_ACTOR_SCALE * (graphicsPreset === "low" ? 1.55 : graphicsPreset === "medium" ? 1.35 : 1.18));

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.82, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe48a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite:false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.58;
  group.add(halo);

  // No canvas texture is allocated until this fly actually needs a visible status icon.
  const status = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  status.scale.set(2.8, 1.4, 1);
  status.userData.text = "";
  status.position.set(0, 1.45, 0);
  status.visible = false;
  group.add(status);


  // Child geometry is static relative to the fly; only the parent group moves.
  group.children.forEach((child) => {
    child.updateMatrix();
    child.matrixAutoUpdate = false;
  });
  scene.add(group);
  return { motion:new CityMotion(CITY_ROUTE_PREDICTION_SECONDS),hasMotion:false,group, target: new THREE.Vector3(), current: new THREE.Vector3(), halo, status, route:[],lastTraceTime:-1,stationary:false };
}

function syncFlyMeshes(flies: FlyState[]) {
  const active = new Set<string>();
  residentView.setCamera(camera);airportPassengerView.setCamera(camera);
  const retained=new Set(flyVisuals.keys());
  const crewClock=presentationClock.read(performance.now());
  const visible=selectResidentView(flies,residentView,fly=>{
    if(!showResidentBody(fly))return null;
    const vessel=fly.militaryShipId&&militaryCrewShips.get(fly.id);
    return vessel?militaryCrewPose(crewClock,vessel,fly.id):airportPassengerPosition(fly,crewClock)||flyVisuals.get(fly.id)?.current||fly;
  },retained,MAX_RENDERED_FLIES,airportPassengerView);
  let newVisuals=0;
  for (const fly of visible) {
    if (!fly.alive) continue;

    active.add(fly.id);
    let visual = flyVisuals.get(fly.id);
    if (!visual) {
      if(newVisuals>=(isAirportPedestrian(fly)?32:10))continue;
      newVisuals++;
      visual = createFlyVisual(fly.id);
      visual.current.set(fly.x, fly.y, fly.z);
      visual.group.position.copy(visual.current);visual.group.position.y=actorVisualY(visual.current.y);
      flyVisuals.set(fly.id, visual);
    }
    visual.target.set(fly.x, fly.y, fly.z);
    if(fly.currentLocationId==="rooftop"&&!fly.traveling){visual.target.set(SKY_LOUNGE.x-4+seeded(Number(fly.id.replace(/\D/g,"")))*8,SKY_LOUNGE.y,SKY_LOUNGE.z+3.5);}
    visual.stationary=Boolean(fly.sleeping||!fly.traveling&&!fly.motion?.timed);
    visual.hasMotion=Boolean(fly.motion&&!visual.stationary);
    if(fly.motion)visual.motion.accept(fly,fly.motion);
    if(visual.hasMotion&&visual.motion.timed){visual.motion.advance(0,crewClock,snapshot?.timeScale||120);visual.current.set(visual.motion.x,visual.motion.y,visual.motion.z);visual.target.copy(visual.current);}
    const trace=(fly.movementTrace||[]).filter(p=>p.t>visual!.lastTraceTime);
    for(const p of visual.hasMotion?[]:trace){
      const last=visual.route.at(-1)||visual.current;
      if(!clearSegment({x:last.x,z:last.z},p)){visual.route=[];visual.current.set(p.x,p.y,p.z);}
      else visual.route.push(new THREE.Vector3(p.x,p.y,p.z));
    }
    visual.lastTraceTime=trace.at(-1)?.t??visual.lastTraceTime;
    if(visual.route.length>12)visual.route=visual.route.slice(-8);
    if(visual.stationary){visual.route=[];visual.current.copy(visual.target);}
    visual.group.visible=showResidentBody(fly);
    if(fly.currentLocationId==="rooftop"&&!fly.traveling)visual.group.visible=true;
    const ageScale = fly.ageYears < 18 ? 0.62 + fly.ageYears / 45 : fly.ageYears > 80 ? 0.9 : 1;
    const visibilityScale = graphicsPreset === "low" ? 1.55 : graphicsPreset === "medium" ? 1.35 : 1.18;
    visual.group.scale.setScalar(CITY_ACTOR_SCALE * ageScale * visibilityScale);
    (visual.halo.material as THREE.MeshBasicMaterial).opacity = .85;visual.halo.visible=selectedFlyId===fly.id;
    const emoji = flyStatusEmoji(fly);
    const showStatus = Boolean(emoji) && selectedFlyId===fly.id;
    visual.status.visible = showStatus;
    if (showStatus) updateSpriteText(visual.status, emoji);

  }

  for (const [id, visual] of flyVisuals) {
    if (!active.has(id)) {
      scene.remove(visual.group);

      visual.status.material.map?.dispose();visual.status.material.dispose();visual.halo.geometry.dispose();(visual.halo.material as THREE.Material).dispose();
      flyVisuals.delete(id);
    }
  }
}


const personalCars=new PersonalCars(scene);

function updateDayNight(hour: number, minute: number, weather: WeatherState = {}, day=Math.floor(presentationClock.read(performance.now())/86400)) {
  weather=renderedWeather(weather);
  activeWeather = weather;
  const t = renderedHour(hour + minute / 60);
  const {daylight,dusk}=skyLight(t);
  const night = 1 - daylight;

  const cloud=THREE.MathUtils.clamp(weather.cloudCover||0,0,1);
  const palette=citySkyPalette(t,cloud,day);visualPalette=palette;
  scene.background=palette.horizon;
  (scene.fog as THREE.Fog).color.copy(palette.fog);
  const fogRange=cityFogRange(weather.precipitation||0,cloud);
  (scene.fog as THREE.Fog).near=fogRange.near;
  (scene.fog as THREE.Fog).far=fogRange.far;
  hemi.color.copy(palette.fill);hemi.groundColor.setHex(0x6b6754).lerp(new THREE.Color(0x29243b),night);
  hemi.intensity=.44+daylight*1.12;
  sun.intensity=daylight*2.45*(1-cloud*.52);sun.color.copy(palette.keyLight);
  sun.position.copy(sunDirection(t)).multiplyScalar(400);
  sunFill.color.copy(palette.fill);sunFill.intensity=(.12+daylight*.34)*(1-cloud*.35);
  moon.intensity=.16+night*.65*(1-cloud*.28);
  if(!importedMapRequested){cityFacadeBatches.setNight(night);updateLandmarkLighting(night);internationalVisuals.updateLighting(night);updatePetronasLighting(night);updateKhalifaLighting(night);updateBridgeLighting(night);updateRoadLighting(night);
  for(const material of windowMaterials)material.color.setScalar(.72+night*.28);}
  if(libertyView?.active){
   (scene.fog as THREE.Fog).near=3000;(scene.fog as THREE.Fog).far=11000;
   libertyEnvironment?.update(t,cloud);moon.intensity=0;
   libertyView.setHour(t,cloud);
  }

  // Fixed warm windows stay emissive at all hours and never become dynamic lights.
  const rainLevel = THREE.MathUtils.clamp(weather.precipitation || 0, 0, 1);
  rain.visible = rainLevel > 0.04;
  rainMaterial.opacity = rainLevel * 0.78;
}

// ---------- free-roam camera ----------
let cameraYaw = -0.7;
let cameraPitch = -0.28;
let dragging = false;
let moved = false;
let pointerStartX=0,pointerStartY=0;
let lastX = 0;
let lastY = 0;
let followSelected = false;
let lastFrameAt = performance.now();
const frameStats=new FrameStats();
const cameraSprint=new CameraSprint();
const pressed=cameraSprint.pressed;
const player=new PlayerController();
const playerCar=new PlayerCar(PLAYER_CAR_WORLD),playerCarVisual=new PlayerCarVisual(scene);
playerCarVisual.sync(playerCar);
const playerCarButton=document.getElementById("player-car-button") as HTMLButtonElement|null;
function syncCarButton(){
 mobileInput.releaseAll();
 if(playerCarButton){playerCarButton.textContent=playerCar.active?"🚶 Rời xe":"🚗 Xe của tôi";playerCarButton.setAttribute("aria-pressed",String(playerCar.active));}
 document.body.classList.toggle("player-driving",playerCar.active);
 const jump=document.querySelector<HTMLButtonElement>('.mobile-control[data-key="Space"]'),down=document.querySelector<HTMLButtonElement>('.mobile-control[data-key="KeyQ"]');
 jump?.setAttribute("aria-label",playerCar.active?"Phanh xe":"Jump; double tap to toggle flying; hold to rise");
 down?.setAttribute("aria-label",playerCar.active?"Phanh xe":"Fly downward");
 const labels:Record<string,[string,string]>={KeyW:['Đạp ga','Đi tới; chạm đúp để chạy nhanh'],KeyS:['Phanh và lùi','Đi lùi'],KeyA:['Rẽ trái','Đi sang trái'],KeyD:['Rẽ phải','Đi sang phải']};
 for(const [key,names]of Object.entries(labels))document.querySelector<HTMLButtonElement>(`.mobile-control[data-key="${key}"]`)?.setAttribute('aria-label',names[playerCar.active?0:1]);
}
function leavePlayerCar(){
 const sidewalk=playerCar.exitPosition();
 const exit=sidewalk??{x:playerCar.x,y:playerCar.ground+PLAYER_EYE,z:playerCar.z};
 playerCar.stop();player.teleport(exit.x,exit.y,exit.z);freePosition.set(exit.x,exit.y,exit.z);
 cameraSprint.reset();player.resetInput();syncCarButton();return true;
}
playerCarButton?.addEventListener("click",()=>{
 if(importedMapRequested&&!libertyView?.active)return;
 if(residentEyeSession.actorId)leaveResidentEyes();
 if(playerCar.active){leavePlayerCar();return;}
 followSelected=false;cameraSprint.reset();player.resetInput();playerCar.enter();player.flying=false;
 cameraYaw=playerCar.heading;cameraPitch=0;camera.fov=84;camera.updateProjectionMatrix();
 playerCarVisual.sync(playerCar);syncCarButton();renderer.domElement.focus({preventScroll:true});
});
const freePosition = new THREE.Vector3(player.x,player.y,player.z);
const lookDirection = new THREE.Vector3();
const moveForward = new THREE.Vector3();
const moveRight = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);

function leaveResidentEyes(){
 const previous=residentEyeSession.end();if(!previous)return;
 freePosition.set(previous.x,previous.y,previous.z);cameraYaw=previous.yaw;cameraPitch=previous.pitch;followSelected=previous.following;
 camera.fov=previous.fov;camera.updateProjectionMatrix();cameraSprint.reset();player.resetInput();
 residentAwarenessUI?.syncViewing(selectedFlyId?latestFlyStates.get(selectedFlyId):null,false);
}
function toggleResidentEyes(){
 if(residentEyeSession.actorId){leaveResidentEyes();return;}
 const actor=selectedFlyId?latestFlyStates.get(selectedFlyId):null;if(!actor||playerCar.active||!localCity.active&&connection.dataset.state!=='authoritative')return;
 if(residentEyeSession.begin(actor,{x:freePosition.x,y:freePosition.y,z:freePosition.z,yaw:cameraYaw,pitch:cameraPitch,fov:camera.fov,following:followSelected})){
  followSelected=false;cameraSprint.reset();player.resetInput();
  // Fit the modeled 110° horizontal / 80° vertical field within the existing camera.
  camera.fov=residentEyeVerticalFov(camera.aspect);camera.updateProjectionMatrix();
  residentAwarenessUI?.syncViewing(actor,true);
 }
}

function setCameraOverview() {
  if(residentEyeSession.actorId)leaveResidentEyes();
  if(playerCar.active&&!leavePlayerCar())return;
  document.body.classList.add("scenic-view");
  followSelected = false;
  const spawn=libertyView?.active?libertyView.manifest?.spawn.position:null;
  const pose=spawn?[spawn[0]+180,spawn[1]+210,spawn[2]+240]:[420,290,510];
  player.teleport(pose[0],pose[1],pose[2],true);
  freePosition.set(pose[0],pose[1],pose[2]);
  cameraYaw = -2.47;
  cameraPitch = -0.40;
  camera.fov = 52;
  camera.updateProjectionMatrix();
}

function cameraForward(out = new THREE.Vector3()) {
  const cp = Math.cos(cameraPitch);
  if(playerCar.active){
    const localYaw=cameraYaw-playerCar.heading;
    return out.set(Math.sin(localYaw)*cp,Math.sin(cameraPitch),Math.cos(localYaw)*cp).applyEuler(playerCarVisual.root.rotation).normalize();
  }
  return out.set(
    Math.sin(cameraYaw) * cp,
    Math.sin(cameraPitch),
    Math.cos(cameraYaw) * cp,
  ).normalize();
}

document.body.classList.add("scenic-view");
player.teleport(8,1.9,-35.4);freePosition.set(player.x,player.y,player.z);cameraYaw=-.07;cameraPitch=0;camera.fov=68;camera.updateProjectionMatrix();
// Read-only, reproducible viewer cameras for native GPU comparisons. No simulation state changes.
const perfPose=new URLSearchParams(location.search).get('perf');
const perfPoses:Record<string,[number,number,number,number,number,number]>={
 'motorway-freight':[-1064,12,300,-3.13,-.06,68],
 'nyc-street':[-102,7,-108,0,-.04,68],
 'hawaii':[145,42,947,-2.743,-.19,68],
 'nyc-overview':[420,290,510,-2.47,-.40,52],
 'paris':[740,9,110,.35,-.05,68],
 'airport-gardens':[160,300,-510,-2.31,-.56,60],
 'westborough':[-280,300,460,-2.385,-.45,60],
 'khalifa':[180,120,-110,-2.782,-.11,52],
 'airport-ground':[-230,10,-400,Math.PI/2,-.14,68],
 'west-river':[-350,105,-80,-Math.PI/2,-.55,68],
 'north-river':[-290,140,-450,-Math.PI,-.48,68],
 'army-yard':[710,8,-575,Math.PI,-.05,72],
 'army-gate':[695,4.2,-493,Math.PI,-.04,72],
 'army-base':[825,85,-490,-2.65,-.4,68],
 'naval-base':[540,55,-550,-1.85,-.3,68],
 'north-aurora':[-110,90,-785,-2.42,.30,62],
 'north-airport':[-830,95,-705,-2.69,-.4,66],
 'north-farm':[80,95,-675,2.15,-.35,66],
 'north-grand-prix':[-1010,415,-600,2.025,-.845,58],
 'north-grand-prix-pit':[-753,33,-975,.547,-.252,57],
 'north-industry':[-650,135,-740,Math.PI,-.35,68],
 'motorway-exit':[-1064,7,210,0,-.04,68],
};
if(perfPose&&perfPoses[perfPose]){const[x,y,z,yaw,pitch,fov]=perfPoses[perfPose];player.teleport(x,y,z,true);freePosition.set(x,y,z);cameraYaw=yaw;cameraPitch=pitch;camera.fov=fov;camera.updateProjectionMatrix();renderer.domElement.dataset.perfPose=perfPose;}
camera.position.copy(freePosition);

renderer.domElement.tabIndex = 0;
renderer.domElement.style.outline = "none";
blockBrowserGestures();
for(const type of ["touchstart","touchend","dblclick"])renderer.domElement.addEventListener(type,event=>{if(event.cancelable)event.preventDefault();},{passive:false});
renderer.domElement.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if(residentEyeSession.actorId)return;
  dragging = true;
  moved = false;
  pointerStartX=lastX=e.clientX;pointerStartY=lastY=e.clientY;
  followSelected = false;
  renderer.domElement.style.cursor = "grabbing";
  renderer.domElement.focus({preventScroll:true});
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  if(Math.hypot(e.clientX-pointerStartX,e.clientY-pointerStartY)>(e.pointerType==="touch"?9:5))moved=true;
  if(!moved)return;
  cameraYaw -= dx * 0.0032;
  cameraPitch = Math.max(-1.46, Math.min(1.2, cameraPitch - dy * 0.0028));
  lastX = e.clientX;
  lastY = e.clientY;
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if(!playerCar.active&&dragging&&!moved&&e.button===0)pickResidentAt(e.clientX,e.clientY);
  dragging = false;
  renderer.domElement.style.cursor = "grab";
});
renderer.domElement.addEventListener("contextmenu",e=>e.preventDefault());
renderer.domElement.addEventListener("wheel", (e) => {
  e.preventDefault();
  if(residentEyeSession.actorId)return;
  camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.018, playerCar.active?68:24, playerCar.active?100:78);
  camera.updateProjectionMatrix();
}, { passive: false });

const movementKeys = new Set([
  "KeyW","KeyA","KeyS","KeyD",
  "ArrowUp","ArrowDown","ArrowLeft","ArrowRight",
  "KeyQ","KeyE","Space","ShiftLeft","ShiftRight","ControlLeft","ControlRight",
]);
addEventListener("keydown", (e) => {
  if(document.querySelector("dialog[open]")||((e.target as HTMLElement)?.matches?.("input,textarea,select,[contenteditable=true]")))return;
  if(residentEyeSession.actorId&&(movementKeys.has(e.code)||['Escape','KeyF','KeyC'].includes(e.code)))leaveResidentEyes();
  if (movementKeys.has(e.code)) {
    cameraSprint.down(e.code,e.timeStamp,e.repeat);
    if(e.code==="Space"&&!playerCar.active)player.jumpDown(e.timeStamp,e.repeat);
    e.preventDefault();
    followSelected = false;
  }
  if (e.code === "KeyF" && selectedFlyId && !playerCar.active) {
    followSelected = !followSelected;
    if(!followSelected)player.teleport(freePosition.x,freePosition.y,freePosition.z,true);
    e.preventDefault();
  }
  if (e.code === "KeyC") {
    setCameraOverview();
    e.preventDefault();
  }
}, {capture:true});
addEventListener("blur",()=>{cameraSprint.reset();player.resetInput();if(playerCar.active)playerCar.speed=0;dragging=false;document.querySelectorAll(".mobile-control.active").forEach(b=>b.classList.remove("active"));});
renderer.domElement.addEventListener("pointercancel",()=>{dragging=false;});
addEventListener("keyup", (e) => {cameraSprint.up(e.code);if(e.code==="Space")player.jumpUp(e.timeStamp);if (movementKeys.has(e.code)) e.preventDefault();});
const mobileInput=bindTouchControls(document.querySelectorAll<HTMLButtonElement>(".mobile-control"),{
 down(key,now){if(residentEyeSession.actorId)leaveResidentEyes();followSelected=false;cameraSprint.down(key,now);if(key==="Space"&&!playerCar.active)player.jumpDown(now);},
 up(key){cameraSprint.up(key);if(key==="Space")player.jumpUp(performance.now());},
});

const mobileInspectorToggle=document.getElementById("mobile-inspector-toggle") as HTMLButtonElement | null;
mobileInspectorToggle?.addEventListener("click",(e)=>{
  e.preventDefault();e.stopPropagation();
  const open=document.body.classList.toggle("mobile-inspector-open");
  mobileInspectorToggle.setAttribute("aria-expanded",String(open));
  mobileInspectorToggle.textContent=open?"CLOSE INFO":"FLY INFO";
});

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
function pickResidentAt(clientX:number,clientY:number){
 const rect=renderer.domElement.getBoundingClientRect();mouse.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(mouse,camera);
 const hit=raycaster.intersectObjects(libertyView?.active?libertyView.pickables:flyPickables,false)[0];let id=libertyView?.active?(hit?libertyView.personId(hit):undefined):residentBodies.flyId(hit?.instanceId);
 // A slightly larger projected target makes small residents selectable on touch screens.
 if(!id&&!libertyView?.active){let best=coarseDevice?22:12;for(const[fid,visual]of flyVisuals){if(!visual.group.visible)continue;const p=visual.current.clone().project(camera);if(p.z<0||p.z>1)continue;const distance=Math.hypot((p.x+1)*rect.width/2+rect.left-clientX,(-p.y+1)*rect.height/2+rect.top-clientY);if(distance<best){best=distance;id=fid;}}}
 if(id)focusResident(id,false);
}

let nextPositionDiagnosticAt=0;
let lastFlyingClass:boolean|undefined;
const cameraLookTarget=new THREE.Vector3();
function updateFreeCamera(dt: number,now:number) {
  const eyeActor=residentEyeSession.actorId?latestFlyStates.get(residentEyeSession.actorId):null;
  const eyePose=residentEyeSession.pose(eyeActor,localCity.active||connection.dataset.state==='authoritative',eyeActor?(libertyView?.active?libertyView.position(eyeActor.id)||undefined:flyVisuals.get(eyeActor.id)?.current):undefined);
  if(residentEyeSession.actorId&&!eyePose)leaveResidentEyes();
  residentAwarenessUI?.syncViewing(selectedFlyId?latestFlyStates.get(selectedFlyId):null,Boolean(eyePose),!playerCar.active&&(localCity.active||connection.dataset.state==='authoritative'));
  if(eyePose){
    freePosition.set(eyePose.x,eyePose.y,eyePose.z);cameraYaw=eyePose.yaw;cameraPitch=eyePose.pitch;
  } else if(playerCar.active){
    const forward=Number(pressed.has("KeyW")||pressed.has("ArrowUp"))-Number(pressed.has("KeyS")||pressed.has("ArrowDown"));
    const steer=Number(pressed.has("KeyD")||pressed.has("ArrowRight"))-Number(pressed.has("KeyA")||pressed.has("ArrowLeft"));
    const heading=playerCar.heading;
    playerCar.setTraffic(libertyView?.active?[]:personalCars.trafficActors);
    playerCar.update(dt,{throttle:forward,steer,brake:pressed.has("Space")||pressed.has("KeyQ")});
    cameraYaw+=playerCar.heading-heading;playerCarVisual.sync(playerCar);
    const seat=playerCar.driverPosition();freePosition.set(seat.x,seat.y,seat.z);
  } else if (followSelected && selectedFlyId) {
    const visual = flyVisuals.get(selectedFlyId),actor=latestFlyStates.get(selectedFlyId);
    const position=libertyView?.active?libertyView.position(selectedFlyId):visual?.current||(actor?new THREE.Vector3(actor.x,actor.y,actor.z):null);
    if (position) {
      const desired = libertyView?.active?libertyView.residentViewpoint(position):position.clone().add(new THREE.Vector3(-7, 4.8, 8));
      if(libertyView?.active)freePosition.copy(desired);else freePosition.lerp(desired, Math.min(1, dt * 3.2));
      const toward = position.clone().sub(freePosition).normalize();
      cameraYaw = Math.atan2(toward.x, toward.z);
      cameraPitch = Math.asin(THREE.MathUtils.clamp(toward.y, -1, 1));
    }
  } else {
    let forward=0,strafe=0;
    if(pressed.has("KeyW")||pressed.has("ArrowUp"))forward++;
    if(pressed.has("KeyS")||pressed.has("ArrowDown"))forward--;
    if(pressed.has("KeyD")||pressed.has("ArrowRight"))strafe++;
    if(pressed.has("KeyA")||pressed.has("ArrowLeft"))strafe--;
    const descending=pressed.has("KeyQ")||pressed.has("ShiftLeft")||pressed.has("ShiftRight");
    const sprint=cameraSprint.multiplier;
    player.update(dt,{forward,strafe,yaw:cameraYaw,sprint,ascend:pressed.has("Space")||pressed.has("KeyE"),descend:descending});
    freePosition.set(player.x,player.y,player.z);
  }

  libertyLiftControls?.update(!eyePose&&!playerCar.active&&!followSelected&&!player.flying);
  const mode=eyePose?"RESIDENT_EYES":playerCar.active?"DRIVING":followSelected?"FOLLOWING":player.flying?"FLYING":player.swimming?"SWIMMING":"WALKING";
  if(renderer.domElement.dataset.playerMode!==mode){
    renderer.domElement.dataset.playerMode=mode;
    const status=document.getElementById('player-movement-mode');if(status)status.textContent=playerCar.active?'Đang lái xe · W/S ga, lùi · A/D lái · Space phanh':player.flying?'Đang bay · Space/E lên · Shift/Q xuống':'Đang đi bộ · Space ×2 để bay';
  }
  if(now>=nextPositionDiagnosticAt){
    nextPositionDiagnosticAt=now+200;
    const position=`${freePosition.x.toFixed(2)},${freePosition.y.toFixed(2)},${freePosition.z.toFixed(2)}`;
    if(renderer.domElement.dataset.playerPosition!==position)renderer.domElement.dataset.playerPosition=position;
  }
  const flyingClass=!playerCar.active&&player.flying;
  if(lastFlyingClass!==flyingClass){lastFlyingClass=flyingClass;document.body.classList.toggle("player-flying",flyingClass);}
  camera.position.copy(freePosition);
  cameraForward(lookDirection);
  camera.lookAt(cameraLookTarget.copy(freePosition).add(lookDirection));
}

let lastSkyMinute=-1;
let lastSignalSecond=-1;
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const frameWorkStarted=performance.now();
  if(document.hidden){frameStats.reset();return;}
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
  lastFrameAt = now;

  const gameNow=presentationClock.read(now);
  if(libertyView?.active){
    libertyView.update(camera,now,gameNow,!player.flying&&!followSelected);
    libertyTaxi?.update(now,playerCar.active?{x:playerCar.x,y:playerCar.ground,z:playerCar.z}:{x:player.x,y:player.y,z:player.z},playerCar.active?playerCar.heading:cameraYaw);
    const visualHour=(gameNow%86400)/3600;
    if(Math.floor(gameNow/60)!==lastSkyMinute){lastSkyMinute=Math.floor(gameNow/60);updateDayNight(Math.floor(visualHour),(visualHour%1)*60,snapshot?.weather||{});}
    if(snapshot){const hour=Math.floor(visualHour),minute=Math.floor(gameNow%3600/60);gameClockEl.textContent=`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;gameDayEl.textContent=`DAY ${Math.floor(gameNow/86400)+1}`;}
    player.trackClosed=playerCar.trackClosed=false;
    if(!playerCar.active){playerCar.update(dt,{throttle:0,steer:0});playerCarVisual.sync(playerCar);}
    updateFreeCamera(dt,now);
    citySky.update(renderedHour(visualHour),camera.position,activeWeather.cloudCover||0,Math.floor(gameNow/86400));
    finishCityFrame(now,frameWorkStarted);return;
  }
  if(importedMapRequested){citySky.update(12,camera.position,0,0);finishCityFrame(now,frameWorkStarted);return;}
  const signalSeconds=gameNow/Math.max(1,snapshot?.timeScale||120);
  if(Math.floor(signalSeconds)!==lastSignalSecond){lastSignalSecond=Math.floor(signalSeconds);updateTrafficSignals(signalSeconds);}
  if(now>=nextResidentViewAt){nextResidentViewAt=now+180;syncFlyMeshes([...latestFlyStates.values()]);}
  residentBodies.begin();
  for (const [id,visual] of flyVisuals) {
    if(visual.hasMotion){visual.motion.advance(dt,gameNow,snapshot?.timeScale||120);visual.target.set(visual.motion.x,visual.motion.y,visual.motion.z);visual.route=[];}
    const next=visual.route[0]||visual.target;
    if(visual.hasMotion&&visual.motion.timed)visual.current.copy(next);
    else visual.current.lerp(next,Math.min(1,dt*(visual.route.length>3?10:6)));
    if(visual.route.length&&visual.current.distanceTo(next)<.35)visual.route.shift();
    const vessel=latestFlyStates.get(id)?.militaryShipId&&militaryCrewShips.get(id);
    if(vessel){const aboard=militaryCrewPose(gameNow,vessel,id);visual.current.set(aboard.x,aboard.y,aboard.z);visual.target.copy(visual.current);}
    visual.group.position.copy(visual.current);visual.group.position.y=actorVisualY(visual.current.y);
    visitorVisuals.updateActor(id,visual.current);
    civicVisuals.updateActor(id,visual.current);
    const viewingSelf=residentEyeSession.actorId===id;
    if(viewingSelf){visual.halo.visible=false;visual.status.visible=false;}
    residentBodies.add(id,visual.current.x,actorVisualY(visual.current.y),visual.current.z,visual.group.scale.x,visual.group.visible&&!viewingSelf);
  }

  residentBodies.finish();
  personalCars.setView(camera);metroVisuals.setView(camera);industrialVisuals.setView(camera);
  personalCars.update(dt,gameNow,Math.max(1,snapshot?.timeScale||120));
  urbanVisuals.update(dt,gameNow);
  sportsVisuals.update(dt,gameNow);
  spaceportVisuals.update(gameNow,snapshot?.spaceProgram);
  northF1Visuals.update(gameNow,camera);
  governmentVisuals.update(gameNow);
  industrialVisuals.update(dt,gameNow,snapshot?.timeScale||120);
  visitorVisuals.update(dt,gameNow);
  updateAviationBeacons(now/1000);
  visitorAircraft.update(gameNow);
  regionalAircraft.update(gameNow);
  nationalDefenseVisuals.update(gameNow,snapshot?.timeScale||120);
  civicVisuals.update();
  emergencyVisuals.update(dt,gameNow,snapshot?.timeScale||120);
  updateMetroTrains(now);
  updateParkWheel(now);
  const visualHour=(gameNow%86400)/3600;
  if(Math.floor(gameNow/60)!==lastSkyMinute){lastSkyMinute=Math.floor(gameNow/60);updateDayNight(Math.floor(visualHour),Math.floor((visualHour%1)*60),snapshot?.weather||{});}
  if(snapshot){
    const hour=Math.floor(gameNow%86400/3600),minute=Math.floor(gameNow%3600/60),text=`${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")}`;
    if(gameClockEl.textContent!==text){gameClockEl.textContent=text;gameDayEl.textContent=`DAY ${Math.floor(gameNow/86400)+1}`;}
  }
  const legacyFlight=snapshot?.aviation?.legacyFlights?.find(f=>gameNow>=f.departure-300&&gameNow<=regionalAircraftVisibleUntil(f));
  aviationVisual.plane.visible=Boolean(legacyFlight&&!snapshot?.regionalAviation?.flights?.some(f=>f.id===legacyFlight.id));
  if(legacyFlight){const pose=flightPose(gameNow,legacyFlight);aviationVisual.plane.position.set(pose.x,pose.y,pose.z);aviationVisual.plane.rotation.y=pose.heading;for(const prop of aviationVisual.propellers)prop.rotation.z+=dt*(pose.phase==='flying'?40:8);}
  const heliLead=(snapshot?.flies||[]).find(f=>f.heliPassenger);
  if(heliLead&&heliLead.heliTourStartedAt&&heliLead.heliTourUntil&&gameNow>=heliLead.heliTourStartedAt){
    const h=helicopterPose(gameNow,heliLead.heliTourStartedAt,heliLead.heliTourUntil);heliTarget.set(h.x,h.y,h.z);heliTourGroup.rotation.y=h.heading;
  }
  heliTourGroup.position.lerp(heliTarget,heliGuestCount>0?.18:.08);
  heliRotor.rotation.y+=dt*18;
  heliRotorCross.rotation.y+=dt*18;
  heliTailRotor.rotation.x+=dt*24;
  if(heliGuestCount>0){
    const dx=heliTarget.x-heliTourGroup.position.x,dz=heliTarget.z-heliTourGroup.position.z;
    if(Math.abs(dx)+Math.abs(dz)>.05)heliTourGroup.rotation.y=Math.atan2(dx,dz);
  }else heliTourGroup.rotation.y*=.94;

  if (rain.visible) {
    rain.position.x = camera.position.x;
    rain.position.z = camera.position.z;
    const pos = rainGeometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < rainCount; i += 1) {
      let y = pos.getY(i) - dt * (38 + (activeWeather.precipitation || 0) * 55);
      if (y < 0) y += 95;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }

  if (activeWeather.condition === "thunderstorm") {
    if (now >= nextLightningAt) {
      weatherFlash.intensity = 12 + Math.random() * 18;
      nextLightningAt = now + 900 + Math.random() * 4200;
    } else {
      weatherFlash.intensity *= 0.78;
    }
  } else {
    weatherFlash.intensity = 0;
  }

  player.trackClosed=playerCar.trackClosed=northF1Visuals.trackIsClosed(gameNow);
  updateFreeCamera(dt,now);

  sportsVisuals.setView(camera,id=>cityFacadeBatches.isBuildingVisible(id));
  citySky.update(renderedHour(visualHour),camera.position,activeWeather.cloudCover||0,Math.floor(gameNow/86400));
  cityWater.update(now/1000,visualPalette.daylight,activeWeather.cloudCover||0,visualPalette.zenith,visualPalette.horizon,sunDirection(renderedHour(visualHour)),visualPalette.sunColor);
  finishCityFrame(now,frameWorkStarted);
}
function finishCityFrame(now:number,frameWorkStarted:number){
  renderTimings.begin(now);
  renderer.info.reset();
  cityFrame.draw(scene,camera);
  renderTimings.end(performance.now()-frameWorkStarted);
  if(!renderer.domElement.dataset.initializationMs){renderer.domElement.dataset.initializationMs=(frameWorkStarted-viewerBootStarted).toFixed(1);renderer.domElement.dataset.firstFrameCpuMs=(performance.now()-frameWorkStarted).toFixed(2);renderer.domElement.dataset.firstFrameDrawCalls=String(renderer.info.render.calls);}
  const stats=frameStats.sample(now);
  if(stats){
    const cpuMs=renderTimings.sampleCPU(),gpuMs=renderTimings.sampleGPU();
    const info=`${stats.fps.toFixed(1)} FPS · p95 ${stats.p95FrameMs.toFixed(1)} ms · CPU ${cpuMs.toFixed(1)} ms · GPU ${gpuMs===null?'n/a':gpuMs.toFixed(1)+' ms'} · ${renderer.info.render.calls} lượt vẽ · ${renderer.info.render.triangles.toLocaleString()} tam giác · ${renderer.domElement.width}×${renderer.domElement.height}`;
    const output=document.getElementById('viewer-performance');if(output)output.textContent=info;
    renderer.domElement.dataset.fps=stats.fps.toFixed(1);renderer.domElement.dataset.frameP95=stats.p95FrameMs.toFixed(1);
    renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);
    renderer.domElement.dataset.residentVisuals=String(libertyView?.active?libertyView.life?.stats.people||0:flyVisuals.size);
    renderer.domElement.dataset.carVisuals=String(libertyView?.active?(libertyView.life?.stats.cars||0):personalCars.stats.cached);
    renderer.domElement.dataset.activeFacadeInstances=String(cityFacadeBatches?.viewStats.activeInstances||0);
    renderer.domElement.dataset.metroVisibleInstances=String(metroVisuals?.stats.visibleStaticInstances||0);
    renderer.domElement.dataset.metroVisibleTrains=String(libertyView?.active?libertyView.metro?.stats.visibleTrains||0:metroVisuals?.stats.visibleTrains||0);
    if(libertyView?.active){
      renderer.domElement.dataset.graphicsMode='fixed';
      renderer.domElement.dataset.scenicTraffic='0';renderer.domElement.dataset.trafficSource='residents';renderer.domElement.dataset.drivingResidents=JSON.stringify(libertyView.life?.drivingResidents||[]);renderer.domElement.dataset.activeRoadTrips=JSON.stringify(libertyView.life?.activeRoadTrips||[]);renderer.domElement.dataset.residentCars=String(libertyView.life?.stats.cars||0);
      renderer.domElement.dataset.mapTiles=String(libertyView.map.stats.loadedTiles);
      renderer.domElement.dataset.metroPassengers=String(libertyView.life?.stats.metroPassengers||0);renderer.domElement.dataset.mapResidents=String(libertyView.life?.stats.actors||0);renderer.domElement.dataset.mapTravelling=String(libertyView.life?.stats.travelling||0);renderer.domElement.dataset.mapUnreachable=String(libertyView.life?.stats.unreachable||0);if(libertyView.visitors){renderer.domElement.dataset.sessionVisitors=JSON.stringify(libertyView.visitors.stats);renderer.domElement.dataset.sessionVisitorMotion=JSON.stringify(libertyView.life?.visitorStats);}renderer.domElement.dataset.metroLines=String(libertyView.metro?.stats.lines||0);renderer.domElement.dataset.metroStations=String(libertyView.metro?.stats.stations||0);renderer.domElement.dataset.metroInterchanges=String(libertyView.metro?.stats.interchanges||0);
      renderer.domElement.dataset.metroTrains=String(libertyView.metro?.stats.trains||0);renderer.domElement.dataset.metroServices=JSON.stringify(libertyView.metro?.schedules.map(s=>({id:s.line.id,trains:s.slots.length,trainsPerDirection:s.trainsPerDirection,speed:s.speed,headway:s.headway}))||[]);
      renderer.domElement.dataset.railwayTrains=String(libertyView.railway?.stats.visibleTrains||0);
      renderer.domElement.dataset.airportPlanes=String(libertyView.aviation?.visible||0);
      renderer.domElement.dataset.sourceAirportFlights=JSON.stringify([...(libertyView.aviation?.states||[])].filter(([id,s])=>id.startsWith('SOURCE-FLIGHT-')&&s.phase!=='absent').map(([id,s])=>({id,standId:s.standId,runwayId:s.runwayId,phase:s.phase})));
      renderer.domElement.dataset.mapGpuMiB=(libertyView.graphicsStats.residentBytes/1048576).toFixed(1);renderer.domElement.dataset.mapFarTiles=String(libertyView.graphicsStats.farTiles);renderer.domElement.dataset.mapCodeFacadeTriangles=String(libertyView.map.codeFacadeTriangles);
    }
    renderer.domElement.dataset.frameCpuMs=cpuMs.toFixed(2);renderer.domElement.dataset.frameGpuMs=gpuMs===null?'unavailable':gpuMs.toFixed(2);renderer.domElement.dataset.triangles=String(renderer.info.render.triangles);
  }
}
async function loadImportedCity(){
  // Production constructs only GTA scenery; the legacy scene factory stays in source.
  if(!importedMapRequested)return;
  const loading=document.createElement('div');
  loading.textContent='Đang tải Liberty City…';
  loading.style.cssText='position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:20;padding:12px 18px;border-radius:12px;background:#10201fea;color:#effff8;font:14px sans-serif;pointer-events:none';
  document.body.append(loading);
  const existing=new Set(scene.children);
  try{
    const [{LibertyCityView},{createLibertyCarWorld}]=await Promise.all([import('./liberty-city-view.ts'),import('./liberty-car-world.ts')]);
    const uploaded=new WeakSet<THREE.Texture>();let preparations=Promise.resolve();
    const prepareAsset=(root:THREE.Object3D)=>{
      const next=preparations.then(async()=>{
        await renderer.compileAsync(root,camera,scene);
        const textures=new Set<THREE.Texture>();
        root.traverse(object=>{if(object instanceof THREE.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])for(const value of Object.values(material))if(value instanceof THREE.Texture&&!uploaded.has(value))textures.add(value);});
        for(const texture of textures){renderer.initTexture(texture);uploaded.add(texture);await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));}
      });
      preparations=next.catch(()=>{});return next;
    };
    const view=new LibertyCityView(scene,coarseDevice,prepareAsset);
    libertyView=view;view.map.root.visible=false;
    const cityLoadStarted=performance.now(),mapStages:Record<string,number>={};const manifest=await view.load(undefined,stage=>{
     const labels:Record<string,string>={manifest:'ĐANG MỞ BẢN ĐỒ 3D','source-access':'ĐANG NẠP LỐI ĐI','skyline-download':'ĐANG TẢI TOÀN CẢNH 3D','skyline-decode':'ĐANG GIẢI MÃ TOÀN CẢNH','skyline-prepare':'ĐANG CHUẨN BỊ ĐỒ HỌA',overview:'ĐÃ MỞ TOÀN CẢNH 3D',ground:'ĐANG CHUẨN BỊ ĐƯỜNG', 'roads-download':'ĐANG TẢI ĐƯỜNG CODE','roads-build':'ĐANG DỰNG ĐƯỜNG CODE','road-collision':'ĐANG KIỂM TRA NỀN ĐƯỜNG',greenery:'ĐANG NẠP CÔNG VIÊN',paint:'ĐANG NẠP VẠCH ĐƯỜNG',services:'ĐANG NẠP CẦU VÀ METRO',details:'ĐANG MỞ KHU PHỐ',navigation:'ĐANG NẠP CHỈ ĐƯỜNG'};
     mapStartupLabel=labels[stage]||'ĐANG MỞ BẢN ĐỒ 3D';loading.textContent=mapStartupLabel+'…';
     mapStages[stage]=Math.round(performance.now()-cityLoadStarted);renderer.domElement.dataset.cityLoadingStage=stage;renderer.domElement.dataset.cityLoadStages=JSON.stringify(mapStages);
     refreshConnectionHealth();
     if(stage==='overview'&&view.manifest){const [x,y,z]=view.manifest.spawn.position;camera.position.set(x,y,z);camera.lookAt(x,y,z+100);view.map.root.visible=true;renderer.domElement.dataset.cityPreviewMs=(performance.now()-cityLoadStarted).toFixed(0);}
    });renderer.domElement.dataset.cityReadyMs=(performance.now()-cityLoadStarted).toFixed(0);
    renderer.domElement.dataset.mapRelease=manifest.release||'';
    view.sync([...latestFlyStates.values()],snapshot?.simulationAgeSeconds||0,snapshot?.timeScale||120);
    view.syncFlights(snapshot?.cityVisitors?.airportTraffic?.flights);
    // Detach old render objects to avoid traversing their matrices every frame.
    // Only GPU resources are released; all legacy source/map files stay intact.
    const retired:THREE.Object3D[]=[];
    for(const object of existing)if(!atmosphereRoots.has(object)&&object!==playerCarVisual.root){object.visible=false;object.removeFromParent();retired.push(object);}
    const geometry=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    for(const root of retired)root.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.Points||object instanceof THREE.Line){geometry.add(object.geometry);for(const m of Array.isArray(object.material)?object.material:[object.material]){materials.add(m);for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);}}});
    for(const g of geometry)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
    view.map.root.visible=true;
    player.setWorld(view.playerWorld());
    if(view.metro)libertyLiftControls=new LibertyMetroLiftControls(view.metro,player);
    const carWorld=createLibertyCarWorld(view.map,manifest.bounds,view.seaLevel,{noclip:true,gravity:true});playerCar.setWorld(carWorld);
    const recoverCar=document.createElement('button');recoverCar.id='liberty-recover-car';recoverCar.className='settings-button';recoverCar.textContent='↩ Đưa xe về đường';recoverCar.type='button';
    recoverCar.onclick=()=>{
     if(residentEyeSession.actorId)leaveResidentEyes();followSelected=false;cameraSprint.reset();mobileInput.releaseAll();
     let safe:{x:number;z:number;ground:number;heading:number}|null=null;
     for(let radius=3;radius<=42&&!safe;radius+=3)for(let i=0;i<24;i++){
      const angle=i*Math.PI/12,x=playerCar.x+Math.cos(angle)*radius,z=playerCar.z+Math.sin(angle)*radius;
      const ground=view.map.roadHeight(x,z,200);if(ground===null||ground<view.seaLevel)continue;
      for(const heading of [playerCar.heading,0,Math.PI/2])if(carWorld.clear(x,z,heading,ground)){safe={x,z,ground,heading};break;}
      if(safe)break;
     }
     const [sx,sy,sz]=manifest.spawn.position;if(!safe)safe={x:sx,z:sz,ground:view.map.pavementHeight(sx,sz,sy+1)??sy-PLAYER_EYE,heading:manifest.spawn.heading||0};
     Object.assign(playerCar,safe,{speed:0,steering:0,pitch:0,verticalVelocity:0});playerCar.enter();player.flying=false;playerCarVisual.sync(playerCar);syncCarButton();
     const seat=playerCar.driverPosition();freePosition.set(seat.x,seat.y,seat.z);cameraYaw=playerCar.heading;cameraPitch=0;renderer.domElement.focus({preventScroll:true});
    };
    document.querySelector('.topbar')?.insertBefore(recoverCar,document.getElementById('settings-wrap'));
    const [x,y,z]=manifest.spawn.position;
    const ground=view.map.groundHeight(x,z,y+.5);
    player.teleport(x,ground===null?y:ground+PLAYER_EYE,z);
    freePosition.set(player.x,player.y,player.z);followSelected=false;
    playerCar.verticalVelocity=0;playerCar.x=x;playerCar.z=z;playerCar.ground=ground??y-PLAYER_EYE;playerCar.heading=manifest.spawn.heading||0;playerCarVisual.sync(playerCar);
    cameraYaw=manifest.spawn.heading||0;cameraPitch=0;camera.far=14000;camera.updateProjectionMatrix();
    // Restore this observer's view after a safe visual-only deployment handoff.
    // Resident identities, brains and finances stay in the existing host save.
    try{
     const key='liberty:visual-resume',resume=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);
     if(resume?.release===manifest.release&&Date.now()-resume.at>=0&&Date.now()-resume.at<300000&&[resume.x,resume.y,resume.z,resume.yaw,resume.pitch].every(Number.isFinite)&&resume.x>=manifest.bounds.min[0]&&resume.x<=manifest.bounds.max[0]&&resume.z>=manifest.bounds.min[2]&&resume.z<=manifest.bounds.max[2]&&Math.abs(resume.y)<10000){
      player.teleport(resume.x,resume.y,resume.z,Boolean(resume.flying));freePosition.set(resume.x,resume.y,resume.z);cameraYaw=resume.yaw;cameraPitch=resume.pitch;
      const car=resume.car;if(car&&[car.x,car.z,car.ground,car.heading].every(Number.isFinite)&&Math.hypot(car.x-resume.x,car.z-resume.z)<20){Object.assign(playerCar,car,{speed:0,steering:0,pitch:0,verticalVelocity:0});playerCar.enter();player.flying=false;playerCarVisual.sync(playerCar);syncCarButton();}
     }
    }catch{/* Private recovery remains usable when browser session storage is unavailable. */}
    if(manifest.release){
     const guard=new LibertyReleaseGuard(manifest.release,async next=>{
      const notice=document.createElement('div');notice.id='liberty-map-update';notice.textContent='Bản đồ vừa cập nhật · đang lưu thành phố để tải bản mới…';notice.style.cssText='position:fixed;top:110px;left:50%;transform:translateX(-50%);z-index:40;padding:12px 18px;border-radius:12px;background:#10201ff2;color:#effff8;font:14px sans-serif';document.body.append(notice);
      try{
       if(sessionStorage.getItem('liberty:last-visual-reload')===next){notice.textContent='Bản đồ đã cập nhật. Hãy tải lại trang để lấy đầy đủ các khu.';return;}
       // Check storage before pausing the host, then wait for its final durable
       // checkpoint or verified device recovery. Never reload unsaved progress.
       sessionStorage.setItem('liberty:visual-storage-probe','1');sessionStorage.removeItem('liberty:visual-storage-probe');
       if(!await localCity.prepareVisualReload()){notice.textContent='Đã có bản đồ mới · đang giữ tiến trình vì chưa lưu an toàn được.';return;}
       const point=playerCar.active?playerCar.driverPosition():player;
       sessionStorage.setItem('liberty:visual-resume',JSON.stringify({release:next,at:Date.now(),x:point.x,y:point.y,z:point.z,yaw:cameraYaw,pitch:cameraPitch,flying:player.flying,car:playerCar.active?{x:playerCar.x,z:playerCar.z,ground:playerCar.ground,heading:playerCar.heading}:null}));sessionStorage.setItem('liberty:last-visual-reload',next);location.reload();
      }catch{notice.textContent='Bản đồ đã cập nhật · hãy tải lại trang sau khi thành phố lưu xong.';}
     });
     view.onStreamingError=()=>{void guard.check();};const timer=setInterval(()=>{if(!document.hidden)void guard.check();},15000);addEventListener('pagehide',()=>clearInterval(timer),{once:true});
    }
    citySky.setWorldRadius(Math.max(...manifest.bounds.min.map(Math.abs),...manifest.bounds.max.map(Math.abs))+1500);
    renderer.domElement.dataset.cityMap='liberty';renderer.domElement.dataset.mapWorldScale=String(view.worldScale);renderer.domElement.dataset.mapLighting='lambert';renderer.domElement.dataset.mapScenery='original-3d';renderer.domElement.dataset.mapRoads=view.manifest?.roads?'procedural':'source';lastSkyMinute=-1;
    const {LibertyTaxiController}=await import('./liberty-taxi.ts');
    libertyTaxi=new LibertyTaxiController({view,scene,car:playerCar,city:localCity,people:()=>[...latestFlyStates.values()],drive:()=>{if(!playerCar.active)playerCarButton?.click();return playerCar.active;},manifestURL:new URL('/maps/liberty-city/manifest.json',location.href).href,focusResident:id=>{focusResident(id,true);followSelected=true;document.body.classList.add('scenic-view');}});
    loading.remove();
    void view.startOnlineVisitors().catch(error=>console.warn('[Liberty visitors]',error));
    // Street naming/signage is display-only and must never hold map entry or
    // private simulation ownership behind another preprocessing pass.
    void view.loadStreetNames().then(()=>{if(view.streetSigns)renderer.domElement.dataset.streetSigns=JSON.stringify(view.streetSigns.stats);}).catch(error=>console.warn('[Liberty street signs]',error));
  }catch(error){
    console.error('[Liberty City preview]',error);libertyView?.dispose();libertyView=null;
    loading.textContent='Chưa tải được Liberty City · Tải lại trang để thử lại';
    renderer.domElement.dataset.cityMap='load-error';
    window.setTimeout(()=>loading.remove(),10000);
  }finally{
    deviceHostReady=true;void fetchSnapshot();
  }
}
// Start census polling before the first animation frame. All Three.js globals are initialized by
// this point, but a render-frame failure must never prevent the city census from connecting.
restoreCachedSnapshot();
void fetchSnapshot();
window.setInterval(fetchSnapshot,5000);
void loadImportedCity();
try {
  animate();
} catch(error) {
  console.error("[fulllife] initial graphics frame failed",error);
  setConnection("connecting","CITY API CONNECTING · GRAPHICS DEGRADED ▾");
}

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  if(residentEyeSession.actorId)camera.fov=residentEyeVerticalFov(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(renderPixelRatio());
  renderer.setSize(innerWidth, innerHeight);cityFrame.resize();
});
