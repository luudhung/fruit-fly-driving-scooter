/** Upload a short observer prediction window, not every old point in a timed
 * terminal walk. The exact complete simulation document stays in the delta. */
export function compactCheckpointObserver(snapshot,{positionsOnly=false}={}){
 if(!snapshot||typeof snapshot!=='object')return snapshot;
 const now=Number(snapshot.simulationAgeSeconds||0),horizon=now+Math.max(1,Number(snapshot.timeScale||120))*15;
 const actor=p=>{
  if(!p||typeof p!=='object')return p;
  const result={...p},motion=p.motion;
  if(positionsOnly){delete result.motion;delete result.routeWaypoints;delete result.movementTrace;result.routeIndex=0;return result;}
  if(Array.isArray(motion?.points)){
   let start=0;
   if(motion.timed){const next=motion.points.findIndex(point=>Number(point.at)>=now);start=next<0?Math.max(0,motion.points.length-2):Math.max(0,next-1);}
   const after=motion.timed?motion.points.findIndex((point,index)=>index>start&&Number(point.at)>horizon):-1;
   const end=motion.timed?Math.min(motion.points.length,Math.max(start+8,after<0?motion.points.length:after+1)):start+8;
   result.motion={...motion,points:motion.points.slice(start,end)};
  }
  if(Array.isArray(p.routeWaypoints)){
   const index=Math.max(0,Number(p.routeIndex)||0);result.routeWaypoints=p.routeWaypoints.slice(index,index+8);result.routeIndex=0;
  }
  return result;
 };
 const result={...snapshot};
 if(Array.isArray(snapshot.flies))result.flies=snapshot.flies.map(actor);
 for(const key of ['cityVisitors','northF1','worldCup']){
  const group=snapshot[key];if(!group||typeof group!=='object')continue;
  const list=key==='cityVisitors'?'visitors':'foreignVisitors';
  if(Array.isArray(group[list]))result[key]={...group,[list]:group[list].map(actor)};
 }
 return result;
}
