import test from 'node:test';import assert from 'node:assert/strict';
import {createInternationalLife} from '../worker/international-life.mjs';
import {LOCATIONS,pedestrianRoute,parkingPoint} from '../worker/city-map.mjs';
import {NORTH_FARM} from '../worker/country-map.mjs';
import {createIndustrialEconomy} from '../worker/industrial-economy.mjs';
function fixture(options={}){const f={id:'FARMER',alive:true,ageYears:30,x:NORTH_FARM.gate.x,z:NORTH_FARM.gate.z,y:1.1,homeX:0,homeZ:-800,money:100,savings:100,health:100,energy:100,currentLocationId:'north-farm',traits:{ambition:.8}};let s={flies:[f],simulationAgeSeconds:0,timeScale:120,totalTransactions:0,treasury:{cash:100000},businesses:{farm:{cash:3000,inventory:300,price:2},market:{cash:3000,inventory:300,price:3},grocery:{cash:3000,inventory:0},'vehicle-showroom':{cash:3000,inventory:20,price:650}},housing:{households:{},apartmentBlocks:[],houseLots:[]}};const hooks={world:()=>s,redistribute:false,startJourney:(a,c)=>{a.traveling=true;a.targetLocationId=c.id;},moveFly:a=>{const p=LOCATIONS.find(l=>l.id===a.targetLocationId);Object.assign(a,{x:p.x,z:p.z,currentLocationId:p.id,traveling:false});}};Object.assign(hooks,options);let service=createInternationalLife(hooks);service.init();f.citizenshipCountryId='north-city';f.countryPresence={countryId:'north-city',entryId:'TEST'};return{get s(){return s;},get f(){return s.flies[0];},get service(){return service;},restore(){s=structuredClone(s);service=createInternationalLife(hooks);service.init();}};}
const total=s=>s.treasury.cash+Object.values(s.businesses).reduce((n,b)=>n+Number(b.cash||0),0)+s.flies.reduce((n,f)=>n+Number(f.money||0)+Number(f.savings||0),0);
test('farm capitalization, truck purchases and reserved cargo conserve money and finite stock across restore',()=>{const t=fixture(),d=t.s.internationalEconomy;assert.equal(total(t.s),112200);assert.equal(d.trucks.length,2);assert.equal(t.s.businesses['vehicle-showroom'].inventory,18);const before=total(t.s),stock=t.s.businesses.farm.inventory;const o=t.service.economy.requestShipment({sellerId:'farm',buyerId:'farm:north-city',sourceLocationId:'farm',destinationId:'north-farm',product:'seed grain',quantity:50,unitPrice:2});assert.ok(o);assert.equal(t.s.businesses.farm.inventory,stock-50);assert.equal(d.stock.seeds,0,'reserved goods have not arrived');assert.ok(Math.abs(total(t.s)-before)<1e-6);const once=structuredClone(t.s);t.restore();assert.equal(t.s.businesses['vehicle-showroom'].inventory,18);assert.ok(Math.abs(total(t.s)-before)<1e-6);assert.deepEqual(t.s.internationalEconomy.orders,once.internationalEconomy.orders);});
test('voluntary farm hiring excludes essential workers and remote labour produces no food or wage',()=>{const t=fixture(),f=t.f;f.publicServiceRole='army';assert.equal(t.service.economy.applyJob(f),false);f.publicServiceRole=null;assert.equal(t.service.economy.applyJob(f),true);const before=f.money;t.s.internationalEconomy.stock.seeds=8;f.x=0;f.z=0;f.currentLocationId='bank';t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});t.service.economy.handleResident(f,{hour:8});assert.equal(f.money,before);assert.equal(t.s.internationalEconomy.planted,0);assert.equal(t.s.internationalEconomy.stock.seeds,8);});
test('on-site crop labour consumes seeds, requires actual growth time, pays from farm cash and harvests only with labour',()=>{const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});const d=t.s.internationalEconomy;d.stock.seeds=8;d.nextDecisionAt=Infinity;t.service.economy.handleResident(f,{hour:8});const before=total(t.s);t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});t.service.economy.handleResident(f,{hour:8});assert.ok(d.planted>0);assert.equal(d.harvested,0);assert.ok(f.money>100);assert.ok(Math.abs(total(t.s)-before)<1e-6);const ready=d.crops[0].readyAt;t.s.simulationAgeSeconds=ready+1;f.currentLocationId='bank';t.service.economy.tick(1800,{hour:8});assert.equal(d.harvested,0);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});assert.ok(d.harvested>0);assert.ok(d.stock.vegetables>0);});
test('North agricultural cargo follows the real road route with a real existing driver and delivers paid food only after arrival',()=>{const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});const d=t.s.internationalEconomy;d.nextDecisionAt=Infinity;const source=t.s.businesses['north-market'];source.inventory=80;source.cash=500;const order=t.service.economy.requestShipment({sellerId:'north-market',buyerId:'farm:north-city',sourceLocationId:'north-market',destinationId:'north-farm',product:'seed grain',quantity:20,unitPrice:2});assert.ok(order);const cash=source.cash,before=total(t.s);t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});assert.equal(source.cash,cash);assert.equal(d.stock.seeds,0);assert.equal(f.internationalFreightDuty?.orderId,order.id);const truck=d.trucks.find(t=>t.orderId===order.id);assert.ok(truck.routeWaypoints.length);t.service.economy.handleResident(f,{hour:8});const initial={x:truck.x,z:truck.z};let travelled=0;for(let i=0;i<600&&!order.paid;i++){t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});t.service.economy.handleResident(f,{hour:8});travelled=Math.max(travelled,Math.hypot(truck.x-initial.x,truck.z-initial.z));}assert.equal(order.phase,'complete',JSON.stringify({order,truck,initial,route:pedestrianRoute(initial,parkingPoint(LOCATIONS.find(l=>l.id==='north-market')),'car')}));assert.ok(travelled>50);assert.equal(d.stock.seeds,20);assert.equal(source.cash,cash+40);assert.ok(Math.abs(total(t.s)-before)<1e-6);assert.equal(f.internationalFreightDuty,null);});
test('North farm exports use paid Hansdrex buyers, physical cross-border cargo and the actual driver entry visa',()=>{const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});const d=t.s.internationalEconomy;d.nextDecisionAt=Infinity;d.stock.rice=30;const buyer=t.s.businesses.market,cash=buyer.cash,before=total(t.s);const order=t.service.economy.requestShipment({sellerId:'farm:north-city',buyerId:'market',sourceLocationId:'north-farm',destinationId:'market',product:'rice',quantity:20,unitPrice:2.5});assert.ok(order);assert.equal(d.stock.rice,10);for(let i=0;i<1500&&!order.paid;i++){t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});t.service.economy.handleResident(f,{hour:8});}assert.equal(order.phase,'complete',JSON.stringify({order,trucks:d.trucks,entries:f.countryEntryReceipts}));assert.equal(buyer.inventory,320);assert.equal(d.tradeValue,50);assert.ok(f.countryEntryReceipts.some(r=>r.toCountryId==='hansdrex'&&r.fee===50));assert.ok(Math.abs(total(t.s)-before)<1e-6);assert.equal(buyer.cash,cash-order.total);});

