import test from'node:test';import assert from'node:assert/strict';
import{freshState,getRawState,setCityProfile,setResidentGeography,migrateResidentGeography,tickFly,gameClock,professionalService,liquidMoneySupply,needsAndActivities,refreshNativeWorkplaces,payAndFinance,simulatePowerGrid,productionAndRetail,sampleNativeFacilities}from'../worker/civilization-engine.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';
import{buildLibertyRoutingTables,createLibertyTableNavigation}from'../worker/liberty-routing-tables.mjs';
function fixture({foodHours=[0,24]}={}){
 setCityProfile('liberty');freshState();const world=getRawState(),f=world.flies.find(f=>f.alive&&!f.traveling&&!f.cityService&&!f.urbanTask&&!f.onTrain&&!f.onPlane&&!f.publicServiceRole);
 Object.assign(f,{bornAtGameYears:-30,ageYears:30,currentLocationId:f.homeId,indoors:true,jobId:'market',jobTitle:'market vendor',wage:4.8,preferredWorkStart:8,preferredWorkHours:8,workMinutesToday:0,hunger:10,thirst:5,energy:100,sleepDebt:0,health:100,illness:null,recoveringEnergy:false,sleeping:false,actionUntil:0,businessId:null,businessEmployeeOf:null,facilityEmployment:null,internationalWork:null,publicServicePayrollManaged:false});
 world.flies=[f];const row=(id,purpose,x,z)=>({id,entranceId:id,name:id,purpose,type:purpose==='housing'?'home':purpose==='food'?'food':'social',x,y:3,z,capacity:2000,openHours:purpose==='food'?foodHours:[0,24]});
 const catalog={version:1,coordinateSpace:'native-y-up',worldScaleApplied:1,locations:[row('H','housing',1000,1000),row('M','food',1000,1100),row('S','shopping',1100,1100),row('P','park',1100,1000),row('C1','health',1100,1120),row('C2','health',1100,1140),row('U','industrial',1100,1160)]};
 const graph={nodes:catalog.locations.map(r=>({...r,modes:['walk']})),edges:[{from:'H',to:'M'},{from:'M',to:'S'},{from:'S',to:'P'},{from:'P',to:'H'},{from:'S',to:'C1'},{from:'C1',to:'C2'},{from:'C2',to:'U'}]},navigation=createLibertyTableNavigation(buildLibertyRoutingTables(graph),{anchorDistance:1,anchorAllowed:(p,n)=>Math.abs(p.x-n.x)<.001&&Math.abs(p.z-n.z)<.001});
 const runtime=createLibertyResidentGeography({catalog,navigation,revision:'1234567890abcdef',logicalPurposes:{market:'food',grocery:'food',bakery:'food',restaurant:'food','corner-shop':'shopping',park:'park','hospital-central':'health',clinic:'health'}});setResidentGeography(runtime);migrateResidentGeography();return{world,f,runtime};
}
function cleanup(){freshState();setResidentGeography(null);setCityProfile('reference');}
function at(world,f,seconds){world.simulationAgeSeconds=seconds;tickFly(f,gameClock());}
test('slower native clock preserves hunger and fatigue per game hour across step partitions',()=>{
 const{f}=fixture();try{
  const initial=structuredClone(f);Object.assign(initial,{traveling:true,hunger:20,thirst:5,energy:80,caffeine:0,sleepDebt:0,health:100});
  const run=step=>{const p=structuredClone(initial);for(let t=0;t<1440;t+=step)needsAndActivities(p,{hour:10,minute:0,day:1},step);return p;};
  const fine=run(15),coarse=run(120);
  for(const key of ['hunger','thirst','energy','sleepDebt'])assert.ok(Math.abs(fine[key]-coarse[key])<1e-9,key+' changed with clock partition');
  assert.ok(Math.abs(fine.hunger-(20+.055*12))<1e-9);assert.ok(Math.abs(fine.energy-(80-.043*12))<1e-9);
  const reference=structuredClone(initial);delete reference.nativeGeography;for(let t=0;t<12;t++)needsAndActivities(reference,{hour:10,minute:0,day:1},15);
  assert.ok(Math.abs(reference.hunger-fine.hunger)<1e-9,'native 24 minutes must equal the former twelve physiology steps');
 }finally{cleanup();}
});
test('a real eight-hour native night restores sleep without accelerated hunger',()=>{
 const{f}=fixture();try{
  Object.assign(f,{currentLocationId:f.homeId,traveling:false,indoors:true,action:'sleeping',hunger:10,thirst:5,caffeine:0,energy:10,sleepDebt:60,health:100});
  for(let t=0;t<8*3600;t+=15)needsAndActivities(f,{hour:(22+Math.floor(t/3600))%24,minute:0,day:1},15);
  assert.equal(f.sleeping,true);assert.ok(Math.abs(f.energy-70)<1e-8);assert.ok(Math.abs(f.sleepDebt-7.2)<1e-8);assert.ok(f.hunger<25,'a sleeping resident must not need repeated meals during one night');
 }finally{cleanup();}
});
test('native death transfers the real estate once without moving a surviving heir or replacing brains',()=>{
 const{world,f}=fixture();try{
  const heir=structuredClone(f);heir.id=f.id+'-heir';heir.brain=structuredClone(f.brain);heir.brain.id+='-heir';heir.money=12;heir.savings=40;world.flies.push(heir);
  Object.assign(f,{partnerId:heir.id,money:123,savings:456,health:0});const supply=liquidMoneySupply(),brain=heir.brain,position=[heir.x,heir.y,heir.z],balance=heir.savings;
  at(world,f,10*3600);assert.equal(f.alive,false);assert.equal(f.estateSettled,true);assert.equal(f.money+f.savings,0);assert.equal(heir.savings,balance+579);assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-6);assert.equal(heir.brain,brain);assert.deepEqual([heir.x,heir.y,heir.z],position);
  at(world,f,10*3600+15);assert.equal(heir.savings,balance+579,'repeated death processing cannot pay twice');
 }finally{cleanup();}
});
test('one actual brain commutes before earning wages, eats at arrival, and walks home to sleep at night',()=>{
 const{world,f}=fixture();try{
  const brain=f.brain,identity=brain.id,contract=[f.jobId,f.housingUnitId],salary=f.salaryLifetime,supply=liquidMoneySupply();
  at(world,f,8*3600);assert.equal(f.traveling,true);assert.equal(f.targetLocationId,'market');assert.equal(f.workMinutesToday,0);assert.ok(f.z>700&&f.z<770);assert.equal(f.brain,brain);assert.ok(brain.decisionCount>0);let arrival=null;
  for(let t=8*3600+world.timeScale;t<16*3600;t+=world.timeScale){at(world,f,t);if(!arrival&&!f.traveling&&f.currentLocationId==='market')arrival=t;if(!arrival)assert.equal(f.workMinutesToday,0);}
  assert.ok(arrival>8*3600);assert.ok(f.workMinutesToday>300&&f.workMinutesToday<480,'commuting time cannot count as work');assert.equal(f.salaryLifetime,salary);f.hunger=90;const inventory=world.businesses.market.inventory;at(world,f,16*3600);assert.ok(f.salaryLifetime>salary);assert.equal(f.lastPaidDay,1);assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-6,'payroll transfers existing funds');
  assert.equal(f.traveling,false);assert.ok(f.hunger<45);assert.equal(world.businesses.market.inventory,inventory-1);assert.equal(f.nativeGeography.currentId,'M');
  Object.assign(f,{energy:45,sleepDebt:35,hunger:10,thirst:5,actionUntil:0});at(world,f,22*3600);assert.equal(f.traveling,true);assert.equal(f.targetLocationId,f.homeId);assert.equal(f.sleeping,false);const departureEnergy=f.energy;let t=22*3600;
  for(let n=0;n<100&&f.traveling;n++){t+=120;at(world,f,t);if(f.traveling)assert.ok(f.energy<=departureEnergy);}
  assert.equal(f.traveling,false);at(world,f,t+120);assert.equal(f.currentLocationId,f.homeId);assert.equal(f.nativeGeography.currentId,'H');assert.equal(f.sleeping,true);assert.equal(f.indoors,true);assert.equal(f.brain.id,identity);assert.deepEqual([f.jobId,f.housingUnitId],contract);
 }finally{cleanup();}
});
test('same legacy hospital label cannot treat a patient in another physical source clinic',()=>{
 const{world,f:doctor}=fixture();try{
  Object.assign(doctor,{jobId:'doctor',currentLocationId:'hospital-central',action:'working as doctor',traveling:false,indoors:true,x:770,y:3,z:784,professionSkills:{medicine:1}});doctor.nativeGeography.currentId='C1';
  const patient=structuredClone(doctor);Object.assign(patient,{id:'PATIENT',jobId:null,health:50,illness:'viral fatigue',action:'seeking care',z:798});patient.nativeGeography.currentId='C2';world.flies.push(patient);
  professionalService(doctor);assert.equal(patient.health,50,'no treatment across different source clinics even only 14 metres apart');patient.nativeGeography.currentId='C1';patient.z=doctor.z;professionalService(doctor);assert.ok(patient.health>50);
 }finally{cleanup();}
});
test('a resident leaves before the shift using actual commute duration and waits on site without earning early wages',()=>{
 const{world,f}=fixture();try{
  Object.assign(world.weather,{precipitation:0,wind:0,lightning:0});
  const start=f.preferredWorkStart*3600,workBefore=f.workMinutesToday,salary=f.salaryLifetime;
  Object.assign(f,{action:'resting at home',actionUntil:start+3600});
  at(world,f,start-600);assert.equal(f.traveling,false);assert.notEqual(f.targetLocationId,'market');
  at(world,f,start-480);assert.equal(f.traveling,true);assert.equal(f.targetLocationId,'market');assert.equal(f.pendingAction,'waiting for work shift');
  for(let t=start-465;t<start;t+=15){at(world,f,t);assert.equal(f.workMinutesToday,workBefore);assert.equal(f.salaryLifetime,salary);}
  assert.equal(f.traveling,false);assert.equal(f.nativeGeography.currentId,'M');assert.equal(f.action,'waiting for work shift');at(world,f,start);assert.ok(f.action.startsWith('working as'));assert.ok(f.workMinutesToday>workBefore);
 }finally{cleanup();}
});
test('actual co-located source treatment bills one payment and expense even across compatible old service aliases',()=>{
 const{world,f:doctor,runtime}=fixture();try{
  const patient=structuredClone(doctor);Object.assign(patient,{id:'PATIENT',jobId:null,money:100,health:50,illness:'viral fatigue',action:'seeking care',currentLocationId:'clinic',traveling:false,indoors:true,professionSkills:{medicine:0}});patient.brain.id='PATIENT-BRAIN';const place=runtime.locationFor('clinic',patient);Object.assign(patient,{x:place.x,y:place.y+.9,z:place.z});patient.nativeGeography.currentId=place.physicalId;
  Object.assign(doctor,{jobId:'doctor',currentLocationId:'hospital-central',action:'working as doctor',traveling:false,indoors:true,x:patient.x,y:patient.y,z:patient.z,professionSkills:{medicine:1}});doctor.nativeGeography.currentId=place.physicalId;world.flies.push(patient);
  const recipient=world.businesses.clinic||world.treasury,before={cash:recipient.cash,expenses:patient.expensesLifetime,transactions:world.totalTransactions};
  needsAndActivities(patient,gameClock(),0);assert.equal(patient.money,100,'zero elapsed treatment cannot bill a visit');
  for(let n=0;n<200&&patient.money===100;n++){world.simulationAgeSeconds+=120;needsAndActivities(patient,gameClock(),120);}
  assert.equal(patient.money,88);assert.equal(patient.expensesLifetime-before.expenses,12);assert.equal(recipient.cash-before.cash,12);assert.equal(world.totalTransactions-before.transactions,1);assert.ok(patient.health>50);
 }finally{cleanup();}
});
test('an idle person already at the verified home door can enter to rest but cannot consume remote store inventory',()=>{
 const{world,f}=fixture();try{
  Object.assign(f,{indoors:false,energy:20,sleepDebt:30,hunger:65,thirst:5,actionUntil:0});const inventory=world.businesses.market.inventory;at(world,f,23*3600);assert.equal(f.traveling,false);assert.equal(f.indoors,true);assert.equal(f.sleeping,true);assert.equal(world.businesses.market.inventory,inventory);assert.ok(f.hunger>=65);
 }finally{cleanup();}
});
test('native public payroll waits for the fractional physical shift end and pays only once from existing funds',()=>{
 const{world,f}=fixture();try{
  Object.assign(f,{preferredWorkStart:8.25,preferredWorkHours:8,publicServicePayrollManaged:true,workMinutesToday:120,financeClockSeconds:15*3600,lastPaidDay:0});const salary=f.salaryLifetime,supply=liquidMoneySupply();world.simulationAgeSeconds=16*3600;payAndFinance(f,gameClock());assert.equal(f.salaryLifetime,salary,'a 16:15 shift must not be paid at 16:00');world.simulationAgeSeconds=16.25*3600;payAndFinance(f,gameClock());assert.ok(f.salaryLifetime>salary);const paid=f.salaryLifetime;payAndFinance(f,gameClock());assert.equal(f.salaryLifetime,paid);assert.equal(f.workMinutesToday,0);assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-6);
 }finally{cleanup();}
});
test('native utilities count source premises and operators physically at the source plant, with no old civic generation',()=>{
 const{world,f,runtime}=fixture();try{
  Object.assign(f,{jobId:'power',jobTitle:'power operator',preferredWorkStart:6,preferredWorkHours:8,gridRosterVersion:1,gridShiftStart:6,currentLocationId:'power',traveling:false,sleeping:false,action:'working as power operator',health:100});refreshNativeWorkplaces();const p=runtime.locationFor('power',f);Object.assign(f,{x:p.x,y:p.y+.9,z:p.z});f.nativeGeography.currentId=p.physicalId;world.simulationAgeSeconds=6*3600;productionAndRetail(f,gameClock(),15);const sites=sampleNativeFacilities();assert.equal(sites.find(s=>s.id==='U').workers,1);simulatePowerGrid(gameClock());assert.equal(world.utilities.powerPlant.onDuty,1);assert.equal(world.utilities.powerPlant.commercialPremises,5);assert.equal(world.utilities.powerPlant.civicGenerationCapacity,0);assert.deepEqual(world.utilities.powerPlant.nationalConnections.hansdrex,{households:1,premises:5});assert.equal(world.utilities.powerPlant.nationalConnections['north-city'].households,0);
  const before=f.workMinutesToday;f.x+=100;world.simulationAgeSeconds=7*3600;productionAndRetail(f,gameClock(),15);assert.equal(f.workMinutesToday,before,'a stale source label cannot earn work from another position');simulatePowerGrid(gameClock());assert.equal(world.utilities.powerPlant.onDuty,0);
 }finally{cleanup();}
});
test('source-named meals consume inventory and transfer finite money only after arriving during opening hours',()=>{
 const{world,f,runtime}=fixture();try{
  Object.assign(f,{currentLocationId:'M',traveling:false,indoors:true,hunger:90,thirst:5,action:'getting a meal'});const p=runtime.locationFor('M',f);Object.assign(f,{x:p.x,y:p.y+.9,z:p.z});f.nativeGeography.currentId='M';
  const before={money:liquidMoneySupply(),stock:world.businesses.market.inventory,balance:f.money};needsAndActivities(f,{hour:12,minute:0,day:1},0);
  assert.equal(world.businesses.market.inventory,before.stock-1);assert.ok(f.hunger<45);assert.equal(world.libertyFacilities.activity.M.mealsServed,1);assert.equal(world.libertyFacilities.activity.M.foodFinanceContractId,'market');assert.ok(Math.abs(liquidMoneySupply()-before.money)<1e-6);assert.ok(f.money<before.balance);
  f.nativeGeography.currentId='S';f.currentLocationId='S';const shop=runtime.locationFor('S',f);Object.assign(f,{x:shop.x,y:shop.y+.9,z:shop.z,hunger:90});const stock=world.businesses.market.inventory;needsAndActivities(f,{hour:12,minute:0,day:1},0);assert.equal(world.businesses.market.inventory,stock,'a clothing/shop site cannot serve an invented restaurant meal');
 }finally{cleanup();}
});
test('a source store transfers existing goods and cash once per shopping interval, never from a remote position',()=>{
 const{world,f,runtime}=fixture();try{
  const p=runtime.locationFor('S',f);Object.assign(f,{currentLocationId:'S',action:'shopping',indoors:true,traveling:false,hunger:10,thirst:5,money:100,x:p.x,y:p.y+.9,z:p.z});f.nativeGeography.currentId='S';const store=world.businesses['corner-shop'],stock=store.inventory,supply=liquidMoneySupply(),price=store.price;
  needsAndActivities(f,{hour:12,minute:0,day:1},0);assert.equal(store.inventory,stock-1);assert.equal(f.money,100-price);assert.equal(f.possessions.generalGoods,1);assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-6);assert.equal(world.libertyFacilities.activity.S.goodsSold,1);assert.equal(runtime.publicFacilities(world,{hour:12,minute:0}).find(p=>p.id==='S').goodsSold,1);
  needsAndActivities(f,{hour:12,minute:0,day:1},0);assert.equal(store.inventory,stock-1,'a repeated frame is not another shopping trip');world.simulationAgeSeconds+=21600;f.x+=100;needsAndActivities(f,{hour:18,minute:0,day:1},0);assert.equal(store.inventory,stock-1,'a stale source address cannot buy remotely');
 }finally{cleanup();}
});
test('a closed source restaurant does not serve an arrival after closing',()=>{
 const{world,f,runtime}=fixture({foodHours:[7,23]});try{
  const p=runtime.locationFor('M',f);Object.assign(f,{currentLocationId:'M',action:'getting a meal',indoors:true,traveling:false,hunger:90,thirst:5,x:p.x,y:p.y+.9,z:p.z});f.nativeGeography.currentId='M';const stock=world.businesses.market.inventory;
  needsAndActivities(f,{hour:23,minute:0,day:1},0);assert.equal(f.hunger,90);assert.equal(world.businesses.market.inventory,stock);assert.equal(runtime.nearby('food',f,{hour:23,minute:0}).length,0);
  needsAndActivities(f,{hour:7,minute:0,day:2},0);assert.ok(f.hunger<45);assert.equal(world.businesses.market.inventory,stock-1);
 }finally{cleanup();}
});
test('commute planning rounds speed downward and reuses a spatial estimate without slowing actual walking',()=>{
 const{f,runtime}=fixture();try{
  const a=runtime.estimate(f,'market',0,{walkingSpeed:2.41}),b=runtime.estimate(f,'market',1800,{walkingSpeed:2.49});assert.equal(a,b);assert.equal(a.conservative,true);assert.ok(a.planningSpeed<=2.41);assert.equal(a.planningSpeed,2.25);
  const z=f.z;assert.equal(runtime.start(f,{id:'market',mode:'walk',action:'getting a meal'},1800,{walkingSpeed:2.49}).started,true);runtime.advance(f,1,2.49);assert.ok(Math.abs(f.z-z-2.49)<1e-8,'actual movement keeps the resident speed');
 }finally{cleanup();}
});
test('a resident who arrived early keeps waiting at the actual workplace until the shift starts',()=>{
 const{world,f,runtime}=fixture();try{
  const p=runtime.locationFor('market',f);Object.assign(f,{currentLocationId:'market',action:'waiting for work shift',traveling:false,indoors:true,hunger:10,thirst:5,energy:100,actionUntil:0,x:p.x,y:p.y+.9,z:p.z});f.nativeGeography.currentId=p.physicalId;
  at(world,f,7*3600);assert.equal(f.traveling,false);assert.equal(f.action,'waiting for work shift');at(world,f,7.5*3600);assert.equal(f.action,'waiting for work shift');assert.equal(f.workMinutesToday,0);at(world,f,8*3600);assert.equal(f.traveling,false);assert.match(f.action,/^working/);assert.ok(f.workMinutesToday>0);
 }finally{cleanup();}
});
