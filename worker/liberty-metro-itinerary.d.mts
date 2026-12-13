import type{LibertyCityServices,LibertyMetroStation}from'../src/liberty-city-services.ts';
import type{LibertyRouteReferences}from'./liberty-routing-tables.mjs';
import type{LibertySourcePaths}from'./liberty-source-paths.mjs';
export type MetroPosition={x:number;y:number;z:number};
export type MetroWalkLeg={kind:'walk';stage:string;start:number;end:number}&({points:MetroPosition[];sourceRoute?:never}|{sourceRoute:LibertyRouteReferences;points?:never});
export type MetroWaitLeg={kind:'wait';stage:string;start:number;end:number;position:MetroPosition};
export type MetroRideLeg={kind:'ride';stage:string;start:number;end:number;lineId:string;slot:number;trainId:string;fromStation:string;toStation:string;direction:number};
export type MetroBoarding={lineId:string;slot:number;direction:number;trainId:string;fromStation:string;toStation:string;boardingStart:number;boardsAt:number;departsAt?:number;arrivesAt:number};
export type LibertyMetroItinerary={version:1;revision:string;layoutSignature:string;worldScale:number;timeScale:number;startedAt:number;arrivesAt:number;walkingSpeed:number;from:MetroPosition;to:MetroPosition;legs:Array<MetroWalkLeg|MetroWaitLeg|MetroRideLeg>;rides:MetroBoarding[]};
export function createLibertyMetroItineraryPlanner(options:{services:LibertyCityServices;worldScale?:number;timeScale?:number;revision:string;routeWalk:(a:MetroPosition,b:MetroPosition)=>MetroPosition[];stationAllowed?:(id:string)=>boolean;sourcePaths?:LibertySourcePaths}):{
 plan(from:MetroPosition,to:MetroPosition,gameNow:number,options?:{walkingSpeed?:number}):LibertyMetroItinerary|null;
 validate(plan:unknown):boolean;
 minimumAccessSeconds(from:MetroPosition,to:MetroPosition,options?:{walkingSpeed?:number}):number;
 sample(plan:LibertyMetroItinerary,gameNow:number):MetroPosition&{heading:number;onTrain:boolean;trainId?:string;lineId?:string;stage:string;legIndex:number};
 exitPlan(stationId:string,lineId:string,direction:number,gameNow:number,options?:{walkingSpeed?:number}):LibertyMetroItinerary|null;
 boardings(plan:LibertyMetroItinerary):MetroBoarding[];
 revision:string;timeScale:number;layoutSignature:string;stations:LibertyMetroStation[];
 stationComponents(navigation:{anchors(p:MetroPosition,mode:'walk',options:{verifiedOnly:boolean}):Array<{component:string}>}):Set<string>;
};
