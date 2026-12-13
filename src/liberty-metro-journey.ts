import{createLibertyMetroItineraryPlanner}from'../worker/liberty-metro-itinerary.mjs';
import{libertyMetroStationApproved}from'../worker/liberty-metro-access.mjs';
import type{LibertyCityServices}from'./liberty-city-services.ts';
import type{LibertyPosition,LibertyMetroJourney}from'./liberty-life-projection.ts';
/** Presentation adapter for the same serializable planner used by residents.
 * The authoritative resident owns its saved itinerary, finances and arrivals. */
export class LibertyMetroJourneyPlanner{
 private planner:ReturnType<typeof createLibertyMetroItineraryPlanner>;
 private readonly services:LibertyCityServices;
 private readonly scale:number;
 private readonly route:(a:LibertyPosition,b:LibertyPosition)=>LibertyPosition[];
 private readonly stationAllowed:(id:string)=>boolean;
 private timeScale:number;
 private readonly revision:string;
 constructor(services:LibertyCityServices,scale:number,route:(a:LibertyPosition,b:LibertyPosition)=>LibertyPosition[],stationAllowed=libertyMetroStationApproved,timeScale=120,revision='0000000000000000'){
  this.services=services;this.scale=scale;this.route=route;this.stationAllowed=stationAllowed;this.timeScale=timeScale;this.revision=revision;this.planner=this.makePlanner();
 }
 private makePlanner(){return createLibertyMetroItineraryPlanner({services:this.services,worldScale:this.scale,timeScale:this.timeScale,revision:this.revision,routeWalk:this.route,stationAllowed:this.stationAllowed});}
 setTimeScale(value:number){if(!Number.isFinite(value)||value<=0)throw Error('Invalid city presentation clock');if(value===this.timeScale)return;this.timeScale=value;this.planner=this.makePlanner();}
 plan(from:LibertyPosition,to:LibertyPosition,gameNow:number):LibertyMetroJourney|null{
  const itinerary=this.planner.plan(from,to,gameNow);if(!itinerary)return null;this.planner.validate(itinerary);
  return{arrivesAt:itinerary.arrivesAt,rides:itinerary.rides.map(r=>({lineId:r.lineId,trainId:r.trainId,fromStation:r.fromStation,toStation:r.toStation,boardsAt:r.boardsAt,departsAt:r.departsAt!,arrivesAt:r.arrivesAt})),sample:at=>{const p=this.planner.sample(itinerary,at);return{x:p.x,y:p.y,z:p.z,heading:p.heading,visible:!p.onTrain,onMetro:p.onTrain,...(p.trainId?{metroTrainId:p.trainId}:{})};}};
 }
}
