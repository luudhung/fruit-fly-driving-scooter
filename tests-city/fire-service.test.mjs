import test from 'node:test';import assert from 'node:assert/strict';
import {createFireService,EMERGENCY_RULES} from '../worker/fire-service.mjs';
import {LOCATIONS,BUILDINGS,entrance,pedestrianRoute,parkingPoint} from '../worker/city-map.mjs';
const location=id=>LOCATIONS.find(l=>l.id===id);
function setup(){
 if(!location('firestation'))LOCATIONS.push({id:'firestation',type:'job',name:'Riverside Fire Station',x:830,z:-200});
 let s={cityName:'test',emergencyServicesEnabled:true,simulationAgeSeconds:0,timeScale:120,flies:Array.from({length:22},(_,i)=>({id:`F-${String(i).padStart(3,'0')}`,alive:true,ageYears:30,health:95,energy:95,hunger:10,thirst:10,stress:20,money:100,savings:100,x:830,y:1.1,z:-200,currentLocationId:'firestation',traveling:false,indoors:true,traits:{empathy:.7},professionSkills:{},brain:{}})),businesses:{},treasury:{cash:20000},totalTransactions:0,urbanWorld:{fires:[],buildings:{},floods:[]},cityVisitors:{visitors:[]}};
 const events=[],memories=[];let care=0;
 function journey(f,chosen){
  f.action=chosen.action;f.targetLocationId=chosen.id;if(f.currentLocationId===chosen.id&&!f.traveling){f.traveling=false;return;}
  const dest=location(chosen.id);if(!dest)return;f.routeWaypoints=pedestrianRoute(f,dest);f.routeIndex=0;f.traveling=Boolean(f.routeWaypoints.length);f.indoors=false;
 }
 function walk(f){if(!f.traveling)return;let distance=2.5;while(distance>.001&&f.traveling){const p=f.routeWaypoints[f.routeIndex];if(!p){f.traveling=false;f.currentLocationId=f.targetLocationId;break;}const len=Math.hypot(p.x-f.x,p.z-f.z),step=Math.min(len,distance);if(len>.001){f.x+=(p.x-f.x)/len*step;f.z+=(p.z-f.z)/len*step;}distance-=step;if(len<=step+.001){f.routeIndex++;if(f.routeIndex>=f.routeWaypoints.length){f.traveling=false;f.currentLocationId=f.targetLocationId;}}}}
 const factory=()=>createFireService({world:()=>s,emit:(type,text,payload)=>events.push({type,text,...payload}),remember:(f,type,payload)=>memories.push({flyId:f.id,type,...payload}),startJourney:journey,moveFly:walk,needsAndActivities:()=>care++,payAndFinance:()=>{}});
 let service=factory();service.init();
 const clock=()=>({hour:Math.floor(s.simulationAgeSeconds%86400/3600)});
 const step=(seconds=120)=>{s.simulationAgeSeconds+=seconds;service.tick(seconds,clock());for(const f of [...s.flies,...s.cityVisitors.visitors]){if(!f.alive)continue;if(!service.handleResident(f,clock())&&f.urbanTask&&f.traveling)walk(f);}};
 function fire(){const b=BUILDINGS.find(b=>b.id==='riverside-clinic'),door=entrance(b),id='TEST-FIRE';if(!location(`CIVIC-FIRE-${id}`))LOCATIONS.push({id:`CIVIC-FIRE-${id}`,type:'job',name:'Fire staging',x:door.x,z:door.z+2});const v={id,buildingId:b.id,detected:true,teamIds:[],startedAt:s.simulationAgeSeconds};s.urbanWorld.fires.push(v);return v;}
 return{get s(){return s;},get service(){return service;},events,memories,get care(){return care;},step,clock,fire,restore(){s=JSON.parse(JSON.stringify(s));service=factory();service.init();}};
}
const money=s=>s.treasury.cash+s.flies.reduce((n,f)=>n+f.money+f.savings,0)+Object.values(s.businesses).reduce((n,b)=>n+b.cash,0);

