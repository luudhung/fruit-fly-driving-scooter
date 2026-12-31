import {playerCarCabinPoint,PLAYER_CAR_PASSENGER_BODY} from './player-car-seats.ts';
import{LibertyTrafficIndex}from'./liberty-traffic-index.ts';
import{libertyCarsOverlap,libertyCrossingConflict,libertyLaneDistance}from'./liberty-traffic-clearance.ts';
import{LibertyJunctionQueue}from'./liberty-junction-queue.ts';
import type{LibertyBuildingDirectory}from'./liberty-building-uses.ts';
import {LibertyNeighborhoodLife} from './liberty-neighborhood-life.ts';
export type LibertyPosition={x:number;y:number;z:number};
export type LibertyMetroJourney={arrivesAt:number;rides?:Array<{lineId:string;trainId:string;fromStation:string;toStation:string;boardsAt:number;departsAt:number;arrivesAt:number}>;sample:(at:number)=>LibertyPosition&{heading:number;visible:boolean;onMetro:boolean;metroTrainId?:string}};
export type LibertyEntrance=LibertyPosition&{id:string;buildingId?:string;name?:string;kind?:string;countryId?:string;district?:string;nodeId?:string;walkComponent?:string|null;walkComponentSize?:number;walkAccessVerified?:boolean;carAccess?:LibertyPosition|null;carComponent?:string|null;carComponentSize?:number};
export type LibertyNavigation={route:(from:LibertyPosition,to:LibertyPosition,mode?:'walk'|'car'|'scooter')=>Array<LibertyPosition&{mode?:string;stage?:string}>;routeStatus?:(from:LibertyPosition,to:LibertyPosition,mode:'walk'|'car'|'scooter')=>string};
export type LibertyTaxiRide={rideId:string;driverId:string;status:'reserved'|'aboard';pickup:LibertyPosition;waiting?:LibertyPosition;destination:LibertyPosition;targetLocationId:string;fare:number;expiresAt:number};
export type LibertyNativeResident={version:1;revision:string;worldScale:number;groundOffset:number;homeId:string;homeEntranceId:string;homeUnitId:string;currentId:string;currentEntranceId:string;targetId:string|null;targetEntranceId:string|null;heading:number};
export type LibertyPerson={id:string;x?:number;y?:number;z?:number;nativeGeography?:LibertyNativeResident|null;name?:string;ageYears?:number;health?:number;energy?:number;illness?:string|null;action?:string;recoveringEnergy?:boolean;money?:number;playerTaxi?:LibertyTaxiRide|null;alive?:boolean;kind?:string;presenceScope?:'device-session';originLocationId?:string;brainId?:string;sessionGameNow?:number;sessionWallAt?:number;sessionTimeScale?:number;currentLocationId?:string|null;targetLocationId?:string|null;housingUnitId?:string|null;homeId?:string|null;citizenshipCountryId?:string|null;residencyCountryId?:string|null;homeDistrict?:string|null;traveling?:boolean;indoors?:boolean;sleeping?:boolean;onPlane?:boolean;onTrain?:boolean;metroTrainId?:string|null;vehicle?:string|null;transitMode?:string;motion?:{speed?:number;blocked?:boolean;at?:number;mode?:string}|null};
export type LibertyProjectedPerson=LibertyPosition&{onMetro?:boolean;metroTrainId?:string;id:string;heading:number;visible:boolean;indoors:boolean;home:LibertyEntrance|null;entrance:LibertyEntrance|null;mode:'walk'|'car'|'scooter';status:'at-building'|'travelling'|'routing'|'unreachable'|'unmapped';path:LibertyPosition[];seated?:boolean;pitch?:number;trip?:{fromId:string;targetId:string;purpose:string}};
type Trip={goal:string;from:LibertyEntrance;target:LibertyEntrance;path:LibertyPosition[];lengths:number[];length:number;startedAt:number;duration:number;mode:'walk'|'car'|'scooter';pausedAt:number|null;driven:number;lastDrivenAt:number;speed:number;admitted:boolean;laneGap:number};
const hash=(text:string)=>{let h=2166136261;for(let n=0;n<text.length;n++)h=Math.imul(h^text.charCodeAt(n),16777619);return h>>>0;};
const distance=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const homeKey=(person:LibertyPerson)=>person.housingUnitId||person.homeId||(person.presenceScope==='device-session'?person.originLocationId:null)||'resident-home:'+person.id;
const modeFor=(person:LibertyPerson):'walk'|'car'|'scooter'=>person.transitMode==='scooter'?'scooter':person.transitMode==='car'?'car':'walk';

