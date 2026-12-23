import publicWalks from'./generated/liberty-public-walks.json' with{type:'json'};
import type{VisitorAircraft}from'../worker/visitor-aviation.mjs';
import type{FrancisAirport}from'./liberty-airport-layout.ts';
import source from'./generated/liberty-session-sites.json' with{type:'json'};
import{LibertySessionTourism,type TouristPlace}from'./liberty-session-tourism.ts';
import type{LibertyEntrance,LibertyPerson,LibertyPosition,LibertyTaxiRide}from'./liberty-life-projection.ts';
const distance=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=(p:any):p is LibertyPosition=>p&&[p.x,p.y,p.z].every(Number.isFinite);
type Account={cash:number;trips:number;receipts:Array<{rideId:string;personId:string;fare:number}>};
/** A bounded session cohort. Canonical snapshots, brains and saved finances are
 * never edited. Every guest keeps one independent mind until their departure. */
export class LibertyOnlineVisitors{
 readonly tourism:LibertySessionTourism;
 readonly places:TouristPlace[];
 readonly addresses:TouristPlace[];readonly publicEntrances:LibertyEntrance[]=[];
 readonly sessionId=crypto.randomUUID();
 private readonly flightsById=new Map<string,{flight:VisitorAircraft;arrived:boolean;departed:boolean;released:number}>();
 private readonly arrivalQueue:Array<{id:string;at:number}>=[];
 private flightSerial=0;private nextFlight=0;private timeScale=120;private readonly airport:FrancisAirport;
 private readonly accounts=new Map<string,Account>();
 private realNow=-1;private gameNow:number;private nextSync=-Infinity;
 private readonly sources=new Map<string,TouristPlace>();
 private current:LibertyPerson[]=[];
 private closed=false;
 constructor(options:{release:string;worldScale:number;timeScale:number;airport:FrancisAirport;entrances:readonly LibertyEntrance[];residents:number;persistentVisitors:number;gameNow:number;publicStanding?:(p:LibertyPosition)=>boolean;routeStatus:(a:LibertyPosition,b:LibertyPosition,mode:'walk'|'car')=>string}){
  if(source.release!==options.release)throw Error('Visitor addresses belong to another map release');this.gameNow=options.gameNow;this.timeScale=options.timeScale;this.airport=options.airport;
  const entrances=new Map(options.entrances.map(e=>[e.id,e])),scale=options.worldScale;
  this.addresses=source.sites.flatMap(row=>{const e=entrances.get(row.entranceId);if(!e||e.walkAccessVerified!==true||distance(e,{x:row.x*scale,y:row.y*scale,z:row.z*scale})>.02)return[];
   const radius=Math.hypot(row.x-1110.226,row.z-1508.947),hotspot:TouristPlace['hotspot']=radius<340?'times-square':row.district==='algonquin'&&row.z>1750?'downtown':row.district==='algonquin'?'midtown':'neighborhood';
   return[{...row,x:e.x,y:e.y,z:e.z,purpose:row.purpose as TouristPlace['purpose'],openHours:row.openHours as[number,number],walkComponent:e.walkComponent,carComponent:e.carComponent,carAccess:e.carAccess,hotspot}];
  });
  // Existing source terminal frontages, not apron coordinates or a metro stop.
  for(const id of['ap_term_em_01.model.001','ap_term_em_02.model.001','am_ap_termwing.model.001']){
   const e=entrances.get(id);if(e?.walkAccessVerified===true&&e.carAccess)this.addresses.push({...e,id:'LC:AIRPORT:'+id,entranceId:e.id,name:'Francis Airport · cửa ga',purpose:'transport',district:'dukes',capacity:300,openHours:[0,24],airportTerminal:true,hotspot:'airport'});
  }
  if(publicWalks.release!==options.release)throw Error('Public sidewalk points belong to another map release');
  for(const row of publicWalks.points){const p={...row,x:row.x*scale,y:row.y*scale,z:row.z*scale,carAccess:row.carAccess?{x:row.carAccess.x*scale,y:row.carAccess.y*scale,z:row.carAccess.z*scale}:null};if(options.publicStanding&&!options.publicStanding(p))continue;const e:LibertyEntrance={...p,id:row.entranceId,walkAccessVerified:true};this.publicEntrances.push(e);this.addresses.push({...p,purpose:row.purpose as TouristPlace['purpose'],hotspot:row.hotspot as TouristPlace['hotspot'],openHours:[0,24]});}
  this.places=this.addresses.filter(p=>['food','shopping','leisure','hotel','park','scenery'].includes(p.purpose)||p.airportTerminal);
  for(const p of this.addresses)this.sources.set(p.id,p);
  this.tourism=new LibertySessionTourism({sessionId:this.sessionId,places:this.places,residents:options.residents,persistentVisitors:options.persistentVisitors,gameNow:options.gameNow,timeScale:this.timeScale,canTravel:(a,b,mode)=>{
   if(mode==='walk'&&(!a.walkComponent||a.walkComponent!==b.walkComponent))return false;
   if(mode==='car'&&(!a.carAccess||!b.carAccess))return false;
   return options.routeStatus(mode==='car'?a.carAccess!:a,mode==='car'?b.carAccess!:b,mode)!=='unreachable';
  }});
  const incoming=this.airport.stands.length?Math.min(96,this.tourism.presence.admission().availableSeats):0;this.tourism.open(this.tourism.presence.admission().availableSeats-incoming);for(let n=0;n<Math.ceil(incoming/24);n++)this.addFlight(options.gameNow+(n*25-35)*this.timeScale,Math.min(24,incoming-n*24));this.nextFlight=options.gameNow+100*this.timeScale;for(const g of this.tourism.presence.guests.values())if(this.place(g.currentLocationId||'')?.airportTerminal){g.action='waiting for a taxi outside Francis Airport';g.actionUntil=this.gameNow+120*this.timeScale;}this.current=this.tourism.snapshot();
 }
 private addFlight(inboundAt:number,count:number){
  if(!this.airport.stands.length)return;const serial=++this.flightSerial,id='SVIS-FLIGHT:'+this.sessionId+':'+serial,runway=this.airport.runways[(serial-1)%this.airport.runways.length],stands=this.airport.stands.filter(s=>s.runwayId===runway.id),stand=stands[Math.floor((serial-1)/2)%stands.length]||this.airport.stands[0];
  if(count&&!this.tourism.presence.reserveArrival(id,count))count=0;
  const parkedAt=inboundAt+43*this.timeScale,flight:VisitorAircraft={id,standId:stand.id,runwayId:stand.runwayId,sector:'online-visitors',direction:1,inboundAt,parkedAt,outboundAt:parkedAt+45*this.timeScale,exitAt:parkedAt+90*this.timeScale,arrivingGuests:count,passengerIds:[],kind:'passenger'};
  this.flightsById.set(id,{flight,arrived:!count,departed:false,released:0});
 }
 get clock(){return this.gameNow;}
 get flights(){return[...this.flightsById.values()].map(p=>p.flight);}
 updateFlights(states:ReadonlyMap<string,{parkedAt:number;outboundAt:number|null;exitAt:number|null}>,gameNow:number){
  for(const row of this.flightsById.values()){
   const state=states.get(row.flight.id);if(!state)continue;
   if(!row.arrived&&gameNow>=state.parkedAt+8*this.timeScale){const terminal=this.places.filter(p=>p.airportTerminal)[this.flightSerial%Math.max(1,this.places.filter(p=>p.airportTerminal).length)];
    if(terminal){const arrivals=this.tourism.presence.landArrival(row.flight.id,terminal);if(arrivals.length){row.arrived=true;row.flight.arrivalPassengerIds=arrivals.map(g=>g.id);for(let i=0;i<arrivals.length;i++){const g=arrivals[i];g.onPlane=true;g.indoors=true;g.phase='terminal-arrival';g.action='walking through Francis Airport arrivals';this.arrivalQueue.push({id:g.id,at:gameNow+i*.65*this.timeScale});}}}
   }
   if(state.outboundAt!==null&&gameNow>=state.outboundAt-10*this.timeScale&&gameNow<state.outboundAt){for(const g of this.tourism.presence.guests.values())if(g.phase==='waiting-departure'&&!g.playerTaxi&&(row.flight.passengerIds?.length||0)<24&&this.place(g.currentLocationId||'')?.airportTerminal){this.tourism.presence.board(g.id,row.flight.id);row.flight.passengerIds!.push(g.id);}}
   if(!row.departed&&state.exitAt!==null&&gameNow>=state.exitAt){this.tourism.presence.completeDeparture(row.flight.id);row.departed=true;}
   if(row.departed&&row.arrived&&state.exitAt!==null&&gameNow>state.exitAt+120*this.timeScale)this.flightsById.delete(row.flight.id);
  }
  for(let i=this.arrivalQueue.length-1;i>=0;i--){const event=this.arrivalQueue[i];if(gameNow<event.at)continue;const g=this.person(event.id);if(g){g.onPlane=false;g.indoors=false;g.phase='visiting';g.action='waiting for a taxi outside Francis Airport';g.actionUntil=gameNow+120*this.timeScale;}this.arrivalQueue.splice(i,1);}
  if(gameNow>=this.nextFlight&&this.flightsById.size<8){const count=Math.min(24,this.tourism.presence.admission().availableSeats);this.addFlight(gameNow,count);this.nextFlight=gameNow+25*this.timeScale;}
 }
 census(residents:number,persistentVisitors:number){this.tourism.census(residents,persistentVisitors);}
 tick(realNow:number,gameNow:number){
  if(this.closed||realNow<this.nextSync)return false;const elapsed=this.realNow>=0?Math.max(0,Math.min(2000,realNow-this.realNow))/1000:0;this.realNow=realNow;this.gameNow+=elapsed*this.timeScale;this.nextSync=realNow+500;
  this.tourism.tick(this.gameNow,192);this.current=this.tourism.snapshot().map(p=>({...p,sessionGameNow:this.gameNow,sessionWallAt:realNow,sessionTimeScale:this.timeScale}));return true;
 }
 snapshot(){return this.current;}
 person(id:string){return this.tourism.presence.guests.get(id)||null;}
 place(id:string){return this.sources.get(id)||null;}
 progress(id:string,pose:{status:string;entrance?:LibertyEntrance|null;x:number;y:number;z:number}){const g=this.person(id);if(g&&!g.playerTaxi&&finite(pose)){g.x=pose.x;g.y=pose.y;g.z=pose.z;}this.tourism.progress(id,{status:pose.status,entranceId:pose.entrance?.id,position:pose});}
 taxi(body:Record<string,any>){
  const id=body.driverId;if(typeof id!=='string'||!id)return{ok:false};const account=this.accounts.get(id)||{cash:0,trips:0,receipts:[]};this.accounts.set(id,account);
  if(body.action==='account')return{ok:true,account};
  if(body.action==='finish'){const prior=account.receipts.find(r=>r.rideId===body.rideId&&r.personId===body.personId);if(prior)return{ok:true,account,fare:prior.fare,replayed:true};}
  const g=this.person(body.personId);if(!g||g.onPlane)return{ok:false};
  if(body.action==='reserve'||body.action==='hail'){
   const p=this.place(body.targetLocationId),origin=this.place(g.currentLocationId||'');if(!p||!origin||g.playerTaxi||g.indoors||g.transitMode==='car'||p.id===origin.id||!finite(body.pickup)||!finite(body.destination)||!finite(body.waiting)||distance(body.waiting,finite(g)?g:origin)>3.5||distance(body.pickup,body.waiting)>20||distance(body.destination,p.carAccess||p)>3||typeof body.rideId!=='string')return{ok:false};
   const fare=Math.round(Math.min(45,4+Math.hypot(body.destination.x-body.pickup.x,body.destination.z-body.pickup.z)*.004)*100)/100;if(g.money<fare)return{ok:false};
   const ride:LibertyTaxiRide={rideId:body.rideId,driverId:id,status:'reserved',pickup:body.pickup,waiting:body.waiting,destination:body.destination,targetLocationId:p.id,fare,expiresAt:this.gameNow+24*3600};g.playerTaxi=ride;g.targetLocationId=p.id;g.traveling=true;g.phase='taxi';g.action='waiting for a taxi to '+p.name;g.transitMode='walk';return{ok:true,ride,account,name:g.name,personId:g.id};
  }
  const ride=g.playerTaxi;if(!ride||ride.driverId!==id||ride.rideId!==body.rideId)return{ok:false};
  if(body.action==='cancel'){g.playerTaxi=null;g.traveling=false;g.targetLocationId=g.currentLocationId;g.actionUntil=this.gameNow+120;return{ok:true,account};}
  if(!finite(body.position))return{ok:false};
  if(body.action==='board'){if(ride.status!=='reserved'||distance(body.position,ride.pickup)>3.5)return{ok:false};ride.status='aboard';g.action='riding a taxi';return{ok:true,ride,account};}
  if(body.action==='finish'){
   if(ride.status!=='aboard'||distance(body.position,ride.destination)>14||g.money<ride.fare)return{ok:false};
   g.money-=ride.fare;g.expenses+=ride.fare;account.cash+=ride.fare;account.trips++;account.receipts.push({rideId:ride.rideId,personId:g.id,fare:ride.fare});if(account.receipts.length>64)account.receipts.shift();
   g.playerTaxi=null;g.transitMode='walk';const p=this.place(ride.targetLocationId)!;
   // The existing taxi controller animates the curb-to-door exit. Arrival and
   // purchases wait for that physical walk instead of charging at the curb.
   g.phase='travelling';g.action='walking from taxi to '+p.name;g.targetLocationId=p.id;g.traveling=true;return{ok:true,account,fare:ride.fare};
  }
  return{ok:false};
 }
 get stats(){return{...this.tourism.stats(),taxiCash:[...this.accounts.values()].reduce((n,a)=>n+a.cash,0),taxiTrips:[...this.accounts.values()].reduce((n,a)=>n+a.trips,0),sourceAddresses:this.addresses.length,namedAddresses:source.sites.filter(p=>'namedPlaces'in p).length,phase:'active'};}
 close(){if(this.closed)return;this.closed=true;this.tourism.close();this.current=[];}
}