test('public fleet and real employee roster initialize once and stay bounded across restore',()=>{
 const t=setup(),snapshot=t.service.snapshot();assert.equal(snapshot.engines.length,3);assert.equal(snapshot.ambulances.length,2);assert.equal(snapshot.roster.length,15);assert.equal(new Set(snapshot.roster.map(f=>f.id)).size,15);const ids=snapshot.roster.map(f=>f.id),before=money(t.s);
 t.restore();assert.deepEqual(t.service.snapshot().roster.map(f=>f.id),ids);assert.equal(t.service.snapshot().engines.length,3);assert.equal(money(t.s),before);
});
test('recruitment and dispatch preserve an ongoing household care appointment',()=>{
 const t=setup(),lost=t.s.flies.find(f=>f.jobId==='firefighter'),caregiver=t.s.flies.find(f=>!f.jobId),appointment={id:'SOCIAL-CARE-1',kind:'care',targetId:'HOUSEHOLD-MEMBER',expiresAt:10800,onsiteSeconds:600};
 lost.alive=false;caregiver.socialTask=structuredClone(appointment);const career=caregiver.jobId;t.restore();
 const saved=t.s.flies.find(f=>f.id===caregiver.id);assert.equal(saved.jobId,career);assert.deepEqual(saved.socialTask,appointment);assert.ok(!t.service.snapshot().roster.some(f=>f.id===saved.id));
 const responder=t.s.flies.find(f=>f.alive&&f.jobId==='firefighter');responder.socialTask=structuredClone(appointment);const e=t.service.dispatchFire(t.fire(),t.clock());assert.ok(e);assert.ok(!e.crewIds.includes(responder.id));assert.deepEqual(responder.socialTask,appointment);
});
test('fire crew gathers in the garage, drives physically, deploys and brings the engine back',()=>{
 const t=setup(),fire=t.fire(),before=money(t.s),e=t.service.dispatchFire(fire,t.clock());assert.ok(e);assert.equal(e.phase,'loading');assert.equal(e.x,830);assert.equal(e.crewIds.length,3);assert.ok(e.crewIds.every(id=>t.s.flies.find(f=>f.id===id).jobId==='firefighter'));assert.equal(t.s.urbanWorld.fireService.operatingCosts,0);
 t.step();assert.equal(e.phase,'pullout');assert.ok(e.crewIds.every(id=>t.s.flies.find(f=>f.id===id).onFireEngine));t.step();assert.ok(e.x>830&&e.x<850,'engine actually leaves its bay');
 for(let i=0;i<800&&e.phase!=='on-scene';i++)t.step();assert.equal(e.phase,'on-scene');assert.ok(e.crewIds.every(id=>!t.s.flies.find(f=>f.id===id).onFireEngine));assert.ok(t.events.some(e=>e.type==='fire_engine_arrival'));assert.ok(t.care>0);
 for(let i=0;i<200&&e.crewIds.some(id=>t.s.flies.find(f=>f.id===id).traveling);i++)t.step();const target=location(`CIVIC-FIRE-${fire.id}`);assert.ok(e.crewIds.every(id=>Math.hypot(t.s.flies.find(f=>f.id===id).x-target.x,t.s.flies.find(f=>f.id===id).z-target.z)<9));
 fire.containedAt=t.s.simulationAgeSeconds;for(let i=0;i<1000&&e.phase!=='idle';i++)t.step();assert.equal(e.phase,'idle');assert.equal(e.x,830);assert.equal(e.completedTrips,1);assert.equal(t.s.urbanWorld.fireService.returns,1);assert.ok(Math.abs(money(t.s)-before)<1e-6);
});
test('an emergency vehicle travels at twice normal car speed, crosses red, and still follows queues',()=>{
 const t=setup(),fire=t.fire(),e=t.service.dispatchFire(fire,t.clock());t.step();e.phase='enroute';Object.assign(e,{x:110,y:1.1,z:0,route:[{x:150,y:1.1,z:0,mode:'car'}],routeIndex:0,targetX:150,targetZ:0,traveling:true});
 t.s.simulationAgeSeconds=0;t.step();assert.ok(e.x>114.6,'emergency permit clears the red stop line');assert.ok(Math.abs(e.x-132)<1e-6);assert.equal(EMERGENCY_RULES.speed,22);assert.equal(t.service.snapshot().engines[0].signalPermit,true);
 const blocker=t.s.flies.find(f=>!f.fireEngineDuty);Object.assign(blocker,{alive:true,x:140,z:0,traveling:true,transitMode:'car',targetX:180,targetZ:0});t.step();assert.ok(e.x<=135.00001,'queue headway remains enforced');
});
test('restart in transit preserves the exact crew, route and once-only public operating charge',()=>{
 const t=setup(),fire=t.fire(),e=t.service.dispatchFire(fire,t.clock());for(let i=0;i<10&&e.phase!=='enroute';i++)t.step();assert.equal(e.phase,'enroute');const paid=t.s.urbanWorld.fireService.operatingCosts,crew=[...e.crewIds],id=e.id,before=money(t.s);t.step();const x=e.x,z=e.z;t.restore();const resumed=t.s.urbanWorld.fireService.engines.find(v=>v.id===id);assert.equal(resumed.x,x);assert.equal(resumed.z,z);assert.deepEqual(resumed.crewIds,crew);t.step();assert.equal(t.s.urbanWorld.fireService.operatingCosts,paid);assert.ok(Math.abs(money(t.s)-before)<1e-6);
});
test('an ambulance reserves one patient, performs pickup and actual hospital admission, then returns',()=>{
 const t=setup(),patient=t.s.flies.at(-1),home=location('hospital-central');for(const f of t.s.flies.filter(f=>f.jobId==='paramedic'))Object.assign(f,{x:home.x,z:home.z,currentLocationId:home.id,emergencyStationId:home.id});Object.assign(patient,{x:-63,z:43.5,currentLocationId:'cinema',health:30,indoors:false,jobId:null});
 const before=money(t.s),e=t.service.dispatchAmbulance(patient,t.clock());assert.ok(e);assert.equal(t.service.dispatchAmbulance(patient,t.clock()),null);assert.equal(patient.ambulanceDuty.phase,'waiting');
 let boarded=false;for(let i=0;i<1800&&t.s.urbanWorld.fireService.hospitalDeliveries===0;i++){t.step();if(patient.onAmbulance){boarded=true;assert.equal(patient.x,e.x);assert.equal(patient.z,e.z);}}
 assert.ok(boarded);assert.equal(t.s.urbanWorld.fireService.hospitalDeliveries,1);assert.equal(patient.currentLocationId,e.hospitalId);assert.equal(patient.ambulanceDuty,null);assert.equal(patient.onAmbulance,false);assert.ok(patient.health>30&&patient.health<=65);
 for(let i=0;i<1000&&e.phase!=='idle';i++)t.step();assert.equal(e.phase,'idle');assert.ok(Math.abs(money(t.s)-before)<1e-6);
});
test('fatal patients are never revived and their ambulance reservation is released',()=>{
 const t=setup(),p=t.s.flies.at(-1);Object.assign(p,{x:-63,z:43.5,currentLocationId:'cinema',health:30,indoors:false,jobId:null});const e=t.service.dispatchAmbulance(p,t.clock());assert.ok(e);p.alive=false;p.health=0;t.step();assert.equal(p.health,0);assert.equal(p.ambulanceDuty,null);assert.equal(p.onAmbulance,false);assert.equal(e.patientId,null);assert.equal(t.s.urbanWorld.fireService.hospitalDeliveries,0);
});
test('a service-disabled miniature world does not recruit or replace volunteer firefighting',()=>{
 const t=setup();t.s.emergencyServicesEnabled=false;const count=t.s.flies.filter(f=>f.jobId==='firefighter').length;t.service.init();assert.equal(t.service.enabled(),false);assert.equal(t.s.flies.filter(f=>f.jobId==='firefighter').length,count);
});

