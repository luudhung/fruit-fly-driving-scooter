export type MetroPoint={x:number;y:number;z:number};
export type MetroLine={id:string;name:string;color:number;segments:Array<{from:string;to:string;points:MetroPoint[]}>};
export type MetroPath={points:MetroPoint[];lengths:number[];length:number};
export function roundMetroPath(points:MetroPoint[],options?:{radius?:number;spacing?:number;clear?:(p:MetroPoint)=>boolean}):MetroPoint[];
export function metroPolyline(points:MetroPoint[]):MetroPath;
export function sampleMetroPolyline(path:MetroPath,at:number,offset?:number):MetroPoint&{heading:number};
export function createMetroSchedule(line:MetroLine,options?:{speed?:number;dwell?:number}):{line:MetroLine;path:MetroPath;stops:Array<{stationId:string;distance:number}>;legs:Array<{start:number;end:number;from:number;to:number;direction:number;stationId?:string;fromStation?:string;toStation?:string}>;cycle:number;state:(seconds:number,slot?:number)=>MetroPoint&{id:string;lineId:string;distance:number;trackOffset:number;direction:number;heading:number;dwelling:boolean;stationId:string|null;passengerSeconds:number}};
