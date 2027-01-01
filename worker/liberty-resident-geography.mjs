import{libertySiteOpen}from'./liberty-site-hours.mjs';
import{createLibertyCheckpointValidator}from'./liberty-resident-checkpoint.mjs';
import{libertySourceBuildings,validateLibertyNamedAddress,validateLibertyIndoorAddress}from'./liberty-place-evidence.mjs';
const purposes=new Set(['housing','food','shopping','work','leisure','industrial','hotel','service','health','government','transport','education','park','civic']);
import{LIBERTY_GAME_SECONDS_PER_REAL_SECOND}from'./liberty-clock.mjs';
import{LIBERTY_CONTRACT_SITE_PURPOSES}from'./liberty-contract-sites.mjs';
import{createLibertyFacilityRegistry}from'./liberty-facility-registry.mjs';
import{libertyResidentCommitments}from'./liberty-resident-handover.mjs';
import{libertySourceUnitKey}from'./liberty-source-residency.mjs';
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const committed=(f,now=0)=>libertyResidentCommitments(f,now).length>0;
const sameComponent=(a,b)=>a.components.some(c=>b.components.includes(c));
const ground=p=>({x:p.x,y:p.y,z:p.z});
const indoors=p=>p.purpose!=='park'&&p.outdoors!==true;

/** Authoritative, opt-in source geography. This module owns physical addresses
 * and source walking/metro progress. Existing job/business/lease IDs remain contracts;
 * brains, wallets, histories and ownership records are never copied or reset.
 * Car/flight migration is deliberately rejected until their canonical
 * source adapters are ready. The production host does not enable this yet. */
