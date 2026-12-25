import test from 'node:test';
import assert from 'node:assert/strict';
import {workerState,pagesState,guardedRelease} from '../scripts/release-guard.mjs';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const old={worker:{id:uuid(1),version:uuid(2)},pages:{id:uuid(3),url:'https://old.covered-auy.pages.dev'}};
const next={worker:{id:uuid(4),version:uuid(5)},pages:{id:uuid(6),url:'https://new.covered-auy.pages.dev'}};
const fixture=({failAt='',external=false}={})=>{
 let live=structuredClone(old),checks=0;const calls=[];
 return {calls,get live(){return live;},ops:{
  current:async()=>structuredClone(live),
  smoke:async()=>{checks++;if(failAt==='before'&&checks===1||failAt==='smoke'&&checks===2)throw Error('failed smoke');},
  deployWorker:async()=>{calls.push('deploy-worker');live.worker=next.worker;return next.worker;},
  deployPages:async()=>{calls.push('deploy-pages');if(failAt==='pages'){if(external)live.pages={id:uuid(7),url:'https://outside.covered-auy.pages.dev'};throw Error('Pages failed');}live.pages=next.pages;return next.pages;},
  rollbackWorker:async()=>{calls.push('rollback-worker');live.worker={id:uuid(8),version:old.worker.version};},
  rollbackPages:async()=>{calls.push('rollback-pages');live.pages=old.pages;}
 }};
};
test('release snapshots identify only a successful production Pages and single active Worker',()=>{
 assert.deepEqual(workerState({deployments:[{id:old.worker.id,versions:[{version_id:old.worker.version,percentage:100}]}]}),old.worker);
 assert.throws(()=>workerState({deployments:[{id:old.worker.id,versions:[{version_id:old.worker.version,percentage:50},{version_id:next.worker.version,percentage:50}]}]}),/blocked/);
 assert.deepEqual(pagesState({canonical_deployment:{...old.pages,environment:'production',latest_stage:{status:'success'}}}),old.pages);
 assert.throws(()=>pagesState({canonical_deployment:{...old.pages,environment:'preview',latest_stage:{status:'success'}}}),/blocked/);
});
test('successful release does not roll back',async()=>{
 const f=fixture();await guardedRelease(f.ops);assert.deepEqual(f.calls,['deploy-worker','deploy-pages']);assert.deepEqual(f.live,next);
});
test('failed baseline smoke makes no deployment',async()=>{
 const f=fixture({failAt:'before'});await assert.rejects(guardedRelease(f.ops),/failed smoke/);assert.deepEqual(f.calls,[]);assert.deepEqual(f.live,old);
});
test('Pages failure rolls back only the Worker created by this release',async()=>{
 const f=fixture({failAt:'pages'});await assert.rejects(guardedRelease(f.ops),/previous deployment verified/);assert.deepEqual(f.calls,['deploy-worker','deploy-pages','rollback-worker']);assert.equal(f.live.worker.version,old.worker.version);assert.deepEqual(f.live.pages,old.pages);
});
test('failed post-release smoke rolls back both exact release versions',async()=>{
 const f=fixture({failAt:'smoke'});await assert.rejects(guardedRelease(f.ops),/previous deployment verified/);assert.deepEqual(f.calls,['deploy-worker','deploy-pages','rollback-pages','rollback-worker']);assert.equal(f.live.worker.version,old.worker.version);assert.deepEqual(f.live.pages,old.pages);
});
test('unexpected external update prevents automatic rollback',async()=>{
 const f=fixture({failAt:'pages',external:true});await assert.rejects(guardedRelease(f.ops),/Automatic rollback blocked/);assert.deepEqual(f.calls,['deploy-worker','deploy-pages']);assert.equal(f.live.pages.id,uuid(7));
});

import {cloudflareOperations} from '../scripts/safe-release.mjs';
test('Cloudflare adapter preflights host and protects secret and rollback boundaries',async()=>{
 const requests=[],env={CLOUDFLARE_API_TOKEN:'synthetic-api-token',CLOUDFLARE_ACCOUNT_ID:'0'.repeat(32),DATABASE_URL:'postgres://covered_app:synthetic@synthetic.neon.tech/neondb',NEON_AUTH_URL:'https://synthetic.neon.tech/neondb/auth',NEON_AUTH_COOKIE_SECRET:'synthetic-secret-for-mock-tests-only'};
 let live=structuredClone(old),phase=0;
 const fetcher=async(raw,init={})=>{
   const url=new URL(raw);requests.push({url,init});
   if(url.hostname==='api.cloudflare.com'){
     assert.equal(init.headers.Authorization,'Bearer synthetic-api-token');
     if(url.pathname.endsWith('/domains/backrow.site'))return Response.json({success:true,result:{name:'backrow.site',status:'active'}});
     if(url.pathname.endsWith('/pages/projects/covered'))return Response.json({success:true,result:{name:'covered',production_branch:'neon-cloudflare',subdomain:'covered-auy.pages.dev',canonical_deployment:{...live.pages,environment:'production',latest_stage:{status:'success'}}}});
     if(url.pathname.endsWith('/workers/scripts/covered-api/deployments')){
       if(init.method==='POST'){assert.deepEqual(JSON.parse(init.body),{strategy:'percentage',versions:[{version_id:old.worker.version,percentage:100}]});assert.equal(url.search,'');live.worker={id:uuid(8),version:old.worker.version};return Response.json({success:true,result:{}});}
       return Response.json({success:true,result:{deployments:[{id:live.worker.id,versions:[{version_id:live.worker.version,percentage:100}]}]}});
     }
     if(url.pathname.endsWith('/'+old.pages.id+'/rollback')){live.pages=old.pages;return Response.json({success:true,result:{id:old.pages.id}});}
     throw Error('Unexpected Cloudflare API: '+url.pathname);
   }
   assert.equal(new Headers(init.headers).has('authorization'),false);
   assert.ok(['covered-auy.pages.dev','backrow.site'].includes(url.hostname));
   if(url.pathname==='/')return new Response('<meta name="covered-mode" content="production">');
   if(url.pathname==='/api/health')return Response.json({ok:phase!==2});
   if(url.pathname==='/api/state')return Response.json({error:'Sign in required'},{status:401});
   if(url.pathname==='/api/auth/finish')return new Response(null,{status:303,headers:{Location:url.origin+'/?auth_error=1'}});
   throw Error('Unexpected public endpoint: '+url.pathname);
 };
 const ops=cloudflareOperations({env,fetcher,run:async(kind,secrets)=>{
   if(kind==='worker'){assert.equal(secrets.BACKROW_ORIGIN,'https://backrow.site');live.worker=next.worker;return 'Current Version ID: '+next.worker.version;}
   live.pages=next.pages;return 'Deployment complete! Take a peek over at '+next.pages.url;
 }});
 await guardedRelease(ops);assert.deepEqual(live,next);
 assert.ok(requests.every(r=>!r.url.pathname.includes('/dns_records')));
 await ops.rollbackPages(old.pages);await ops.rollbackWorker(old.worker);assert.equal(live.worker.version,old.worker.version);
});
