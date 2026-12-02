/** Presentation size relative to the unchanged city streets and simulation coordinates. */
export const CITY_ACTOR_SCALE = .65;

/** Shrink a body around its pavement/deck contact rather than its elevated center. */
export function actorVisualY(referenceY:number,offset=0,footOffset=.9){
 return referenceY-footOffset+(footOffset+offset)*CITY_ACTOR_SCALE;
}
