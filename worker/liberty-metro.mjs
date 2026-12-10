const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
/** Circular tangent fillets: straight track stays exactly straight. */
export function roundMetroPath(points,{radius=16,spacing=1.5,clear=()=>true}={}){
 if(points.length<3)return points.map(p=>({...p}));const out=[{...points[0]}];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],left=Math.hypot(b.x-a.x,b.z-a.z),right=Math.hypot(c.x-b.x,c.z-b.z);if(left<.01||right<.01)continue;
  const u={x:(b.x-a.x)/left,z:(b.z-a.z)/left},v={x:(c.x-b.x)/right,z:(c.z-b.z)/right},angle=Math.acos(Math.max(-1,Math.min(1,u.x*v.x+u.z*v.z))),turn=Math.sign(u.x*v.z-u.z*v.x);
  if(angle<.0001||!turn||angle>Math.PI-.001){out.push({...b});continue;}
  let trim=Math.min(radius*Math.tan(angle/2),left*.42,right*.42),curve=[];
  for(let attempt=0;attempt<7;attempt++){
   const r=trim/Math.tan(angle/2),entry=mix(b,a,trim/left),exit=mix(b,c,trim/right),center={x:entry.x-u.z*turn*r,z:entry.z+u.x*turn*r},start=Math.atan2(entry.z-center.z,entry.x-center.x),count=Math.max(6,Math.ceil(r*angle/spacing));curve=[];
   for(let j=0;j<=count;j++){const t=j/count,theta=start+turn*angle*t;curve.push({x:center.x+Math.cos(theta)*r,y:entry.y+(exit.y-entry.y)*t,z:center.z+Math.sin(theta)*r});}
   if(curve.every(clear))break;trim*=.5;
  }
  out.push(...curve);
 }out.push({...points.at(-1)});return out.filter((p,i)=>!i||distance(p,out[i-1])>.001);
}
export function metroPolyline(points){const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+distance(points[i-1],points[i]));return{points,lengths,length:lengths.at(-1)||0};}
export function sampleMetroPolyline(path,at,offset=0){
 const d=Math.max(0,Math.min(path.length,at));let lo=1,hi=path.points.length-1;
 while(lo<hi){const m=(lo+hi)>>>1;if(path.lengths[m]<d)lo=m+1;else hi=m;}
 const a=path.points[lo-1]||path.points[0],b=path.points[lo]||a,t=Math.max(0,Math.min(1,(d-(path.lengths[lo-1]||0))/Math.max(.0001,(path.lengths[lo]||0)-(path.lengths[lo-1]||0)))),p=mix(a,b,t);
 const tangent=i=>{const p=path.points[i],a=path.points[Math.max(0,i-1)],b=path.points[Math.min(path.points.length-1,i+1)],al=Math.hypot(p.x-a.x,p.z-a.z)||1,bl=Math.hypot(b.x-p.x,b.z-p.z)||1;return{x:(p.x-a.x)/al+(b.x-p.x)/bl,z:(p.z-a.z)/al+(b.z-p.z)/bl};};
 const ta=tangent(lo-1),tb=tangent(lo),heading=Math.atan2(ta.x+(tb.x-ta.x)*t,ta.z+(tb.z-ta.z)*t);
 return{...p,x:p.x+Math.cos(heading)*offset,z:p.z-Math.sin(heading)*offset,heading};
}
/** Two opposing services, stopping at every station with a real dwell period. */
export function createMetroSchedule(line,{speed=14,dwell=7}={}){
 const points=[],stops=[{stationId:line.segments[0].from,distance:0}],legs=[];let length=0;
 for(const segment of line.segments){const p=metroPolyline(segment.points);if(!points.length)points.push(...segment.points);else points.push(...segment.points.slice(1));length+=p.length;stops.push({stationId:segment.to,distance:length});}
 const rounded=metroPolyline(line.authored?points:roundMetroPath(points,{radius:16})),sampled=[];
 for(let at=0;at<rounded.length;at+=1.6){const p=sampleMetroPolyline(rounded,at);sampled.push({x:p.x,y:p.y,z:p.z});}sampled.push({...rounded.points.at(-1)});
 const path=metroPolyline(sampled);
 // Rounding can shorten an intersection. Project each stop onto the same
 // rounded track used by both rails and trains, so dwell never jumps position.
 let cursor=0;for(let i=0;i<stops.length;i++){
  const target=i===0?line.segments[0].points[0]:line.segments[i-1].points.at(-1);let best=cursor,error=Infinity;
  for(let j=cursor;j<path.points.length;j++){const d=distance(target,path.points[j]);if(d<error){error=d;best=j;}}
  stops[i].distance=path.lengths[best];cursor=best;
 }
 stops[0].distance=Math.min(12,path.length/4);stops.at(-1).distance=Math.max(stops[0].distance,path.length-Math.min(12,path.length/4));
 let elapsed=0;
 for(const direction of [1,-1]){const order=direction===1?stops:[...stops].reverse();for(let i=0;i<order.length;i++){
  const stop=order[i];legs.push({start:elapsed,end:elapsed+dwell,from:stop.distance,to:stop.distance,direction,stationId:stop.stationId});elapsed+=dwell;
  if(i+1<order.length){const next=order[i+1],seconds=Math.abs(next.distance-stop.distance)/speed;legs.push({start:elapsed,end:elapsed+seconds,from:stop.distance,to:next.distance,direction,fromStation:stop.stationId,toStation:next.stationId});elapsed+=seconds;}
 }}
 const cycle=elapsed;
 function state(seconds,slot=0){const t=((seconds+slot*cycle/2)%cycle+cycle)%cycle,leg=legs.find(l=>t<l.end)||legs.at(-1),u=(t-leg.start)/Math.max(.001,leg.end-leg.start),at=leg.from+(leg.to-leg.from)*u;
  const pose=sampleMetroPolyline(path,at,line.trackOffset??(slot===0?2.2:-2.2));return{...pose,id:line.id+'-'+slot,lineId:line.id,trackOffset:line.trackOffset??(slot===0?2.2:-2.2),distance:at,direction:leg.direction,heading:pose.heading+(leg.direction<0?Math.PI:0),dwelling:leg.from===leg.to,stationId:leg.stationId||null,passengerSeconds:t};}
 return{line,path,stops,legs,cycle,state};
}
