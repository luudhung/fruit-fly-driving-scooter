import{libertySourceUnitKey}from'./liberty-source-residency.mjs';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const onSegment=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=dx*dx+dy*dy+dz*dz,u=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy+(p.z-a.z)*dz)/length)):0;return distance(p,{x:a.x+u*dx,y:a.y+u*dy,z:a.z+u*dz})<=.02;};

/** Read-only physical preflight before a decoded journal can be adopted.
 * This is not a global-engine/financial-schema capability. It never migrates,
 * replans, charges fares or freezes saved objects. Existing host guards remain. */
export function createLibertyCheckpointValidator({revision,worldScale,groundOffset,timeScale,locations,navigation,metro,marker,resolve,residencePurpose='housing',airport=null}){
 const scaled=p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale});
 return function validateCheckpoint(world){
  const registry=world?.libertyGeography;
  if(!object(registry)||registry.version!==1||registry.revision!==revision||registry.worldScale!==worldScale||registry.timeScale!==timeScale||!object(registry.units)||!Array.isArray(world.flies)||world.timeScale!==timeScale||!Number.isFinite(world.simulationAgeSeconds)||world.simulationAgeSeconds<0)throw Error('Saved source world context mismatch');
  if(world.libertyFacilities&&(world.libertyFacilities.version!==1||world.libertyFacilities.revision!==revision||!object(world.libertyFacilities.employment)))throw Error('Saved source facility context mismatch');
  const unitIds=new Set(),people=new Set(),brains=new Set(),occupancy=new Map(),report={residents:0,deferred:0,walks:0,metroItineraries:0,idle:0};
  for(const unit of Object.values(registry.units)){
   const site=locations.get(unit?.locationId);
   if(!site||site.purpose!==residencePurpose||typeof unit.unitId!=='string'||!unit.unitId||unitIds.has(unit.unitId))throw Error('Invalid saved source residence');unitIds.add(unit.unitId);
  }
  for(const f of world.flies){
   if(typeof f?.id!=='string'||!f.id||people.has(f.id)||typeof f.brain?.id!=='string'||!f.brain.id||brains.has(f.brain.id))throw Error('Invalid saved resident identity');people.add(f.id);brains.add(f.brain.id);
   if(!f.nativeGeography){if(f.alive)report.deferred++;continue;}
   const g=marker(f),unit=registry.units[libertySourceUnitKey(f,residencePurpose)],home=locations.get(g.homeId),current=locations.get(g.currentId),target=locations.get(g.targetId),position={x:f.x,y:f.y-groundOffset,z:f.z};
   if(!finite(f)||!Number.isFinite(g.heading)||!home||home.purpose!==residencePurpose||residencePurpose==='hotel'&&f.kind!=='visitor'||g.homeEntranceId!==home.entranceId||unit?.locationId!==home.id||unit.unitId!==g.homeUnitId||!current||g.currentEntranceId!==current.entranceId||!Number.isFinite(f.homeX)||!Number.isFinite(f.homeZ)||Math.hypot(f.homeX-home.x*worldScale,f.homeZ-home.z*worldScale)>.01)throw Error('Saved resident address mismatch');
   if(!f.alive)continue;report.residents++;occupancy.set(home.id,(occupancy.get(home.id)||0)+1);
   if(g.workplaceId){const assignment=world.libertyFacilities?.employment?.[f.id],site=locations.get(g.workplaceId);if(!site||site.purpose==='housing'||assignment?.physicalId!==site.id||assignment.contractId!==g.workContractId||assignment.purpose!==site.purpose)throw Error('Saved source workplace mismatch');}
   if(g.airportJourney||g.airportFlight||g.airportArrivalFlight){if(residencePurpose!=='hotel'||!airport)throw Error('Source airport passenger capability unavailable');airport.validateActor(f,world);if(g.airportJourney)report.walks++;continue;}
   if(f.onPlane||f.onPrivateHelicopter||f.heliPassenger||f.onFireEngine||f.onAmbulance||f.playerTaxi||f.taxiPassenger)throw Error('Saved source transport capability unavailable');
   if(!f.traveling){
    if(f.onTrain||g.targetId!==null||g.targetEntranceId!==null||g.walkRoute||g.metroItinerary||g.metroEvents||g.metroClock!==undefined||f.routeWaypoints?.length||distance(position,scaled(current))>3)throw Error('Invalid idle source resident position');report.idle++;continue;
   }
   if(!target||g.targetEntranceId!==target.entranceId||resolve(f.targetLocationId,f)?.id!==target.id||Boolean(g.walkRoute)&&Boolean(g.metroItinerary))throw Error('Saved source destination mismatch');
   if(g.metroItinerary){
    if(!metro)throw Error('Saved source metro capability unavailable');const plan=g.metroItinerary;metro.validate(plan);
    if(!Number.isFinite(g.metroClock)||g.metroClock<plan.startedAt||g.metroClock>plan.arrivesAt||g.metroClock>world.simulationAgeSeconds+.01||!Array.isArray(g.metroEvents)||new Set(g.metroEvents).size!==g.metroEvents.length||distance(plan.to,scaled(target))>.05)throw Error('Invalid saved metro progress');
    const expected=metro.boardings(plan).flatMap((ride,i)=>[['fare',ride.boardingStart],['board',ride.boardsAt],['alight',ride.arrivesAt]].filter(([,at])=>at<=g.metroClock).map(([kind])=>kind+':'+i));
    if(expected.length!==g.metroEvents.length||expected.some(key=>!g.metroEvents.includes(key)))throw Error('Saved metro event ledger is incomplete');
    const pose=metro.sample(plan,g.metroClock);if(distance(position,pose)>.02||Boolean(f.onTrain)!==pose.onTrain||(f.metroTrainId||null)!==(pose.trainId||null)||(f.metroLineId||null)!==(pose.lineId||null)||f.routeWaypoints?.length)throw Error('Saved metro passenger position mismatch');report.metroItineraries++;continue;
   }
   if(f.onTrain||g.metroEvents||g.metroClock!==undefined)throw Error('Invalid saved source walking mode');
   const compact=g.walkRoute,route=compact?compact.points:f.routeWaypoints;
   if(compact){navigation.validateReferences(compact);if(compact.mode!=='walk')throw Error('Source resident reference route must use sidewalks');}
   if(!Array.isArray(route)||!route.length||route.length>50000||!Number.isInteger(f.routeIndex)||f.routeIndex<0||f.routeIndex>=route.length)throw Error('Invalid saved source walking progress');
   const at=i=>{if(compact)return scaled(navigation.routePoint(compact,i));const p=route[i];if(!finite(p)||p.mode!=='walk'||p.stage!=='source-walk')throw Error('Invalid saved source waypoint');return{x:p.x,y:p.y-groundOffset,z:p.z};};
   if(!compact)for(let i=0;i<route.length;i++)at(i);
   if(distance(at(route.length-1),scaled(target))>.01||!onSegment(position,at(Math.max(0,f.routeIndex-1)),at(f.routeIndex)))throw Error('Saved source walk position mismatch');report.walks++;
  }
  for(const[id,count]of occupancy)if(count>locations.get(id).capacity)throw Error('Source residence is over capacity');
  return report;
 };
}
