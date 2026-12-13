import type{LibertyPoint,LibertyNode,LibertyGraph}from'./liberty-world.mjs';
export type LibertyAnchorAccessData={version:1;coordinateSpace:'native-y-up';fingerprints:{navigation:string;roads:string;bvh:string;mask:string};rows:Array<{mode:'walk'|'car';from:LibertyPoint;allowed:string[]}>};
export function createLibertyAnchorAccess(data:LibertyAnchorAccessData,graph:LibertyGraph|{nodeById(id:string):LibertyNode|null}):{allowed(point:LibertyPoint,node:LibertyNode,mode:string):boolean|undefined;stats():{verifiedEndpointModes:number}};
