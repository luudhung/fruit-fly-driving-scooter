import test from 'node:test';import assert from 'node:assert/strict';
import {LibertyLifeProjection,type LibertyEntrance,type LibertyPosition} from '../src/liberty-life-projection.ts';
const entrances:LibertyEntrance[]=[{id:'A',x:0,y:2,z:0,kind:'apartment',countryId:'hansdrex'},{id:'B',x:10,y:3,z:10,kind:'shop',countryId:'hansdrex'},{id:'C',x:25,y:3,z:10,kind:'apartment',countryId:'north-city'}];
const navigation={route:(a:LibertyPosition,b:LibertyPosition)=>[{x:a.x,y:a.y,z:a.z},{x:0,y:3,z:10},{x:b.x,y:b.y,z:b.z}]};
const person={id:'RESIDENT',alive:true,housingUnitId:'HOME',currentLocationId:'HOME',targetLocationId:'SHOP',traveling:false,indoors:false,residencyCountryId:'hansdrex',money:91,brain:{id:'BRAIN-UNCHANGED'}};
const fixture=()=>new LibertyLifeProjection({entrances,navigation,bindings:{HOME:'A',SHOP:'B'}});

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