/** Geographic presentation of canonical people on real imported entrances and
 * walkable edges. It deliberately owns no finances, jobs, needs or brain state.
 * Country/district assignments are used only when authored on the imported map. */
export class LibertyLifeProjection{
 readonly entrances:readonly LibertyEntrance[];
 private readonly entranceById=new Map<string,LibertyEntrance>();
 private readonly navigation:LibertyNavigation;
 private readonly neighborhoods:LibertyNeighborhoodLife|null;
 private timeScale:number;
 private readonly buildingDirectory?:LibertyBuildingDirectory;
 private readonly bindings=new Map<string,LibertyEntrance>();
 private readonly facilityPools=new Map<string,LibertyEntrance[]>();
 private readonly entrancePools=new Map<string,readonly LibertyEntrance[]>();
 private readonly lastEntrances=new Map<string,LibertyEntrance>();
 private readonly trips=new Map<string,Trip>();
 private readonly routeGeometry=new WeakMap<object,{path:LibertyPosition[];lengths:number[];length:number;laneGap:number}>();
 private readonly routeDrivers=new Map<object,Set<string>>();
 private readonly parking=new Map<string,LibertyPosition&{heading:number}>();
 get parkedVehicles(){return this.parking;}
 setTimeScale(value:number){if(!Number.isFinite(value)||value<=0)throw Error('Invalid city presentation clock');if(value===this.timeScale)return;this.timeScale=value;this.trips.clear();this.metroTrips.clear();this.taxiTransfers.clear();}
 private readonly drivingPoses=new LibertyTrafficIndex();
 private readonly junctions=new LibertyJunctionQueue();
 private readonly taxiPoses=new Map<string,LibertyPosition&{heading?:number;pitch?:number}>();
 private readonly taxiTransfers=new Map<string,{from:LibertyPosition;to:LibertyPosition;start:number;duration:number;holdForTaxi:boolean}>();
 private lastNow=0;private lastTrafficNow=0;private readonly personClocks=new Map<string,number>();
 taxiTransfer(personId:string,to:LibertyPosition,seconds:number,from?:LibertyPosition,holdForTaxi=false){const previous=this.taxiTransfers.get(personId),p=from||previous?.to||this.lastEntrances.get(personId);if(p)this.taxiTransfers.set(personId,{from:{...p},to:{...to},start:this.personClocks.get(personId)??this.lastNow,duration:seconds*this.timeScale,holdForTaxi});}
 private readonly metroTrips=new Map<string,{target:LibertyEntrance;journey:LibertyMetroJourney}>();
 private readonly metro?:{plan:(from:LibertyPosition,to:LibertyPosition,gameNow:number)=>LibertyMetroJourney|null};
 setTaxiPose(driverId:string,position:LibertyPosition&{heading?:number;pitch?:number}){this.taxiPoses.set(driverId,{...position});}
 confirmArrival(personId:string,entrance:LibertyEntrance){this.junctions.release(personId);this.drivingPoses.delete(personId);this.trips.delete(personId);this.lastEntrances.set(personId,entrance);}
 constructor(options:{buildingDirectory?:LibertyBuildingDirectory;entrances:readonly LibertyEntrance[];navigation:LibertyNavigation;timeScale?:number;neighborhoodLife?:boolean;localFacilities?:readonly string[];bindings?:Readonly<Record<string,string>>;facilityPools?:Readonly<Record<string,readonly string[]>>;metro?:{plan:(from:LibertyPosition,to:LibertyPosition,gameNow:number)=>LibertyMetroJourney|null}}){
  this.metro=options.metro;this.buildingDirectory=options.buildingDirectory;
  const ids=new Set<string>();
  this.entrances=options.entrances.map(entrance=>{
   if(!entrance.id||ids.has(entrance.id)||![entrance.x,entrance.y,entrance.z].every(Number.isFinite))throw Error('Invalid imported building entrance');
   ids.add(entrance.id);return Object.freeze({...entrance});
  }).sort((a,b)=>a.id.localeCompare(b.id));
  for(const e of this.entrances)this.entranceById.set(e.id,e);
  for(const [id,pool]of Object.entries(options.facilityPools||{}))this.facilityPools.set(id,this.entrances.filter(e=>pool.includes(e.id)));
  this.neighborhoods=options.neighborhoodLife?new LibertyNeighborhoodLife(this.entrances,options.localFacilities):null;
  this.navigation=options.navigation;this.timeScale=Math.max(1,options.timeScale||120);
  for(const [logicalId,physicalId]of Object.entries(options.bindings||{})){
   const entrance=this.entrances.find(e=>e.id===physicalId);if(!entrance)throw Error('Unknown imported entrance '+physicalId);this.bindings.set(logicalId,entrance);
  }
 }
 registerPublicEntrances(rows:readonly LibertyEntrance[]){for(const e of rows){if(!e.id.startsWith('PUBLIC:')||!e.nodeId||e.walkAccessVerified!==true||![e.x,e.y,e.z].every(Number.isFinite)||this.entranceById.has(e.id))throw Error('Invalid pinned public sidewalk entry');this.entranceById.set(e.id,Object.freeze({...e}));}}
 registerSourcePlaces(rows:readonly (LibertyPosition&{id:string;entranceId:string;name:string})[]){for(const row of rows){const e=this.entranceById.get(row.entranceId);if(!e||distance(e,row)>.02)throw Error('Source place does not match its pinned entrance');this.bindings.set(row.id,{...e,name:row.name});}}
 entranceFor(logicalId:string,person?:LibertyPerson):LibertyEntrance|null{
  if(!logicalId)return null;
  const physical=this.entranceById.get(logicalId);if(physical)return physical;
  if(person&&this.buildingDirectory&&!this.bindings.has(logicalId)&&this.buildingDirectory.handles(logicalId,person))return this.buildingDirectory.resolve(logicalId,person);
  const local=person&&this.neighborhoods?.resolve(logicalId,person);if(local)return local;
  const alternatives=person&&this.facilityPools.get(logicalId),home=person&&this.neighborhoods?.resolve(homeKey(person),person);if(alternatives?.length&&home){const sameCar=alternatives.filter(e=>e.carComponent&&e.carComponent===home.carComponent),sameWalk=alternatives.filter(e=>e.walkComponent===home.walkComponent),pool=sameCar.length?sameCar:sameWalk.length?sameWalk:alternatives;return [...pool].sort((a,b)=>distance(a,home)-distance(b,home))[0];}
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
 project(person:LibertyPerson,gameNow:number,includePath=true,trafficNow=gameNow):LibertyProjectedPerson{
  // Remove the previous moving footprint even when this call returns a walking,
  // indoor or completed-trip pose. It must not become a phantom road blocker.
  this.drivingPoses.delete(person.id);
  this.lastTrafficNow=trafficNow;
  if(person.nativeGeography||person.playerTaxi||person.onPlane||person.onTrain)this.junctions.release(person.id);
  this.personClocks.set(person.id,gameNow);const timeScale=person.sessionTimeScale||this.timeScale;
  if(person.nativeGeography){
   // Native snapshots already own physical progress and arrival. Never hash a
   // second home, plan another trip, or advance an independent renderer clock.
   const g=person.nativeGeography,valid=g.version===1&&/^[a-f0-9]{16,64}$/.test(g.revision)&&Number.isFinite(g.worldScale)&&g.worldScale>0&&g.worldScale<=1&&Number.isFinite(g.groundOffset)&&g.groundOffset>=0&&g.groundOffset<3&&[person.x,person.y,person.z,g.heading].every(Number.isFinite);
   const home=this.entranceById.get(g.homeEntranceId)||null,entrance=this.entranceById.get(person.traveling?g.targetEntranceId||'':g.currentEntranceId)||null;
   this.trips.delete(person.id);this.metroTrips.delete(person.id);this.drivingPoses.delete(person.id);this.parking.delete(person.id);this.lastEntrances.delete(person.id);this.taxiTransfers.delete(person.id);
   return{id:person.id,x:valid?person.x!:0,y:valid?person.y!-g.groundOffset:0,z:valid?person.z!:0,heading:valid?g.heading:0,visible:valid&&person.alive!==false&&!person.indoors&&!person.onPlane&&!person.onTrain,indoors:Boolean(person.indoors),home,entrance,mode:modeFor(person),onMetro:Boolean(person.onTrain),metroTrainId:person.metroTrainId||undefined,status:valid?(person.traveling?'travelling':'at-building'):'unmapped',path:[]};
  }
  this.lastNow=gameNow;const home=this.entranceFor(homeKey(person),person),current=this.entranceFor(person.currentLocationId||homeKey(person),person),target=this.entranceFor(person.targetLocationId||person.currentLocationId||homeKey(person),person);
  const mode=modeFor(person),fallback=current||home||target,visible=person.alive!==false&&!person.onPlane&&!person.onTrain;
  if(!fallback)return{id:person.id,x:0,y:0,z:0,heading:0,visible:false,indoors:Boolean(person.indoors),home:null,entrance:null,mode,status:'unmapped',path:[]};
  const result=(pose:LibertyPosition,heading:number,status:LibertyProjectedPerson['status'],entrance:LibertyEntrance,path:LibertyPosition[]=[])=>({id:person.id,x:pose.x,y:pose.y,z:pose.z,heading,visible:visible&&!person.indoors,indoors:Boolean(person.indoors),home,entrance,mode,status,path});
  const transfer=this.taxiTransfers.get(person.id);if(transfer){const t=Math.max(0,Math.min(1,(gameNow-transfer.start)/transfer.duration)),a=transfer.from,b=transfer.to;if(t<1||transfer.holdForTaxi&&person.playerTaxi?.status==='reserved')return{...result({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t},Math.atan2(b.x-a.x,b.z-a.z),'travelling',target||fallback),visible,indoors:false,mode:'walk'};this.taxiTransfers.delete(person.id);}
  if(person.playerTaxi&&person.playerTaxi.expiresAt>gameNow){
   this.trips.delete(person.id);this.metroTrips.delete(person.id);const ride=person.playerTaxi,car=this.taxiPoses.get(ride.driverId)||ride.pickup,heading='heading' in car?Number(car.heading)||0:0,pose=ride.status==='aboard'?playerCarCabinPoint(car,PLAYER_CAR_PASSENGER_BODY):ride.waiting||ride.pickup;
   return{...result(pose,heading,'travelling',target||fallback),visible,indoors:false,mode:'walk',seated:ride.status==='aboard',pitch:'pitch' in car?Number(car.pitch)||0:0};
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
  if(!trip||trip.mode==='walk')this.junctions.release(person.id);
  if(trip){
   const blocked=Boolean(trip.mode==='walk'&&person.traveling&&target?.id===trip.target.id&&person.motion?.blocked);
   if(blocked)trip.pausedAt??=gameNow;
   else if(trip.pausedAt!==null){trip.startedAt+=Math.max(0,gameNow-trip.pausedAt);trip.pausedAt=null;}
   if(trip.mode==='walk'?(trip.pausedAt??gameNow)-trip.startedAt>=trip.duration:trip.driven>=trip.length){
    this.junctions.release(person.id);
    if(trip.mode!=='walk'){const end=this.sample(trip,trip.startedAt+trip.duration);this.parking.set(person.id,end);this.taxiTransfer(person.id,trip.target,Math.max(1,distance(end,trip.target)/1.8),end);}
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
   const sourcePath=this.navigation.route(mode==='walk'?from:from.carAccess||from,mode==='walk'?desired:desired.carAccess||desired,mode);let geometry=this.routeGeometry.get(sourcePath);if(!geometry){const path=sourcePath.map(({x,y,z})=>({x,y,z})),lengths=[0];for(let n=1;n<path.length;n++)lengths.push(lengths[n-1]+distance(path[n-1],path[n]));// A narrow folded ramp needs enough entry headway for its leading car to clear the returning bend.
   let laneGap=3.1;if(mode!=='walk')for(let i=0;i<path.length;i++)for(let j=i+2;j<path.length&&lengths[j]-lengths[i]<55;j++)if(lengths[j]-lengths[i]>6&&distance(path[i],path[j])<4)laneGap=Math.max(laneGap,lengths[j]-lengths[i]+4);geometry={path,lengths,length:lengths.at(-1)||0,laneGap};if(path.length>1)this.routeGeometry.set(sourcePath,geometry);}const{path,lengths,length,laneGap}=geometry;
   if(path.length<2){const status=this.navigation.routeStatus?.(mode==='walk'?from:from.carAccess||from,mode==='walk'?desired:desired.carAccess||desired,mode);return{...result(from,0,status==='pending'||status==='unrequested'?'routing':'unreachable',from),visible,indoors:false};}
   const speed=Math.max(.5,Math.min(40,Number(person.motion?.speed)||(mode==='walk'?1.8:mode==='scooter'?7:12)));
   trip={goal:desired.id+'|'+mode,from,target:desired,path,lengths,length,startedAt:gameNow,duration:Math.max(1,length/speed*timeScale),mode,pausedAt:mode==='walk'&&person.traveling&&person.motion?.blocked?gameNow:null,driven:0,lastDrivenAt:gameNow,speed,admitted:false,laneGap};this.trips.set(person.id,trip);if(mode!=='walk'){const drivers=this.routeDrivers.get(path)||new Set<string>();drivers.add(person.id);this.routeDrivers.set(path,drivers);}if(mode!=='walk')this.parking.delete(person.id);
  }
  let at=trip.pausedAt??gameNow;
  if(trip.mode!=='walk'){
   const previous=this.sample(trip,trip.startedAt+trip.driven/Math.max(.001,trip.length)*trip.duration),dt=Math.max(0,Math.min(2,(gameNow-trip.lastDrivenAt)/timeScale));trip.lastDrivenAt=gameNow;let advance=trip.pausedAt===null?trip.speed*dt:0;
   const end=this.sample(trip,trip.startedAt+Math.min(trip.length,trip.driven+advance+9)/Math.max(.001,trip.length)*trip.duration);
   const neighbors=[...this.drivingPoses.query(previous,end,trafficNow,this.timeScale*5)];
   if(trip.laneGap>3.1){for(const id of this.routeDrivers.get(trip.path)||[]){if(id===person.id)continue;const lead=this.trips.get(id);if(lead?.admitted&&lead.path===trip.path&&lead.driven>trip.driven)advance=Math.min(advance,Math.max(0,lead.driven-trip.driven-trip.laneGap));}}
   if(!trip.admitted){
    if(trip.laneGap>3.1&&[...(this.routeDrivers.get(trip.path)||[])].some(id=>id!==person.id&&this.trips.get(id)?.admitted&&this.trips.get(id)!.driven<trip.laneGap))return{...result(trip.from,previous.heading,'routing',trip.target),mode:'walk',visible,indoors:false};
    // Board from the sidewalk only after the shared road entry is vacant.
    // Multiple customers leaving the same shop cannot spawn stacked cars.
    if(neighbors.some(([,other])=>Math.hypot(other.x-previous.x,other.z-previous.z)<3.1))return{...result(trip.from,previous.heading,'routing',trip.target),mode:'walk',visible,indoors:false};
    trip.admitted=true;advance=0;
   }
   let following=false;const conflicts:Array<NonNullable<ReturnType<typeof libertyCrossingConflict>>>=[];
   for(const [id,other]of neighbors){
    const otherTrip=this.trips.get(id),along=otherTrip?.path===trip.path?otherTrip.driven-trip.driven:libertyLaneDistance(trip.path,trip.lengths,trip.driven,other,advance+12);
    if(along!==null){if(along>.01){following=true;advance=Math.min(advance,Math.max(0,along-3.1));}}
    else{const conflict=libertyCrossingConflict(previous,other);if(conflict)conflicts.push(conflict);}
   }
   if(following)this.junctions.release(person.id);
   if(conflicts.length){const nearest=conflicts.reduce((a,b)=>a.ours<b.ours?a:b),exit=trip.driven+Math.max(...conflicts.map(c=>c.ours))+8;
    if(following||!this.junctions.request(person.id,nearest,exit,trafficNow,this.timeScale*5))advance=Math.min(advance,Math.max(0,nearest.ours-3.1));
   }
   // Test the real curved path, not an endpoint/chord that can skip over a
   // perpendicular car on a long frame. Unrelated lanes stay independent.
   const steps=Math.max(1,Math.ceil(advance/.35));let clear=0;
   for(let step=1;step<=steps&&advance>0;step++){
    const next=advance*step/steps,p=this.sample(trip,trip.startedAt+Math.min(trip.length,trip.driven+next)/Math.max(.001,trip.length)*trip.duration);
    if(neighbors.some(([,other])=>libertyCarsOverlap(p,other)))break;
    clear=next;
   }
   advance=clear;
   trip.driven=Math.min(trip.length,trip.driven+advance);at=trip.startedAt+trip.driven/Math.max(.001,trip.length)*trip.duration;
   this.junctions.advance(person.id,trip.driven,trafficNow);
  }
  const pose=this.sample(trip,at);if(trip.mode!=='walk')this.drivingPoses.set(person.id,{...pose,at:trafficNow});
  return{...result(pose,pose.heading,'travelling',trip.target,includePath?trip.path.slice(pose.index):[]),mode:trip.mode,visible,indoors:false,trip:{fromId:trip.from.id,targetId:trip.target.id,purpose:person.action||'travelling'}};
 }
 /** Remove render-only caches for people no longer present, retaining stable
  * logical-building bindings so a home never moves when the camera changes. */
 retainPeople(ids:ReadonlySet<string>){this.junctions.retain(ids,this.lastTrafficNow,this.timeScale*5);for(const [path,drivers]of this.routeDrivers){for(const id of drivers)if(!ids.has(id)||this.trips.get(id)?.path!==path)drivers.delete(id);if(!drivers.size)this.routeDrivers.delete(path);}for(const id of this.personClocks.keys())if(!ids.has(id))this.personClocks.delete(id);for(const id of this.parking.keys())if(!ids.has(id))this.parking.delete(id);for(const id of this.drivingPoses.keys())if(!ids.has(id))this.drivingPoses.delete(id);for(const id of this.trips.keys())if(!ids.has(id))this.trips.delete(id);for(const id of this.metroTrips.keys())if(!ids.has(id))this.metroTrips.delete(id);for(const id of this.lastEntrances.keys())if(!ids.has(id))this.lastEntrances.delete(id);}
 get mappedFacilityCount(){return this.bindings.size;}
}
