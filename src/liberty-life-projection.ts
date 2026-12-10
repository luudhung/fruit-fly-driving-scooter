import {LibertyNeighborhoodLife} from './liberty-neighborhood-life.ts';
export type LibertyPosition={x:number;y:number;z:number};
export type LibertyMetroJourney={arrivesAt:number;sample:(at:number)=>LibertyPosition&{heading:number;visible:boolean;onMetro:boolean;metroTrainId?:string}};
export type LibertyEntrance=LibertyPosition&{id:string;buildingId?:string;name?:string;kind?:string;countryId?:string;district?:string;nodeId?:string;walkComponent?:string|null;walkComponentSize?:number;carAccess?:LibertyPosition|null;carComponent?:string|null};
export type LibertyNavigation={route:(from:LibertyPosition,to:LibertyPosition,mode?:'walk'|'car'|'scooter')=>Array<LibertyPosition&{mode?:string;stage?:string}>};
export type LibertyTaxiRide={rideId:string;driverId:string;status:'reserved'|'aboard';pickup:LibertyPosition;destination:LibertyPosition;targetLocationId:string;fare:number;expiresAt:number};
export type LibertyPerson={id:string;name?:string;ageYears?:number;health?:number;energy?:number;illness?:string|null;action?:string;recoveringEnergy?:boolean;money?:number;playerTaxi?:LibertyTaxiRide|null;alive?:boolean;kind?:string;brainId?:string;currentLocationId?:string|null;targetLocationId?:string|null;housingUnitId?:string|null;homeId?:string|null;citizenshipCountryId?:string|null;residencyCountryId?:string|null;homeDistrict?:string|null;traveling?:boolean;indoors?:boolean;sleeping?:boolean;onPlane?:boolean;onTrain?:boolean;vehicle?:string|null;transitMode?:string;motion?:{speed?:number;blocked?:boolean;at?:number;mode?:string}|null};
export type LibertyProjectedPerson=LibertyPosition&{onMetro?:boolean;metroTrainId?:string;id:string;heading:number;visible:boolean;indoors:boolean;home:LibertyEntrance|null;entrance:LibertyEntrance|null;mode:'walk'|'car'|'scooter';status:'at-building'|'travelling'|'unreachable'|'unmapped';path:LibertyPosition[]};
type Trip={goal:string;from:LibertyEntrance;target:LibertyEntrance;path:LibertyPosition[];lengths:number[];length:number;startedAt:number;duration:number;mode:'walk'|'car'|'scooter';pausedAt:number|null};
const hash=(text:string)=>{let h=2166136261;for(let n=0;n<text.length;n++)h=Math.imul(h^text.charCodeAt(n),16777619);return h>>>0;};
const distance=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const homeKey=(person:LibertyPerson)=>person.housingUnitId||person.homeId||'resident-home:'+person.id;
const modeFor=(person:LibertyPerson):'walk'|'car'|'scooter'=>person.transitMode==='scooter'?'scooter':person.transitMode==='car'||person.vehicle&&person.transitMode!=='walk'?'car':'walk';

/** Geographic presentation of canonical people on real imported entrances and
 * walkable edges. It deliberately owns no finances, jobs, needs or brain state.
 * Country/district assignments are used only when authored on the imported map. */