test('emergency transport cancels farm cargo with a refund and preserves the actual passenger pose and itinerary',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});const d=t.s.internationalEconomy;d.nextDecisionAt=Infinity;d.stock.rice=5;const buyer=t.s.businesses.market,cash=buyer.cash;
 const order=t.service.economy.requestShipment({sellerId:'farm:north-city',buyerId:'market',sourceLocationId:'north-farm',destinationId:'market',product:'rice',quantity:5,unitPrice:2.5});assert.ok(order);t.service.economy.tick(0,{hour:8});assert.equal(f.internationalFreightDuty.orderId,order.id);
 const route=[{x:101,z:-978}],position={x:120,z:-900};Object.assign(f,{...position,ambulanceDuty:{kind:'patient',hospitalId:'north-hospital'},onAmbulance:true,onTrain:true,traveling:true,targetLocationId:'north-hospital',routeWaypoints:route});assert.equal(t.service.economy.handleResident(f,{hour:8}),false);assert.equal(order.phase,'cancelled');assert.equal(buyer.cash,cash);assert.equal(d.stock.rice,5);assert.deepEqual({x:f.x,z:f.z},position);assert.equal(f.onTrain,true);assert.equal(f.onAmbulance,true);assert.equal(f.traveling,true);assert.equal(f.targetLocationId,'north-hospital');assert.deepEqual(f.routeWaypoints,route);assert.equal(f.internationalFreightDuty,null);
});


