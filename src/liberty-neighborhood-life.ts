import type {LibertyEntrance,LibertyPerson} from './liberty-life-projection.ts';
const hash=(text:string)=>{let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
/** Stable households across all five boroughs, using doors on substantial
 * connected street networks rather than the handful of specially named homes. */
export class LibertyNeighborhoodLife{
 private readonly districts=new Map<string,LibertyEntrance[]>();
 private readonly homes=new Map<string,LibertyEntrance>();
 private readonly branches=new Map<string,LibertyEntrance>();
 private readonly local=new Set<string>();
 constructor(entries:readonly LibertyEntrance[],localFacilities:readonly string[]=[]){
  this.local=new Set(localFacilities);
  for(const e of entries)if(e.district&&(e.walkComponentSize??0)>1000&&!/bridge|brdg|brg_|ramp|road|rail|track|tunnel|ground|terrain|seawall|pillar|fence|kerb/i.test(e.id)){const pool=this.districts.get(e.district)||[];pool.push(e);this.districts.set(e.district,pool);}
 }
 resolve(logicalId:string,person:LibertyPerson){
  if(!this.districts.size)return null;
  const homeId=person.housingUnitId||person.homeId||'resident-home:'+person.id;
  let home=this.homes.get(homeId);
  if(!home){const names=[...this.districts.keys()].sort(),district=names[hash(homeId)%names.length],pool=this.districts.get(district)!,drive=pool.filter(e=>e.carAccess&&(e.carComponentSize??0)>1000),available=drive.length?drive:pool;home=available[hash(homeId+'-door')%available.length];this.homes.set(homeId,home);}
  if(logicalId===homeId||logicalId===person.homeId||/^(?:resident-home:)/.test(logicalId))return home;
  if(!this.local.has(logicalId)&&!/^CIVIC-SITE|^URBAN-|^NORTH-FARM-FIELD/i.test(logicalId))return null;
  const key=logicalId+'@'+home.district+':'+home.walkComponent+':'+(home.carComponent||'walk')+':'+Math.floor(home.x/240)+','+Math.floor(home.z/240);let branch=this.branches.get(key);if(branch)return branch;
  const walkPool=this.districts.get(home.district!)!.filter(e=>e.walkComponent===home!.walkComponent&&e.id!==home!.id),drivePool=home.carComponent?walkPool.filter(e=>e.carComponent===home!.carComponent):[];
  const pool=(drivePool.length?drivePool:walkPool).sort((a,b)=>Math.hypot(a.x-home!.x,a.z-home!.z)-Math.hypot(b.x-home!.x,b.z-home!.z)).slice(0,30);
  if(!pool.length)return home;
  branch=pool[hash(key)%pool.length];this.branches.set(key,branch);return branch;
 }
}
