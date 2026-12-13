import type{LibertyGraph,LibertyEdge,LibertyNode,createLibertyNavigation}from'./liberty-world.mjs';
export type LibertyRoutingTables={positions:Float64Array;nodeModes:Uint8Array;labels:Record<number,string>;labelIndices:Map<string,number>;viaOffsets:Uint32Array;viaPositions:Float64Array;edgeModes:Uint8Array;costs:Float64Array;offsets:Uint32Array;neighbors:Uint32Array;arcEdges:Int32Array;components:Record<string,Int32Array>;bins:Map<string,Uint32Array>;edges:number;componentCounts:Record<string,number>;largestComponentNodes:Record<string,number>;byteLength:number};
export function routingTableNode(t:LibertyRoutingTables,index:number):LibertyNode;
export function routingTableIndex(t:LibertyRoutingTables,id:string):number;
export function libertyRoutingIdentity(positions:Float64Array,nodeModes:Uint8Array,labels?:Record<number,string>):Pick<LibertyRoutingTables,'positions'|'nodeModes'|'labels'|'labelIndices'>;
export function assembleLibertyRoutingColumns(columns:{positions:Float64Array;nodeModes:Uint8Array;labels:Record<number,string>;from:Uint32Array;to:Uint32Array;oneWay:Uint8Array;viaOffsets:Uint32Array;viaPositions:Float64Array;edgeModes:Uint8Array}):LibertyRoutingTables;
export function buildLibertyRoutingTables(source:any,options?:{extraEdges?:LibertyEdge[]|((getNode:(id:string)=>LibertyNode|null)=>LibertyEdge[])}):LibertyRoutingTables;
export function createLibertyTableNavigation(t:LibertyRoutingTables,options?:Parameters<typeof createLibertyNavigation>[1]&{maxCachedPoints?:number}):ReturnType<typeof createLibertyNavigation>&{nodeById(id:string):LibertyNode|null};
