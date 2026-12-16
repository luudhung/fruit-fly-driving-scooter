import {CITY_ACTOR_SCALE} from './city-actor-scale.ts';
export const PLAYER_CAR_PASSENGER_SCALE=.46*CITY_ACTOR_SCALE;
export const PLAYER_CAR_DRIVER_EYE={side:.38,height:1.45,forward:-.30};
export const PLAYER_CAR_PASSENGER_BODY={side:-.41,height:1.18,forward:-.30};
/** Same YXZ cabin transform as PlayerCarVisual: +X driver, −X passenger,
 * +Z bonnet. Both front seats share a row, behind the dashboard. */
export function playerCarCabinPoint(car:{x:number;y:number;z:number;heading?:number;pitch?:number},seat:{side:number;height:number;forward:number}){
 const heading=car.heading||0,pitch=car.pitch||0,side=seat.side*CITY_ACTOR_SCALE,forward=(seat.forward*Math.cos(pitch)-seat.height*Math.sin(pitch))*CITY_ACTOR_SCALE;
 return{x:car.x+side*Math.cos(heading)+forward*Math.sin(heading),y:car.y+(seat.height*Math.cos(pitch)+seat.forward*Math.sin(pitch))*CITY_ACTOR_SCALE,z:car.z-side*Math.sin(heading)+forward*Math.cos(heading)};
}
