import {buildLibertyGroundDrawing,type LibertyGroundDrawing} from './liberty-ground-drawing.ts';

/** Transfer the sole decoded source buffer out and back. The short-lived worker
 * owns normals/partitioning; the render thread stays available for the skyline. */
export async function prepareLibertyGroundDrawing(buffer:ArrayBuffer):Promise<{buffer:ArrayBuffer;drawing:LibertyGroundDrawing}>{
 if(typeof Worker==='undefined')return{buffer,drawing:buildLibertyGroundDrawing(buffer)};
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./liberty-ground-worker.ts',import.meta.url),{type:'module'});
  const finish=(error?:unknown,value?:{buffer:ArrayBuffer;drawing:LibertyGroundDrawing})=>{clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(value!);};
  const timer=setTimeout(()=>finish(Error('Code ground preparation timed out')),90000);
  worker.onmessage=({data})=>data.error?finish(Error(data.error)):finish(undefined,data);
  worker.onerror=event=>finish(Error(event.message||'Code ground worker failed'));
  worker.onmessageerror=()=>finish(Error('Code ground worker response failed'));
  try{worker.postMessage({buffer},[buffer]);}catch(error){finish(error);}
 });
}
