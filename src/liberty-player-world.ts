import type {PlayerWorld} from './player-controller.ts';
import type {LibertyMapRenderer} from './liberty-map-renderer.ts';
import type {LibertyBounds} from './liberty-map-manifest.ts';
type Lift={x:number;z:number;levels:readonly number[];radius:number};
export function createLibertyPlayerWorld(map:LibertyMapRenderer,bounds:LibertyBounds,seaLevel:number,lifts:readonly Lift[]=[]):PlayerWorld{
  const dry=(x:number,z:number,y:number)=>y>=seaLevel||map.isDryPavement?.(x,z,y)===true;
  return{
   bounds:{minX:bounds.min[0],maxX:bounds.max[0],minZ:bounds.min[2],maxZ:bounds.max[2],minY:bounds.min[1]-20,maxY:1500},
   lifts:lifts,stepHeight:.55,
   ground:(x,z,maxY)=>{
    let y=map.pavementHeight(x,z,maxY)??map.groundHeight(x,z,maxY);
    for(const lift of lifts||[])if(Math.hypot(x-lift.x,z-lift.z)<lift.radius+.15)for(const level of lift.levels)if(level<=maxY+.001&&(y===null||level>y))y=level;
    return y!==null&&dry(x,z,y)?y:null;
   },
   blocked:(from,to,radius,height,flying)=>{
    const a=map.pavementHeight(from.x,from.z,from.y+.55),b=map.pavementHeight(to.x,to.z,to.y+.55);
    // Authored pavement is a continuous travel surface. Low curb faces,
    // duplicate scenery shells and roadside decorations cannot imprison it.
    if(!flying&&a!==null&&b!==null&&dry(from.x,from.z,a)&&dry(to.x,to.z,b)&&Math.abs(a-from.y)<.6&&Math.abs(b-to.y)<.6)return false;
    // Stop at missing streamed ground rather than walking into an unloaded tile.
    const floor=map.groundHeight(to.x,to.z,Math.max(from.y,to.y)+.35);
    if(!flying&&(floor===null||!dry(to.x,to.z,floor)))return true;
    if(flying&&to.y<seaLevel&&(floor===null||!dry(to.x,to.z,floor)))return true;
    const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
    if(length<.0001)return false;
    const ox=-dz/length*radius,oz=dx/length*radius;
    for(const side of [-1,0,1])for(const level of [.38,height*.75]){
     if(map.segmentBlocked({x:from.x+side*ox,y:from.y+level,z:from.z+side*oz},{x:to.x+side*ox,y:to.y+level,z:to.z+side*oz},true))return true;
    }
    return false;
   },
  };
}
