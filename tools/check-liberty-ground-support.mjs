import fs from 'node:fs/promises';import * as THREE from 'three';
import {decodeLibertyCompactAssetNode as decode} from '../tools/liberty-compact-assets.mjs';
import {createLibertyRoads}from '../src/liberty-procedural-roads.ts';
import {installLibertyGroundBVH}from '../src/liberty-ground-bvh.ts';
import {installLibertyDrivingMask}from '../src/liberty-driving-mask.ts';
import {LibertyMapRenderer}from '../src/liberty-map-renderer.ts';
import {createLibertyCarWorld}from '../src/liberty-car-world.ts';
const root='public/maps/liberty-city/',m=JSON.parse(await fs.readFile(root+'manifest.json')),scale=.7;
const read=async asset=>{const b=decode(await fs.readFile(root+asset.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const bytes=await read(m.roads),ground=createLibertyRoads(bytes);await installLibertyGroundBVH(ground.groundGeometry,bytes,await read(m.roads.bvh));installLibertyDrivingMask(ground,await read(m.roads.drivingMask));
const map=new LibertyMapRenderer(new THREE.Scene(),{worldScale:scale,maxResidentBytes:640*1048576,maxTriangles:12000000});
await map.load({version:1,name:'support probe',bounds:m.bounds,spawn:{position:m.spawn.position},tiles:[{id:'placeholder',url:'never.glb',bytes:1,bounds:m.bounds}]},'http://test/manifest.json');await map.addStaticAsset(ground);
const bounds=map.manifest.bounds,world=createLibertyCarWorld(map,bounds,-.35,{noclip:true,gravity:true});
const geometry=ground.groundGeometry,p=geometry.getAttribute('position'),idx=geometry.index,d=new DataView(bytes),roadCount=d.getUint32(16,true),stats={tested:0,noRoad:0,noPavement:0,noCarSupport:0,belowVisibleFloor:0,examples:[]};
for(let i=0;i<idx.count;i+=3*7){const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)],v=ids.map(j=>new THREE.Vector3().fromBufferAttribute(p,j)),normal=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));if(Math.abs(normal.y)<1||normal.y/normal.length()<.68)continue;const c=v[0].add(v[1]).add(v[2]).multiplyScalar(scale/3);if(c.y<-.35)continue;stats.tested++;const road=map.roadHeight(c.x,c.z,c.y+.2),pavement=map.pavementHeight(c.x,c.z,c.y+.2),car=world.ground(c.x,c.z,c.y);if(road===null)stats.noRoad++;if(pavement===null)stats.noPavement++;if(car===null)stats.noCarSupport++;if(car!==null&&car<c.y-.5)stats.belowVisibleFloor++;
 if((car===null||car<c.y-.5)&&stats.examples.length<80)stats.examples.push({x:c.x,y:c.y,z:c.z,source:[c.x/scale,c.y/scale,c.z/scale],road,pavement,car,roadRange:i<roadCount,face:i/3});}
await fs.mkdir('work/ground-support',{recursive:true});await fs.writeFile('work/ground-support/report.json',JSON.stringify(stats,null,2)+'\n');console.log(JSON.stringify({...stats,examples:stats.examples.slice(0,3)}));map.dispose();if(stats.noCarSupport||stats.belowVisibleFloor)process.exitCode=1;
