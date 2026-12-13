import type{LibertyRouteReferences,createLibertyTableNavigation}from'./liberty-routing-tables.mjs';
export type LibertySourcePaths={route(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}):LibertyRouteReferences|null;point(record:LibertyRouteReferences,index:number):{x:number;y:number;z:number};validate(record:LibertyRouteReferences):boolean};
export function createLibertySourcePaths(navigation:ReturnType<typeof createLibertyTableNavigation>,worldScale:number):LibertySourcePaths;
