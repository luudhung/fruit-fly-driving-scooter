import type{buildLibertyRoutingTables,LibertyRoutingTables}from'./liberty-routing-tables.mjs';
export function decodeLibertyPackedRouting(packed:Uint8Array,decodedBytes:number,options?:Parameters<typeof buildLibertyRoutingTables>[1]):LibertyRoutingTables;
