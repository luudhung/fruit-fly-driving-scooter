// Append-only West City infill. Existing households and their original parcel
// coordinates remain untouched; new homes use the normal apartment economy.
export const WEST_HOUSING_BOUNDS={minX:-1054,maxX:-450,minZ:-540,maxZ:416};
export const SPACEPORT_HOUSING_CLEARANCE={x:-752,z:-459,w:604,d:186};
export const spaceportHousingRemoved=home=>String(home?.id||'').startsWith('WEST-INFILL-')&&overlaps(home,SPACEPORT_HOUSING_CLEARANCE);
export const WEST_HOUSING_ROADS=[
 {id:'WEST-INFILL-OUTER-AVENUE',x:-1038,z:-98,w:9,d:876},
 {id:'WEST-INFILL-NORTH-STREET',x:-744,z:-536,w:588,d:9},
 ...[-920,-600].map(x=>({id:`WEST-INFILL-NORTH-AVENUE-${x}`,x,z:-438,w:9,d:196})),
];
const overlaps=(a,b,margin=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+margin&&Math.abs(a.z-b.z)<(a.d+b.d)/2+margin;
const hash=(x,z)=>{let value=(Math.imul(x+1537,73856093)^Math.imul(z+2011,19349663))>>>0;value=Math.imul(value^(value>>>16),2246822507)>>>0;return(value^(value>>>13))>>>0;};
// A local parcel only needs neighbours in its own cells. Scanning every road
// and building in all three countries for every candidate exceeds edge startup.
function parcelIndex(bounds){
 const cells=new Map(),size=32;
 const range=(r,margin)=>[Math.floor((r.x-r.w/2-margin)/size),Math.floor((r.x+r.w/2+margin)/size),Math.floor((r.z-r.d/2-margin)/size),Math.floor((r.z+r.d/2+margin)/size)];
 return {
  add(rect,margin){
   if(rect.x+rect.w/2+margin<bounds.minX||rect.x-rect.w/2-margin>bounds.maxX||rect.z+rect.d/2+margin<bounds.minZ||rect.z-rect.d/2-margin>bounds.maxZ)return;
   const span=range(rect,margin),x0=Math.max(span[0],Math.floor(bounds.minX/size)),x1=Math.min(span[1],Math.floor(bounds.maxX/size)),z0=Math.max(span[2],Math.floor(bounds.minZ/size)),z1=Math.min(span[3],Math.floor(bounds.maxZ/size)),entry={rect,margin};
   for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const key=x+','+z;let values=cells.get(key);if(!values)cells.set(key,values=[]);values.push(entry);}
  },
  blocked(rect){
   const [x0,x1,z0,z1]=range(rect,0);
   for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const entry of cells.get(x+','+z)||[])if(overlaps(rect,entry.rect,entry.margin))return true;
   return false;
  },
 };
}
export function planWestHousing({buildings=[],roads=[],water=[],reserved=[]}={}){
 const bounds=WEST_HOUSING_BOUNDS,allRoads=[...roads,...WEST_HOUSING_ROADS],homes=[];
 const occupied=parcelIndex(bounds);
 for(const r of allRoads)occupied.add(r,3.2);
 for(const r of water)occupied.add(r,3);
 for(const r of reserved)occupied.add(r,2);
 for(const r of buildings)occupied.add(r,4);
 // Twenty-two metre parcels leave permanent alleys between neighbours and
 // south-facing entrances. Narrow leftover strips stay sidewalks/courtyards.
 for(const [pass,spacing,offset]of [[0,22,10],[1,8,8]])for(let xi=0,x=bounds.minX+offset;x<bounds.maxX-8;xi++,x+=spacing)for(let zi=0,z=bounds.minZ+offset;z<bounds.maxZ-8;zi++,z+=spacing){
  const seed=hash(xi+pass*1000,zi),w=pass?12:16+(seed%3)*2,d=pass?14:16+((seed>>>4)%3)*2;
  const home={id:`WEST-INFILL-${pass}-${xi}-${zi}`,name:`West City Residences ${pass+1}-${xi+1}-${zi+1}`,x,z,w,d,h:30+((seed>>>8)%35)*3,kind:'apartment',rent:24,purchaseValue:5800};
  if(occupied.blocked(home))continue;
  homes.push(home);occupied.add(home,4);
 }
 return {homes:homes.filter(h=>!spaceportHousingRemoved(h)),roads:WEST_HOUSING_ROADS.map(r=>({...r}))};
}
