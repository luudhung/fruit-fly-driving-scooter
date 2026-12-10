import type {LibertyEntrance,LibertyPerson,LibertyPosition} from './liberty-life-projection.ts';
const distance=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.z-b.z);
const hash=(text:string)=>{let h=0;for(const c of text)h=Math.imul(h,31)+c.charCodeAt(0)|0;return h>>>0;};
export type LibertyTaxiOpportunity={person:LibertyPerson;pickup:LibertyPosition;destination:LibertyEntrance;targetLocationId:string;offer:boolean};
/** Demand is requested only while the player is accepting fares. Every offer
 * refers to an existing, solvent adult and a real destination. */
export function libertyTaxiOpportunities(options:{people:readonly LibertyPerson[];origin:LibertyPosition;pose:(id:string)=>LibertyPosition&{visible?:boolean}|null;entrance:(id:string,person:LibertyPerson)=>LibertyEntrance|null;facilities:readonly {id:string;type:string}[];rotation:number}){
 const allowed=new Set(options.facilities.map(l=>l.id));
 const choices=options.people.filter(p=>p.alive!==false&&!p.indoors&&!p.sleeping&&!p.onPlane&&!p.onTrain&&!p.playerTaxi&&p.transitMode!=='car'&&Number(p.money)>5&&Number(p.ageYears??30)>=18).map(person=>({person,pose:options.pose(person.id)})).filter(p=>p.pose&&p.pose.visible!==false).sort((a,b)=>distance(options.origin,a.pose!)-distance(options.origin,b.pose!)).slice(0,32),result:LibertyTaxiOpportunity[]=[];
 for(const {person,pose}of choices){
  const moving=Boolean(person.traveling&&person.targetLocationId&&person.targetLocationId!==person.currentLocationId);
  if(moving&&!allowed.has(person.targetLocationId!))continue;
  if(!moving&&(person.illness||person.recoveringEnergy||Number(person.health??100)<60||Number(person.energy??100)<30||/working|teaching|managing|recover|rest|sleep|detain|shelter|care|duty/i.test(person.action||'')))continue;
  const facilities=moving?[person.targetLocationId!]:options.facilities.filter(l=>['social','food','shop','shopping','nightlife','park'].includes(l.type)&&!/(?:f1|formula|north-grand|hawaii|island-|prison|airport)/i.test(l.id)&&l.id!==person.currentLocationId).map(l=>l.id);
  const rotate=hash(person.id+options.rotation)%Math.max(1,facilities.length),ranked=[];
  for(let n=0;n<facilities.length;n++){const id=facilities[(rotate+n)%facilities.length],destination=options.entrance(id,person);if(!destination)continue;const length=distance(pose!,destination),fare=Math.min(45,4+length*.004);if(length<(moving?60:180)||length>4500||Number(person.money)<fare)continue;ranked.push({person,pickup:{x:pose!.x,y:pose!.y,z:pose!.z},destination,targetLocationId:id,offer:!moving});if(ranked.length===3)break;}
  result.push(...ranked);
 }
 return result;
}
