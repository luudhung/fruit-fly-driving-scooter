export const GATE_TURNAROUND_VERSION:number;
import type {VisitorAircraft} from './visitor-aviation.mjs';
export function airportOperatingFlights(flights:VisitorAircraft[],now:number):VisitorAircraft[];
export function prioritizeGroundDeparture(state:any,flight:VisitorAircraft,flights:VisitorAircraft[],readyAt:number):boolean;
export function priorityArrivalConflict(flight:VisitorAircraft,flights:VisitorAircraft[],now:number):boolean;

export function emptyAircraftDeadline(flight:VisitorAircraft):number;
export function airportPlanningTurn(state:any,flight:VisitorAircraft):boolean;
export function holdAirportDeparture(flight:VisitorAircraft,now:number,reason?:string):boolean;
export function resumeAirportDeparture(state:any,flight:VisitorAircraft,flights:VisitorAircraft[],readyAt:number):boolean;
export function holdAirportArrival(flight:VisitorAircraft,now:number,pose:any,reason?:string):boolean;

export function urgentArrivalFlights(flights:VisitorAircraft[],now:number):VisitorAircraft[];
export function arrivalNeedsReclearance(flight:VisitorAircraft,now:number):boolean;

export function planGateDeparture(flight:VisitorAircraft,earliest:number,flights:VisitorAircraft[]):number;
