export type MetroPoint={x:number;y:number;z:number};
export type LibertyMetroLine={id:string;name:string;color:number;segments:Array<{from:string;to:string;points:MetroPoint[]}>};
export type LibertyCityServices={version:1;landmarks:Array<MetroPoint&{id:string;kind:string;name:string;sourceObject?:string;access:MetroPoint;entranceId:string}>;bindings:Record<string,string>;metro:{stations:Array<MetroPoint&{id:string;name:string}>;lines:LibertyMetroLine[]};audit:{unconnected:unknown[]}};

/** Legacy race destinations have no physical GTA circuit until explicitly bound. */
export function libertyTaxiTargetAvailable(id:string,name:string,bindings:Readonly<Record<string,string>>={}){return Boolean(bindings[id])||!/(?:north.f1|\bf1\b|formula|paddock|grand.prix)/i.test(id+' '+name);}
