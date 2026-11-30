import test from'node:test';import assert from'node:assert/strict';
import{APARTMENTS,BUILDINGS,ROADS,WATER,WALKWAYS,entrance,clearSegment,contains,overlaps}from'../worker/city-map.mjs';
import{WEST_PEDESTRIAN_PATHS,WEST_PEDESTRIAN_PATH_WIDTH}from'../worker/west-pedestrian-paths.mjs';
import{SPACEPORT_HOUSING_CLEARANCE}from'../worker/west-housing-map.mjs';
const west=APARTMENTS.filter(h=>h.id.startsWith('WEST-'));
const rectangle=(a,b)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:Math.abs(b.x-a.x)||WEST_PEDESTRIAN_PATH_WIDTH,d:Math.abs(b.z-a.z)||WEST_PEDESTRIAN_PATH_WIDTH});
const streetSidewalks=ROADS.filter(r=>!r.motorway).flatMap(r=>r.w>r.d?[-1,1].map(side=>({a:{x:r.x-r.w/2,z:r.z+side*(r.d/2+1.4)},b:{x:r.x+r.w/2,z:r.z+side*(r.d/2+1.4)}})):[-1,1].map(side=>({a:{x:r.x+side*(r.w/2+1.4),z:r.z-r.d/2},b:{x:r.x+side*(r.w/2+1.4),z:r.z+r.d/2}})));
const onLine=(point,w)=>{const dx=w.b.x-w.a.x,dz=w.b.z-w.a.z,len=dx*dx+dz*dz,u=Math.max(0,Math.min(1,((point.x-w.a.x)*dx+(point.z-w.a.z)*dz)/len));return Math.hypot(point.x-w.a.x-u*dx,point.z-w.a.z-u*dz)<.002;};

test('every retained old and new West apartment has a full-width paved entrance lane connected to an actual public sidewalk',()=>{
 assert.equal(WEST_PEDESTRIAN_PATHS.length,west.length);assert.equal(new Set(WEST_PEDESTRIAN_PATHS.map(p=>p.homeId)).size,west.length);assert.ok(west.some(h=>h.id.startsWith('WEST-APT-'))&&west.some(h=>h.id.startsWith('WEST-INFILL-')));assert.equal(WEST_PEDESTRIAN_PATH_WIDTH,1.4);
 for(const home of west){const path=WEST_PEDESTRIAN_PATHS.find(p=>p.homeId===home.id);assert.ok(path);const door=entrance(home);assert.ok(Math.hypot(path.points[0].x-door.x,path.points[0].z-door.z)<.001);assert.ok(path.points.length>=2);
  let length=0;for(let i=1;i<path.points.length;i++){const a=path.points[i-1],b=path.points[i];assert.ok(Math.abs(a.x-b.x)<1e-5||Math.abs(a.z-b.z)<1e-5,'paving is joined at real right-angle alley corners');assert.ok(clearSegment(a,b),home.id);length+=Math.hypot(a.x-b.x,a.z-b.z);const slab=rectangle(a,b);for(const obstacle of [...BUILDINGS,...WATER])assert.equal(overlaps(slab,obstacle,.07),false,`${home.id} full width clips ${obstacle.id}`);assert.ok(WALKWAYS.some(w=>w.a.x===a.x&&w.a.z===a.z&&w.b.x===b.x&&w.b.z===b.z),'routing uses the same baked visible path');}
  assert.ok(length>1);assert.ok(streetSidewalks.some(w=>onLine(path.points.at(-1),w)),`${home.id} ends at a real street sidewalk`);
 }
});

test('removed spaceport flank properties have no remaining apartment entrance paths',()=>{
 for(const path of WEST_PEDESTRIAN_PATHS){const home=APARTMENTS.find(h=>h.id===path.homeId);assert.ok(home);if(home.id.startsWith('WEST-INFILL-'))assert.equal(overlaps(home,SPACEPORT_HOUSING_CLEARANCE),false);}
});
