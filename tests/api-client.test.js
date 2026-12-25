import test from 'node:test';
import assert from 'node:assert/strict';
import {requestJSON} from '../src/api-client.js';
test('API client retains JSON, status and same-origin cookie behavior',async()=>{
 const calls=[],fetcher=async(path,opts)=>{calls.push({path,opts});return Response.json({ok:true});};
 assert.deepEqual(await requestJSON('/api/state','GET',undefined,{fetcher}),{ok:true});
 assert.equal(calls[0].opts.credentials,'same-origin');assert.ok(calls[0].opts.signal);
 await requestJSON('/api/progress','PUT',{completed:true},{fetcher});
 assert.equal(calls[1].opts.signal,undefined);assert.deepEqual(JSON.parse(calls[1].opts.body),{completed:true});
 const denied=async()=>Response.json({error:'Sign in required'},{status:401});
 await assert.rejects(requestJSON('/api/state','GET',undefined,{fetcher:denied}),{message:'Sign in required',status:401});
});
test('timed-out read is retryable and no mutation is automatically repeated',async()=>{
 let calls=0;
 const slow=async(_path,{signal})=>{calls++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));};
 await assert.rejects(requestJSON('/api/community/feed','GET',undefined,{fetcher:slow,timeoutMs:5}),/timed out.*try again/i);
 assert.equal(calls,1);
 let writes=0;
 await assert.rejects(requestJSON('/api/community/social/messages','POST',{body:'synthetic'},{fetcher:async()=>{writes++;throw Error('network unavailable');},timeoutMs:5}),/network unavailable/);
 assert.equal(writes,1);
});