test('fire engines leave with ready firefighters instead of waiting hours for distant shifts',()=>{
 const t=setup(),fire=t.fire(),crew=t.s.flies.filter(f=>f.jobId==='firefighter');
 for(const f of crew)Object.assign(f,{x:590,z:0,indoors:false,currentLocationId:'riverside-market',preferredWorkStart:0});
 for(const f of crew.slice(-2))Object.assign(f,{x:830,z:-200,currentLocationId:'firestation',indoors:true,preferredWorkStart:8});
 const e=t.service.dispatchFire(fire,t.clock());assert.ok(e);assert.deepEqual(e.crewIds,crew.slice(-2).map(f=>f.id));
 t.step();assert.equal(e.phase,'pullout');assert.equal(t.s.urbanWorld.fireService.operatingCosts,6);
});

test('an active fire abandoned by its first crew is reassigned to another fire engine',()=>{
 const t=setup(),fire=t.fire(),first=t.service.dispatchFire(fire,t.clock());
 for(let i=0;i<10&&first.phase!=='enroute';i++)t.step();
 assert.equal(first.phase,'enroute');
 for(const f of t.s.flies.filter(f=>first.crewIds.includes(f.id)))f.alive=false;
 for(let i=0;i<12&&(!fire.engineId||fire.engineId===first.id);i++)t.step();
 assert.ok(fire.engineId&&fire.engineId!==first.id);
 assert.ok(fire.teamIds.length);
});

test('Hansdrex on-scene firefighters retain the engine duty even while their ordinary job is work-committed',()=>{
 const t=setup(),fire=t.fire(),engine=t.service.dispatchFire(fire,t.clock());
 for(let i=0;i<800&&engine.phase!=='on-scene';i++)t.step();
 assert.equal(engine.phase,'on-scene');
 for(const id of engine.crewIds){const f=t.s.flies.find(f=>f.id===id);assert.equal(t.service.handleResident(f,t.clock()),true,'the national job scheduler must not reclaim an active hose crew');assert.equal(f.urbanTask?.id,fire.id);assert.equal(f.fireEngineDuty?.phase,'on-scene');}
});

