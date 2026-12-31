/** Website categories describe uses, not opening hours/capacities or tenants. */
const categories={
 'safe-house':['housing'],'pay-n-spray':['service'],'gun-shop':['shopping'],hospital:['health'],
 'police-station':['government'],'fire-station':['government'],'fast-food':['food'],restaurant:['food'],
 bar:['leisure'],nightclub:['leisure'],club:['leisure'],'strip-club':['leisure'],
 'internet-cafe':['shopping'],clothing:['shopping'],'car-wash':['service'],bowling:['leisure'],pool:['leisure'],darts:['leisure'],golf:['leisure'],
};
const tags={residential:'housing',retail:'shopping',shop:'shopping',restaurant:'food',office:'work',government:'government',industrial:'industrial',hotel:'hotel',leisure:'leisure',transportation:'transport',transport:'transport',nature:'park',religious:'civic'};
const todayCategories={food:'food',store:'shopping',clothes:'shopping',gun:'shopping',hospital:'health',police:'government',fire:'government',safehouse:'housing',garage:'service',transport:'transport'};
export function libertyPublicPlacePurpose(place,{corroboratingCategories=[]}={}){
 const values=place.tags||[],explicitMedical=/\b(?:medical|hospital)\b/i.test(place.name||'')&&!/^old hospital$/i.test(place.name||''),purposes=[...new Set([...(categories[place.category]||[]),...values.map(t=>tags[t]).filter(Boolean),...corroboratingCategories.map(c=>todayCategories[c]).filter(Boolean),...(explicitMedical?['health']:[])])];
 return{purposes,evidence:purposes.length?'public-category':'unclassified',active:!values.some(t=>['closed','renovated','reused'].includes(t)),review:values.includes('closed')?'closed-source-venue':values.some(t=>['renovated','reused'].includes(t))?'historical-use-needs-review':!purposes.length?'no-published-function':null};
}
export function matchLibertyPlaceBody(place,bodies,registration,{maxDistance=12,ambiguityMargin=2,sourceAnchor=null}={}){
 if(![place.x,place.y,registration.offsetX,registration.offsetZ].every(Number.isFinite))throw Error('Invalid game/source registration');
 const point={x:place.x+registration.offsetX,z:registration.offsetZ-place.y};
 const candidates=bodies.flatMap(b=>{const lo=b.bounds.min,hi=b.bounds.max,distance=Math.hypot(Math.max(lo[0]-point.x,0,point.x-hi[0]),Math.max(lo[2]-point.z,0,point.z-hi[2])),centre=Math.hypot(point.x-(lo[0]+hi[0])/2,point.z-(lo[2]+hi[2])/2);return distance<=maxDistance?[{id:b.name,distance,score:distance+.035*centre}]:[];});
 candidates.sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id));
 if(sourceAnchor){const known=candidates.find(c=>c.id===sourceAnchor);if(!known)throw Error('Named source anchor no longer overlaps its map pin');return{status:'named-source-anchor',point,bodyId:known.id,candidates:candidates.slice(0,4)};}
 const ambiguous=candidates.length>1&&candidates[1].score-candidates[0].score<ambiguityMargin;
 return{status:!candidates.length?'no-source-body':ambiguous?'ambiguous-source-bodies':'source-body-association',point,bodyId:candidates.length&&!ambiguous?candidates[0].id:null,candidates:candidates.slice(0,4)};
}
