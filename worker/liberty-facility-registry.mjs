const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const working=f=>f.alive&&!f.traveling&&!f.onTrain&&!f.onPlane&&!f.sleeping&&/^working|teaching/.test(f.action||'');
const committed=f=>f.traveling||f.onTrain||f.onPlane||f.playerTaxi||f.taxiPassenger||f.cityService||f.urbanTask;

/** Physical source sites, separate from preserved financial/legal contracts.
 * This module assigns no wages, moves no resident and creates no inventory.
 * A shared company/facility has one stable physical branch; ordinary chain
 * employees may have different local branches. Source capacity is an estimated
 * simulation bound, not a claim about licensed occupancy or actual GTA usage. */
export function createLibertyFacilityRegistry({revision,locations,homeFor,canReach,worldScale,contractSites={}}){
 if(!revision||!(locations instanceof Map)||typeof homeFor!=='function'||typeof canReach!=='function'||!(worldScale>0))throw Error('Invalid source facility context');
 const publicSites=[...locations.values()].filter(p=>p.purpose!=='housing');
 if(!object(contractSites)||Object.values(contractSites).some(id=>!locations.has(id)||locations.get(id).purpose==='housing'))throw Error('Invalid fixed source employer aliases');
 const unsafe=new Set(['__proto__','prototype','constructor']);
 const purposes=new Set(['food','shopping','work','leisure','industrial','hotel','service','health','government','transport','education','park','civic']);
 const physicallyAt=(f,p)=>[f.x,f.y,f.z].every(Number.isFinite)&&distance({x:f.x,y:f.y-Number(f.nativeGeography?.groundOffset||0),z:f.z},{x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale})<=3;
 function saved(world){
  const prior=world.libertyFacilities;
  if(prior&&(prior.version!==1||prior.revision!==revision||!object(prior.employment)||!object(prior.groups)||!object(prior.activity)||!object(prior.workSamples)))throw Error('Source facilities revision mismatch');
  return prior||{version:1,revision,employment:{},groups:{},activity:{},workSamples:{},lastSampleAt:null};
 }
 function assign(world,records){
  const previous=saved(world),people=new Map(world.flies.map(f=>[f.id,f])),ids=new Set(),report={assigned:[],unavailable:[],deferred:[]};
  if(!Array.isArray(records)||records.length>world.flies.length)throw Error('Invalid source employment records');
  for(const r of records){const f=people.get(r.residentId);if(!f?.alive||!f.nativeGeography||f.nativeGeography.revision!==revision||ids.has(r.residentId)||unsafe.has(r.residentId)||typeof r.contractId!=='string'||!r.contractId||r.contractId.length>250||unsafe.has(r.contractId)||r.sharedKey!==undefined&&(typeof r.sharedKey!=='string'||!r.sharedKey||r.sharedKey.length>300||unsafe.has(r.sharedKey))||!purposes.has(r.purpose)||typeof r.role!=='string'||!r.role||r.role.length>250||!Number.isFinite(r.priority||0))throw Error('Invalid source employment record');ids.add(r.residentId);}
  const groups=Object.assign(Object.create(null),previous.groups),employment=Object.create(null),occupancy=new Map(),updates=[];
  // Keep established company addresses even as employees change. A later hire
  // cannot move the whole company to their own neighbourhood.
  for(const [key,id]of Object.entries(groups))if(!locations.has(id)||locations.get(id).purpose==='housing'||key.length>300)throw Error('Invalid saved source employer site');
  const ordered=[...records].sort((a,b)=>(b.priority||0)-(a.priority||0)||a.residentId.localeCompare(b.residentId));
  for(const r of ordered){
   const f=people.get(r.residentId),g=f.nativeGeography,home=homeFor(f),old=previous.employment[f.id],compatible=p=>p&&p.purpose===r.purpose&&canReach(home,p);
   if(!home)throw Error('A source employee has no verified home');
   let site=null,reason=null;
   if(old?.contractId===r.contractId&&old.sharedKey===r.sharedKey&&old.physicalId){const p=locations.get(old.physicalId);if(compatible(p)&&(occupancy.get(p.id)||0)<p.capacity)site=p;}
   if(committed(f)&&(!site||g.workContractId!==r.contractId||g.workplaceId!==site.id)){
    if(old){employment[f.id]=old;if(old.physicalId)occupancy.set(old.physicalId,(occupancy.get(old.physicalId)||0)+1);}report.deferred.push(f.id);continue;
   }
   if(r.sharedKey&&groups[r.sharedKey]){site=locations.get(groups[r.sharedKey]);if(!compatible(site))reason='shared-site-is-not-reachable';else if((occupancy.get(site.id)||0)>=site.capacity)reason='source-workplace-is-full';if(reason)site=null;}
   const fixedId=contractSites[r.contractId]||r.contractId;
   if(locations.has(fixedId)){site=locations.get(fixedId);if(!compatible(site))reason='fixed-source-site-is-not-reachable';else if((occupancy.get(site.id)||0)>=site.capacity)reason='source-workplace-is-full';else reason=null;if(reason)site=null;}
   if(!site&&!reason){
    const candidates=publicSites.filter(p=>compatible(p)&&(occupancy.get(p.id)||0)<p.capacity);
    candidates.sort((a,b)=>distance(a,home)-distance(b,home)||(occupancy.get(a.id)||0)-(occupancy.get(b.id)||0)||a.id.localeCompare(b.id));site=candidates[0]||null;if(!site)reason='no-reachable-source-workplace';
   }
   if(site){occupancy.set(site.id,(occupancy.get(site.id)||0)+1);if(r.sharedKey)groups[r.sharedKey]=site.id;report.assigned.push(f.id);}else report.unavailable.push({residentId:f.id,contractId:r.contractId,reason});
   const assignment={contractId:r.contractId,physicalId:site?.id||null,purpose:r.purpose,role:r.role,...(r.sharedKey?{sharedKey:r.sharedKey}:{}),assignedAt:old?.physicalId===site?.id&&old?.contractId===r.contractId?old.assignedAt:Number(world.simulationAgeSeconds||0),...(reason?{reason}:{})};employment[f.id]=assignment;updates.push({g,assignment});
  }
  // Removing/changing a contract while an actor is on a paid/committed trip
  // cannot alter the physical destination under that saved journey.
  for(const f of world.flies){if(!f.alive||!f.nativeGeography||ids.has(f.id))continue;if(committed(f)&&previous.employment[f.id]){employment[f.id]=previous.employment[f.id];report.deferred.push(f.id);}else updates.push({g:f.nativeGeography,assignment:null});}
  for(const{g,assignment:a}of updates){if(a){g.workContractId=a.contractId;g.workplaceId=a.physicalId;}else{delete g.workContractId;delete g.workplaceId;}}
  world.libertyFacilities={...previous,groups,employment};return report;
 }
 function workSite(id,f){const g=f.nativeGeography;if(g.workContractId!==id)return undefined;return g.workplaceId?locations.get(g.workplaceId)||null:null;}
 function recordWork(world,f,seconds,now){
  const registry=saved(world),a=registry.employment[f.id],g=f.nativeGeography;
  if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(now))throw Error('Invalid source work clock');
  if(!a?.physicalId||a.physicalId!==g?.currentId||a.physicalId!==g.workplaceId||!working(f))return 0;
  const prior=registry.workSamples[f.id];if(prior&&prior.at>now)throw Error('Source work clock moved backwards');if(prior?.at===now)return 0;
  const site=locations.get(a.physicalId);if(!site||site.purpose!==a.purpose)throw Error('Source workplace is absent');if(!physicallyAt(f,site))return 0;
  const activity=registry.activity[site.id]||={workSeconds:0,lastWorkAt:null};activity.workSeconds+=seconds;activity.lastWorkAt=now;registry.workSamples[f.id]={at:now,seconds};world.libertyFacilities=registry;return seconds;
 }
 function sample(world,seconds,now){
  const registry=saved(world);if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(now)||registry.lastSampleAt!==null&&now<registry.lastSampleAt)throw Error('Invalid source facility sample clock');if(now===registry.lastSampleAt)return;
  const people=new Map();
  for(const f of world.flies){if(!f.alive||!f.nativeGeography||f.traveling||f.onTrain||f.onPlane)continue;const id=f.nativeGeography.currentId,p=locations.get(id);if(!p)throw Error('Resident is at an absent source facility');if(!physicallyAt(f,p))continue;const list=people.get(id)||[];list.push(f);people.set(id,list);}
  for(const p of publicSites){const present=people.get(p.id)||[],workers=present.filter(f=>working(f)&&registry.employment[f.id]?.physicalId===p.id&&registry.workSamples[f.id]?.at===now&&registry.workSamples[f.id].seconds>0),ids=new Set(workers.map(f=>f.id)),visitors=present.filter(f=>!ids.has(f.id)),activity=registry.activity[p.id]||={workSeconds:0,lastWorkAt:null};activity.workers=workers.map(f=>f.id);activity.visitors=visitors.map(f=>f.id);activity.lastSampleAt=now;}
  registry.lastSampleAt=now;world.libertyFacilities=registry;
 }
 function publicSnapshot(world,clock){const registry=saved(world),hour=clock.hour+clock.minute/60;
  return publicSites.map(p=>{const hours=p.openHours||[0,24],open=hours[0]===0&&hours[1]===24||((hour-hours[0]+24)%24)<((hours[1]-hours[0]+24)%24),a=registry.activity[p.id];return{id:p.id,name:p.name,purpose:p.purpose,district:p.district,openHours:hours,open,capacity:p.capacity,x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale,workers:a?.workers?.length||0,visitors:a?.visitors?.length||0,workSeconds:a?.workSeconds||0,mealsServed:a?.mealsServed||0,goodsSold:a?.goodsSold||0,customerPayments:a?.customerPayments||0,lastSaleAt:a?.lastSaleAt??null};});
 }
 return{assign,workSite,recordWork,sample,publicSnapshot};
}