test('a hungry but physically fit fire crew still reports and dispatches for a life-threatening fire without invented food',()=>{
 const t=setup();t.s.simulationAgeSeconds=0;
 const staff=t.s.flies.filter(f=>f.jobId==='firefighter');
 for(const f of staff)Object.assign(f,{hunger:100,x:794,z:-184,currentLocationId:'riverside-market',traveling:false,preferredWorkStart:0});
 const fire=t.fire(),engine=t.service.dispatchFire(fire,t.clock());assert.ok(engine,'an active fire takes priority over a missing meal when the crew is still physically fit');
 const worker=staff.find(f=>engine.crewIds.includes(f.id));assert.equal(t.service.handleResident(worker,t.clock()),true);assert.equal(worker.targetLocationId,'firestation');
 assert.equal(worker.routeWaypoints.some(p=>p.mode==='metro'),false);
 for(let i=0;i<100&&worker.traveling;i++)t.service.handleResident(worker,t.clock());
 assert.ok(Math.hypot(worker.x-830,worker.z+200)<32);assert.equal(worker.hunger,100,'reporting does not manufacture a meal');
});

test('station canteen feeds a real reporting employee from finite paid stock and then dispatches the engine',()=>{
 const t=setup(),f=t.s.flies.find(f=>f.jobId==='firefighter');
 for(const person of t.s.flies.filter(p=>p.jobId==='firefighter'))person.hunger=100;
 Object.assign(f,{preferredWorkStart:0});t.s.businesses.market={cash:0,inventory:1};
 const before=money(t.s);assert.equal(t.service.handleResident(f,t.clock()),true);assert.equal(f.hunger,40);assert.equal(t.s.businesses.market.inventory,0);assert.equal(t.s.businesses.market.cash,4);assert.equal(money(t.s),before);
 t.s.simulationAgeSeconds=600;const e=t.service.dispatchFire(t.fire(),t.clock());assert.ok(e);t.step();assert.equal(e.phase,'pullout');
});

test('medically unavailable permanent staff keep their jobs while bounded fit reserve firefighters physically respond',()=>{
 const t=setup(),sick=t.s.flies.filter(f=>f.jobId==='firefighter').map(f=>f.id);
 for(const f of t.s.flies)f.hunger=100;
 for(const id of sick)Object.assign(t.s.flies.find(f=>f.id===id),{health:30,energy:0});
 const before=money(t.s),fire=t.fire();t.s.simulationAgeSeconds=3600;t.step();
 const e=t.s.urbanWorld.fireService.engines.find(e=>e.incidentId===fire.id);assert.ok(e,'a filled but sick roster must not block recruiting fit reserve coverage');
 assert.ok(e.crewIds.length>0);assert.ok(e.crewIds.every(id=>!sick.includes(id)));assert.ok(t.s.flies.filter(f=>f.jobId==='firefighter').length<=EMERGENCY_RULES.firefighters+EMERGENCY_RULES.reserveFirefighters);
 for(const id of sick){const f=t.s.flies.find(f=>f.id===id);assert.equal(f.jobId,'firefighter');assert.equal(f.health,30);assert.equal(f.energy,0);}
 let moved=false;for(let i=0;i<800&&e.phase!=='on-scene';i++){t.step();if(e.x!==830||e.z!==-208)moved=true;}
 assert.ok(moved);assert.equal(e.phase,'on-scene');assert.ok(t.events.some(v=>v.type==='fire_engine_arrival'&&v.fireId===fire.id));assert.ok(t.s.flies.filter(f=>e.crewIds.includes(f.id)).every(f=>f.hunger===100),'an urgent fit crew does not invent food');assert.ok(Math.abs(money(t.s)-before)<1e-6);
 t.restore();assert.ok(t.s.flies.filter(f=>f.jobId==='firefighter').length<=18,'restart cannot grow reserve posts forever');
});

test('station catering can buy one actual cafe meal when grocery stocks are empty, without feeding distant staff',()=>{
 const t=setup(),staff=t.s.flies.filter(f=>f.jobId==='firefighter'),f=staff[0],remote=staff[1];
 Object.assign(f,{hunger:100,preferredWorkStart:0});Object.assign(remote,{hunger:100,x:590,z:40,currentLocationId:'riverside-market',preferredWorkStart:0});
 t.s.businesses.cafe={cash:0,inventory:1};const before=money(t.s);
 t.service.handleResident(remote,t.clock());assert.equal(t.s.businesses.cafe.inventory,1);assert.equal(remote.hunger,100,'a remote commute cannot consume station catering');
 t.service.handleResident(f,t.clock());assert.equal(t.s.businesses.cafe.inventory,0);assert.equal(t.s.businesses.cafe.cash,4);assert.equal(f.hunger,40);assert.equal(f.lastDutyMeal.vendorId,'cafe');assert.equal(money(t.s),before);
 const hunger=f.hunger;t.service.handleResident(f,t.clock());assert.equal(f.hunger,hunger);assert.equal(t.s.businesses.cafe.cash,4);
});
