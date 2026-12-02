import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {nextFreeQuotaResetAt,isFreeDurationQuotaError} from '../cloudflare/src/free-quota.mjs';

test('the free duration deadline uses UTC midnight across month/year changes',()=>{
 for(const [at,next] of [['2026-12-02T16:00:00Z','2026-12-03T00:00:00Z'],['2026-12-31T23:59:59.999Z','2027-01-01T00:00:00Z'],['2026-12-03T00:00:00Z','2026-12-04T00:00:00Z']])assert.equal(nextFreeQuotaResetAt(Date.parse(at)),Date.parse(next));
 assert.equal(isFreeDurationQuotaError(Error('Exceeded allowed duration in Durable Objects free tier.')),true);
 assert.equal(isFreeDurationQuotaError(Error('network offline')),false);
});

test('a duration-limit response supplies CORS-readable backoff and no further DO calls until reset',async()=>{
 let now=Date.parse('2026-12-02T16:00:00Z'),calls=0,unavailable=true;
 const file=fs.readFileSync(new URL('../cloudflare/src/index.mjs',import.meta.url),'utf8');
 const source=file.slice(file.indexOf('let freeQuotaUntil=0;')).replace('export default {','return {');
 const handler=new Function('nextFreeQuotaResetAt','isFreeDurationQuotaError','Date','Response','console','json','corsHeaders','DEFAULT_WORLD_ID',source)(nextFreeQuotaResetAt,isFreeDurationQuotaError,class extends Date{static now(){return now;}},Response,{warn(){}},(body,status=200,headers={})=>Response.json(body,{status,headers:{'access-control-allow-origin':'*',...headers}}),()=>({'access-control-allow-origin':'*'}),'WORLD-A');
 const stub={fetch:async()=>{calls++;if(unavailable)throw Error('Exceeded allowed duration in Durable Objects free tier.');return Response.json({ok:true});}},env={CIVILIZATION:{idFromName:x=>x,get:()=>stub}};
 const get=()=>handler.fetch(new Request('https://city/health?view=brief'),env);
 const first=await get();assert.equal(first.status,503);const info=await first.json();assert.equal(info.retryAt,Date.parse('2026-12-03T00:00:00Z'));assert.equal(info.error,'cloudflare_free_duration_exhausted');assert.equal(first.headers.get('retry-after'),'28800');
 assert.equal(first.headers.get('access-control-expose-headers'),'retry-after,x-city-retry-at');
 assert.equal((await get()).status,503);assert.equal(calls,1);
 assert.equal((await handler.fetch(new Request('https://city/health',{method:'OPTIONS'}),env)).status,204);assert.equal(calls,1);
 now=info.retryAt;unavailable=false;assert.equal((await get()).status,200);assert.equal(calls,2);
});
