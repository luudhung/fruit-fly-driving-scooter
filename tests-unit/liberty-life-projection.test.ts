import{libertyCarsOverlap}from'../src/liberty-traffic-clearance.ts';
import test from 'node:test';import assert from 'node:assert/strict';
import {LibertyLifeProjection,type LibertyEntrance,type LibertyPosition} from '../src/liberty-life-projection.ts';
const entrances:LibertyEntrance[]=[{id:'A',x:0,y:2,z:0,kind:'apartment',countryId:'hansdrex'},{id:'B',x:10,y:3,z:10,kind:'shop',countryId:'hansdrex'},{id:'C',x:25,y:3,z:10,kind:'apartment',countryId:'north-city'}];
const navigation={route:(a:LibertyPosition,b:LibertyPosition)=>[{x:a.x,y:a.y,z:a.z},{x:0,y:3,z:10},{x:b.x,y:b.y,z:b.z}]};
const person={id:'RESIDENT',alive:true,housingUnitId:'HOME',currentLocationId:'HOME',targetLocationId:'SHOP',traveling:false,indoors:false,residencyCountryId:'hansdrex',money:91,brain:{id:'BRAIN-UNCHANGED'}};
const fixture=()=>new LibertyLifeProjection({entrances,navigation,bindings:{HOME:'A',SHOP:'B'}});
test('source-native snapshots render their actual saved position and never start a second visual journey',()=>{
 let routes=0;const p=new LibertyLifeProjection({entrances,navigation:{route:()=>{routes++;throw Error('Native residents must not be routed again');}}});
 const nativeGeography={version:1 as const,revision:'1234567890abcdef',worldScale:.7,groundOffset:.9,homeId:'LC:home:housing',homeEntranceId:'A',homeUnitId:'LC:home:unit:1',currentId:'LC:home:housing',currentEntranceId:'A',targetId:'LC:shop:food',targetEntranceId:'B',heading:1.2};
 const resident={...person,x:4.25,y:6.3,z:9.75,traveling:true,nativeGeography},before=JSON.stringify(resident),at=p.project(resident,0),later=p.project(resident,1000000);
 assert.deepEqual(later,at);assert.deepEqual([at.x,at.y,at.z],[4.25,5.3999999999999995,9.75]);assert.equal(at.status,'travelling');assert.equal(at.home?.id,'A');assert.equal(at.entrance?.id,'B');assert.equal(at.heading,1.2);assert.equal(routes,0);assert.equal(JSON.stringify(resident),before);
 const arrived=p.project({...resident,traveling:false,indoors:true,nativeGeography:{...nativeGeography,currentId:nativeGeography.targetId,currentEntranceId:'B',targetId:null,targetEntranceId:null}},1000001);assert.equal(arrived.status,'at-building');assert.equal(arrived.visible,false);assert.equal(arrived.x,resident.x);
 const invalid=p.project({...resident,x:NaN},1000002);assert.equal(invalid.status,'unmapped');assert.equal(invalid.visible,false);
});

test('canonical people keep identity and private state while projected paths use real imported street turns',()=>{
 const p=fixture(),resident={...person,traveling:true,motion:{speed:1}},before=JSON.stringify(resident),start=p.project(resident,1000),later=p.project(resident,2200);
 assert.equal(start.id,resident.id);assert.equal(start.x,0);assert.equal(start.z,0);assert.equal(later.status,'travelling');assert.ok(later.z>9&&later.x<2,'the traveller follows the corner rather than cutting diagonally through a building');assert.equal(JSON.stringify(resident),before);
 const home=p.project({...resident,traveling:false,currentLocationId:'SHOP'},5000);assert.deepEqual([home.x,home.y,home.z],[10,3,10]);assert.equal(home.id,resident.id);assert.equal(home.home?.id,'A');
});

