const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export const LIBERTY_METRO_TRAINS_PER_DIRECTION=5;
export const LIBERTY_METRO_BASE_SPEED=14;
export const LIBERTY_METRO_SPEED=LIBERTY_METRO_BASE_SPEED*1.5;
export const LIBERTY_METRO_CARRIAGES=3;
export const LIBERTY_METRO_CAR_SPACING=8.05;
const HALF_TRAIN=12,CROSSOVER_LENGTH=24;
function cleanMetroSegment(points){
 const out=[];
 for(const p of points){const seen=out.findIndex(q=>distance(q,p)<.00001);if(seen>=0){out.splice(seen+1);continue;}out.push({...p});
  while(out.length>=3){const[a,b,c]=out.slice(-3),ab=distance(a,b),bc=distance(b,c),ac=distance(a,c);if(Math.abs(ab+bc-ac)<.00001||Math.abs(ab+ac-bc)<.00001||Math.abs(bc+ac-ab)<.00001)out.splice(out.length-2,1);else break;}
 }return out;
}
/** Circular tangent fillets: straight track stays exactly straight. */
function roundedMetroGeometry(points,{radius=16,spacing=1.5,clear=()=>true}={}){
 if(points.length<3)return{points:points.map(p=>({...p})),indices:points.map((_,i)=>i)};const out=[{...points[0]}],indices=[0];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],left=Math.hypot(b.x-a.x,b.z-a.z),right=Math.hypot(c.x-b.x,c.z-b.z);if(left<.01||right<.01){indices[i]=out.length-1;continue;}
  const u={x:(b.x-a.x)/left,z:(b.z-a.z)/left},v={x:(c.x-b.x)/right,z:(c.z-b.z)/right},angle=Math.acos(Math.max(-1,Math.min(1,u.x*v.x+u.z*v.z))),turn=Math.sign(u.x*v.z-u.z*v.x);
  if(angle<.0001||!turn||angle>Math.PI-.001){indices[i]=out.length;out.push({...b});continue;}
  let trim=Math.min(radius*Math.tan(angle/2),left*.42,right*.42),curve=[];
  for(let attempt=0;attempt<7;attempt++){
   const r=trim/Math.tan(angle/2),entry=mix(b,a,trim/left),exit=mix(b,c,trim/right),center={x:entry.x-u.z*turn*r,z:entry.z+u.x*turn*r},start=Math.atan2(entry.z-center.z,entry.x-center.x),count=Math.max(6,Math.ceil(r*angle/spacing));curve=[];
   for(let j=0;j<=count;j++){const t=j/count,theta=start+turn*angle*t;curve.push({x:center.x+Math.cos(theta)*r,y:entry.y+(exit.y-entry.y)*t,z:center.z+Math.sin(theta)*r});}
   if(curve.every(clear))break;trim*=.5;
  }
  let nearest=0;for(let j=1;j<curve.length;j++)if(distance(curve[j],b)<distance(curve[nearest],b))nearest=j;indices[i]=out.length+nearest;out.push(...curve);
 }indices[points.length-1]=out.length;out.push({...points.at(-1)});const kept=[],mapped=[];for(let i=0;i<out.length;i++){if(!i||distance(out[i],out[i-1])>.001)kept.push(out[i]);mapped[i]=kept.length-1;}return{points:kept,indices:indices.map(i=>mapped[i])};
}
export function roundMetroPath(points,options={}){return roundedMetroGeometry(points,options).points;}
export function metroPolyline(points){const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+distance(points[i-1],points[i]));return{points,lengths,length:lengths.at(-1)||0};}
export function sampleMetroPolyline(path,at,offset=0){
 const d=Math.max(0,Math.min(path.length,at));let lo=1,hi=path.points.length-1;
 while(lo<hi){const m=(lo+hi)>>>1;if(path.lengths[m]<d)lo=m+1;else hi=m;}
 const a=path.points[lo-1]||path.points[0],b=path.points[lo]||a,t=Math.max(0,Math.min(1,(d-(path.lengths[lo-1]||0))/Math.max(.0001,(path.lengths[lo]||0)-(path.lengths[lo-1]||0)))),p=mix(a,b,t);
 const tangent=i=>{const p=path.points[i],a=path.points[Math.max(0,i-1)],b=path.points[Math.min(path.points.length-1,i+1)],al=Math.hypot(p.x-a.x,p.z-a.z)||1,bl=Math.hypot(b.x-p.x,b.z-p.z)||1;return{x:(p.x-a.x)/al+(b.x-p.x)/bl,z:(p.z-a.z)/al+(b.z-p.z)/bl};};
 const ta=tangent(lo-1),tb=tangent(lo),heading=Math.atan2(ta.x+(tb.x-ta.x)*t,ta.z+(tb.z-ta.z)*t);
 return{...p,x:p.x+Math.cos(heading)*offset,z:p.z-Math.sin(heading)*offset,heading};
}
/** Five physical trains in each direction share one timetable. Terminal
 * crossovers keep the same train on the correct return track without a reset. */
