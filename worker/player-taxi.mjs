const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
/** Reserves one existing citizen. Arrival and one payment enter the ordinary
 * authoritative save; neither a second person nor a replacement brain is made. */
export function createPlayerTaxiService({state,location,spend,remember=()=>{},canOffer=()=>false,offerTrip=()=>false}){
 return function command(body){
  const world=state(),now=Number(world.simulationAgeSeconds),driverId=body?.driverId;
  if(typeof driverId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(driverId))return{ok:false,error:'invalid_driver'};
  const accounts=world.playerTaxiAccounts||={},account=accounts[driverId]||={cash:0,trips:0,receipts:[]};
  if(body.action==='account')return{ok:true,account};
  if(body.action==='finish'){const receipt=account.receipts.find(r=>r.rideId===body.rideId&&r.personId===body.personId);if(receipt)return{ok:true,account,fare:receipt.fare,replayed:true};}
  const person=world.flies.find(f=>f.id===body.personId&&f.alive);if(!person)return{ok:false,error:'passenger_unavailable'};
  if(body.action==='reserve'||body.action==='hail'){
   const offered=body.action==='hail'&&!person.traveling,destination=location(body.targetLocationId);
   if(offered&&(!destination||!canOffer(person,destination)))return{ok:false,error:'passenger_unavailable'};
   if(person.playerTaxi&&person.playerTaxi.expiresAt>now||person.onTrain||person.onPlane||person.indoors||person.transitMode==='car'||!offered&&(!person.traveling||!person.targetLocationId||person.targetLocationId===person.currentLocationId))return{ok:false,error:'passenger_unavailable'};
   if(!offered&&body.targetLocationId!==person.targetLocationId)return{ok:false,error:'passenger_destination_changed'};
   if(!finite(body.pickup)||!finite(body.destination)||typeof body.rideId!=='string'||!destination||body.targetLocationId===person.currentLocationId)return{ok:false,error:'invalid_trip'};
   const distance=Math.hypot(body.destination.x-body.pickup.x,body.destination.z-body.pickup.z),fare=Math.round(Math.min(45,4+distance*.004)*100)/100;
   if(Number(person.money)<fare)return{ok:false,error:'passenger_cannot_pay'};
   if(offered&&distance<100)return{ok:false,error:'trip_too_short'};
   if(offered&&!offerTrip(person,body.targetLocationId))return{ok:false,error:'trip_unreachable'};
   person.playerTaxi={rideId:body.rideId,driverId,status:'reserved',pickup:body.pickup,...(finite(body.waiting)?{waiting:body.waiting}:{}),destination:body.destination,targetLocationId:person.targetLocationId,fare,expiresAt:now+120*900};
   remember(person,'taxi_requested',{driverId,destination:person.targetLocationId});return{ok:true,ride:person.playerTaxi,personId:person.id,name:person.name||person.id,account};
  }
  const ride=person.playerTaxi;if(!ride||ride.driverId!==driverId||ride.rideId!==body.rideId)return{ok:false,error:'ride_not_owned'};
  if(body.action==='cancel'){person.playerTaxi=null;remember(person,'taxi_cancelled',{driverId});return{ok:true,account};}
  if(!finite(body.position))return{ok:false,error:'invalid_position'};
  if(body.action==='board'){
   if(ride.status!=='reserved'||Math.hypot(body.position.x-ride.pickup.x,body.position.z-ride.pickup.z)>3.5||Math.abs(body.position.y-ride.pickup.y)>3)return{ok:false,error:'not_at_pickup'};
   ride.status='aboard';ride.boardedAt=now;remember(person,'taxi_boarded',{driverId});return{ok:true,ride,account};
  }
  if(body.action==='finish'){
   if(ride.status!=='aboard'||Math.hypot(body.position.x-ride.destination.x,body.position.z-ride.destination.z)>14||Math.abs(body.position.y-ride.destination.y)>3)return{ok:false,error:'not_at_destination'};
   const destination=location(ride.targetLocationId);if(!destination)return{ok:false,error:'destination_unavailable'};
   if(!spend(person,ride.fare,account))return{ok:false,error:'payment_failed'};
   account.trips++;account.receipts=[...account.receipts,{rideId:ride.rideId,personId:person.id,fare:ride.fare,at:now}].slice(-64);
   person.currentLocationId=ride.targetLocationId;person.x=destination.x;person.z=destination.z;person.y=destination.y||1.1;person.traveling=false;person.onTrain=false;person.indoors=false;person.transitMode='walk';person.routeWaypoints=[];person.routeIndex=0;person.action=person.pendingAction||'arrived by taxi';person.pendingAction=null;person.actionUntil=now+300;person.playerTaxi=null;
   remember(person,'taxi_arrived',{driverId,locationId:person.currentLocationId,fare:ride.fare});return{ok:true,account,fare:ride.fare};
  }
  return{ok:false,error:'unknown_taxi_command'};
 };
}