test('camera absence does not restart an existing traveller and every imported entrance remains available',()=>{
 const p=fixture(),resident={...person,traveling:true,motion:{speed:1}};p.project(resident,1000);const after=p.project(resident,3000),again=p.project(resident,3000);assert.deepEqual(after,again);assert.ok(after.x>0);assert.equal(p.entrances.length,3);
 const second=fixture();assert.equal(p.entranceFor('NEW-HOME',person)?.id,second.entranceFor('NEW-HOME',person)?.id);assert.equal(p.entranceFor('NORTH-HOME',{...person,residencyCountryId:'north-city'})?.id,'C');
});

test('unreachable destination never teleports a living person across disconnected shores',()=>{
 const p=new LibertyLifeProjection({entrances,navigation:{route:()=>[]},bindings:{HOME:'A',SHOP:'C'}}),result=p.project({...person,traveling:true},1000);assert.equal(result.status,'unreachable');assert.deepEqual([result.x,result.y,result.z],[0,2,0]);
 const inside=p.project({...person,indoors:true},2000);assert.equal(inside.visible,false);assert.equal(inside.indoors,true);
});


test('a blocked trip waits without using the camera refresh to renew or advance its itinerary',()=>{
 const p=fixture(),resident={...person,traveling:true,motion:{speed:1,blocked:false}};p.project(resident,1000);const blocked=p.project({...resident,motion:{...resident.motion,blocked:true}},1500),still=p.project({...resident,motion:{...resident.motion,blocked:true}},5000);assert.deepEqual([still.x,still.y,still.z],[blocked.x,blocked.y,blocked.z]);const resumed=p.project(resident,5000);assert.deepEqual([resumed.x,resumed.y,resumed.z],[blocked.x,blocked.y,blocked.z]);assert.ok(p.project(resident,5100).z>resumed.z);
});


test('canonical arrival indoors cannot teleport or hide a traveller before the imported route finishes',()=>{
 const p=fixture(),resident={...person,traveling:true,motion:{speed:1}},before=JSON.stringify(resident);
 p.project(resident,1000);const during=p.project({...resident,traveling:false,indoors:true,currentLocationId:'SHOP'},1500);
 assert.equal(during.status,'travelling');assert.equal(during.visible,true);assert.equal(during.indoors,false);assert.ok(during.z>0&&during.z<10);assert.equal(during.x,0);
 const arrived=p.project({...resident,traveling:false,indoors:true,currentLocationId:'SHOP'},5000);
 assert.equal(arrived.status,'at-building');assert.equal(arrived.visible,false);assert.equal(arrived.indoors,true);assert.deepEqual([arrived.x,arrived.y,arrived.z],[10,3,10]);assert.equal(JSON.stringify(resident),before);
});

test('a changed canonical goal completes the existing physical leg then departs from its actual destination',()=>{
 const p=new LibertyLifeProjection({entrances,navigation,bindings:{HOME:'A',SHOP:'B',NEXT:'C'}}),resident={...person,traveling:true,motion:{speed:1}};
 p.project(resident,1000);const first=p.project(resident,1500),changed=p.project({...resident,targetLocationId:'NEXT'},1500);
 assert.deepEqual([changed.x,changed.y,changed.z],[first.x,first.y,first.z]);assert.equal(changed.entrance?.id,'B');
 const next=p.project({...resident,targetLocationId:'NEXT',currentLocationId:'SHOP'},5000);assert.deepEqual([next.x,next.y,next.z],[10,3,10]);assert.equal(next.entrance?.id,'C');
});

