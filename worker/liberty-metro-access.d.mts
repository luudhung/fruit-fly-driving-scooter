import type{LibertyAnchorAccessData}from'./liberty-anchor-access.mjs';
export function mergeLibertyMetroAccess(base:LibertyAnchorAccessData):LibertyAnchorAccessData;
export function libertyMetroStationApproved(stationId:string):boolean;
export function libertyMetroStationPoint(stationId:string):{x:number;y:number;z:number}|null;
