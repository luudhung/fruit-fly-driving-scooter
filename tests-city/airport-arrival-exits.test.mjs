import test from 'node:test';
import assert from 'node:assert/strict';
import {AIRPORT} from '../worker/city-map.mjs';
import {upgradeAirportArrivalExits,visitorArrivalPath,visitorArrivalPose,visitorArrivalTerminalId} from '../worker/visitor-aviation.mjs';
const flight=id=>{const stand=AIRPORT.stands.find(s=>s.terminalId===id);return{id:'OLD-'+id,airportId:'city',terminalId:id,arrivalStand:stand,standId:stand.id,sector:'west',direction:1,inboundAt:0,parkedAt:1000,outboundAt:40000,exitAt:42000,arrivalPathVersion:1};};
const xyz=p=>[p.x,p.y,p.z];

test('saved arrivals still on the apron or at immigration exit their own terminal without a forced T1 transfer',()=>{
 for(const id of ['T2','T3','T4'])for(const stage of ['unstarted','immigration']){
  const f=flight(id),legacy=visitorArrivalPath(f,0),at=stage==='unstarted'?f.parkedAt-1:legacy.find(p=>p.stage==='scanning').at;
  const oldPoses=Array.from({length:10},(_,i)=>xyz(visitorArrivalPose(at,f,i)));
  const accepted=[f.inboundAt,f.parkedAt,f.outboundAt,f.exitAt,f.standId];
  assert.ok(upgradeAirportArrivalExits(f,at,10));
  for(let i=0;i<10;i++){
   const path=visitorArrivalPath(f,i),end=path.at(-1),gate=AIRPORT.terminals.find(t=>t.id===id).gate;
   assert.deepEqual(xyz(visitorArrivalPose(at,f,i)),oldPoses[i],'migration cannot move a person');
   assert.equal(path.some(p=>p.phase==='terminal-transfer'),false);assert.deepEqual(xyz(end),[gate.x,1.1,gate.z]);assert.equal(visitorArrivalTerminalId(f,i),id);
   assert.deepEqual(visitorArrivalPath(structuredClone(f),i),path);
  }
  assert.deepEqual([f.inboundAt,f.parkedAt,f.outboundAt,f.exitAt,f.standId],accepted);
  assert.equal(upgradeAirportArrivalExits(f,at+1,10),false,'the durable upgrade is not repeated every tick');
 }
});

test('a mixed arriving group keeps its already started terminal train while later passengers exit directly',()=>{
 const f=flight('T4'),paths=Array.from({length:10},(_,i)=>visitorArrivalPath(f,i));
 const exits=paths.map(p=>p.find(p=>p.stage==='public-exit').at),at=Math.min(...exits)+1;
 assert.ok(at<Math.max(...exits));
 const before=paths.map((_,i)=>xyz(visitorArrivalPose(at,f,i)));
 assert.equal(upgradeAirportArrivalExits(f,at,10),true);
 for(let i=0;i<10;i++){
  assert.deepEqual(xyz(visitorArrivalPose(at,f,i)),before[i]);
  const changed=visitorArrivalPath(f,i);
  if(exits[i]<at){assert.deepEqual(changed,paths[i],'a transfer already started retains all timestamps and train positions');assert.equal(visitorArrivalTerminalId(f,i),'T1');}
  else{assert.equal(changed.some(p=>p.phase==='terminal-transfer'),false);assert.equal(visitorArrivalTerminalId(f,i),'T4');}
  assert.deepEqual(visitorArrivalPath(structuredClone(f),i),changed);
 }
});

test('passengers already aboard the accepted terminal train finish that ride without a reset or a new immigration walk',()=>{
 const f=flight('T3'),paths=Array.from({length:10},(_,i)=>visitorArrivalPath(f,i)),at=Math.max(...paths.map(p=>p.find(p=>p.stage==='terminal-train').at))+1;
 assert.equal(upgradeAirportArrivalExits(f,at,10),false);
 for(let i=0;i<10;i++)assert.deepEqual(visitorArrivalPath(f,i),paths[i]);
});
