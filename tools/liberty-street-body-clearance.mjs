import{Box3,Vector3}from'three';import{libertyBodyCorridor}from'./liberty-source-clearance.mjs';
/** Original code-floor planes can also be ceilings/upper decks. Include them
 * in offline doorway/station body proofs after their photo artwork retires. */
export function libertyStreetBodyClear(tree,a,b,{radius,heights}){
 if(Math.hypot(a.x-b.x,a.z-b.z)<.002)return true;const bottom=Math.min(...heights),top=Math.max(...heights),box=new Box3().setFromPoints([new Vector3(a.x,a.y,a.z),new Vector3(b.x,b.y,b.z)]);box.min.add(new Vector3(-radius,bottom,-radius));box.max.add(new Vector3(radius,top,radius));const corridor=libertyBodyCorridor(a,b,radius,bottom,top);return!tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>corridor.intersects(t)});
}