test('a driver starts and ends at the street curb instead of driving up building access steps',()=>{
 const a={...entrances[0],carAccess:{x:1,y:1,z:2}},b={...entrances[1],carAccess:{x:10,y:1,z:12}};let actual:unknown[]=[];
 const p=new LibertyLifeProjection({entrances:[a,b],bindings:{HOME:'A',SHOP:'B'},navigation:{route:(from,to,mode)=>{actual=[from,to,mode];return[from,to];}}});
 const result=p.project({...person,traveling:true,transitMode:'car',vehicle:'compact car'},1000);assert.deepEqual(actual,[a.carAccess,b.carAccess,'car']);assert.equal(result.y,1);
});
test('two actual resident drivers keep headway and never make up progress while waiting in a queue',()=>{
 const projection=new LibertyLifeProjection({entrances:[{id:'A',x:0,y:0,z:0},{id:'B',x:0,y:0,z:200}],navigation:{route:(a,b)=>[a,b]},bindings:{HOME:'A',WORK:'B'}}),a={...person,id:'A',currentLocationId:'HOME',targetLocationId:'WORK',traveling:true,transitMode:'car',vehicle:'compact car',motion:{speed:8}},b={...a,id:'B'};
 let lead=projection.project(a,0),follow=projection.project(b,0);for(let t=120;t<=3600;t+=120){lead=projection.project(a,t);follow=projection.project(b,t);if(lead.status==='travelling'&&follow.mode==='car')assert.ok(lead.z-follow.z>=3||lead.z===0);assert.equal(lead.id,'A');assert.equal(follow.id,'B');if(lead.status==='travelling')assert.equal(lead.trip?.targetId,'B');else assert.equal(lead.z,200);}
});
test('an owned car does not turn an ordinary pedestrian into a driver',()=>{const projection=fixture(),p=projection.project({...person,traveling:true,vehicle:'compact car',transitMode:'walk'},100);assert.equal(p.mode,'walk');});
test('a real taxi passenger walks into the car, remains present aboard, and walks out without a replacement identity',()=>{const p=fixture(),resident={...person,playerTaxi:{rideId:'R',driverId:'D',status:'reserved' as const,pickup:{x:3,y:2,z:0},waiting:{x:0,y:2,z:0},destination:{x:10,y:3,z:10},targetLocationId:'SHOP',fare:4,expiresAt:100000}},count=JSON.stringify(resident);p.project(resident,0);p.taxiTransfer(resident.id,{x:3,y:2,z:0},2.4,{x:0,y:2,z:0},true);const middle=p.project(resident,144);assert.ok(middle.x>1&&middle.x<2);assert.equal(middle.id,resident.id);const waiting=p.project(resident,400);assert.equal(waiting.x,3);p.setTaxiPose('D',{x:8,y:2,z:4});const aboard=p.project({...resident,playerTaxi:{...resident.playerTaxi,status:'aboard'}},500);assert.equal(aboard.visible,true);assert.ok(Math.abs(aboard.x-(8-.41*.65))<1e-10);assert.ok(Math.abs(aboard.z-(4-.30*.65))<1e-10);assert.equal(aboard.seated,true);p.taxiTransfer(resident.id,{x:10,y:3,z:10},3,{x:8,y:2,z:4});const out=p.project({...resident,playerTaxi:null},680);assert.ok(out.z>4&&out.z<10);assert.equal(JSON.stringify(resident),count);});


test('a lower-ID follower cannot hold its leader at a shared shop departure curb',()=>{
 const p=new LibertyLifeProjection({timeScale:1,entrances:[{id:'A',x:0,y:0,z:0},{id:'B',x:0,y:0,z:2},{id:'C',x:0,y:0,z:70}],navigation:{route:(a,b)=>[a,b]}});
 const car=(id:string,origin:string)=>({id,alive:true,currentLocationId:origin,targetLocationId:'C',traveling:true,transitMode:'car',vehicle:'car',motion:{speed:1}});
 const leader=car('Z-leader','B'),follower=car('A-follower','A');let a=p.project(leader,0),b=p.project(follower,0);
 assert.equal(b.mode,'walk','the follower waits on the pavement for a vacant road entry');
 for(let t=.1;t<15;t+=.1){a=p.project(leader,t);b=p.project(follower,t);if(b.mode==='car')assert.ok(a.z-b.z>=3.09);}
 assert.ok(a.z>15&&b.z>10,'the whole queue must drain regardless of ID ordering');
});

