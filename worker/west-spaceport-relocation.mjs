import {spaceportHousingRemoved} from './west-housing-map.mjs';

/** Retire residential titles in the launch clearance without charging families. */
export function relocateSpaceportHousing(state,apartments,{entrance}={}){
 const housing=state.housing;if(!housing)return {retiredIds:[],moved:0};
 const retired=(housing.apartmentBlocks||[]).filter(spaceportHousingRemoved);
 const retiredIds=new Set(retired.map(b=>b.id));
 for(const b of Object.values(state.urbanWorld?.buildings||{}))if(spaceportHousingRemoved(b))retiredIds.add(b.id);
 if(!retiredIds.size)return {retiredIds:[],moved:0};
 const current=new Map(apartments.map(b=>[b.id,b]));
 const remaining=(housing.apartmentBlocks||[]).filter(b=>!retiredIds.has(b.id));
 const people=new Map((state.flies||[]).map(f=>[f.id,f]));let moved=0;
 for(const hh of Object.values(housing.households||{})){
  if(!retiredIds.has(hh.unitId))continue;
  const old=retired.find(b=>b.id===hh.unitId)||{x:hh.homeX,z:hh.homeZ};
  const target=remaining.filter(b=>current.has(b.id)&&b.id.startsWith('WEST-')&&!b.luxury&&(b.occupants||[]).length<Number(b.capacity||0))
   .sort((a,b)=>Math.hypot(a.x-old.x,a.z-old.z)-Math.hypot(b.x-old.x,b.z-old.z)||a.id.localeCompare(b.id))[0];
  // Current West capacity is well above population. Keep an explicit pending
  // title if a future save has no vacancy, rather than deleting someone's home.
  if(!target){hh.spaceportRelocationPending=true;old.retiredResidential=true;continue;}
  const oldId=hh.unitId;target.occupants||=[];if(!target.occupants.includes(hh.id))target.occupants.push(hh.id);
  Object.assign(hh,{unitId:target.id,homeX:target.x,homeZ:target.z,monthlyHousingCost:target.rent});delete hh.spaceportRelocationPending;
  for(const id of hh.members||[]){
   const f=people.get(id);if(!f)continue;
   const atHome=f.indoors&&!f.traveling&&!f.onTrain&&!f.onPlane&&!f.privateFlight&&!f.onPrivateHelicopter&&f.currentLocationId===f.homeId;
   Object.assign(f,{housingUnitId:target.id,homeX:target.x,homeZ:target.z});
   if(f.homeId===oldId){f.homeId='west-gardens-homes';if(atHome)f.currentLocationId=f.homeId;}
   if(atHome)Object.assign(f,{x:target.x,z:target.z,y:1.1,targetX:target.x,targetZ:target.z,finalTargetX:target.x,finalTargetZ:target.z,movementTrace:[]});
   if(f.traveling&&(f.targetLocationId===f.homeId||f.targetLocationId===oldId)){
    f.relocatedDestinationId=f.homeId;f.relocatedDestinationPoint=entrance?entrance(target):{x:target.x,z:target.z+target.d/2+1.2};
   }
   if(f.displacedFrom?.buildingId===oldId)f.displacedFrom={...f.displacedFrom,buildingId:target.id,homeX:target.x,homeZ:target.z};
  }
  moved++;
 }
 const pending=new Set(Object.values(housing.households||{}).filter(h=>h.spaceportRelocationPending).map(h=>h.unitId));
 housing.apartmentBlocks=remaining.concat(retired.filter(b=>pending.has(b.id)));
 // The renderer's helipad registry is rebuilt from retained real buildings.
 // Let the existing family parking migration choose a supported physical roof.
 for(const h of state.sportsLuxury?.helicopters||[])if(retiredIds.has(String(h.padId||'').replace(/^PAD-/,''))){h.roofMigrationPending=true;h.homePadId=null;}
 return {retiredIds:[...retiredIds],moved};
}
