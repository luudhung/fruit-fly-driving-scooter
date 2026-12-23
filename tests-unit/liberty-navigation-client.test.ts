import test from 'node:test';
import assert from 'node:assert/strict';
import {LibertyNavigationClient} from '../src/liberty-navigation-client.ts';

function fakePort(){return{messages:[] as any[],terminated:false,onmessage:null as any,onerror:null as any,postMessage(message:any){this.messages.push(message);},terminate(){this.terminated=true;}};}
test('render-side route requests are asynchronous, deduplicated and reuse completed physical routes',async()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port),loading=client.load({url:'https://example.com/roads.json'});
 port.onmessage({data:{type:'ready'}});await loading;
 const from={x:1,y:3,z:2},to={x:8,y:3,z:9};
 assert.deepEqual(client.route(from,to),[]);assert.deepEqual(client.route(from,to),[]);
 assert.equal(port.messages.filter(m=>m.type==='route').length,1);
 const request=port.messages.at(-1),path=[from,{x:1,y:3,z:9},to];port.onmessage({data:{type:'route',requestId:request.requestId,path}});
 assert.deepEqual(client.route(from,to),path);assert.equal(client.stats.pending,0);client.dispose();assert.equal(port.terminated,true);
});
test('pending routes and completed paths stay bounded, including unreachable destinations',()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port),from={x:0,y:0,z:0};
 for(let i=1;i<=1000;i++)client.route(from,{x:i,y:0,z:0});
 assert.equal(client.stats.pending,12);assert.equal(port.messages.length,12);
 for(const message of [...port.messages])port.onmessage({data:{type:'route',requestId:message.requestId,path:[]}});
 assert.equal(client.stats.pending,0);assert.equal(client.stats.cached,12);
 const before=port.messages.length;client.route(from,{x:1,y:0,z:0});assert.equal(port.messages.length,before,'an unreachable cached destination is not retried every frame');
 for(let i=1001;i<=2000;i++){
  client.route(from,{x:i,y:0,z:0});const request=port.messages.at(-1);port.onmessage({data:{type:'route',requestId:request.requestId,path:[]}});
 }
 assert.equal(client.stats.cached,512);client.dispose();assert.deepEqual(client.route(from,{x:0,y:0,z:1}),[]);
});

test('worker crash after ready clears every pending request and stops retry storms',async()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port),loading=client.load({graph:{}});
 port.onmessage({data:{type:'ready'}});await loading;
 const from={x:0,y:0,z:0},to={x:1,y:0,z:0};client.route(from,to);
 const lateReply=port.onmessage,request=port.messages.at(-1);port.onerror({message:'worker crashed'});
 assert.equal(client.stats.pending,0);assert.equal(client.stats.error,'worker crashed');assert.equal(port.terminated,true);
 for(let i=0;i<1000;i++)client.route(from,to);
 assert.equal(port.messages.length,2);lateReply({data:{type:'route',requestId:request.requestId,path:[from,to]}});assert.equal(client.stats.cached,0);
 await assert.rejects(client.load({graph:{}}),/worker crashed/);client.dispose();
});

test('hung loads and route requests time out, and disposal rejects an in-flight load',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const first=fakePort(),loadingClient=new LibertyNavigationClient(first,{loadTimeoutMs:10}),load=loadingClient.load({graph:{}});
 const rejected=assert.rejects(load,/load timed out/);t.mock.timers.tick(10);await rejected;assert.equal(first.terminated,true);loadingClient.dispose();
 const second=fakePort(),routingClient=new LibertyNavigationClient(second,{routeTimeoutMs:10}),ready=routingClient.load({graph:{}});
 second.onmessage({data:{type:'ready'}});await ready;routingClient.route({x:0,y:0,z:0},{x:1,y:0,z:0});t.mock.timers.tick(10);
 assert.equal(routingClient.stats.pending,0);assert.match(routingClient.stats.error!,/route timed out/);assert.equal(second.terminated,true);routingClient.dispose();
 const third=fakePort(),disposedClient=new LibertyNavigationClient(third),pending=disposedClient.load({graph:{}});
 const disposed=assert.rejects(pending,/disposed/);disposedClient.dispose();await disposed;
});

test('synchronous post failures also release the route budget',()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port);port.postMessage=()=>{throw Error('detached port');};
 assert.deepEqual(client.route({x:0,y:0,z:0},{x:1,y:0,z:0}),[]);assert.equal(client.stats.pending,0);assert.equal(client.stats.error,'detached port');client.dispose();
});

test('world scale converts route endpoints to native navigation and returns scaled streets',async()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port,{worldScale:.7}),load=client.load({graph:{}});port.onmessage({data:{type:'ready'}});await load;
 const from={x:7,y:1.4,z:14},to={x:21,y:1.4,z:28};client.route(from,to);const message=port.messages.at(-1);
 assert.ok(Math.abs(message.from.x-10)<1e-9);assert.ok(Math.abs(message.to.z-40)<1e-9);
 port.onmessage({data:{type:'route',requestId:message.requestId,path:[{x:10,y:2,z:20},{x:10,y:2,z:40},{x:30,y:2,z:40}]}});
 assert.deepEqual(client.route(from,to),[from,{x:7,y:1.4,z:28},to]);assert.equal(from.x,7);client.dispose();
});

test('player GPS retains four request slots when background resident routes are full',()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port),from={x:0,y:0,z:0};
 for(let i=0;i<100;i++)client.route(from,{x:i+1,y:0,z:0});assert.equal(client.stats.pending,12);
 for(let i=0;i<10;i++)client.route(from,{x:i+1000,y:0,z:0},'car',true);assert.equal(client.stats.pending,16);assert.equal(port.messages.filter(p=>p.mode==='car').length,4);client.dispose();
});

test('map picks resolve real scaled street points and settle on disposal instead of leaving a pending tap',async()=>{
 const port=fakePort(),client=new LibertyNavigationClient(port,{worldScale:.7});const pick=client.nearest({x:7,z:14},'car',70),m=port.messages.at(-1);assert.equal(m.type,'nearest');assert.equal(m.point.x,10);assert.equal(m.maxDistance,100);port.onmessage({data:{type:'nearest',requestId:m.requestId,point:{x:20,y:2,z:30,component:'A'}}});assert.deepEqual(await pick,{x:14,y:1.4,z:21,component:'A'});const pending=client.nearest({x:1,z:1});client.dispose();assert.equal(await pending,null);
});

test('verified preloaded ground buffers transfer to routing once without cloning them in the client',async()=>{
 const port=fakePort(),buffers={roads:new ArrayBuffer(20),bvh:new ArrayBuffer(64),mask:new ArrayBuffer(17)};
 let transfer:Transferable[]|undefined;const send=port.postMessage.bind(port);port.postMessage=(message:any,owned?:Transferable[])=>{send(message);transfer=owned;};
 const client=new LibertyNavigationClient(port),ready=client.load({url:'https://test/graph',surfaces:{roadsURL:'https://test/roads',bvhURL:'https://test/bvh',maskURL:'https://test/mask',worldScale:.7,buffers}});
 assert.deepEqual(transfer,[buffers.roads,buffers.bvh,buffers.mask]);assert.equal(port.messages[0].surfaces.buffers,buffers);port.onmessage({data:{type:'ready'}});await ready;client.dispose();
});
