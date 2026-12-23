export type MetroPoint={x:number;y:number;z:number};
export type LibertyMetroLine={id:string;name:string;color:number;authored?:boolean;trackOffset?:number;sources?:string[];segments:Array<{from:string;to:string;points:MetroPoint[]}>};
export type LibertyMetroSupport={lineId:string;at:number;center:MetroPoint;feet:MetroPoint[];beam:[MetroPoint,MetroPoint]};
export type LibertyMetroStation=MetroPoint&{id:string;name:string;terminalEntry?:MetroPoint;terminalApronPath?:MetroPoint[];streetLift?:MetroPoint;streetLiftWidth?:number;accessPath?:MetroPoint[];constructedAccess?:boolean;landings?:Array<MetroPoint&{lineId:string;side?:number}>};
export type LibertyCityServices={version:1;airport?:import('./liberty-airport-layout.ts').FrancisAirport;landmarks:Array<MetroPoint&{id:string;kind:string;name:string;sourceObject?:string;access:MetroPoint;entranceId:string}>;bindings:Record<string,string>;metro:{stations:LibertyMetroStation[];lines:LibertyMetroLine[];supports?:LibertyMetroSupport[]};railways?:{lines:LibertyMetroLine[]};bridgeWalks?:Array<{id:string;name:string;width:number;points:MetroPoint[]}>;audit:{unconnected:unknown[]}};

/** Legacy race destinations have no physical GTA circuit until explicitly bound. */
export function libertyTaxiTargetAvailable(id:string,name:string,bindings:Readonly<Record<string,string>>={}){return Boolean(bindings[id])||!/(?:north.f1|\bf1\b|formula|paddock|grand.prix)/i.test(id+' '+name);}
