const purposes=new Set(['housing','food','shopping','work','leisure','industrial','hotel','service','health','government','transport','education','park','civic']);
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const committed=f=>f.traveling||f.onTrain||f.onPlane||f.onPrivateHelicopter||f.heliPassenger||f.onFireEngine||f.onAmbulance||f.playerTaxi||f.privateFlight||f.cityService||f.urbanTask||f.roadDuty||f.taxiPassenger;
const household=f=>f.householdId||'resident:'+f.id;
const sameComponent=(a,b)=>a.components.some(c=>b.components.includes(c));
const ground=p=>({x:p.x,y:p.y,z:p.z});
const indoors=p=>p.purpose!=='park'&&p.outdoors!==true;

/** Authoritative, opt-in source geography. This module owns physical addresses
 * and walking progress only. Existing job/business/lease IDs remain contracts;
 * brains, wallets, histories and ownership records are never copied or reset.
 * Car/metro/flight migration is deliberately rejected until their canonical
 * source adapters are ready. The production host does not enable this yet. */
export function createLibertyResidentGeography({catalog,navigation,revision,logicalPurposes={},buildingGroups=[],worldScale=.7,groundOffset=.9}){
 if(!/^[a-f0-9]{16,64}$/.test(revision)||!navigation?.anchors||!navigation?.route||!(worldScale>0&&worldScale<=1)||!(groundOffset>=0&&groundOffset<3)||catalog?.version!==1||catalog.coordinateSpace!=='native-y-up'||catalog.worldScaleApplied!==1||!Array.isArray(catalog.locations)||catalog.locations.length>20000)throw Error('Invalid native resident geography');
 const locations=new Map(),pools=new Map(),rejected=[],seen=new Set();
 for(const source of catalog.locations){
  if(!source.id||seen.has(source.id)||!finite(source)||!purposes.has(source.purpose)||!source.entranceId||!Number.isInteger(source.capacity)||source.capacity<1||source.capacity>100000)throw Error('Invalid native source location');seen.add(source.id);
  const anchors=navigation.anchors(source,'walk',{verifiedOnly:true});
  if(!anchors.length){rejected.push(source.id);continue;}
  const generic=source.name?.startsWith('Liberty '),name=generic?`${source.district||'Liberty City'} · ${source.purpose}`:source.name;
  const record=Object.freeze({...source,name,components:Object.freeze([...new Set(anchors.map(a=>a.component))]),anchors:Object.freeze(anchors.map(a=>a.id))});
  locations.set(record.id,record);const pool=pools.get(record.purpose)||[];pool.push(record);pools.set(record.purpose,pool);
 }
 for(const pool of pools.values())pool.sort((a,b)=>a.id.localeCompare(b.id));
 if(!Array.isArray(buildingGroups)||buildingGroups.length>20000)throw Error('Invalid source perception geometry');
 const names=new Map([...locations.values()].map(l=>[l.buildingId,l.name]));
 const visionGeometry=buildingGroups.filter(b=>['building','landmark'].includes(b.kind)).map(b=>{
  const lo=b.bounds?.min,hi=b.bounds?.max;if(!b.id||!Array.isArray(lo)||!Array.isArray(hi)||lo.length!==3||hi.length!==3||![...lo,...hi].every(Number.isFinite)||lo.some((v,i)=>v>hi[i]))throw Error('Invalid source building bounds');
  return Object.freeze({id:b.id,name:names.get(b.id)||'Liberty City building',kind:b.kind,x:(lo[0]+hi[0])*.5*worldScale,y:lo[1]*worldScale,z:(lo[2]+hi[2])*.5*worldScale,w:(hi[0]-lo[0])*worldScale,d:(hi[2]-lo[2])*worldScale,h:(hi[1]-lo[1])*worldScale});
 });
 const homes=(pools.get('housing')||[]).filter(h=>['food','shopping'].every(p=>(pools.get(p)||[]).some(l=>sameComponent(h,l))));
 const scaled=p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale});
 function marker(f){const g=f.nativeGeography;if(!g||g.version!==1||g.revision!==revision||g.worldScale!==worldScale||g.groundOffset!==groundOffset)throw Error('Native resident source revision mismatch');return g;}
 function resolve(id,f){
  const g=marker(f),home=locations.get(g.homeId);if(!home)return null;
  if(id===f.homeId||id===f.housingUnitId||id==='resident-home:'+f.id)return home;
  if(locations.has(id))return locations.get(id);
  // Shared legacy apartment/neighborhood IDs also represent visits to other
  // residences. They resolve to a physical residential branch, never grant a
  // second home unit or change the person's original ownership contract.
  const purpose=logicalPurposes[id];if(!purposes.has(purpose))return null;
  const pool=(pools.get(purpose)||[]).filter(l=>sameComponent(home,l));
  pool.sort((a,b)=>distance(a,home)-distance(b,home)||a.id.localeCompare(b.id));
  return pool.length?pool[hash(id+'@'+home.id)%Math.min(3,pool.length)]:null;
 }
 function migrate(world){
  if(world.libertyGeography&&(world.libertyGeography.version!==1||world.libertyGeography.revision!==revision||world.libertyGeography.worldScale!==worldScale||!world.libertyGeography.units||typeof world.libertyGeography.units!=='object'||Array.isArray(world.libertyGeography.units)))throw Error('World source geography mismatch');
  const registry=world.libertyGeography||{version:1,revision,worldScale,units:{}};
  const groups=new Map();for(const f of world.flies.filter(f=>f.alive)){const key=household(f),members=groups.get(key)||[];members.push(f);groups.set(key,members);}
  const occupied=new Map();for(const[key,unit]of Object.entries(registry.units)){const home=locations.get(unit.locationId);if(!home||home.purpose!=='housing'||typeof unit.unitId!=='string')throw Error('Invalid saved source residence');occupied.set(home.id,(occupied.get(home.id)||0)+(groups.get(key)?.length||0));}
  for(const[id,count]of occupied)if(count>locations.get(id).capacity)throw Error('Source residence is over capacity');
  const units=Object.assign(Object.create(null),registry.units),report={migrated:[],deferred:[],unmapped:[],assignedHouseholds:0},adoptions=[];
  for(const f of world.flies)if(f.nativeGeography)marker(f);
  for(const[key,members]of [...groups].sort(([a],[b])=>a.localeCompare(b))){
   let unit=units[key];
   if(!unit){const available=homes.filter(h=>h.capacity-(occupied.get(h.id)||0)>=members.length);available.sort((a,b)=>(occupied.get(a.id)||0)/a.capacity-(occupied.get(b.id)||0)/b.capacity||hash(key+'@'+a.id)-hash(key+'@'+b.id)||a.id.localeCompare(b.id));const home=available[0];if(!home){report.unmapped.push(...members.map(f=>f.id));continue;}unit={locationId:home.id,unitId:home.id+'/unit/'+encodeURIComponent(key)};units[key]=unit;occupied.set(home.id,(occupied.get(home.id)||0)+members.length);}
   report.assignedHouseholds++;
   for(const f of members){
    if(f.nativeGeography){marker(f);if(f.nativeGeography.homeId!==unit.locationId||f.nativeGeography.homeUnitId!==unit.unitId)throw Error('Saved source residence changed');continue;}
    if(committed(f)){report.deferred.push(f.id);continue;}
    const home=locations.get(unit.locationId),g={version:1,revision,worldScale,groundOffset,homeId:home.id,homeEntranceId:home.entranceId,homeUnitId:unit.unitId,currentId:home.id,currentEntranceId:home.entranceId,targetId:null,targetEntranceId:null,heading:0};
    // A one-time map handover places idle actors at the mapped equivalent of
    // their existing location. It never cancels a committed paid journey.
    const current=resolve(f.currentLocationId,{...f,nativeGeography:g});if(!current){report.unmapped.push(f.id);continue;}
    const p=scaled(current);g.currentId=current.id;g.currentEntranceId=current.entranceId;adoptions.push({f,fields:{nativeGeography:g,x:p.x,y:p.y+groundOffset,z:p.z,homeX:home.x*worldScale,homeZ:home.z*worldScale,targetX:p.x,targetZ:p.z,finalTargetX:p.x,finalTargetZ:p.z,vx:0,vz:0,routeWaypoints:[],routeIndex:0,movementTrace:[]}});report.migrated.push(f.id);
   }
  }
  for(const{f,fields}of adoptions)Object.assign(f,fields);world.libertyGeography={...registry,units};return report;
 }
 function start(f,chosen,now){
  const g=marker(f);if(committed({...f,traveling:false})||f.traveling)return{started:false,reason:'committed-journey'};
  if(chosen.mode&&chosen.mode!=='walk')return{started:false,reason:'native-mode-not-ready'};
  const target=resolve(chosen.id,f);if(!target)return{started:false,reason:'unmapped-destination'};
  const from={x:f.x/worldScale,y:(f.y-groundOffset)/worldScale,z:f.z/worldScale};
  if(!finite(from)||!Number.isFinite(now))throw Error('Invalid native journey origin');
  const path=navigation.route(from,target,'walk');
  if(!path.length||path.length>50000||path.some(p=>!finite(p))||distance(path[0],from)>.01||distance(path.at(-1),target)>.01)return{started:false,reason:'unreachable-destination'};
  const route=path.map(p=>{const v=scaled(p);return{...v,y:v.y+groundOffset,mode:'walk',stage:'source-walk'};});
  Object.assign(f,{targetLocationId:chosen.id,pendingAction:chosen.action,action:chosen.action,traveling:true,indoors:false,sleeping:false,smoking:chosen.action==='smoke break',exercising:chosen.action==='exercising',routeWaypoints:route,routeIndex:0,targetX:route[0].x,targetZ:route[0].z,finalTargetX:route.at(-1).x,finalTargetZ:route.at(-1).z,transitMode:'walk',transitStage:'source-walk',travelStartedAt:now,travelStuckTicks:0,travelLastDistance:null,vx:0,vz:0});
  g.targetId=target.id;g.targetEntranceId=target.entranceId;return{started:true,reason:null};
 }
 function advance(f,seconds,speed){
  const g=marker(f);if(!f.traveling)return{arrived:false,moved:0};
  if(!(Number.isFinite(seconds)&&seconds>=0&&Number.isFinite(speed)&&speed>0)||!finite(f))throw Error('Invalid native movement budget');
  const route=f.routeWaypoints;if(!Array.isArray(route)||!route.length||!Number.isInteger(f.routeIndex)||f.routeIndex<0||f.routeIndex>=route.length||!locations.has(g.targetId))throw Error('Invalid saved native itinerary');
  let remaining=speed*seconds,moved=0,index=f.routeIndex;
  while(index<route.length){const p=route[index];if(!finite(p)||p.mode!=='walk'||p.stage!=='source-walk')throw Error('Invalid native route waypoint');const length=distance(f,p),step=Math.min(remaining,length);if(length>1e-9&&step>0){const u=step/length,dx=p.x-f.x,dz=p.z-f.z;if(dx||dz)g.heading=Math.atan2(dx,dz);f.x+=dx*u;f.y+=(p.y-f.y)*u;f.z+=dz*u;moved+=step;remaining-=step;}
   if(length-step>1e-8)break;Object.assign(f,ground(p));index++;if(remaining<=0&&index<route.length&&distance(f,route[index])>1e-8)break;
  }
  f.vx=seconds>0?Math.sin(g.heading)*moved/seconds:0;f.vz=seconds>0?Math.cos(g.heading)*moved/seconds:0;f.motionSpeed=speed;
  if(index<route.length){f.routeIndex=index;f.targetX=route[index].x;f.targetZ=route[index].z;return{arrived:false,moved};}
  const target=locations.get(g.targetId),p=scaled(target);if(distance(f,{...p,y:p.y+groundOffset})>.01)throw Error('Native itinerary does not reach its source door');
  g.currentId=g.targetId;g.currentEntranceId=g.targetEntranceId;g.targetId=null;g.targetEntranceId=null;Object.assign(f,{currentLocationId:f.targetLocationId,traveling:false,indoors:indoors(target),sleeping:f.pendingAction==='sleeping'&&f.targetLocationId===f.homeId,action:f.pendingAction||f.action,pendingAction:null,routeWaypoints:[],routeIndex:0,transitStage:null,vx:0,vz:0,travelStuckTicks:0,travelLastDistance:null,travelGoalId:null});return{arrived:true,moved};
 }
 return{revision,worldScale,groundOffset,migrate,resolve,start,advance,isIndoors(id,f){const place=resolve(id,f);return place?indoors(place):false;},visionBuildings:()=>visionGeometry,publicLocations:()=>[...locations.values()].map(({id,name,type,purpose,buildingId,entranceId,district,capacity,openHours,x,y,z})=>({id,name,type,purpose,buildingId,entranceId,district,capacity,openHours,...scaled({x,y,z})})),locationFor(id,f){const record=resolve(id,f);return record?{...record,...scaled(record),id,physicalId:record.id}:null;},stats:()=>({eligible:locations.size,rejected:rejected.length,viableHomes:homes.length,visionBuildingBounds:visionGeometry.length,bedCapacity:homes.reduce((s,h)=>s+h.capacity,0),byPurpose:Object.fromEntries([...pools].map(([p,rows])=>[p,rows.length]))})};
}