test('a real employed North commuter can voluntarily accept a funded local offer after work, without automatic hiring or money creation',()=>{
 const t=fixture({isWorkCommitted:f=>String(f.action||'').startsWith('working as')}),f=t.f;Object.assign(f,{jobId:'office',jobTitle:'clerk',wage:5.2,preferredWorkStart:8,preferredWorkHours:9,action:'working as clerk'});
 const choices=[],before=total(t.s),brain=f.brain;
 t.service.economy.addChoices(f,{hour:18},(...c)=>choices.push(c));assert.ok(choices.some(c=>c[0]==='north-farm'&&c[2]>100));assert.equal(f.jobId,'office');assert.equal(t.s.internationalEconomy.employees.length,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 Object.assign(f,{x:0,z:0,currentLocationId:'office',action:'applying for agricultural work'});assert.equal(t.service.economy.applyJob(f),false);assert.equal(f.jobId,'office');
 Object.assign(f,{x:NORTH_FARM.gate.x,z:NORTH_FARM.gate.z,currentLocationId:'north-farm'});assert.equal(t.service.economy.applyJob(f),true);assert.equal(f.internationalWork.previousJob.id,'office');assert.equal(f.wage,6);assert.equal(f.preferredWorkStart,6);assert.equal(f.preferredWorkHours,8);assert.equal(f.brain,brain);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('farm offers preserve higher-paid jobs, essential workers and actual outstanding travel or assignments',()=>{
 const t=fixture(),f=t.f;const protectedStates=[{jobId:'lab',wage:30},{jobId:'doctor',wage:2},{jobId:'clinic',wage:2},{jobId:'riverside-school',wage:2},{jobId:'heli-pilot-day',wage:2},{jobId:'office',wage:2,publicServiceRole:'army'},{jobId:'office',wage:2,countryFlightPlan:{toId:'city'}},{jobId:'office',wage:2,warResponse:{active:true}}];
 for(const state of protectedStates){Object.assign(f,{jobId:null,wage:0,publicServiceRole:null,countryFlightPlan:null,warResponse:null},state);const choices=[];t.service.economy.addChoices(f,{hour:18},(...c)=>choices.push(c));assert.equal(choices.length,0,JSON.stringify(state));assert.equal(t.service.economy.applyJob(f),false,JSON.stringify(state));assert.equal(t.s.internationalEconomy.employees.length,0);}
});

test('farm offers reserve two real payroll days plus operating cash and cannot hire beyond funded vacancies',()=>{
 const t=fixture(),f=t.f,farm=t.s.businesses['farm:north-city'];farm.cash=395;let choices=[];t.service.economy.addChoices(f,{hour:18},(...c)=>choices.push(c));assert.equal(choices.length,0);assert.equal(t.service.economy.applyJob(f),false);
 farm.cash=396;const totalBefore=total(t.s);assert.equal(t.service.economy.applyJob(f),true);assert.equal(t.service.economy.snapshot().farm.capacity,40);assert.equal(t.service.economy.snapshot().farm.vacancies,0);const other={...f,id:'OTHER',jobId:null,internationalWork:null};t.s.flies.push(other);assert.equal(t.service.economy.applyJob(other),false);assert.equal(farm.cash,396);assert.equal(total(t.s),totalBefore+other.money+other.savings);
});

test('a persistently vacant solvent farm raises its advertised wage slowly while an insolvent farm cannot raise or mint payroll',()=>{
 const t=fixture(),d=t.s.internationalEconomy,farm=t.s.businesses['farm:north-city'];d.nextDecisionAt=0;const initial=farm.cash,totalBefore=total(t.s);t.s.simulationAgeSeconds=6*3600;t.service.economy.tick(0,{hour:18});assert.equal(t.service.economy.snapshot().farm.wageOffer,6.25);assert.ok(farm.cash<=initial);assert.equal(total(t.s),totalBefore);
 farm.cash=0;d.nextDecisionAt=0;t.s.simulationAgeSeconds+=6*3600;const before=total(t.s);t.service.economy.tick(0,{hour:0});assert.equal(t.service.economy.snapshot().farm.wageOffer,6.25);assert.equal(t.service.economy.snapshot().farm.vacancies,0);assert.equal(farm.cash,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});


test('temporary metro trips and social tasks retain a farm contract, while accepting a conflicting employer releases it',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const route=[{x:50,z:-700,stage:'station-entry'}];Object.assign(f,{onTrain:true,traveling:true,metroLineId:'M10',routeWaypoints:route,targetLocationId:'north-market'});const pose=[f.x,f.z,f.money];assert.equal(t.service.economy.handleResident(f,{hour:8}),false);assert.ok(f.internationalWork);assert.deepEqual(t.s.internationalEconomy.employees,[f.id]);assert.equal(f.routeWaypoints,route);assert.deepEqual([f.x,f.z,f.money],pose);
 Object.assign(f,{onTrain:false,traveling:false,metroLineId:null,socialTask:{kind:'meeting'}});assert.equal(t.service.economy.handleResident(f,{hour:18}),false);assert.ok(f.internationalWork);assert.deepEqual(t.s.internationalEconomy.employees,[f.id]);
 Object.assign(f,{socialTask:null,jobId:'office',jobTitle:'new clerk',wage:9});assert.equal(t.service.economy.handleResident(f,{hour:8}),false);assert.equal(f.internationalWork,null);assert.equal(f.jobId,'office');assert.equal(f.wage,9);assert.equal(t.s.internationalEconomy.employees.length,0);
});

test('a scheduled farmer starts a real early commute and can redirect an ordinary ground outing without receiving remote wages',()=>{
 const requests=[],t=fixture({startJourney:(f,c)=>{requests.push(c);f.traveling=true;f.targetLocationId=c.id;},moveFly:()=>{}}),f=t.f;assert.equal(t.service.economy.applyJob(f),true);Object.assign(f,{x:100,z:-860,currentLocationId:'north-market',traveling:false});const pose=[f.x,f.z],cash=t.s.businesses['farm:north-city'].cash,money=f.money;
 assert.equal(t.service.economy.handleResident(f,{hour:4,minute:30}),true);assert.equal(requests.length,1);assert.equal(requests[0].id,f.internationalWork.locationId);assert.equal(requests[0].mode,'walk');assert.deepEqual([f.x,f.z],pose);assert.equal(f.money,money);assert.equal(t.s.businesses['farm:north-city'].cash,cash);
 Object.assign(f,{traveling:true,targetLocationId:'park',metroLineId:null});assert.equal(t.service.economy.handleResident(f,{hour:8}),true);assert.equal(f.targetLocationId,f.internationalWork.locationId);assert.deepEqual([f.x,f.z],pose);
 const railRoute=[{x:50,z:-700,stage:'station-stairs-up'}];Object.assign(f,{traveling:true,targetLocationId:'park',metroLineId:'M10',routeWaypoints:railRoute});const before=requests.length;assert.equal(t.service.economy.handleResident(f,{hour:8}),false);assert.equal(requests.length,before);assert.equal(f.routeWaypoints,railRoute);assert.equal(f.targetLocationId,'park');
});


test('farm employment keeps off-shift ordinary life free, while a real upcoming shift and assigned truck stay committed',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);Object.assign(f,{x:202,z:-860,traveling:false});t.s.simulationAgeSeconds=18*3600;assert.equal(t.service.economy.isWorkCommitted(f),false);t.s.simulationAgeSeconds=5.75*3600;assert.equal(t.service.economy.isWorkCommitted(f),true);t.s.simulationAgeSeconds=9*3600;assert.equal(t.service.economy.isWorkCommitted(f),true);t.s.simulationAgeSeconds=18*3600;f.internationalFreightDuty={orderId:'REAL-ASSIGNMENT',truckId:'TRUCK'};assert.equal(t.service.economy.isWorkCommitted(f),true);
});


test('a hungry onsite farmer can leave for a finite meal without losing employment or collecting work wages',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id,hunger:95});const money=f.money;assert.equal(t.service.economy.handleResident(f,{hour:8}),false);t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});assert.equal(t.service.economy.handleResident(f,{hour:8}),false);assert.equal(f.money,money);assert.ok(f.internationalWork);assert.equal(t.s.internationalEconomy.planted,0);
});


test('a cargo order queued for two days gets its own real boarding window, retained across restore, before a genuine boarding timeout',()=>{
 const t=fixture({moveFly:()=>{}}),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id});const d=t.s.internationalEconomy;d.nextDecisionAt=Infinity;const source=t.s.businesses['north-market'];source.inventory=80;source.cash=500;const before=total(t.s);
 const order=t.service.economy.requestShipment({sellerId:'north-market',buyerId:'farm:north-city',sourceLocationId:'north-market',destinationId:'north-farm',product:'seed grain',quantity:20,unitPrice:2});assert.ok(order);t.s.simulationAgeSeconds=2*86400;t.service.economy.tick(120,{hour:8});const truck=d.trucks.find(t=>t.orderId===order.id);assert.ok(truck?.boarding);assert.equal(truck.boardingStartedAt,2*86400);assert.equal(order.paid,false);assert.equal(f.internationalFreightDuty.orderId,order.id);
 t.s.simulationAgeSeconds+=120;t.restore();const restored=t.s.internationalEconomy.orders.find(o=>o.id===order.id),boarding=t.s.internationalEconomy.trucks.find(t=>t.orderId===order.id);t.service.economy.tick(120,{hour:8});assert.equal(restored.paid,false);assert.equal(boarding.boardingStartedAt,2*86400);assert.equal(restored.phase,'collecting');
 t.s.simulationAgeSeconds=3*86400+1;t.service.economy.tick(120,{hour:8});assert.equal(restored.phase,'cancelled');assert.equal(t.s.businesses['north-market'].inventory,80);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});