export function createLibertyResidentGeography({catalog,navigation,revision,logicalPurposes={},buildingGroups=[],metro=null,worldScale=.7,groundOffset=.9,timeScale=LIBERTY_GAME_SECONDS_PER_REAL_SECOND,residencePurpose='housing',airport=null}){
 if(!['housing','hotel'].includes(residencePurpose))throw Error('Unsupported source residence purpose');
 const household=f=>libertySourceUnitKey(f,residencePurpose);
 if(!Number.isFinite(timeScale)||timeScale<=0||!/^[a-f0-9]{16,64}$/.test(revision)||!navigation?.anchors||!navigation?.route||!(worldScale>0&&worldScale<=1)||!(groundOffset>=0&&groundOffset<3)||catalog?.version!==1||catalog.coordinateSpace!=='native-y-up'||catalog.worldScaleApplied!==1||!Array.isArray(catalog.locations)||catalog.locations.length>20000)throw Error('Invalid native resident geography');
 logicalPurposes={...LIBERTY_CONTRACT_SITE_PURPOSES,...logicalPurposes};
 const sourceGroups=libertySourceBuildings(catalog,buildingGroups),sourceBodies=new Map(sourceGroups.map(b=>[b.id,b]));
 if(catalog.sourceIndoorAddresses&&(catalog.sourceIndoorAddresses.version!==1||!/^([a-f0-9]{64})$/.test(catalog.sourceIndoorAddresses.sourceFacadeSha256)))throw Error('Invalid source indoor address policy');
 const locations=new Map(),pools=new Map(),rejected=[],seen=new Set();
 for(const source of catalog.locations){
  if(!source.id||seen.has(source.id)||!finite(source)||!purposes.has(source.purpose)||!source.entranceId||!Number.isInteger(source.capacity)||source.capacity<1||source.capacity>100000)throw Error('Invalid native source location');seen.add(source.id);
  validateLibertyNamedAddress(source,sourceBodies);
  if(source.residentVisitEligible===false){rejected.push(source.id);continue;}
  if(catalog.sourceIndoorAddresses&&indoors(source)){
   validateLibertyIndoorAddress(source,sourceBodies);
   if(source.sourceBodyEvidence.facadeSha256!==catalog.sourceIndoorAddresses.sourceFacadeSha256)throw Error('Source indoor frontage revision mismatch');
  }
  const anchors=navigation.anchors(source,'walk',{verifiedOnly:true});
  if(!anchors.length){rejected.push(source.id);continue;}
  const generic=source.name?.startsWith('Liberty '),name=generic?`${source.district||'Liberty City'} · ${source.purpose}`:source.name;
  const record=Object.freeze({...source,name,components:Object.freeze([...new Set(anchors.map(a=>a.component))]),anchors:Object.freeze(anchors.map(a=>a.id))});
  locations.set(record.id,record);const pool=pools.get(record.purpose)||[];pool.push(record);pools.set(record.purpose,pool);
 }
 if(metro){if(metro.revision!==revision||metro.timeScale!==timeScale)throw Error('Metro/resident source revision mismatch');for(const station of metro.stations){const anchors=navigation.anchors(station,'walk',{verifiedOnly:true});if(!anchors.length)continue;const id='METRO:'+station.id,record=Object.freeze({id,entranceId:id,buildingId:id,name:station.name||'Metro station',type:'transit',purpose:'transport',outdoors:true,x:station.x,y:station.y,z:station.z,capacity:240,openHours:[0,24],components:anchors.map(n=>n.component)});locations.set(id,record);const pool=pools.get('transport')||[];pool.push(record);pools.set('transport',pool);}}
 for(const pool of pools.values())pool.sort((a,b)=>a.id.localeCompare(b.id));
 if(!Array.isArray(buildingGroups)||buildingGroups.length>20000)throw Error('Invalid source perception geometry');
 const names=new Map([...locations.values()].map(l=>[l.buildingId,l.name]));
 const visionGeometry=sourceGroups.filter(b=>['building','landmark'].includes(b.kind)).map(b=>{
  const lo=b.bounds?.min,hi=b.bounds?.max;if(!b.id||!Array.isArray(lo)||!Array.isArray(hi)||lo.length!==3||hi.length!==3||![...lo,...hi].every(Number.isFinite)||lo.some((v,i)=>v>hi[i]))throw Error('Invalid source building bounds');
  return Object.freeze({id:b.id,name:names.get(b.id)||'Liberty City building',kind:b.kind,x:(lo[0]+hi[0])*.5*worldScale,y:lo[1]*worldScale,z:(lo[2]+hi[2])*.5*worldScale,w:(hi[0]-lo[0])*worldScale,d:(hi[2]-lo[2])*worldScale,h:(hi[1]-lo[1])*worldScale});
 });
 const scaled=p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale});
 const metroComponents=metro?.stationComponents(navigation)||new Set(),viaMetro=(a,b)=>a.components.some(c=>metroComponents.has(c))&&b.components.some(c=>metroComponents.has(c));
 const homes=(pools.get(residencePurpose)||[]).filter(h=>['food','shopping'].every(p=>(pools.get(p)||[]).some(l=>sameComponent(h,l)||metro&&viaMetro(h,l))));
 const facilities=createLibertyFacilityRegistry({revision,locations,homeFor:f=>locations.get(marker(f).homeId),canReach:(a,b)=>Boolean(a&&b&&(sameComponent(a,b)||metro&&viaMetro(a,b))),worldScale,contractSites:locations.has('METRO:airport')?{airport:'METRO:airport'}:{}});
 const validatedPlans=new WeakSet();
 const validatedRoutes=new WeakSet();
 const commuteEstimates=new Map(),branchChoices=new Map();
 function validateMetro(plan){if(validatedPlans.has(plan))return;metro.validate(plan);const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}};freeze(plan);validatedPlans.add(plan);}
 function validateRoute(route){if(validatedRoutes.has(route))return;navigation.validateReferences(route);if(route.mode!=='walk')throw Error('Source resident reference route must use sidewalks');for(const p of route.points)if(typeof p==='object')Object.freeze(p);Object.freeze(route.points);Object.freeze(route);validatedRoutes.add(route);}
 function marker(f){const g=f.nativeGeography;if(!g||g.version!==1||g.revision!==revision||g.worldScale!==worldScale||g.groundOffset!==groundOffset||g.airportAccessVersion!==undefined&&g.airportAccessVersion!==1)throw Error('Native resident source revision mismatch');return g;}
 function resolve(id,f){
  const g=marker(f),home=locations.get(g.homeId);if(!home)return null;
  if(id===f.homeId||id===f.housingUnitId||id==='resident-home:'+f.id)return home;
  // Francis public terminal access is an approved source station entrance;
  // a generic transport-purpose hash can otherwise choose Grand Easton.
  if(id==='airport'&&g.airportAccessVersion===1&&locations.has('METRO:airport'))return locations.get('METRO:airport');
  const workplace=facilities.workSite(id,f);if(workplace!==undefined)return workplace;
  if(locations.has(id))return locations.get(id);
  // Shared legacy apartment/neighborhood IDs also represent visits to other
  // residences. They resolve to a physical residential branch, never grant a
  // second home unit or change the person's original ownership contract.
  const purpose=logicalPurposes[id];if(!purposes.has(purpose))return null;
  const branchKey=JSON.stringify([home.id,id]);if(branchChoices.has(branchKey))return branchChoices.get(branchKey);
  const pool=(pools.get(purpose)||[]).filter(l=>sameComponent(home,l)||metro&&viaMetro(home,l));
  pool.sort((a,b)=>distance(a,home)-distance(b,home)||a.id.localeCompare(b.id));
  const chosen=pool.length?pool[hash(id+'@'+home.id)%Math.min(3,pool.length)]:null;branchChoices.set(branchKey,chosen);if(branchChoices.size>16384)branchChoices.delete(branchChoices.keys().next().value);return chosen;
 }
 function nearby(purpose,f,clock,{limit=3}={}){
  const home=locations.get(marker(f).homeId);if(!home||!Number.isInteger(limit)||limit<1||limit>10)return[];
  return(pools.get(purpose)||[]).filter(l=>(sameComponent(home,l)||metro&&viaMetro(home,l))&&libertySiteOpen(l,clock)).sort((a,b)=>distance(scaled(a),f)-distance(scaled(b),f)||a.id.localeCompare(b.id)).slice(0,limit).map(l=>({...l,...scaled(l)}));
 }
 function isAtLocation(id,f){const g=marker(f),p=resolve(id,f);return Boolean(p&&g.currentId===p.id&&!f.traveling&&!f.onTrain&&!f.onPlane&&finite(f)&&distance({x:f.x,y:f.y-groundOffset,z:f.z},scaled(p))<=3);}
 function migrate(world,{employment=[]}={}){
  if(residencePurpose==='hotel'&&world.flies.some(f=>f.kind!=='visitor'))throw Error('A hotel room requires an actual visitor');
  if(world.libertyGeography&&(world.libertyGeography.version!==1||world.libertyGeography.revision!==revision||world.libertyGeography.worldScale!==worldScale||world.libertyGeography.timeScale!==timeScale||!world.libertyGeography.units||typeof world.libertyGeography.units!=='object'||Array.isArray(world.libertyGeography.units)))throw Error('World source geography mismatch');
  const registry=world.libertyGeography||{version:1,revision,worldScale,timeScale,units:{}};
  const workNeeds=new Map(),people=new Map(world.flies.map(f=>[f.id,f]));if(!Array.isArray(employment)||employment.length>world.flies.length)throw Error('Invalid source housing employment requirements');for(const r of employment){if(!r||!people.has(r.residentId)||workNeeds.has(r.residentId)||!purposes.has(r.purpose))throw Error('Invalid source housing employment requirement');workNeeds.set(r.residentId,r.purpose);}
  const groups=new Map();for(const f of world.flies.filter(f=>f.alive)){const key=household(f),members=groups.get(key)||[];members.push(f);groups.set(key,members);}
  const occupied=new Map();for(const[key,unit]of Object.entries(registry.units)){const home=locations.get(unit.locationId);if(!home||home.purpose!==residencePurpose||typeof unit.unitId!=='string')throw Error('Invalid saved source residence');occupied.set(home.id,(occupied.get(home.id)||0)+(groups.get(key)?.length||0));}
  for(const[id,count]of occupied)if(count>locations.get(id).capacity)throw Error('Source residence is over capacity');
  const units=Object.assign(Object.create(null),registry.units),relocations={...registry.retiredSiteHandover},report={migrated:[],deferred:[],unmapped:[],relocatedFromRetiredSite:[],assignedHouseholds:0,workCompatibleHouseholds:0,workAccessUnresolved:[]},adoptions=[];
  for(const f of world.flies)if(f.nativeGeography)marker(f);
  for(const[key,members]of [...groups].sort(([a],[b])=>a.localeCompare(b))){
   let unit=units[key];
   if(!unit){let available=homes.filter(h=>h.capacity-(occupied.get(h.id)||0)>=members.length);const requirements=[...new Set(members.filter(f=>f.ageYears>=18&&f.ageYears<=75).map(f=>workNeeds.get(f.id)).filter(Boolean))];if(requirements.length){const compatible=available.filter(h=>requirements.every(p=>(pools.get(p)||[]).some(site=>sameComponent(h,site)||metro&&viaMetro(h,site))));if(compatible.length){available=compatible;report.workCompatibleHouseholds++;}else report.workAccessUnresolved.push({householdId:key,purposes:requirements});}available.sort((a,b)=>(occupied.get(a.id)||0)/a.capacity-(occupied.get(b.id)||0)/b.capacity||hash(key+'@'+a.id)-hash(key+'@'+b.id)||a.id.localeCompare(b.id));const home=available[0];if(!home){report.unmapped.push(...members.map(f=>f.id));continue;}unit={locationId:home.id,unitId:home.id+'/unit/'+encodeURIComponent(key)};units[key]=unit;occupied.set(home.id,(occupied.get(home.id)||0)+members.length);}
   report.assignedHouseholds++;
   for(const f of members){
    if(f.nativeGeography){marker(f);if(f.nativeGeography.homeId!==unit.locationId||f.nativeGeography.homeUnitId!==unit.unitId)throw Error('Saved source residence changed');continue;}
    if(committed(f,Number(world.simulationAgeSeconds||0))){report.deferred.push(f.id);continue;}
    const home=locations.get(unit.locationId),g={version:1,revision,worldScale,groundOffset,...(locations.has('METRO:airport')?{airportAccessVersion:1}:{}),homeId:home.id,homeEntranceId:home.entranceId,homeUnitId:unit.unitId,currentId:home.id,currentEntranceId:home.entranceId,targetId:null,targetEntranceId:null,heading:0};
    // A one-time map handover places idle actors at the mapped equivalent of
    // their existing location. It never cancels a committed paid journey.
    let current=resolve(f.currentLocationId,{...f,nativeGeography:g});
    // A removed old venue has no physical position in the new map. At this
    // explicit one-time handover an idle resident can move into their verified
    // assigned home, with an audit receipt. Committed trips were excluded
    // above; ordinary unknown locations still fail instead of silently moving.
    if(!current&&Object.hasOwn(LIBERTY_CONTRACT_SITE_PURPOSES,f.currentLocationId)){
     current=home;relocations[f.id]={from:f.currentLocationId,to:home.id,at:Number(world.simulationAgeSeconds||0),reason:'retired-site-has-no-reachable-source-replacement'};report.relocatedFromRetiredSite.push(f.id);
    }
    if(!current){report.unmapped.push(f.id);continue;}
    const p=scaled(current);g.currentId=current.id;g.currentEntranceId=current.entranceId;adoptions.push({f,fields:{...(relocations[f.id]?{currentLocationId:f.homeId,targetLocationId:f.homeId,action:'resting at home',pendingAction:null,actionUntil:0}:{}),nativeGeography:g,x:p.x,y:p.y+groundOffset,z:p.z,homeX:home.x*worldScale,homeZ:home.z*worldScale,targetX:p.x,targetZ:p.z,finalTargetX:p.x,finalTargetZ:p.z,vx:0,vz:0,routeWaypoints:[],routeIndex:0,movementTrace:[]}});report.migrated.push(f.id);
   }
  }
  for(const{f,fields}of adoptions)Object.assign(f,fields);world.libertyGeography={...registry,units,...(Object.keys(relocations).length?{retiredSiteHandover:relocations}:{})};return report;
 }
 function optionsFor(f,target,now,walkingSpeed,mode){
  const from={x:f.x/worldScale,y:(f.y-groundOffset)/worldScale,z:f.z/worldScale};
  if(!finite(from)||!Number.isFinite(now))throw Error('Invalid native journey origin');
  const sourceRoute=navigation.referenceRevision?navigation.routeReferences(from,target,'walk'):null,path=sourceRoute?navigation.expandReferences(sourceRoute):navigation.referenceRevision?[]:navigation.route(from,target,'walk'),toWorld=scaled(target),walkLength=path.slice(1).reduce((s,p,i)=>s+distance(path[i],p)*worldScale,0),plan=metro&&mode!=='walk'&&(mode==='metro'||!path.length||!metro.minimumAccessSeconds||metro.minimumAccessSeconds({x:f.x,y:f.y-groundOffset,z:f.z},toWorld,{walkingSpeed})<walkLength/walkingSpeed*.92)?metro.plan({x:f.x,y:f.y-groundOffset,z:f.z},toWorld,now,{walkingSpeed}):null;
  const useMetro=Boolean(plan&&(mode==='metro'||!path.length||plan.arrivesAt-now<walkLength/walkingSpeed*timeScale*.92));
  return{from,path,toWorld,walkLength,sourceRoute,plan:useMetro?plan:null};
 }
 function estimate(f,id,now,{walkingSpeed=2.5}={}){
  marker(f);const target=resolve(id,f);if(!target||!finite(f)||!Number.isFinite(now)||!Number.isFinite(walkingSpeed)||walkingSpeed<=0)return null;
  // Only a duration is retained. Exact saved itineraries are still created at
  // departure against the current timetable, never reused from this estimate.
  const planningSpeed=Math.max(.05,Math.floor(walkingSpeed*4)/4),staticBound=!metro||typeof metro.commuteUpperBound==='function';
  const key=[f.x,f.y,f.z,target.id,planningSpeed,staticBound?'static':Math.floor(now/300)].join('|');
  if(commuteEstimates.has(key))return commuteEstimates.get(key);
  const{path,plan,walkLength}=optionsFor(f,target,now,planningSpeed),walkSeconds=path.length?walkLength/planningSpeed*timeScale:Infinity,seconds=plan?Math.min(walkSeconds,metro.commuteUpperBound?metro.commuteUpperBound(plan):plan.arrivesAt-now):path.length?walkSeconds:null,result=seconds===null?null:{gameSeconds:seconds,realSeconds:seconds/timeScale,mode:plan?'metro':'walk',conservative:staticBound,planningSpeed};
  commuteEstimates.set(key,result);if(commuteEstimates.size>4096)commuteEstimates.delete(commuteEstimates.keys().next().value);return result;
 }
 function start(f,chosen,now,{walkingSpeed=2.5}={}){
  const g=marker(f);if(committed({...f,traveling:false},now)||f.traveling)return{started:false,reason:'committed-journey'};
  if(chosen.mode&&!['walk','metro'].includes(chosen.mode))return{started:false,reason:'native-mode-not-ready'};
  const target=resolve(chosen.id,f);if(!target)return{started:false,reason:'unmapped-destination'};
  const{from,path,toWorld,sourceRoute,plan}=optionsFor(f,target,now,walkingSpeed,chosen.mode);
  if(plan){
   validateMetro(plan);Object.assign(f,{targetLocationId:chosen.id,pendingAction:chosen.action,action:chosen.action,traveling:true,indoors:false,sleeping:false,routeWaypoints:[],routeIndex:0,targetX:f.x,targetZ:f.z,finalTargetX:toWorld.x,finalTargetZ:toWorld.z,transitMode:'walk',transitStage:plan.legs[0].stage,travelStartedAt:now,travelStuckTicks:0,travelLastDistance:null,vx:0,vz:0,onTrain:false,metroBoardingsThisTrip:0,metroLineId:null,metroTrainId:null});g.targetId=target.id;g.targetEntranceId=target.entranceId;g.metroItinerary=plan;g.metroClock=now;g.metroEvents=[];return{started:true,reason:null,mode:'metro'};
  }
  if(chosen.mode==='metro')return{started:false,reason:'unreachable-metro-destination'};
  if(!path.length||path.length>50000||path.some(p=>!finite(p))||distance(path[0],from)>.01||distance(path.at(-1),target)>.01)return{started:false,reason:'unreachable-destination'};
  const route=path.map(p=>{const v=scaled(p);return{...v,y:v.y+groundOffset,mode:'walk',stage:'source-walk'};});
  if(sourceRoute){validateRoute(sourceRoute);g.walkRoute=sourceRoute;}
  Object.assign(f,{targetLocationId:chosen.id,pendingAction:chosen.action,action:chosen.action,traveling:true,indoors:false,sleeping:false,smoking:chosen.action==='smoke break',exercising:chosen.action==='exercising',routeWaypoints:sourceRoute?[]:route,routeIndex:0,targetX:route[0].x,targetZ:route[0].z,finalTargetX:route.at(-1).x,finalTargetZ:route.at(-1).z,transitMode:'walk',transitStage:'source-walk',travelStartedAt:now,travelStuckTicks:0,travelLastDistance:null,vx:0,vz:0});
  g.targetId=target.id;g.targetEntranceId=target.entranceId;return{started:true,reason:null};
 }
 function complete(f,g,target){g.currentId=target.id;g.currentEntranceId=target.entranceId;g.targetId=null;g.targetEntranceId=null;delete g.walkRoute;delete g.metroItinerary;delete g.metroClock;delete g.metroEvents;Object.assign(f,{currentLocationId:f.targetLocationId,traveling:false,indoors:indoors(target),sleeping:f.pendingAction==='sleeping'&&f.targetLocationId===f.homeId,action:f.pendingAction||f.action,pendingAction:null,routeWaypoints:[],routeIndex:0,transitStage:null,vx:0,vz:0,travelStuckTicks:0,travelLastDistance:null,travelGoalId:null,onTrain:false,metroLineId:null,metroTrainId:null});}
 function advanceMetro(f,g,seconds,speed,{now,onFare=()=>false,onBoard=()=>{},onAlight=()=>{}}){
  if(!metro)throw Error('Saved source metro journey requires its provider');const plan=g.metroItinerary;validateMetro(plan);const previous=g.metroClock;
  if(!Number.isFinite(previous)||previous<plan.startedAt||previous>plan.arrivesAt||!Array.isArray(g.metroEvents)||new Set(g.metroEvents).size!==g.metroEvents.length)throw Error('Invalid saved metro progress');
  if(Number.isFinite(now)&&now<previous-.01)throw Error('Native metro clock moved backwards');
  const end=Math.min(plan.arrivesAt,previous+seconds*plan.timeScale,Number.isFinite(now)?Math.max(previous,now):Infinity),rides=metro.boardings(plan),events=rides.flatMap((ride,i)=>[{kind:'fare',at:ride.boardingStart,ride,index:i},{kind:'board',at:ride.boardsAt,ride,index:i},{kind:'alight',at:ride.arrivesAt,ride,index:i}]).sort((a,b)=>a.at-b.at||a.index-b.index),processed=new Set(g.metroEvents),origin={x:f.x,y:f.y,z:f.z};
  if(g.metroEvents.some(key=>!events.some(e=>e.kind+':'+e.index===key)))throw Error('Invalid metro event receipt');
  for(const event of events){const key=event.kind+':'+event.index;if(event.at>end||processed.has(key))continue;if(event.at<previous-.01)throw Error('Saved metro event ledger is incomplete');
   const atEvent=metro.sample(plan,event.at);Object.assign(f,{x:atEvent.x,y:atEvent.y+groundOffset,z:atEvent.z,onTrain:atEvent.onTrain,metroTrainId:atEvent.trainId||null,metroLineId:atEvent.lineId||null});g.heading=atEvent.heading;
   if(event.kind==='fare'&&!onFare({...event.ride,index:event.index,at:event.at,transfer:event.index>0})){
    const exit=metro.exitPlan(event.ride.fromStation,event.ride.lineId,event.ride.direction,event.at,{walkingSpeed:plan.walkingSpeed}),target=locations.get('METRO:'+event.ride.fromStation);if(!exit||!target)throw Error('Unavailable fare exit from source platform');validateMetro(exit);g.metroItinerary=exit;g.metroClock=exit.startedAt;g.metroEvents=[];g.targetId=target.id;g.targetEntranceId=target.entranceId;Object.assign(f,{targetLocationId:target.id,pendingAction:'leaving the station because the fare is unavailable',onTrain:false,metroLineId:null,metroTrainId:null,transitMode:'walk',transitStage:'platform'});const p=metro.sample(exit,exit.startedAt);f.x=p.x;f.y=p.y+groundOffset;f.z=p.z;g.heading=p.heading;return{arrived:false,moved:distance(origin,f),movementSeconds:(event.at-previous)/plan.timeScale,fareUnavailable:true};
   }
   if(event.kind==='board')onBoard({...event.ride,index:event.index,at:event.at,transfer:event.index>0});if(event.kind==='alight')onAlight({...event.ride,index:event.index,at:event.at,transfer:event.index>0});processed.add(key);
  }
  const pose=metro.sample(plan,end);Object.assign(f,{x:pose.x,y:pose.y+groundOffset,z:pose.z,onTrain:pose.onTrain,metroTrainId:pose.trainId||null,metroLineId:pose.lineId||null,transitMode:pose.onTrain?'metro':'walk',transitStage:pose.stage,motionSpeed:pose.onTrain?21*worldScale:speed,targetX:pose.x,targetZ:pose.z});g.heading=pose.heading;g.metroClock=end;g.metroEvents=[...processed];
  const elapsed=(end-previous)/plan.timeScale;f.vx=elapsed>0?(f.x-origin.x)/elapsed:0;f.vz=elapsed>0?(f.z-origin.z)/elapsed:0;
  const result={arrived:end>=plan.arrivesAt,moved:distance(origin,f),movementSeconds:elapsed,completedMode:rides.length?'metro':'walk'};
  if(result.arrived){const target=locations.get(g.targetId);if(!target||distance({x:f.x,y:f.y-groundOffset,z:f.z},scaled(target))>.05)throw Error('Metro did not reach its source destination');complete(f,g,target);}return result;
 }
 function advance(f,seconds,speed,options={}){
  const g=marker(f);if(!f.traveling)return{arrived:false,moved:0};
  if(!(Number.isFinite(seconds)&&seconds>=0&&Number.isFinite(speed)&&speed>0)||!finite(f))throw Error('Invalid native movement budget');
  if(g.metroItinerary)return advanceMetro(f,g,seconds,speed,options);
  const compact=g.walkRoute;if(compact)validateRoute(compact);const route=compact?compact.points:f.routeWaypoints,at=index=>{if(!compact)return route[index];const p=scaled(navigation.routePoint(compact,index));return{...p,y:p.y+groundOffset,mode:'walk',stage:'source-walk'};};if(!Array.isArray(route)||!route.length||!Number.isInteger(f.routeIndex)||f.routeIndex<0||f.routeIndex>=route.length||!locations.has(g.targetId))throw Error('Invalid saved native itinerary');
  let remaining=speed*seconds,moved=0,index=f.routeIndex;
  while(index<route.length){const p=at(index);if(!finite(p)||p.mode!=='walk'||p.stage!=='source-walk')throw Error('Invalid native route waypoint');const length=distance(f,p),step=Math.min(remaining,length);if(length>1e-9&&step>0){const u=step/length,dx=p.x-f.x,dz=p.z-f.z;if(dx||dz)g.heading=Math.atan2(dx,dz);f.x+=dx*u;f.y+=(p.y-f.y)*u;f.z+=dz*u;moved+=step;remaining-=step;}
   if(length-step>1e-8)break;Object.assign(f,ground(p));index++;if(remaining<=0&&index<route.length&&distance(f,at(index))>1e-8)break;
  }
  f.vx=seconds>0?Math.sin(g.heading)*moved/seconds:0;f.vz=seconds>0?Math.cos(g.heading)*moved/seconds:0;f.motionSpeed=speed;
  if(index<route.length){const next=at(index);f.routeIndex=index;f.targetX=next.x;f.targetZ=next.z;return{arrived:false,moved};}
  const target=locations.get(g.targetId),p=scaled(target);if(distance(f,{...p,y:p.y+groundOffset})>.01)throw Error('Native itinerary does not reach its source door');
  complete(f,g,target);return{arrived:true,moved};
 }
 const validateCheckpoint=createLibertyCheckpointValidator({revision,worldScale,groundOffset,timeScale,locations,navigation,metro,marker,resolve,residencePurpose,airport});
 return{revision,worldScale,groundOffset,timeScale,maximumMovementSpeed:Math.max(3,8*worldScale,metro?.maximumMovementSpeed||0),validateCheckpoint,hasHomeCapacity(world,f,extra=1){const home=locations.get(marker(f).homeId);return Boolean(home&&world.flies.filter(p=>p.alive&&p.nativeGeography?.homeId===home.id).length+extra<=home.capacity);},migrate,resolve,nearby,start,estimate,advance,assignWorkplaces:facilities.assign,recordWork:facilities.recordWork,sampleFacilities:facilities.sample,isAtLocation,publicFacilities:facilities.publicSnapshot,purposeFor:id=>locations.get(id)?.purpose||logicalPurposes[id]||null,isIndoors(id,f){const place=resolve(id,f);return place?indoors(place):false;},visionBuildings:()=>visionGeometry,publicLocations:()=>[...locations.values()].map(({id,name,type,purpose,buildingId,entranceId,district,capacity,openHours,physicalBuildingId,namedPlaces,x,y,z})=>({id,name,type,purpose,buildingId,entranceId,district,capacity,openHours,physicalBuildingId,namedPlaces,...scaled({x,y,z})})),locationFor(id,f){const record=resolve(id,f);return record?{...record,...scaled(record),id,physicalId:record.id}:null;},stats:()=>({eligible:locations.size,rejected:rejected.length,viableHomes:homes.length,visionBuildingBounds:visionGeometry.length,bedCapacity:homes.reduce((s,h)=>s+h.capacity,0),cachedBranchChoices:branchChoices.size,cachedCommuteEstimates:commuteEstimates.size,namedSourceAddresses:[...locations.values()].filter(l=>l.namedPlaces).length,byPurpose:Object.fromEntries([...pools].map(([p,rows])=>[p,rows.length]))})};
}
