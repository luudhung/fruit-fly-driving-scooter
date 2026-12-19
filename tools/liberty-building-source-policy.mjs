/** Geometric source evidence, not a tenant/cadastral survey. In particular,
 * Bushwick building names containing `bush` are not evidence of vegetation. */
const auxiliary=/night|nite|emiss|emmis|emiswin|glow|glue|graff|decal|overlay|sign|_sgn|drain|gutter|railing|fence|cable|bridge.*emis|(?:wins?|windows?)_e(?:$|_)/i;
const wall=/brick|brik|brck|brk|(?:^|_)wal(?:l|sect)|wall[0-9_]|render|plaster|resi|tenem|_tnt|brownst|(?:^|_)hse|facade|bushproj|(?:shop|store)_front|fac[0-9]/i;
const roof=/roof|rooftar|roofcon|roofasph/i;
const ground=/pavement|asphalt|tarmac|road|grass|ground|(?:^|_)grnd|mud|dirt|foliage|leaf|leaves|bark|trunk|ivy/i;
const structural=/bbrij(?:cab|sup|road|det)|(?:^|_)brg(?:_|[0-9])|boardwalk|curbs?|retaining|seawall|(?:^|_)road(?:_|[0-9])|hiway|freeway|fwroad|railtrack|bridgecabl|(?:^|_)land_|parkpiece|(?:^|_)grnd|(?:^|_)(?:tank|silo|gantry|pier|dock|jetty|tunnel)(?:_|[0-9])/i;
export function libertyFacadeMaterial(name){return !auxiliary.test(name)&&wall.test(name)&&!roof.test(name);}
export function libertyPhysicalFacadeMaterial(name){return !auxiliary.test(name)&&!ground.test(name)&&!roof.test(name);}
export function classifyLibertySourceBody(object){
 const lo=object.bounds.min,hi=object.bounds.max,height=hi[1]-lo[1],width=hi[0]-lo[0],depth=hi[2]-lo[2];let wallArea=0,roofArea=0,verticalArea=0,auxiliaryArea=0;
 for(const m of object.materials){verticalArea+=m.verticalArea;if(libertyFacadeMaterial(m.name))wallArea+=m.verticalArea;if(roof.test(m.name)&&!auxiliary.test(m.name))roofArea+=m.upperUpArea;if(auxiliary.test(m.name))auxiliaryArea+=m.area;}
 const topArea=object.materials.filter(m=>!auxiliary.test(m.name)&&!ground.test(m.name)).reduce((s,m)=>s+m.upperUpArea,0),directions=object.directionAreas?.filter(v=>v>=10).length||0;
 const metrics={height,width,depth,wallArea,roofArea,verticalArea,auxiliaryArea,topArea,directions};
 if(structural.test(object.name))return{kind:'infrastructure',reason:'source-structural-object',metrics};
 if(height>=4&&Math.min(width,depth)>=3&&wallArea>=25&&roofArea>=5)return{kind:'body',reason:'source-opaque-wall-and-upper-roof',metrics};
 if(height>=4&&Math.min(width,depth)>=3&&directions>=3&&verticalArea>=100&&topArea>=Math.max(25,width*depth*.12))return{kind:'body',reason:'source-enclosing-facades-and-upper-surface',metrics};
 return{kind:'fragment-or-review',reason:auxiliaryArea>0&&wallArea<25?'source-trim-or-lighting-only':wallArea>=25?'wall-fragment-without-verified-roof':'no-verified-building-envelope',metrics};
}
