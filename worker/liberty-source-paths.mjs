/** Exact source-reference adapter for world-space walking in metro plans.
 * Geometry remains in the verified navigation tables once. Saved legs contain
 * node/via indices and their exact endpoint coordinates, never rounded floats. */
export function createLibertySourcePaths(navigation,worldScale){
 if(!navigation?.referenceRevision||typeof navigation.routeReferences!=='function'||typeof navigation.routePoint!=='function'||typeof navigation.validateReferences!=='function'||!Number.isFinite(worldScale)||worldScale<=0)throw Error('Source paths require pinned navigation and a finite scale');
 const unscale=p=>({x:p.x/worldScale,y:p.y/worldScale,z:p.z/worldScale});
 return{
  route:(a,b)=>navigation.routeReferences(unscale(a),unscale(b),'walk'),
  point:(record,index)=>{const p=navigation.routePoint(record,index);return{x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale};},
  validate:record=>{navigation.validateReferences(record);if(record.mode!=='walk')throw Error('Metro street access must remain a source walking route');return true;},
 };
}
