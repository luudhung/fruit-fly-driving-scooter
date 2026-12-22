import {buildLibertyGroundDrawing} from './liberty-ground-drawing.ts';
const port=self as unknown as {onmessage:((event:{data:{buffer:ArrayBuffer}})=>void)|null;postMessage:(value:unknown,transfer:Transferable[])=>void};
port.onmessage=({data})=>{
 try{
  const drawing=buildLibertyGroundDrawing(data.buffer);
  port.postMessage({buffer:data.buffer,drawing},[data.buffer,drawing.normal.buffer as ArrayBuffer,drawing.index.buffer as ArrayBuffer]);
 }catch(error){port.postMessage({error:String(error)},[]);}
};
