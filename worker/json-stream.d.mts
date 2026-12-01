export type JsonStreamOptions={skipRootKeys?:string[];keepRootKeys?:string[]|null;stopBeforeRootKey?:string|null;afterChunk?:()=>void|Promise<void>;onContainer?:(path:Array<string|number>,value:any,totalBytes:number)=>void;onValue?:(path:Array<string|number>,value:any,totalBytes:number)=>void;onChunk?:(bytes:number,totalBytes:number)=>void};
export function jsonValueStream(value:any):ReadableStream<Uint8Array>;
export function readJsonStream(stream:ReadableStream<Uint8Array>,options?:JsonStreamOptions):Promise<any>;