export function createMetroSchedule(line,{speed=line.authored?LIBERTY_METRO_BASE_SPEED:LIBERTY_METRO_SPEED,dwell=7,trainsPerDirection=line.authored?1:LIBERTY_METRO_TRAINS_PER_DIRECTION}={}){
 if(!Number.isFinite(speed)||speed<=0||!Number.isFinite(dwell)||dwell<=0||!Number.isInteger(trainsPerDirection)||trainsPerDirection<1||trainsPerDirection>16||!line.segments?.length)throw Error('Invalid metro service');
 const points=[],stops=[{stationId:line.segments[0].from,distance:0}],stationIndices=[0],legs=[];let length=0;
 for(const segment of line.segments){const segmentPoints=line.authored?segment.points:cleanMetroSegment(segment.points),p=metroPolyline(segmentPoints);if(!points.length)points.push(...segmentPoints);else points.push(...segmentPoints.slice(1));length+=p.length;stops.push({stationId:segment.to,distance:length});stationIndices.push(points.length-1);}
 const geometry=line.authored?{points,indices:points.map((_,i)=>i)}:roundedMetroGeometry(points,{radius:16}),rounded=metroPolyline(geometry.points),sampled=[],samples=new Set(rounded.lengths);
 for(let at=0;at<rounded.length;at+=1.6)samples.add(at);for(const at of[...samples].sort((a,b)=>a-b)){const p=sampleMetroPolyline(rounded,at);sampled.push({x:p.x,y:p.y,z:p.z});}
 const path=metroPolyline(sampled);
 // Rounding can shorten an intersection. Project each stop onto the same
 // rounded track used by both rails and trains, so dwell never jumps position.
 for(let i=0;i<stops.length;i++)stops[i].distance=rounded.lengths[geometry.indices[stationIndices[i]]];
 stops[0].distance=Math.min(12,path.length/4);stops.at(-1).distance=Math.max(stops[0].distance,path.length-Math.min(12,path.length/4));
 const first=stops[0].distance,last=stops.at(-1).distance,span=last-first,fixedTrack=line.trackOffset!==undefined||line.authored;
 if(!fixedTrack){
  // A tiny fixture/short branch cannot fit the requested fleet at unrestricted
  // speed. Source production lines retain the requested 21 units/s; the bound
  // protects both a shared turnback berth and intermediate platform headway.
  const approach=HALF_TRAIN+1+CROSSOVER_LENGTH+HALF_TRAIN,clearDistance=span/trainsPerDirection-2*approach;
  if(clearDistance<=0)throw Error('Metro line is too short for this fleet and terminal crossovers');
  const terminalDwell=(2-stops.length/trainsPerDirection)*dwell;
  if(terminalDwell>0)speed=Math.min(speed,clearDistance/(terminalDwell+1));
  const platformDwell=(1-stops.length/trainsPerDirection)*dwell;
  if(platformDwell>0)speed=Math.min(speed,(span/trainsPerDirection-2*HALF_TRAIN)/(platformDwell+1));
 }
 let elapsed=0;
 for(const direction of [1,-1]){const order=direction===1?stops:[...stops].reverse();for(let i=0;i<order.length;i++){
  const stop=order[i];legs.push({start:elapsed,end:elapsed+dwell,from:stop.distance,to:stop.distance,direction,stationId:stop.stationId});elapsed+=dwell;
  if(i+1<order.length){const next=order[i+1],seconds=Math.abs(next.distance-stop.distance)/speed;legs.push({start:elapsed,end:elapsed+seconds,from:stop.distance,to:next.distance,direction,fromStation:stop.stationId,toStation:next.stationId});elapsed+=seconds;}
 }}
 const cycle=elapsed;
 const slots=Array.from({length:trainsPerDirection*2},(_,i)=>i),headway=cycle/slots.length;
 const phaseFor=slot=>{if(!slots.includes(slot))throw Error('Unknown metro train slot');return Math.floor(slot/2)*headway+(slot%2)*cycle/2;};
 function offsetAt(at,direction){if(fixedTrack)return line.trackOffset??0;const progress=direction>0?(at-first-HALF_TRAIN-1)/CROSSOVER_LENGTH:(last-HALF_TRAIN-1-at)/CROSSOVER_LENGTH,t=Math.max(0,Math.min(1,progress)),smooth=t*t*(3-2*t);return direction>0?-2.2+4.4*smooth:2.2-4.4*smooth;}
 function trackAt(at,direction){const p=sampleMetroPolyline(path,at,offsetAt(at,direction)),lo=Math.max(0,at-.2),hi=Math.min(path.length,at+.2),a=sampleMetroPolyline(path,lo,offsetAt(lo,direction)),b=sampleMetroPolyline(path,hi,offsetAt(hi,direction));return{...p,heading:Math.atan2(b.x-a.x,b.z-a.z)+(direction<0?Math.PI:0)};}
 function state(seconds,slot=0){const t=((seconds+phaseFor(slot))%cycle+cycle)%cycle,leg=legs.find(l=>t<l.end)||legs.at(-1),u=(t-leg.start)/Math.max(.001,leg.end-leg.start),at=leg.from+(leg.to-leg.from)*u,trackOffset=offsetAt(at,leg.direction);
  const pose=trackAt(at,leg.direction);return{...pose,id:line.id+'-'+slot,lineId:line.id,trackOffset,distance:at,direction:leg.direction,dwelling:leg.from===leg.to,stationId:leg.stationId||null,passengerSeconds:t};}
 function nextRide(fromStation,toStation,earliest,{boardingMargin=.5,boardingSeconds=0}={}){
  if(!Number.isFinite(earliest)||!Number.isFinite(boardingMargin)||boardingMargin<0||!Number.isFinite(boardingSeconds)||boardingSeconds<0||boardingSeconds+boardingMargin>dwell)return null;let best=null;
  const a=stops.findIndex(p=>p.stationId===fromStation),b=stops.findIndex(p=>p.stationId===toStation);if(a<0||b<0||a===b)return null;const direction=Math.sign(b-a);
  for(const slot of slots)for(const leg of legs)if(leg.stationId===fromStation&&leg.direction===direction){const end=legs.find(l=>l.stationId===toStation&&l.direction===direction&&l.start>=leg.end);if(!end)continue;const phase=phaseFor(slot),turn=Math.ceil((earliest+boardingSeconds+boardingMargin+phase-leg.end)/cycle),departure=turn*cycle+leg.end-phase,boardAt=Math.max(earliest,turn*cycle+leg.start-phase)+boardingSeconds,arrival=turn*cycle+end.start-phase;if(!best||departure<best.departure)best={slot,trainId:line.id+'-'+slot,boardAt,departure,arrival,direction};}return best;
 }
 const crossovers=[],crossoverGaps=[];
 if(!fixedTrack)for(const direction of[1,-1]){const start=direction>0?first+HALF_TRAIN+1:last-HALF_TRAIN-1,points=[],gap=[];for(let n=0;n<=24;n++){const at=start+direction*CROSSOVER_LENGTH*n/24,p=sampleMetroPolyline(path,at,offsetAt(at,direction)),g=sampleMetroPolyline(path,at);points.push({x:p.x,y:p.y,z:p.z});gap.push({x:g.x,y:g.y,z:g.z});}crossovers.push(metroPolyline(points));crossoverGaps.push(metroPolyline(gap));}
 return{line,path,stops,legs,cycle,speed,dwell,slots,trainsPerDirection,headway,phaseFor,offsetAt,trackAt,crossovers,crossoverGaps,state,nextRide};
}