test('crossing cars keep separate bodies through a junction and both clear it',()=>{
 const p=new LibertyLifeProjection({timeScale:1,entrances:[{id:'W',x:-15,y:0,z:0},{id:'E',x:15,y:0,z:0},{id:'N',x:0,y:0,z:-15},{id:'S',x:0,y:0,z:15}],navigation:{route:(a,b)=>[a,b]}});
 const a={id:'A',currentLocationId:'W',targetLocationId:'E',traveling:true,transitMode:'car',vehicle:'car',motion:{speed:4}},b={...a,id:'B',currentLocationId:'N',targetLocationId:'S'};
 let pa=p.project(a,0),pb=p.project(b,0);
 for(let t=.1;t<25;t+=.1){pa=p.project(a,t);pb=p.project(b,t);if(pa.mode==='car'&&pb.mode==='car'&&pa.status==='travelling'&&pb.status==='travelling')assert.equal(libertyCarsOverlap(pa,pb),false);}
 assert.equal(pa.x,15);assert.equal(pb.z,15);assert.equal(pa.status,'at-building');assert.equal(pb.status,'at-building');
});

test('a crossing driver cannot wait on the tail of the very queue yielding to it',()=>{
 const p=new LibertyLifeProjection({timeScale:1,entrances:[{id:'W',x:-8,y:0,z:0},{id:'TAIL',x:-12,y:0,z:0},{id:'E',x:30,y:0,z:0},{id:'N',x:0,y:0,z:-8},{id:'S',x:0,y:0,z:30}],navigation:{route:(a,b)=>[a,b]}});
 const car=(id:string,from:string,to:string)=>({id,currentLocationId:from,targetLocationId:to,traveling:true,transitMode:'car',vehicle:'car',motion:{speed:4}}),actors=[car('Z-leader','W','E'),car('A-tail','TAIL','E'),car('M-crossing','N','S')];
 let poses=actors.map(a=>p.project(a,0));
 for(let t=.1;t<45;t+=.1){poses=actors.map(a=>p.project(a,t));for(let a=0;a<poses.length;a++)for(let b=a+1;b<poses.length;b++)if(poses[a].mode==='car'&&poses[b].mode==='car'&&poses[a].status==='travelling'&&poses[b].status==='travelling')assert.equal(libertyCarsOverlap(poses[a],poses[b]),false);}
 assert.ok(poses.every(p=>p.status==='at-building'),'all three identities must arrive, not remain at the junction stop line');
});

for(const dt of[.1,.4])test(`four full queues drain without a circular yield or overlapping cars (${dt}s frames)`,()=>{
 const origins=[[-1.8,-10],[10,-1.8],[1.8,10],[-10,1.8]],ends=[[-1.8,65],[-65,-1.8],[1.8,-65],[65,1.8]],entrances:LibertyEntrance[]=[],actors:Array<{id:string;currentLocationId:string;targetLocationId:string;traveling:boolean;transitMode:string;motion:{speed:number}}>=[];
 for(let lane=0;lane<4;lane++){entrances.push({id:'end'+lane,x:ends[lane][0],z:ends[lane][1],y:0});for(let n=0;n<10;n++){const [x,z]=origins[lane],d=Math.hypot(x-ends[lane][0],z-ends[lane][1]),id=`${lane}-${n}`;entrances.push({id,x:x+n*4.5*(x-ends[lane][0])/d,z:z+n*4.5*(z-ends[lane][1])/d,y:0});actors.push({id,currentLocationId:id,targetLocationId:'end'+lane,traveling:true,transitMode:'car',motion:{speed:5}});}}
 const p=new LibertyLifeProjection({timeScale:1,entrances,navigation:{route:(a,b)=>[a,b]}});let poses=actors.map(a=>p.project(a,0));
 for(let t=dt;t<180;t+=dt){poses=actors.map(a=>p.project(a,t));for(let a=0;a<poses.length;a++)for(let b=a+1;b<poses.length;b++)if(poses[a].mode==='car'&&poses[b].mode==='car'&&poses[a].status==='travelling'&&poses[b].status==='travelling')assert.equal(libertyCarsOverlap(poses[a],poses[b]),false);}
 assert.equal(poses.filter(p=>p.status==='at-building').length,40,'every real trip must finish across all four approaches');
});
