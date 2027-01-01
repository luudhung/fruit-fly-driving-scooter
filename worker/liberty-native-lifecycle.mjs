import{activeLibertyVisitors,validateLibertyNativeVisitors,LIBERTY_NATIVE_VISITOR_VERSION}from'./liberty-native-visitors.mjs';
import{validateLibertyNativeAirport}from'./liberty-native-airport.mjs';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export const LIBERTY_NATIVE_LIFECYCLE_VERSION=1;

/** A host may adopt native coordinates only with the exact source adapter and
 * complete resident/save capability. Inspection never repairs or reseeds state. */
export function validateLibertyNativeWorld(world,runtime,{activation=false}={}){
 if(!runtime||typeof runtime.validateCheckpoint!=='function'||!object(world)||!Array.isArray(world.flies))throw Error('Source-native world requires its matching runtime');
 if(!activation){const cap=world.libertyLifecycle;if(!object(cap)||cap.version!==LIBERTY_NATIVE_LIFECYCLE_VERSION||cap.revision!==runtime.revision||runtime.sourceId&&cap.sourceId!==runtime.sourceId||cap.timeScale!==runtime.timeScale||!Number.isFinite(cap.activatedAt)||cap.activatedAt>world.simulationAgeSeconds)throw Error('Source-native world restore awaits host capability rollout');}
 const proof=runtime.validateCheckpoint(world);
 const guests=activeLibertyVisitors(world),guestProof=validateLibertyNativeVisitors(world,runtime);
 validateLibertyNativeAirport(world,runtime);
 if(guestProof&&!activation&&world.libertyLifecycle?.visitorVersion!==LIBERTY_NATIVE_VISITOR_VERSION)throw Error('Source visitor restore awaits host capability rollout');
 if(proof.deferred||proof.residents!==world.flies.filter(f=>f.alive).length)throw Error('Source-native lifecycle awaits all committed resident handovers');
 if(typeof world.worldId!=='string'||!world.worldId||!Number.isInteger(world.mapVersion)||!object(world.housing?.households)||!object(world.businesses)||!object(world.enterprises)||!object(world.bank)||!object(world.treasury)||!object(world.economy)||!object(world.centralBank)||!object(world.weather)||!object(world.libertyFacilities)||!Array.isArray(world.events)||world.ancestors!==undefined&&!object(world.ancestors))throw Error('Incomplete source-native engine checkpoint');
 for(const key of['births','deaths','nextFlyId','nextBrainId','nextEnterpriseId','rngState','eventSeq','foodReserve','totalTransactions'])if(!Number.isFinite(world[key])||world[key]<0)throw Error('Invalid source-native world counter: '+key);
 for(const f of world.flies){
  if(!object(f.brain)||!object(f.brain.memory)||!object(f.brain.dynamic)||!object(f.brain.plasticity)||!object(f.traits)||!Array.isArray(f.friends)||!Array.isArray(f.children))throw Error('Incomplete source-native resident brain/profile');
  for(const key of['money','savings','debt','health','energy','hunger','thirst','bornAtGameYears'])if(!Number.isFinite(f[key]))throw Error('Invalid saved resident value: '+key);
  if(f.alive&&(!object(world.housing.households[f.householdId])||!world.housing.households[f.householdId].members?.includes(f.id)))throw Error('Saved source resident lacks its legal household');
 }
 for(const account of[world.treasury,...Object.values(world.businesses),...Object.values(world.enterprises)])if(!object(account)||!Number.isFinite(account.cash))throw Error('Invalid saved source financial account');
 for(const key of['reserves','loansOutstanding','defaults'])if(!Number.isFinite(world.bank[key]))throw Error('Invalid saved source bank account');
 return guestProof?{...proof,visitors:guests.length}:proof;
}
