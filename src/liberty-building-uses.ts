import type{LibertyEntrance,LibertyPerson}from'./liberty-life-projection.ts';
export type LibertyPurpose='education'|'housing'|'food'|'shopping'|'work'|'leisure'|'industrial'|'hotel'|'service'|'health'|'government'|'transport'|'park'|'civic'|'scenery';
export type LibertyBuildingUse={id:string;entranceId:string|null;district:string|null;visitable:boolean;purposes:LibertyPurpose[];assignment:string;capacity?:number;openHours:[number,number]};
export type LibertyBuildingUses={version:1;coordinateSpace:'native-y-up';worldScaleApplied:1;logicalPurposes?:Record<string,LibertyPurpose>;buildings:LibertyBuildingUse[];places:Array<{id:string;name:string;purpose:LibertyPurpose;buildingId?:string;source:string;match?:{ambiguous:boolean}}>};
const purposes=new Set(['education','housing','food','shopping','work','leisure','industrial','hotel','service','health','government','transport','park','civic','scenery']);
export function parseLibertyBuildingUses(value:unknown):LibertyBuildingUses{
 const d=value as LibertyBuildingUses;
 if(!d||d.version!==1||d.coordinateSpace!=='native-y-up'||d.worldScaleApplied!==1||!Array.isArray(d.buildings)||d.buildings.length>20000||!Array.isArray(d.places)||d.places.length>20000)throw Error('Invalid Liberty building uses');
 if(d.logicalPurposes&&(Object.keys(d.logicalPurposes).length>100000||Object.values(d.logicalPurposes).some(p=>!purposes.has(p))))throw Error('Invalid compatibility purpose');
 const ids=new Set<string>();for(const b of d.buildings){if(!b.id||ids.has(b.id)||typeof b.visitable!=='boolean'||!Array.isArray(b.purposes)||!b.purposes.length||b.purposes.some(p=>!purposes.has(p))||!Array.isArray(b.openHours)||b.openHours.length!==2||!b.openHours.every(h=>Number.isFinite(h)&&h>=0&&h<=24)||b.visitable&&!b.entranceId)throw Error('Invalid Liberty building use');ids.add(b.id);}
 for(const p of d.places)if(!p.id||typeof p.name!=='string'||!purposes.has(p.purpose)||p.buildingId&&!ids.has(p.buildingId))throw Error('Invalid Liberty place');
 return d;
}
const hash=(text:string)=>{let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
export function libertyLocationPurpose(id:string,type=''):LibertyPurpose|null{
 const s=(id+' '+type).toLowerCase();
 if(/home|housing|residen|apartment/.test(s))return'housing';
 if(/hospital|clinic|medical|wellness/.test(s))return'health';
 if(/police|fire-station|prison|airport|stadium|cargo|harbor|harbour/.test(s))return null; // explicit source service bindings win
 if(/cafe|bakery|restaurant|diner|tea-house|noodle|food/.test(s))return'food';
 if(/market|grocery|corner-shop|storefront|shopping|store/.test(s))return'shopping';
 if(/school|university|college|education/.test(s))return'education';
 if(/office|library|job|country-work/.test(s))return'work';
 if(/production|industrial|factory/.test(s))return'industrial';
 if(/gym|arcade|music|nightclub|park|recreation/.test(s))return'leisure';
 return null;
}
/** Physical destinations for existing logical schedules. Owns no residents,
 * needs, finances, jobs, clock or save schema. No new/decorative people. */
export class LibertyBuildingDirectory{
 private readonly physicalPlaces=new Map<string,LibertyEntrance>();
 private readonly physicalHomes=new Map<string,LibertyEntrance>();
 private readonly pools=new Map<LibertyPurpose,LibertyEntrance[]>();
 private readonly homes=new Map<string,LibertyEntrance>();private readonly branches=new Map<string,LibertyEntrance>();
 private readonly logical:Readonly<Record<string,LibertyPurpose|null>>;
 readonly data:LibertyBuildingUses;
 constructor(data:LibertyBuildingUses,entrances:readonly LibertyEntrance[],logical:Readonly<Record<string,LibertyPurpose|null>>={}){
  this.data=parseLibertyBuildingUses(data);this.logical={...data.logicalPurposes,...logical};const byId=new Map(entrances.map(e=>[e.id,e]));
  for(const b of this.data.buildings){if(!b.visitable)continue;const e=byId.get(b.entranceId!);if(!e)throw Error('Unknown registry entrance '+b.entranceId);for(const purpose of b.purposes){const id='LC:'+b.id+':'+purpose;this.physicalPlaces.set(id,e);if(purpose==='housing'){this.physicalHomes.set(id,e);this.physicalHomes.set(b.id,e);this.physicalHomes.set(e.id,e);}const pool=this.pools.get(purpose)||[];if(!pool.some(x=>x.id===e.id))pool.push(e);this.pools.set(purpose,pool);}}
  for(const pool of this.pools.values())pool.sort((a,b)=>a.id.localeCompare(b.id));
 }
 handles(logicalId:string,person:LibertyPerson){return this.physicalPlaces.has(logicalId)||logicalId===(person.housingUnitId||person.homeId||'resident-home:'+person.id)||logicalId===person.homeId||logicalId==='resident-home:'+person.id||Boolean(this.logical[logicalId]??libertyLocationPurpose(logicalId));}
 resolve(logicalId:string,person:LibertyPerson):LibertyEntrance|null{
  const physical=this.physicalPlaces.get(logicalId);if(physical)return physical;
  const homeId=person.housingUnitId||person.homeId||'resident-home:'+person.id;
  let home=this.physicalHomes.get(homeId)||this.homes.get(homeId);if(!home){const pool=this.pools.get('housing')||[];if(!pool.length)return null;home=pool[hash(homeId)%pool.length];this.homes.set(homeId,home);}
  if(logicalId===homeId||logicalId===person.homeId||logicalId==='resident-home:'+person.id)return home;
  const purpose=this.logical[logicalId]??libertyLocationPurpose(logicalId);if(!purpose||purpose==='housing')return null;
  const key=logicalId+'@'+home.id,old=this.branches.get(key);if(old)return old;
  const candidates=(this.pools.get(purpose)||[]).filter(e=>e.id!==home!.id&&e.walkAccessVerified!==false&&e.walkComponent&&e.walkComponent===home!.walkComponent);
  // Keep the real connected access constraints: never silently route across
  // water or through a house merely to populate a destination.
  if(!candidates.length)return null;
  candidates.sort((a,b)=>Math.hypot(a.x-home!.x,a.z-home!.z)-Math.hypot(b.x-home!.x,b.z-home!.z)||a.id.localeCompare(b.id));
  const branch=candidates[hash(key)%Math.min(candidates.length,5)];this.branches.set(key,branch);return branch;
 }
}
