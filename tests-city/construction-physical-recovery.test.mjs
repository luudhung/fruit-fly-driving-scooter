import test from 'node:test';import assert from 'node:assert/strict';
import {createUrbanWorld}from'../worker/urban-world.mjs';
import {BUILDINGS,LOCATIONS,entrance,pedestrianRoute,applyUrbanGeometry}from'../worker/city-map.mjs';

function fixture(){
 applyUrbanGeometry();const yard=LOCATIONS.find(p=>p.id==='construction'),at=entrance(yard),home=structuredClone(BUILDINGS.find(b=>b.id==='HOUSE-35'));
 let s={simulationAgeSeconds:120,timeScale:120,flies:[{id:'PHYSICAL-BUILDER',brain:{id:'KEPT-BRAIN'},alive:true,ageYears:30,health:95,energy:30,hunger:100,money:20,savings:0,traits:{empathy:.8},x:at.x,z:at.z,y:1.1,currentLocationId:'construction',traveling:false,indoors:false}],businesses:{cafe:{cash:0,inventory:80}},treasury:{cash:50000},totalTransactions:0,housing:{households:{},apartmentBlocks:[]},enterprises:{},weather:{precipitation:0,wind:0},utilities:{powerPlant:{gridOnline:true}}},service,dt=1800;
 const loc=id=>LOCATIONS.find(p=>p.id===id),journey=(f,chosen)=>{const p=loc(chosen.id);assert.ok(p);const route=Math.hypot(f.x-p.x,f.z-p.z)<.1?[]:pedestrianRoute(f,p);Object.assign(f,{targetLocationId:chosen.id,routeWaypoints:route,routeIndex:0,traveling:route.length>0,action:chosen.action,indoors:false});if(!route.length&&Math.hypot(f.x-p.x,f.z-p.z)<.1)f.currentLocationId=chosen.id;};
 const move=f=>{let left=2.5*dt/120;for(let hops=0;f.traveling&&left>1e-6&&hops<64;hops++){const p=f.routeWaypoints[f.routeIndex];if(!p){f.traveling=false;f.currentLocationId=f.targetLocationId;break;}const length=Math.hypot(p.x-f.x,p.z-f.z),step=Math.min(left,length);if(length>.001){f.x+=(p.x-f.x)/length*step;f.z+=(p.z-f.z)/length*step;}left-=step;if(length<=step+.001){f.routeIndex++;if(f.routeIndex>=f.routeWaypoints.length){f.traveling=false;f.currentLocationId=f.targetLocationId;}}}};
 const build=()=>{service=createUrbanWorld({world:()=>s,random:()=>.5,emit:()=>{},remember:()=>{},startJourney:journey,moveFly:move,isWorkCommitted:f=>Boolean(f.recoveringEnergy),needsAndActivities:f=>{const elapsed=dt/120;f.hunger=Math.min(100,f.hunger+.055*elapsed);if(f.indoors&&!f.traveling&&f.recoveringEnergy&&f.action==='resting indoors')f.energy=Math.min(100,f.energy+.25*elapsed);else f.energy=Math.max(0,f.energy-.043*elapsed);},payAndFinance:()=>{}});service.init();s.urbanWorld.nextFireAt=s.urbanWorld.nextGrowthAt=s.urbanWorld.development.nextReviewAt=1e12;};build();
 s.urbanWorld.buildings[home.id]={...home,stage:'damaged',health:40,progress:0,lastDamageAt:s.simulationAgeSeconds};
 return{get s(){return s;},get service(){return service;},home,step(){const f=s.flies[0],before={x:f.x,z:f.z};s.simulationAgeSeconds+=dt;service.tick(dt,{hour:Math.floor(s.simulationAgeSeconds%86400/3600)});if(f.urbanTask)service.handleResident(f,{hour:12});assert.ok(Math.hypot(f.x-before.x,f.z-before.z)<=2.5*dt/120+.001,'every movement is a real bounded walk');},restore(){s=structuredClone(s);build();}};
}
const cash=s=>s.treasury.cash+s.flies.reduce((n,f)=>n+f.money+f.savings,0)+Object.values(s.businesses).reduce((n,b)=>n+Number(b.cash||0),0);

test('one real hungry and tired builder physically rests, delivers paid materials, resumes after breaks and completes an unchanged house within ten days',context=>{
 const t=fixture(),initial=cash(t.s),start=t.s.simulationAgeSeconds;let project,rested=false,delivered=false,travelRestore=false,workRestore=false,hadProgress=false;
 for(let i=0;i<480;i++){
  t.step();project=t.s.urbanWorld.projects.find(p=>p.buildingId===t.home.id);if(!project)continue;
  const worker=t.s.flies[0];assert.equal(worker.brain.id,'KEPT-BRAIN');assert.ok(project.workerIds.length<=1);assert.ok(t.service.snapshot().workforce.assigned<=100);
  if(worker.urbanTask?.phase==='resting')rested=true;
  if(worker.traveling&&rested&&!travelRestore){const pose=[worker.x,worker.z],balance=[project.spent,project.materialsOrdered,project.materialsDelivered];t.restore();assert.deepEqual([t.s.flies[0].x,t.s.flies[0].z],pose);const saved=t.s.urbanWorld.projects.find(p=>p.id===project.id);assert.deepEqual([saved.spent,saved.materialsOrdered,saved.materialsDelivered],balance);travelRestore=true;}
  if(project.materialsDelivered>=project.materialsRequired)delivered=true;
  if(project.progress>0){hadProgress=true;assert.ok(delivered,'structure cannot advance before physical material delivery');}
  if(project.progress>.2&&!workRestore){const progress=project.progress;t.restore();assert.equal(t.s.urbanWorld.projects.find(p=>p.id===project.id).progress,progress);workRestore=true;}
  if(project.stage==='complete')break;
 }
 context.diagnostic(`actual small-house completion: ${((t.s.simulationAgeSeconds-start)/86400).toFixed(3)} game days, one physical worker, paid cafe meals and materials`);
 assert.ok(rested);assert.ok(travelRestore&&workRestore);assert.ok(delivered&&hadProgress);assert.equal(project.stage,'complete');
 assert.ok(t.s.simulationAgeSeconds-start>=2*86400);assert.ok(t.s.simulationAgeSeconds-start<=10*86400,'actual routes, rest, meals, delivery and a real one-person crew fit the small-house recovery window');
 const b=t.s.urbanWorld.buildings[t.home.id];for(const key of ['x','z','w','d','h','kind','color','roofColor','facadeColor','style','roofStyle','seed'])assert.deepEqual(b[key],t.home[key]);assert.equal(b.stage,'operational');assert.equal(b.health,100);assert.ok(t.s.businesses.cafe.inventory<80);assert.ok(Math.abs(cash(t.s)-initial)<1e-6);
});
