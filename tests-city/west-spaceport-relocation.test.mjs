import test from 'node:test';import assert from 'node:assert/strict';
import {relocateSpaceportHousing} from '../worker/west-spaceport-relocation.mjs';
import {createUrbanWorld} from '../worker/urban-world.mjs';
import {APARTMENTS,BUILDINGS,LOCATIONS,entrance} from '../worker/city-map.mjs';
const removed={id:'WEST-INFILL-0-1-1',x:-1000,z:-470,w:18,d:18,h:90,capacity:24,occupants:['FAMILY'],rent:6};
function fixture(){
 const homes=APARTMENTS.filter(b=>b.id.startsWith('WEST-')).slice(0,2).map(b=>({...b,occupants:[]}));
 const people=[{id:'PARENT',alive:true,ageYears:35,brain:{id:'BRAIN-P'},householdId:'FAMILY',housingUnitId:removed.id,homeId:'west-gardens-homes',homeX:removed.x,homeZ:removed.z,x:removed.x,z:removed.z,y:1.1,indoors:true,currentLocationId:'west-gardens-homes',traveling:false,money:77,savings:5000,ownsHome:true,homeEquity:1276,health:95,energy:90,hunger:10},{id:'CHILD',alive:true,ageYears:12,brain:{id:'BRAIN-C'},householdId:'FAMILY',housingUnitId:removed.id,homeId:'west-gardens-homes',homeX:removed.x,homeZ:removed.z,x:-720,z:18,y:1.1,indoors:false,currentLocationId:'bank',traveling:true,targetLocationId:'west-gardens-homes',money:10,savings:12,ownsHome:false,health:95,energy:90,hunger:10}];
 return {homes,state:{simulationAgeSeconds:100,timeScale:120,flies:people,treasury:{cash:2000},businesses:{},housing:{apartmentBlocks:[structuredClone(removed),...homes],households:{FAMILY:{id:'FAMILY',unitId:removed.id,members:people.map(f=>f.id),housingType:'apartment',homeX:removed.x,homeZ:removed.z,propertyValue:1276,monthlyHousingCost:6},OTHER:{id:'OTHER',unitId:homes[1].id,members:[],homeX:homes[1].x,homeZ:homes[1].z,propertyValue:0}}}}};
}
test('removed NASA titles move the same household into a retained West home without charging or erasing property equity',()=>{
 const t=fixture(),ids=t.state.flies.map(f=>[f.id,f.brain.id,f.money,f.savings,f.homeEquity]),childPose=[t.state.flies[1].x,t.state.flies[1].z],other=structuredClone(t.state.housing.households.OTHER);
 const result=relocateSpaceportHousing(t.state,t.homes,{entrance});assert.equal(result.moved,1);assert.deepEqual(result.retiredIds,[removed.id]);
 const hh=t.state.housing.households.FAMILY;assert.ok(t.homes.some(h=>h.id===hh.unitId));assert.equal(hh.propertyValue,1276);assert.equal(t.state.flies[0].ownsHome,true);assert.deepEqual(t.state.flies.map(f=>[f.id,f.brain.id,f.money,f.savings,f.homeEquity]),ids);assert.deepEqual(t.state.housing.households.OTHER,other);
 assert.deepEqual([t.state.flies[0].x,t.state.flies[0].z],[hh.homeX,hh.homeZ]);assert.deepEqual([t.state.flies[1].x,t.state.flies[1].z],childPose);assert.equal(t.state.flies[1].relocatedDestinationId,'west-gardens-homes');assert.ok(t.state.flies[1].relocatedDestinationPoint);
 const before=structuredClone(t.state);assert.equal(relocateSpaceportHousing(t.state,t.homes,{entrance}).moved,0);assert.deepEqual(t.state,before);
});
const money=s=>s.treasury.cash+s.flies.reduce((n,f)=>n+Number(f.money||0)+Number(f.savings||0),0)+Object.values(s.businesses).reduce((n,b)=>n+Number(b.cash||0),0);
test('retiring a paid repair refunds only unused escrow and preserves paid material at its actual depot, site and carrier positions',()=>{
 const t=fixture(),s=t.state;s.emergencyServicesEnabled=false;s.enterprises={};s.utilities={powerPlant:{gridOnline:true}};
 const hooks={world:()=>s,random:()=>.5,emit:()=>{},remember:()=>{},startJourney:()=>{},moveFly:()=>{},needsAndActivities:()=>{},payAndFinance:()=>{}};let urban=createUrbanWorld(hooks);urban.init();
 s.urbanWorld.buildings[removed.id]={...removed,stage:'damaged',health:30,countryId:'hansdrex'};
 const worker=s.flies[0],p={id:'NASA-REPAIR',buildingId:removed.id,countryId:'hansdrex',kind:'repair',stage:'delivery',workerIds:[worker.id],budget:1000,spent:200,materialsOrdered:30,materialsDelivered:10,materialsUsed:4,materialCache:{x:-990,z:-465,quantity:3},funding:{accountId:'treasury'}};
 worker.urbanTask={type:'build',id:p.id,targetId:'CIVIC-SITE-'+p.id,phase:'delivering',materials:5};Object.assign(worker,{x:-900,z:-300,indoors:false});s.urbanWorld.projects.push(p);s.urbanWorld.fires.push({id:'NASA-FIRE',buildingId:removed.id,teamIds:[],detected:true});s.businesses['civic-escrow'].cash=800;
 const balance=money(s),stock=s.businesses['civic-materials'].inventory;urban.retireBuildings([removed.id]);
 assert.equal(s.urbanWorld.buildings[removed.id],undefined);assert.equal(s.urbanWorld.fires.some(f=>f.buildingId===removed.id),false);assert.equal(p.stage,'cancelled');assert.equal(p.refunded,800);assert.equal(s.businesses['civic-escrow'].cash,0);assert.equal(money(s),balance);assert.equal(worker.urbanTask,null);
 assert.equal(s.businesses['civic-materials'].inventory-stock,12,'uncollected paid materials remain at their supplier depot');assert.deepEqual(p.materialCache,{x:-990,z:-465,quantity:3});assert.deepEqual(p.salvageLots,[{x:-900,z:-300,quantity:5},{x:removed.x,z:removed.z,quantity:6}]);
 const before=structuredClone(s);urban.retireBuildings([removed.id]);assert.equal(money(s),balance);assert.equal(s.businesses['civic-materials'].inventory,stock+12);assert.deepEqual(p.salvageLots,before.urbanWorld.projects.find(q=>q.id===p.id).salvageLots);
 urban=createUrbanWorld(hooks);urban.init();assert.equal(s.urbanWorld.buildings[removed.id],undefined);assert.equal(BUILDINGS.some(b=>b.id===removed.id),false);assert.equal(LOCATIONS.some(l=>l.id==='CIVIC-SITE-'+p.id),false);
});
test('engine cold restore removes old NASA leases while retaining resident identities and the household title',async()=>{
 const {freshState,restoreState}=await import('../worker/civilization-engine.mjs');const s=freshState(),f=s.flies.find(f=>f.alive),hh=s.housing.households[f.householdId];
 s.mapVersion=46;s.housing.apartmentBlocks.push(structuredClone({...removed,occupants:[hh.id]}));Object.assign(hh,{unitId:removed.id,homeX:removed.x,homeZ:removed.z,propertyValue:1276});Object.assign(f,{housingUnitId:removed.id,homeId:'west-gardens-homes',homeX:removed.x,homeZ:removed.z,ownsHome:true,homeEquity:1276,indoors:true,currentLocationId:'west-gardens-homes',traveling:false});
 for(const id of hh.members||[]){const member=s.flies.find(g=>g.id===id);if(member)Object.assign(member,{housingUnitId:removed.id,homeX:removed.x,homeZ:removed.z,homeId:'west-gardens-homes'});}
 s.urbanWorld.buildings[removed.id]={...removed,health:100,stage:'operational'};const identity=[f.id,f.brain.id,f.money,f.savings,hh.id];
 const r=restoreState(structuredClone(s)),saved=r.flies.find(g=>g.id===f.id),home=r.housing.households[hh.id];assert.ok(APARTMENTS.some(b=>b.id===home.unitId&&b.id.startsWith('WEST-')));assert.equal(r.housing.apartmentBlocks.some(b=>b.id===removed.id),false);assert.equal(r.urbanWorld.buildings[removed.id],undefined);assert.deepEqual([saved.id,saved.brain.id,saved.money,saved.savings,saved.householdId],identity);assert.equal(saved.homeEquity,1276);assert.equal(home.propertyValue,1276);
 const again=restoreState(structuredClone(r));assert.equal(again.housing.households[hh.id].unitId,home.unitId);assert.equal(again.urbanWorld.buildings[removed.id],undefined);
});
