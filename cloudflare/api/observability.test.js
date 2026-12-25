import test from 'node:test';
import assert from 'node:assert/strict';
import {observeHandler,routeLabel} from './observability.js';
test('observability preserves responses and excludes credentials and request details',async()=>{
 const records=[];
 const response=Response.json({ok:true},{headers:{'Set-Cookie':'synthetic-session=token; HttpOnly'}});
 let now=0;
 const handler=observeHandler(async()=>{now+=137;return response;},{write:record=>records.push(record),clock:()=>now,random:()=>0});
 const request=new Request('https://backrow.site/api/auth/finish?neon_auth_session_verifier=private-verifier',{headers:{Cookie:'private-cookie',Authorization:'Bearer private-token'}});
 assert.equal(await handler(request,{BACKROW_OBSERVABILITY:'1'}),response);
 assert.deepEqual(records,[{event:'api_request',route:'google-finish',method:'GET',status:200,duration_ms:137,sample_rate:0.1}]);
 assert.doesNotMatch(JSON.stringify(records),/private|verifier|cookie|token/i);
 assert.equal(routeLabel(new Request('https://backrow.site/api/community/social/private-student-id')),'social');
 assert.equal(routeLabel(new Request('https://backrow.site/private-student-id')),'unknown');
 await handler(request,{});assert.equal(records.length,1);
});
test('failure telemetry is always redacted and cannot break an API response',async()=>{
 const records=[];
 const original=Response.json({error:'synthetic private data'},{status:503});
 const wrapped=observeHandler(async()=>original,{write:v=>records.push(v),clock:()=>5,random:()=>0.99});
 assert.equal(await wrapped(new Request('https://backrow.site/api/state?secret=synthetic'),{}),original);
 assert.equal(records[0].status,503);assert.equal(records[0].sample_rate,1);assert.doesNotMatch(JSON.stringify(records),/secret|synthetic/);
 const broken=observeHandler(async()=>original,{write:()=>{throw Error('log error');}});
 assert.equal(await broken(new Request('https://backrow.site/api/state'),{}),original);
});