test('more than thirty-two real work ticks cultivate finite stock in bounded cohorts and no seed matures before its full growth time',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const pin=LOCATIONS.find(p=>p.id===f.internationalWork.locationId);Object.assign(f,{x:pin.x,z:pin.z,currentLocationId:pin.id,hunger:0});let d=t.s.internationalEconomy;d.stock.seeds=24;d.nextDecisionAt=Infinity;const before=total(t.s);
 for(let i=0;i<180;i++){t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});t.service.economy.handleResident(f,{hour:8});}
 assert.ok(Math.abs(d.planted-24)<1e-8);assert.ok(d.stock.seeds<1e-8);assert.ok(d.crops.length<=2);assert.equal(d.harvested,0);assert.ok(Math.abs(d.crops.reduce((n,l)=>n+l.remaining,0)-240)<1e-8);for(const lot of d.crops)assert.ok(lot.readyAt>=lot.lastPlantedAt+86400);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 // Legacy checkpoints had no cohort key. Resume them without new seed,
 // accelerated maturity, duplicate output or an extra wage payment.
 for(const lot of d.crops)delete lot.plantingWindow;const maturity=d.crops.map(l=>l.readyAt);t.restore();d=t.s.internationalEconomy;t.service.economy.tick(0,{hour:8});assert.deepEqual(d.crops.map(l=>l.readyAt),maturity);assert.ok(Math.abs(d.planted-24)<1e-8);
 t.s.simulationAgeSeconds=Math.min(...maturity)-1;t.service.economy.tick(120,{hour:8});assert.equal(d.harvested,0);t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});assert.ok(d.harvested>0);assert.ok(d.stock.vegetables>0);assert.ok(d.harvested<=240);assert.ok(d.crops.length<=32);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('a real city food crisis funds finite seed freight from the North warehouse and releases sub-twenty crop stock without minting food or cash',()=>{
 const t=fixture(),d=t.s.internationalEconomy;assert.equal(t.service.economy.applyJob(t.f),true);
 for(let i=0;i<10;i++)t.s.flies.push({...t.f,id:`HUNGRY-${i}`,internationalWork:null,jobId:null,x:110,z:-730,currentLocationId:'north-market',hunger:100});
 t.f.hunger=100;t.s.businesses['farm:north-city'].cash=0;t.s.businesses.market.inventory=0;t.s.businesses['north-market'].inventory=0;
 d.stock={rice:8,vegetables:9,seeds:0};t.s.regionalFreight={stocks:{'INDUSTRY-north-4':{grain:276}}};
 const north=t.s.businesses['treasury:north-city'],northBefore=north.cash,hans=t.s.treasury.cash,totalBefore=total(t.s);t.s.simulationAgeSeconds=1800;d.nextDecisionAt=0;t.service.economy.tick(1800,{hour:8});
 assert.equal(d.publicAdvanceOutstanding,4000);assert.ok(north.cash<northBefore);assert.equal(t.s.treasury.cash,hans);assert.ok(Math.abs(total(t.s)-totalBefore)<1e-6);
 const seeds=d.orders.find(o=>o.product==='seed grain'&&!o.paid);assert.ok(seeds);assert.equal(seeds.sellerId,'regional-warehouse-INDUSTRY-north-4');assert.equal(seeds.sourceKey,'grain');assert.equal(t.s.regionalFreight.stocks['INDUSTRY-north-4'].grain,66);assert.equal(d.stock.seeds,0,'an ordered truck has not yet delivered seeds');assert.equal(d.orders.filter(o=>o.product==='grain rations'&&!o.paid).length,3);assert.equal(d.orders.filter(o=>o.product==='grain rations').reduce((n,o)=>n+o.quantity,0),150);
 assert.ok(d.orders.some(o=>o.sellerId==='farm:north-city'&&o.quantity<20&&!o.paid));assert.equal(t.s.businesses['north-market'].inventory,0,'reserved food is not teleported to the market');
});

test('ten harvested North crop units retain one finite seed and sell only the other nine',()=>{
 const t=fixture(),d=t.s.internationalEconomy;assert.equal(t.service.economy.applyJob(t.f),true);const pin=LOCATIONS.find(l=>l.id===t.f.internationalWork.locationId);Object.assign(t.f,{x:pin.x,z:pin.z,currentLocationId:pin.id,hunger:0});
 d.nextDecisionAt=Infinity;d.stock={rice:0,vegetables:0,seeds:0};d.crops=[{crop:'rice',seeds:1,remaining:10,plantedAt:-86400,readyAt:0}];d.lastProductionAt=0;t.s.simulationAgeSeconds=1800;t.service.economy.tick(1800,{hour:8});
 assert.equal(d.harvested,4);assert.equal(d.stock.rice,3.6);assert.equal(d.stock.seeds,.4);assert.equal(d.retainedSeed,.4);assert.equal(d.crops[0].remaining,6);
 t.s.simulationAgeSeconds=3600;t.service.economy.tick(1800,{hour:8});t.s.simulationAgeSeconds=5400;t.service.economy.tick(1800,{hour:8});
 assert.equal(d.harvested,10);assert.equal(d.stock.rice,9);assert.equal(d.retainedSeed,1);assert.ok(Math.abs(d.stock.seeds+d.planted-1)<1e-8,'the retained seed is either still reserved or actually replanted');
});


