import {CAR_HALF_WIDTH,CAR_HALF_LENGTH,type CarWorld} from './player-car.ts';
import {PLAYER_EYE} from './player-controller.ts';
type Point={x:number;y:number;z:number};
type Bounds={min:[number,number,number];max:[number,number,number]};
export type LibertyCarSurfaces={isDryPavement?:(x:number,z:number,y:number)=>boolean;minimumDryGroundHeight?:number;roadHeight?:(x:number,z:number,maxY:number)=>number|null;pavementHeight?:(x:number,z:number,maxY:number)=>number|null;groundHeight:(x:number,z:number,maxY:number)=>number|null;segmentBlocked:(from:Point,to:Point,ignoreSupport?:boolean)=>boolean};
/** Imported-car physics uses the same visible mesh surfaces as walking. No
 * invisible legacy building, motorway or airport collision is consulted. */
export function createLibertyCarWorld(map:LibertyCarSurfaces,bounds:Bounds,seaLevel=-Infinity,options:{noclip?:boolean;gravity?:boolean}={}):CarWorld{
 const inside=(x:number,z:number,margin=0)=>x>=bounds.min[0]+margin&&x<=bounds.max[0]-margin&&z>=bounds.min[2]+margin&&z<=bounds.max[2]-margin;
 const dry=(x:number,z:number,y:number)=>y>=seaLevel||map.isDryPavement?.(x,z,y)===true;
 const ground=(x:number,z:number,previous:number,heading=0)=>{
  if(!inside(x,z))return null;const road=options.gravity?map.roadHeight?.(x,z,previous+.95)??null:null;const pavement=map.pavementHeight?.(x,z,previous+(options.gravity ? .95 : .55))??map.groundHeight(x,z,previous+(options.gravity ? .95 : .32));
  // Continue the upper deck only while it is close to the previous wheel
  // height. A kerb/beam below a falling car must not replace marked asphalt.
  const upperDeck=pavement!==null&&Math.abs(pavement-previous)<=.95;
  let y=road===null?pavement:pavement===null?road:upperDeck?Math.max(road,pavement):road;
  // A car rests on its tyres, so a millimetre mesh seam under its centre does
  // not drop it through a bridge. Require three real wheel contacts at the
  // current level; wide gaps, water and the road many metres below still fall.
  if(options.gravity&&(y===null||y<previous-.25)){
   const sin=Math.sin(heading),cos=Math.cos(heading),w=CAR_HALF_WIDTH*.8,l=CAR_HALF_LENGTH*.8;
   const floors=[[-w,-l],[w,-l],[w,l],[-w,l]].map(([side,along])=>{const px=x+side*cos+along*sin,pz=z-side*sin+along*cos;if(!inside(px,pz))return null;const h=map.pavementHeight?.(px,pz,previous+.5)??map.groundHeight(px,pz,previous+.5);return h!==null&&Number.isFinite(h)&&dry(px,pz,h)&&Math.abs(h-previous)<=.5?h:null;});
   const supported=floors.filter((h):h is number=>h!==null);
   if(supported.length>=3&&Math.max(...supported)-Math.min(...supported)<=.8){const diagonals:number[]=[];for(const[a,b]of[[0,2],[1,3]])if(floors[a]!==null&&floors[b]!==null)diagonals.push((floors[a]!+floors[b]!)/2);if(diagonals.length)y=diagonals.reduce((s,h)=>s+h,0)/diagonals.length;}
  }
  // The driving mask classifies NPC lanes; it is not a collision mask. A real
  // sidewalk/deck triangle still supports the observer car when a nearby probe
  // lies across its edge or on another level at a bridge junction.
  return y!==null&&Number.isFinite(y)&&dry(x,z,y)&&(options.gravity||y>=previous-.75)?y:null;
 };
 return{
  noclip:options.noclip??false,gravity:options.gravity?9.81:undefined,fallLimit:Math.min(Number.isFinite(seaLevel)?seaLevel-18:bounds.min[1]-20,Number.isFinite(map.minimumDryGroundHeight)?map.minimumDryGroundHeight!-8:Infinity),recoveryGround:(x,z,y)=>{if(!map.roadHeight)return false;return[[0,0],[.72,0],[-.72,0],[0,.72],[0,-.72]].every(([dx,dz])=>{const h=map.roadHeight!(x+dx,z+dz,y+.3);return h!==null&&Math.abs(h-y)<.7;});},ground,speedMultiplier:()=>1,passThroughTraffic:Boolean(map.pavementHeight),
  clear(x,z,heading,y){
   const sin=Math.sin(heading),cos=Math.cos(heading),point=(side:number,along:number)=>({x:x+side*cos+along*sin,z:z-side*sin+along*cos});
   const corners=[point(-CAR_HALF_WIDTH,-CAR_HALF_LENGTH),point(CAR_HALF_WIDTH,-CAR_HALF_LENGTH),point(CAR_HALF_WIDTH,CAR_HALF_LENGTH),point(-CAR_HALF_WIDTH,CAR_HALF_LENGTH)];
   const road=map.pavementHeight?.(x,z,y+.55);
   if(road!==undefined&&road!==null&&dry(x,z,road)&&Math.abs(road-y)<.6&&corners.every(p=>{const h=map.pavementHeight!(p.x,p.z,y+1.4);return h!==null&&Math.abs(h-y)<1.4;}))return true;
   // A car spans several metres. Its wheels must follow the ramp rather
   // than requiring all four corners to remain within 36cm of the centre.
   const floorAt=(p:{x:number;z:number},reach:number)=>{const floor=map.pavementHeight?.(p.x,p.z,y+.35+reach*.65)??map.groundHeight(p.x,p.z,y+.35+reach*.65);return floor!==null&&dry(p.x,p.z,floor)&&Math.abs(floor-y)<=.35+reach*.65?floor:null;};
   const wheelFloors:number[]=[];for(const p of corners){const floor=floorAt(p,Math.hypot(p.x-x,p.z-z));if(floor===null)return false;wheelFloors.push(floor);}
   let previousFloor:number|null=null;
   for(let i=0;i<=6;i++){const along=-CAR_HALF_LENGTH+i*CAR_HALF_LENGTH/3,p=point(0,along),floor=i===3?y:floorAt(p,Math.abs(along));if(floor===null||previousFloor!==null&&Math.abs(floor-previousFloor)>.18+.65*CAR_HALF_LENGTH/3)return false;previousFloor=floor;}
   if(map.segmentBlocked({x,y:y+.25,z},{x,y:y+1.5,z}))return false;
   for(const h of [.16,.65,1.1])for(let i=0;i<corners.length;i++){
    const a=corners[i],b=corners[(i+1)%corners.length],next=(i+1)%corners.length;if(map.segmentBlocked({...a,y:wheelFloors[i]+h},{...b,y:wheelFloors[next]+h},true))return false;
   }
   return true;
  },
  exit({x,z,ground:y,heading}){
   const sin=Math.sin(heading),cos=Math.cos(heading);
   for(const side of [1,-1])for(const along of [0,-1.2,1.2]){
    const dx=side*(CAR_HALF_WIDTH+.85),px=x+dx*cos+along*sin,pz=z-dx*sin+along*cos;if(!inside(px,pz,.35))continue;
    const floor=map.groundHeight(px,pz,y+.4);if(floor===null||!dry(px,pz,floor)||Math.abs(floor-y)>.75)continue;
    if(map.segmentBlocked({x,y:y+.9,z},{x:px,y:floor+.9,z:pz},true)||map.segmentBlocked({x,y:y+1.6,z},{x:px,y:floor+1.6,z:pz},true))continue;
    return{x:px,y:floor+PLAYER_EYE,z:pz};
   }
   return null;
  },
 };
}