export class LibertyLifeProjection{
 readonly entrances:readonly LibertyEntrance[];
 private readonly navigation:LibertyNavigation;
 private readonly neighborhoods:LibertyNeighborhoodLife|null;
 private readonly timeScale:number;
 private readonly bindings=new Map<string,LibertyEntrance>();
 private readonly entrancePools=new Map<string,readonly LibertyEntrance[]>();
 private readonly lastEntrances=new Map<string,LibertyEntrance>();
 private readonly trips=new Map<string,Trip>();
 private readonly taxiPoses=new Map<string,LibertyPosition>();
 private readonly metroTrips=new Map<string,{target:LibertyEntrance;journey:LibertyMetroJourney}>();
 private readonly metro?:{plan:(from:LibertyPosition,to:LibertyPosition,gameNow:number)=>LibertyMetroJourney|null};
 setTaxiPose(driverId:string,position:LibertyPosition){this.taxiPoses.set(driverId,{...position});}
 confirmArrival(personId:string,entrance:LibertyEntrance){this.trips.delete(personId);this.lastEntrances.set(personId,entrance);}
 constructor(options:{entrances:readonly LibertyEntrance[];navigation:LibertyNavigation;timeScale?:number;neighborhoodLife?:boolean;localFacilities?:readonly string[];bindings?:Readonly<Record<string,string>>;metro?:{plan:(from:LibertyPosition,to:LibertyPosition,gameNow:number)=>LibertyMetroJourney|null}}){
  this.metro=options.metro;
  const ids=new Set<string>();
  this.entrances=options.entrances.map(entrance=>{
   if(!entrance.id||ids.has(entrance.id)||![entrance.x,entrance.y,entrance.z].every(Number.isFinite))throw Error('Invalid imported building entrance');
   ids.add(entrance.id);return Object.freeze({...entrance});
  }).sort((a,b)=>a.id.localeCompare(b.id));
  this.neighborhoods=options.neighborhoodLife?new LibertyNeighborhoodLife(this.entrances,options.localFacilities):null;
  this.navigation=options.navigation;this.timeScale=Math.max(1,options.timeScale||120);
  for(const [logicalId,physicalId]of Object.entries(options.bindings||{})){
   const entrance=this.entrances.find(e=>e.id===physicalId);if(!entrance)throw Error('Unknown imported entrance '+physicalId);this.bindings.set(logicalId,entrance);
  }
 }
 entranceFor(logicalId:string,person?:LibertyPerson):LibertyEntrance|null{
  if(!logicalId)return null;
  const local=person&&this.neighborhoods?.resolve(logicalId,person);if(local)return local;
  const existing=this.bindings.get(logicalId);if(existing)return existing;
  const country=person?.residencyCountryId||person?.citizenshipCountryId;
  const residential=/home|house|apt|residen/i.test(logicalId);
  const poolKey=JSON.stringify([country||'',person?.homeDistrict||'',residential]);
  let available=this.entrancePools.get(poolKey);
  if(!available){
   available=this.entrances;
   if(country&&available.some(e=>e.countryId===country))available=available.filter(e=>e.countryId===country);
   if(person?.homeDistrict&&available.some(e=>e.district===person.homeDistrict))available=available.filter(e=>e.district===person.homeDistrict);
   if(residential&&available.some(e=>/house|apart|residen/i.test(e.kind||'')))available=available.filter(e=>/house|apart|residen/i.test(e.kind||''));
   this.entrancePools.set(poolKey,available);
  }
  if(!available.length)return null;
  const entrance=available[hash(logicalId)%available.length];this.bindings.set(logicalId,entrance);return entrance;
 }
 private sample(trip:Trip,gameNow:number){
  const progress=Math.max(0,Math.min(1,(gameNow-trip.startedAt)/trip.duration)),length=progress*trip.length;
  let low=1,high=trip.lengths.length-1;
  while(low<high){const mid=(low+high)>>>1;if(trip.lengths[mid]<length)low=mid+1;else high=mid;}
  const index=low;
  const a=trip.path[index-1]||trip.from,b=trip.path[index]||a,start=trip.lengths[index-1]||0,span=(trip.lengths[index]||0)-start,u=span>0?Math.max(0,Math.min(1,(length-start)/span)):1;
  return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,heading:Math.atan2(b.x-a.x,b.z-a.z),index};
 }
 project(person:LibertyPerson,gameNow:number,includePath=true):LibertyProjectedPerson{
  const home=this.entranceFor(homeKey(person),person),current=this.entranceFor(person.currentLocationId||homeKey(person),person),target=this.entranceFor(person.targetLocationId||person.currentLocationId||homeKey(person),person);
  const mode=modeFor(person),fallback=current||home||target,visible=person.alive!==false&&!person.onPlane&&!person.onTrain;
  if(!fallback)return{id:person.id,x:0,y:0,z:0,heading:0,visible:false,indoors:Boolean(person.indoors),home:null,entrance:null,mode,status:'unmapped',path:[]};
  const result=(pose:LibertyPosition,heading:number,status:LibertyProjectedPerson['status'],entrance:LibertyEntrance,path:LibertyPosition[]=[])=>({id:person.id,x:pose.x,y:pose.y,z:pose.z,heading,visible:visible&&!person.indoors,indoors:Boolean(person.indoors),home,entrance,mode,status,path});
  if(person.playerTaxi&&person.playerTaxi.expiresAt>gameNow){
   this.trips.delete(person.id);this.metroTrips.delete(person.id);const ride=person.playerTaxi,pose=ride.status==='aboard'?this.taxiPoses.get(ride.driverId)||ride.pickup:ride.pickup;
   return{...result(pose,0,'travelling',target||fallback),visible:visible&&ride.status==='reserved',indoors:false};
  }
  // Canonical trips still use the legacy map's shorter distances. Finish the
  // physical imported route before accepting arrival, indoor state or a new
  // destination; otherwise an observer update teleports people mid-street.
  const desired=(person.traveling?target:current)||target||fallback;
  let metro=this.metroTrips.get(person.id);
  if(metro&&gameNow>=metro.journey.arrivesAt){this.lastEntrances.set(person.id,metro.target);this.metroTrips.delete(person.id);metro=undefined;}
  if(!metro&&this.metro&&person.traveling&&person.transitMode==='metro'){
   const from=this.lastEntrances.get(person.id)||current||home||fallback;if(from.id!==desired.id){const journey=this.metro.plan(from,desired,gameNow);if(journey){metro={target:desired,journey};this.metroTrips.set(person.id,metro);this.trips.delete(person.id);}}
  }
  if(metro){const pose=metro.journey.sample(gameNow);return{...result(pose,pose.heading,'travelling',metro.target),...pose,visible:person.alive!==false&&!person.onPlane&&pose.visible,indoors:false,mode:'walk'};}
  let trip=this.trips.get(person.id);
  if(trip){
   const blocked=Boolean(person.traveling&&target?.id===trip.target.id&&person.motion?.blocked);
   if(blocked)trip.pausedAt??=gameNow;
   else if(trip.pausedAt!==null){trip.startedAt+=Math.max(0,gameNow-trip.pausedAt);trip.pausedAt=null;}
   if((trip.pausedAt??gameNow)-trip.startedAt>=trip.duration){
    this.lastEntrances.set(person.id,trip.target);this.trips.delete(person.id);trip=undefined;
   }
  }
  if(!trip){
   const from=this.lastEntrances.get(person.id)||current||home||fallback;
   if(from.id===desired.id||(!this.lastEntrances.has(person.id)&&!person.traveling)){
    this.lastEntrances.set(person.id,desired);return result(desired,0,'at-building',desired);
   }
   // Remember the confirmed physical origin even while an asynchronous route
   // is pending or unreachable, including after canonical arrival indoors.
   this.lastEntrances.set(person.id,from);
   const path=this.navigation.route(mode==='walk'?from:from.carAccess||from,mode==='walk'?desired:desired.carAccess||desired,mode).map(({x,y,z})=>({x,y,z}));
   if(path.length<2)return{...result(from,0,'unreachable',from),visible,indoors:false};
   const lengths=[0];for(let n=1;n<path.length;n++)lengths.push(lengths[n-1]+distance(path[n-1],path[n]));
   const length=lengths.at(-1)||0,speed=Math.max(.5,Math.min(40,Number(person.motion?.speed)||(mode==='walk'?1.8:mode==='scooter'?7:12)));
   trip={goal:desired.id+'|'+mode,from,target:desired,path,lengths,length,startedAt:gameNow,duration:Math.max(1,length/speed*this.timeScale),mode,pausedAt:person.traveling&&person.motion?.blocked?gameNow:null};this.trips.set(person.id,trip);
  }
  const pose=this.sample(trip,trip.pausedAt??gameNow);
  return{...result(pose,pose.heading,'travelling',trip.target,includePath?trip.path.slice(pose.index):[]),mode:trip.mode,visible,indoors:false};
 }
 /** Remove render-only caches for people no longer present, retaining stable
  * logical-building bindings so a home never moves when the camera changes. */
 retainPeople(ids:ReadonlySet<string>){for(const id of this.trips.keys())if(!ids.has(id))this.trips.delete(id);for(const id of this.metroTrips.keys())if(!ids.has(id))this.metroTrips.delete(id);for(const id of this.lastEntrances.keys())if(!ids.has(id))this.lastEntrances.delete(id);}
 get mappedFacilityCount(){return this.bindings.size;}
}