test('hungry builders reserve the last cargo slot for paid domestic Hans grain without cancelling existing cargo or feeding across the border',()=>{
 const t=fixture(),d=t.s.internationalEconomy;
 t.s.industrialEconomy={rawStock:{grain:380}};d.stock.seeds=40;
 const construction=LOCATIONS.find(l=>l.id==='construction');Object.assign(t.f,{x:construction.x,z:construction.z,hunger:100,urbanTask:{type:'build',phase:'canteen'}});
 for(let i=0;i<11;i++)assert.ok(t.service.economy.requestShipment({sellerId:'farm',buyerId:'market',sourceLocationId:'farm',destinationId:'market',product:`already-paid-${i}`,quantity:1,unitPrice:2}));
 const existing=d.orders.map(o=>structuredClone(o)),before=total(t.s),north=t.s.businesses['treasury:north-city'].cash,hans=t.s.treasury.cash;
 t.service.economy.tick(0,{hour:8});
 const ration=d.orders.find(o=>o.product==='grain rations');assert.ok(ration);assert.equal(ration.buyerId,'civic-recovery');assert.equal(ration.sellerId,'industrial-raw-depot');assert.equal(ration.sourceLocationId,'industrial-raw-depot');assert.equal(ration.destinationId,'construction');assert.equal(ration.sourceKey,'grain');assert.equal(ration.quantity,60);
 assert.equal(t.s.industrialEconomy.rawStock.grain,320);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.equal(t.f.hunger,100);assert.equal(t.s.businesses['treasury:north-city'].cash,north);assert.equal(t.s.treasury.cash,hans-ration.total);assert.ok(Math.abs(total(t.s)-before)<1e-6);assert.deepEqual(d.orders.slice(0,11),existing);assert.equal(d.orders.length,12);assert.equal(ration.phase,'queued','Hans food awaits a regional carrier, not a North farm driver');
 d.nextDecisionAt=0;t.service.economy.tick(0,{hour:8});assert.equal(d.orders.length,12);assert.equal(t.s.industrialEconomy.rawStock.grain,320);assert.equal(t.s.treasury.cash,hans-ration.total);
 t.service.economy.freightProvider.settle(ration,true);assert.equal(t.s.industrialEconomy.rawStock.grain,380);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('North builder canteen uses only domestic warehouse grain and leaves the seed reserve for a separately paid seed truck',()=>{
 const t=fixture(),d=t.s.internationalEconomy;Object.assign(t.f,{x:197,z:-963,hunger:100,urbanTask:{type:'build',phase:'canteen'}});t.s.regionalFreight={stocks:{'INDUSTRY-north-4':{grain:68}}};t.s.industrialEconomy={rawStock:{grain:380}};
 const before=total(t.s),hans=t.s.treasury.cash;t.service.economy.tick(0,{hour:8});
 const ration=d.orders.find(o=>o.product==='grain rations'),seeds=d.orders.find(o=>o.product==='seed grain');assert.ok(ration);assert.equal(ration.buyerId,'north-civic-recovery');assert.equal(ration.destinationId,'north-materials-yard');assert.equal(ration.sellerId,'regional-warehouse-INDUSTRY-north-4');assert.equal(ration.quantity,48);assert.equal(seeds.quantity,20);assert.equal(t.s.regionalFreight.stocks['INDUSTRY-north-4'].grain,0);assert.equal(d.stock.seeds,0);assert.equal(t.s.businesses['north-civic-recovery'].inventory,0);assert.equal(t.s.industrialEconomy.rawStock.grain,380);assert.equal(t.s.treasury.cash,hans);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 t.service.economy.freightProvider.settle(ration);assert.equal(t.s.businesses['north-civic-recovery'].inventory,48);assert.equal(d.stock.seeds,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('empty or unfunded domestic warehouses cannot conjure emergency grain or borrow foreign reserves',()=>{
 for(const mode of ['empty','unfunded']){
  const t=fixture(),d=t.s.internationalEconomy,construction=LOCATIONS.find(l=>l.id==='construction');Object.assign(t.f,{x:construction.x,z:construction.z,hunger:100,urbanTask:{type:'build'}});d.stock.seeds=40;
  t.s.industrialEconomy={rawStock:{grain:mode==='empty'?0:380}};t.s.regionalFreight={stocks:{'INDUSTRY-north-4':{grain:500}}};if(mode==='unfunded')t.s.treasury.cash=0;
  const before=total(t.s);t.service.economy.tick(0,{hour:8});assert.equal(d.orders.length,0,mode);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.equal(t.s.regionalFreight.stocks['INDUSTRY-north-4'].grain,500);assert.equal(total(t.s),before);assert.equal(t.f.hunger,100);
 }
});


function fullCrisisFreightFixture(){
 const t=fixture(),d=t.s.internationalEconomy,construction=LOCATIONS.find(l=>l.id==='construction');
 Object.assign(t.f,{x:construction.x,z:construction.z,hunger:100,urbanTask:{type:'build',phase:'canteen'}});d.stock.seeds=40;
 t.s.industrialEconomy={rawStock:{grain:540}};t.s.regionalFreight={stocks:{'INDUSTRY-north-4':{grain:100}}};
 t.s.businesses['regional-warehouse-INDUSTRY-north-4']={cash:1000,inventory:0};t.s.businesses['civic-recovery'].cash=1000;
 const foreign=t.service.economy.requestShipment({sellerId:'regional-warehouse-INDUSTRY-north-4',buyerId:'civic-recovery',sourceLocationId:'INDUSTRY-north-4',destinationId:'construction',product:'grain rations',quantity:60,unitPrice:2});assert.ok(foreign);foreign.phase='delivering';
 for(let i=0;i<11;i++){const order=t.service.economy.requestShipment({sellerId:'farm',buyerId:'market',sourceLocationId:'farm',destinationId:'market',product:`paid-in-transit-${i}`,quantity:1,unitPrice:2});assert.ok(order);order.phase='delivering';}
 return {t,d,foreign};
}

test('old foreign rations and twelve paid cargo contracts retain their exact escrow while urgent domestic builder food takes one bounded extra slot',()=>{
 const {t,d,foreign}=fullCrisisFreightFixture(),existing=structuredClone(d.orders),before=total(t.s),buyerCash=t.s.businesses['civic-recovery'].cash;
 t.s.simulationAgeSeconds=7*3600;t.service.economy.tick(0,{hour:7});
 const local=d.orders.find(o=>o.product==='domestic grain rations');assert.ok(local);assert.equal(local.emergency,true);assert.equal(local.sellerId,'industrial-raw-depot');assert.equal(local.quantity,60);assert.equal(local.destinationId,'construction');assert.equal(d.orders.length,13);assert.equal(t.s.industrialEconomy.rawStock.grain,480);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.equal(t.s.businesses['civic-recovery'].cash,buyerCash-local.total);assert.deepEqual(d.orders.slice(0,12),existing);assert.equal(foreign.paid,false);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 d.nextDecisionAt=0;t.s.simulationAgeSeconds+=1800;t.service.economy.tick(0,{hour:7.5});assert.equal(d.orders.length,13);assert.equal(t.s.industrialEconomy.rawStock.grain,480);
 // Even an explicit urgent API request cannot bypass sixteen slots or make
 // ordinary shops eligible for the construction-only emergency allowance.
 for(let i=0;i<3;i++)d.orders.push({...existing[1],id:`OTHER-IN-TRANSIT-${i}`});
 t.s.flies.push({...t.f,id:'NORTH-HUNGRY-BUILDER',x:197,z:-963,money:0,savings:0});
 t.s.businesses['treasury:north-city'].cash-=200;t.s.businesses['north-civic-recovery'].cash+=200;
 assert.equal(t.service.economy.requestShipment({sellerId:'regional-warehouse-INDUSTRY-north-4',buyerId:'north-civic-recovery',sourceLocationId:'INDUSTRY-north-4',destinationId:'north-materials-yard',product:'domestic grain rations',quantity:20,unitPrice:2,emergency:true}),null);
 assert.equal(t.service.economy.requestShipment({sellerId:'industrial-raw-depot',buyerId:'civic-recovery',sourceLocationId:'industrial-raw-depot',destinationId:'construction',product:'domestic grain rations',quantity:60,unitPrice:2,emergency:true}),null);
 assert.equal(t.service.economy.requestShipment({sellerId:'farm',buyerId:'grocery',sourceLocationId:'farm',destinationId:'grocery',product:'emergency shop food',quantity:1,unitPrice:2,emergency:true}),null);assert.equal(d.orders.length,16);
 t.service.economy.freightProvider.settle(local,true);assert.equal(t.s.industrialEconomy.rawStock.grain,540);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.equal(foreign.paid,false);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('a recent foreign canteen consignment keeps its six-hour delivery window before any domestic overflow is purchased',()=>{
 const {t,d}=fullCrisisFreightFixture(),before=total(t.s);t.s.simulationAgeSeconds=5*3600;t.service.economy.tick(0,{hour:5});assert.equal(d.orders.length,12);assert.equal(t.s.industrialEconomy.rawStock.grain,540);assert.equal(total(t.s),before);
});

test('a regional licensed truck claims extra domestic builder food and physically delivers before the canteen receives inventory',()=>{
 const t=fixture(),countryAccount=id=>id==='hansdrex'?t.s.treasury:t.s.businesses[`treasury:${id}`]||={cash:100000,inventory:0};
 const industry=createIndustrialEconomy({world:()=>t.s,countryAccount,freightProviders:()=>[t.service.economy.freightProvider],interceptMovement:()=>({allowed:true}),regionalDistribution:true});industry.init();
 const d=t.s.internationalEconomy,construction=LOCATIONS.find(l=>l.id==='construction');Object.assign(t.f,{x:construction.x,z:construction.z,hunger:100,urbanTask:{type:'build'}});d.stock.seeds=40;
 t.s.industrialEconomy.rawStock.grain=540;t.s.industrialEconomy.nextRestockAt=Infinity;t.s.regionalFreight.nextDispatchAt=Infinity;
 t.s.businesses['civic-recovery'].cash=1000;t.s.regionalFreight.stocks['INDUSTRY-north-4']={fabric:0,aggregate:0,grain:100};
 const foreign=t.service.economy.requestShipment({sellerId:'regional-warehouse-INDUSTRY-north-4',buyerId:'civic-recovery',sourceLocationId:'INDUSTRY-north-4',destinationId:'construction',product:'grain rations',quantity:60,unitPrice:2});assert.ok(foreign);foreign.phase='delivering';
 for(let i=0;i<11;i++){const order=t.service.economy.requestShipment({sellerId:'farm',buyerId:'market',sourceLocationId:'farm',destinationId:'market',product:`other-paid-${i}`,quantity:1,unitPrice:2});assert.ok(order);order.phase='delivering';}
 t.s.simulationAgeSeconds=7*3600;const before=total(t.s);t.service.economy.tick(0,{hour:7});const local=d.orders.find(o=>o.product==='domestic grain rations');assert.ok(local);assert.equal(t.s.industrialEconomy.rawStock.grain,480);assert.equal(t.s.businesses['civic-recovery'].inventory,0);
 industry.tick(0,{hour:7});assert.equal(t.s.regionalFreight.trucks.length,24);const job=t.s.regionalFreight.jobs.find(j=>j.sourceOrderId===local.id);assert.ok(job);assert.equal(local.carrierId,'regional-logistics');assert.equal(local.paid,false);assert.equal(t.s.businesses['civic-recovery'].inventory,0);
 let moved=0;const starts=new Map(t.s.regionalFreight.trucks.map(truck=>[truck.id,{x:truck.x,z:truck.z}]));
 for(let i=0;i<1800&&!local.paid;i++){t.s.simulationAgeSeconds+=120;industry.tick(120,{hour:7});const truck=t.s.regionalFreight.trucks.find(truck=>truck.id===job.truckId);if(truck)moved=Math.max(moved,Math.hypot(truck.x-starts.get(truck.id).x,truck.z-starts.get(truck.id).z));if(!local.paid)assert.equal(t.s.businesses['civic-recovery'].inventory,0);}
 assert.equal(local.phase,'complete',JSON.stringify({local,job}));assert.ok(moved>100);assert.equal(t.s.businesses['civic-recovery'].inventory,60);assert.equal(foreign.paid,false);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('a starving farm crew physically reports for a paid surplus-grain meal, harvests a mature crop and delivers that finite food to a shop',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const site=LOCATIONS.find(l=>l.id===f.internationalWork.locationId),d=t.s.internationalEconomy;
 for(let i=0;i<7;i++)t.s.flies.push({id:'CRISIS-'+i,alive:true,ageYears:30,x:0,z:-800,hunger:100,health:100,energy:100,money:0,savings:0});
 Object.assign(f,{x:110,z:-730,currentLocationId:'north-market',hunger:100,traveling:false});
 for(const id of ['market','grocery','north-market','north-restaurant']){t.s.businesses[id]||={cash:1000};t.s.businesses[id].inventory=0;}
 d.stock={rice:.065,vegetables:0,seeds:78};d.crops=[{crop:'rice',seeds:1.2,remaining:11.4,plantedAt:-3*86400,readyAt:-86400}];d.nextDecisionAt=Infinity;
 const before=total(t.s),identity=[f.id,f.brain];
 assert.equal(t.service.economy.handleResident(f,{hour:8}),true);assert.equal(f.currentLocationId,site.id);assert.equal(f.hunger,100,'the journey itself creates no food');
 assert.equal(t.service.economy.handleResident(f,{hour:8}),true);assert.equal(f.hunger,40);assert.equal(d.stock.seeds,77);assert.equal(f.lastDutyMeal.emergencySurplusGrain,true);assert.equal(d.harvested,0);
 t.restore();const resumed=t.f,restored=t.s.internationalEconomy;assert.equal(resumed.id,identity[0]);assert.deepEqual(resumed.brain,identity[1]);assert.equal(restored.stock.seeds,77);
 t.s.simulationAgeSeconds+=1800;t.service.economy.tick(1800,{hour:8});t.service.economy.handleResident(resumed,{hour:8});
 assert.ok(restored.harvested>0);assert.ok(restored.stock.rice>=3);assert.ok(restored.crops[0].remaining<11.4);assert.ok(restored.stock.seeds>=77);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 const buyer=t.s.businesses['north-market'],inventory=buyer.inventory,order=t.service.economy.requestShipment({sellerId:'farm:north-city',buyerId:'north-market',sourceLocationId:'north-farm',destinationId:'north-market',product:'rice',quantity:3,unitPrice:2.5});
 assert.ok(order);assert.equal(buyer.inventory,inventory,'ordering does not teleport food to the shop');
 for(let i=0;i<700&&!order.paid;i++){t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});t.service.economy.handleResident(resumed,{hour:8});}
 assert.equal(order.phase,'complete');assert.equal(buyer.inventory,inventory+3);assert.ok(Math.abs(total(t.s)-before)<1e-6);assert.equal(t.s.flies.length,8);
});

test('ripe North crops break the sub-one-meal deadlock through actual onsite healthy harvest, then regrow and deliver food without external grain',()=>{
 const t=fixture(),f=t.f;assert.equal(t.service.economy.applyJob(f),true);const d=t.s.internationalEconomy,site=LOCATIONS.find(l=>l.id===f.internationalWork.locationId);
 for(const b of Object.values(t.s.businesses))if('inventory'in b&&!['agriculture'].includes(b.sector))b.inventory=0;
 d.nextDecisionAt=Infinity;d.stock={rice:.228,vegetables:.753,seeds:20.242};d.crops=[{crop:'rice',seeds:1,remaining:10,plantedAt:-3*86400,readyAt:-86400}];
 Object.assign(f,{x:site.x,z:site.z,currentLocationId:site.id,hunger:100,health:95,energy:90,illness:null});
 const health=f.health,before=total(t.s),grain=d.stock.seeds;
 assert.equal(t.service.economy.handleResident(f,{hour:8}),true,'a healthy hungry farmer can hold a real harvest duty at a mature field');assert.equal(f.hunger,100);assert.equal(d.harvested,0);assert.equal(d.stock.seeds,grain);
 t.s.simulationAgeSeconds=1800;t.service.economy.tick(1800,{hour:8});t.service.economy.handleResident(f,{hour:8});
 assert.ok(d.harvested>0);assert.equal(f.hunger,40);assert.equal(f.lastDutyMeal.vendorId,'farm:north-city');assert.equal(f.lastDutyMeal.emergencySurplusGrain,undefined);assert.ok(d.stock.seeds>grain,'only real harvested seed replenishes the reserve');
 let cropsAfterMaturity=0;const initialHarvest=d.harvested;
 for(let i=0;i<5*48;i++){
  t.s.simulationAgeSeconds+=1800;const clock={hour:(8+(t.s.simulationAgeSeconds-1800)/3600)%24};
  // Represent ordinary bodily hunger without adding food, health or energy.
  const worker=t.f;worker.hunger=Math.min(100,worker.hunger+1);t.service.economy.tick(1800,clock);t.service.economy.handleResident(worker,clock);
  if(t.s.simulationAgeSeconds>3*86400)cropsAfterMaturity=t.s.internationalEconomy.harvested-initialHarvest;
  if(i===80)t.restore();
 }
 const r=t.s.internationalEconomy,resumed=t.f;assert.ok(cropsAfterMaturity>10,'later food is grown from retained finite seed after maturity, rather than a one-time warehouse ration');assert.equal(resumed.health,health);assert.ok(r.planted>0);assert.ok(r.harvested>30);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 const buyer=t.s.businesses['north-market'];buyer.inventory=0;const order=t.service.economy.requestShipment({sellerId:'farm:north-city',buyerId:'north-market',sourceLocationId:'north-farm',destinationId:'north-market',product:r.stock.rice>=3?'rice':'vegetables',quantity:3,unitPrice:2.5});assert.ok(order);assert.equal(buyer.inventory,0);
 for(let i=0;i<700&&!order.paid;i++){t.s.simulationAgeSeconds+=120;t.service.economy.tick(120,{hour:8});t.service.economy.handleResident(resumed,{hour:8});}
 assert.equal(order.phase,'complete');assert.equal(buyer.inventory,3);assert.equal(resumed.health,health);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('an empty main depot does not hide finite Europe grain from funded domestic construction catering',()=>{
 const t=fixture(),d=t.s.internationalEconomy,construction=LOCATIONS.find(l=>l.id==='construction');
 Object.assign(t.f,{x:construction.x,z:construction.z,hunger:100,urbanTask:{type:'build',phase:'canteen'}});d.stock.seeds=40;
 t.s.industrialEconomy={rawStock:{grain:0}};t.s.regionalFreight={stocks:{'INDUSTRY-north-4':{grain:80},'INDUSTRY-europe-4':{grain:72}}};
 const before=total(t.s),north=t.s.businesses['treasury:north-city'].cash;t.service.economy.tick(0,{hour:8});
 const ration=d.orders.find(o=>o.buyerId==='civic-recovery');assert.ok(ration);assert.equal(ration.sourceLocationId,'INDUSTRY-europe-4');assert.equal(ration.sellerId,'regional-warehouse-INDUSTRY-europe-4');assert.equal(ration.sourceKey,'grain');assert.equal(ration.quantity,60);assert.equal(t.s.regionalFreight.stocks['INDUSTRY-europe-4'].grain,0,'remaining12can fund another domestic canteen, never duplicated');assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.equal(t.s.businesses['treasury:north-city'].cash,north);assert.ok(Math.abs(total(t.s)-before)<1e-6);
 t.service.economy.freightProvider.settle(ration,true);assert.equal(t.s.regionalFreight.stocks['INDUSTRY-europe-4'].grain,60);assert.equal(t.s.businesses['civic-recovery'].inventory,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('a paid licensed carrier physically brings Europe warehouse grain to Hans construction when the main depot is empty',()=>{
 const t=fixture(),countryAccount=id=>id==='hansdrex'?t.s.treasury:t.s.businesses[`treasury:${id}`]||={cash:100000,inventory:0};
 const industry=createIndustrialEconomy({world:()=>t.s,countryAccount,freightProviders:()=>[t.service.economy.freightProvider],interceptMovement:()=>({allowed:true}),regionalDistribution:true});industry.init();
 const d=t.s.internationalEconomy,site=LOCATIONS.find(l=>l.id==='construction');Object.assign(t.f,{x:site.x,z:site.z,hunger:100,urbanTask:{type:'build'}});d.stock.seeds=40;
 t.s.industrialEconomy.rawStock.grain=0;t.s.industrialEconomy.nextRestockAt=Infinity;t.s.regionalFreight.nextDispatchAt=Infinity;t.s.regionalFreight.stocks['INDUSTRY-europe-4']={fabric:0,aggregate:0,grain:72};
 const before=total(t.s);t.service.economy.tick(0,{hour:8});const order=d.orders.find(o=>o.buyerId==='civic-recovery');assert.ok(order);assert.equal(order.sourceLocationId,'INDUSTRY-europe-4');assert.equal(t.s.businesses['civic-recovery'].inventory,0);industry.tick(0,{hour:8});
 const job=t.s.regionalFreight.jobs.find(j=>j.sourceOrderId===order.id);assert.ok(job);const starts=new Map(t.s.regionalFreight.trucks.map(p=>[p.id,{x:p.x,z:p.z}]));let moved=0;
 for(let i=0;i<1800&&!order.paid;i++){t.s.simulationAgeSeconds+=120;industry.tick(120,{hour:8});const truck=t.s.regionalFreight.trucks.find(p=>p.id===job.truckId);if(truck)moved=Math.max(moved,Math.hypot(truck.x-starts.get(truck.id).x,truck.z-starts.get(truck.id).z));if(!order.paid)assert.equal(t.s.businesses['civic-recovery'].inventory,0);}
 assert.equal(order.phase,'complete');assert.ok(moved>100);assert.equal(t.s.businesses['civic-recovery'].inventory,60);assert.equal(t.s.industrialEconomy.rawStock.grain,0);assert.ok(Math.abs(total(t.s)-before)<1e-6);
});

test('hungry emergency harvest labour cannot plant new seeds or operate a cargo truck before eating',()=>{
 const t=fixture(),f=t.f;assert.ok(t.service.economy.applyJob(f));const d=t.s.internationalEconomy,site=LOCATIONS.find(l=>l.id===f.internationalWork.locationId);Object.assign(f,{x:site.x,z:site.z,currentLocationId:site.id,hunger:100});
 for(const b of Object.values(t.s.businesses))if('inventory'in b)b.inventory=0;
 t.s.businesses['treasury:north-city'].cash=0;d.nextDecisionAt=Infinity;d.stock={rice:0,vegetables:0,seeds:20};d.crops=[{crop:'rice',seeds:.01,remaining:.1,plantedAt:-86400,readyAt:0}];
 t.s.simulationAgeSeconds=1800;t.service.economy.tick(1800,{hour:8});assert.equal(d.harvested,.1);assert.equal(d.planted,0);assert.equal(f.hunger,100);assert.equal(f.internationalFreightDuty,undefined);assert.ok(Math.abs(d.stock.seeds-20.01)<1e-9);
});
