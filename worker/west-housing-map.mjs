// Append-only West City infill. Existing households and their original parcel
// coordinates remain untouched; new homes use the normal apartment economy.
export const WEST_HOUSING_BOUNDS={minX:-1054,maxX:-450,minZ:-540,maxZ:416};
export const WEST_HOUSING_ROADS=[
 {id:'WEST-INFILL-OUTER-AVENUE',x:-1038,z:-98,w:9,d:876},
 {id:'WEST-INFILL-NORTH-STREET',x:-744,z:-536,w:588,d:9},
 ...[-920,-600].map(x=>({id:`WEST-INFILL-NORTH-AVENUE-${x}`,x,z:-438,w:9,d:196})),
];
const overlaps=(a,b,margin=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+margin&&Math.abs(a.z-b.z)<(a.d+b.d)/2+margin;
const hash=(x,z)=>{let value=(Math.imul(x+1537,73856093)^Math.imul(z+2011,19349663))>>>0;value=Math.imul(value^(value>>>16),2246822507)>>>0;return(value^(value>>>13))>>>0;};
export function planWestHousing({buildings=[],roads=[],water=[],reserved=[]}={}){
 const bounds=WEST_HOUSING_BOUNDS,allRoads=[...roads,...WEST_HOUSING_ROADS],homes=[];
 // Twenty-two metre parcels leave permanent alleys between neighbours and
 // south-facing entrances. Narrow leftover strips stay sidewalks/courtyards.
 for(const [pass,spacing,offset]of [[0,22,10],[1,8,8]])for(let xi=0,x=bounds.minX+offset;x<bounds.maxX-8;xi++,x+=spacing)for(let zi=0,z=bounds.minZ+offset;z<bounds.maxZ-8;zi++,z+=spacing){
  const seed=hash(xi+pass*1000,zi),w=pass?12:16+(seed%3)*2,d=pass?14:16+((seed>>>4)%3)*2;
  const home={id:`WEST-INFILL-${pass}-${xi}-${zi}`,name:`West City Residences ${pass+1}-${xi+1}-${zi+1}`,x,z,w,d,h:30+((seed>>>8)%35)*3,kind:'apartment',rent:24,purchaseValue:5800};
  if(allRoads.some(r=>overlaps(home,r,3.2))||water.some(r=>overlaps(home,r,3))||reserved.some(r=>overlaps(home,r,2))||buildings.some(r=>overlaps(home,r,4))||homes.some(r=>overlaps(home,r,4)))continue;
  homes.push(home);
 }
 return {homes,roads:WEST_HOUSING_ROADS.map(r=>({...r}))};
}
