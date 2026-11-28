import test from 'node:test';import assert from 'node:assert/strict';
import {compactCheckpointObserver} from '../worker/local-observer.mjs';
import {CityMotion} from '../src/city-motion.ts';
import {visitorArrivalPath,visitorArrivalPose} from '../worker/visitor-aviation.mjs';
import {AIRPORT} from '../worker/city-map.mjs';

test('checkpoint observer windows retain actual positions throughout the next three save intervals at every terminal',()=>{
 for(const terminal of AIRPORT.terminals){
  const stand=AIRPORT.stands.find(s=>s.terminalId===terminal.id)!,flight={id:'WINDOW',airportId:'city',terminalId:terminal.id,arrivalStand:stand,standId:stand.id,sector:'west',direction:1,inboundAt:0,parkedAt:1000,outboundAt:null,exitAt:null},points=visitorArrivalPath(flight,0,120);
  for(let at=points[0].at;at<points.at(-1)!.at;at+=1200){
   const position=visitorArrivalPose(at,flight,0,120)!,plan={at,speed:1.8,mode:'walk',timed:true,points},record={id:'PERSON',...position,motion:plan,routeWaypoints:points,routeIndex:0};
   const snapshot={simulationAgeSeconds:at,timeScale:120,flies:[record]},compact=compactCheckpointObserver(snapshot),full=new CityMotion(),short=new CityMotion();
   full.accept(position,plan);short.accept(position,compact.flies[0].motion);
   for(let offset=0;offset<=1800;offset+=120){full.advance(1,at+offset,120);short.advance(1,at+offset,120);assert.ok(Math.hypot(full.x-short.x,full.y-short.y,full.z-short.z)<1e-6,`${terminal.id} at${at}+${offset}`);}
   assert.equal(snapshot.flies[0].motion.points,points,'the authoritative full path was never truncated');
  }
 }
});

test('thousands of old timed visitor paths do not make a progress save exceed its observer budget',()=>{
 const points=Array.from({length:96},(_,i)=>({x:i,y:1.1,z:0,at:i*120})),people=Array.from({length:3000},(_,i)=>({id:'FAN-'+i,x:80,y:1.1,z:0,money:100,brainId:'BRAIN-'+i,motion:{at:10000,speed:1.8,mode:'walk',timed:true,points},routeWaypoints:points,routeIndex:80}));
 const original={simulationAgeSeconds:10000,timeScale:120,northF1:{foreignVisitors:people},worldCup:{foreignVisitors:people},cityVisitors:{visitors:people}};
 const compact=compactCheckpointObserver(original),before=Buffer.byteLength(JSON.stringify(original)),after=Buffer.byteLength(JSON.stringify(compact));
 assert.ok(before>12*1024*1024);assert.ok(after<8*1024*1024);assert.ok(after<before*.4);
 assert.equal(people[0].motion.points.length,96);assert.equal(compact.northF1.foreignVisitors[0].money,100);assert.equal(compact.northF1.foreignVisitors.length,3000);
 assert.equal(compact.northF1.foreignVisitors[0].brainId,'BRAIN-0');assert.equal(compact.northF1.foreignVisitors[0].routeIndex,0);
});
