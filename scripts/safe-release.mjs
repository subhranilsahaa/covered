// Candidate production release command. Do not enable it in the live workflow
// until exercised against an isolated Cloudflare project with synthetic data.
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {guardedRelease,workerState,pagesState} from './release-guard.mjs';

export function cloudflareOperations({env,fetcher=fetch,run,report=()=>{}}){
 const {CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,DATABASE_URL,NEON_AUTH_URL,NEON_AUTH_COOKIE_SECRET}=env;
 if(!token||!/^[a-f0-9]{32}$/i.test(account||'')||!DATABASE_URL||!NEON_AUTH_URL||NEON_AUTH_COOKIE_SECRET?.length<32||!NEON_AUTH_COOKIE_SECRET)throw Error('Release configuration is incomplete.');
 const db=new URL(DATABASE_URL),auth=new URL(NEON_AUTH_URL);
 if(!['postgres:','postgresql:'].includes(db.protocol)||!db.hostname.endsWith('.neon.tech')||decodeURIComponent(db.username)!=='covered_app')throw Error('Expected restricted application database credentials.');
 if(auth.protocol!=='https:'||!auth.hostname.endsWith('.neon.tech')||!auth.pathname.endsWith('/auth')||auth.username||auth.password||auth.search||auth.hash)throw Error('Invalid authentication service configuration.');
 const project='covered',worker='covered-api',branch='neon-cloudflare',domain='backrow.site',fallback='covered-auy.pages.dev';
 const root='https://api.cloudflare.com/client/v4/accounts/'+account;
 const pagesPath='/pages/projects/'+project,workerPath='/workers/scripts/'+worker+'/deployments';
 const api=async(path,method='GET',body)=>{
   const res=await fetcher(root+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
   let data;try{data=await res.json();}catch{throw Error('Cloudflare returned an invalid response.');}
   if(!res.ok||data.success!==true)throw Error('Cloudflare request failed: HTTP '+res.status+'.');
   return data.result;
 };
 const projectState=async()=>{
   const p=await api(pagesPath);
   if(!p||p.name!==project||p.production_branch!==branch||p.source||p.subdomain!==fallback)throw Error('Cloudflare target does not match the existing Backrow production project.');
   return p;
 };
 const current=async()=>{const [p,w]=await Promise.all([projectState(),api(workerPath)]);return {pages:pagesState(p),worker:workerState(w)};};
 const smoke=async()=>{
   const d=await api(pagesPath+'/domains/'+domain);
   if(d?.name!==domain||d.status!=='active')throw Error('Backrow domain is not active; release blocked.');
   for(const host of [fallback,domain]){
     const origin='https://'+host;
     const check=async(path,status)=>{
       const res=await fetcher(origin+path,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
       if(res.status!==status)throw Error('Smoke check failed: '+path+' on '+host+'.');
       return res;
     };
     const home=await check('/',200);
     if(!(await home.text()).includes('name="covered-mode" content="production"'))throw Error('Production frontend marker missing.');
     const health=await check('/api/health',200);if((await health.json()).ok!==true)throw Error('API health check failed.');
     await check('/api/state',401);
     const callback=await check('/api/auth/finish',303);
     if(callback.headers.get('location')!==origin+'/?auth_error=1')throw Error('Unexpected invalid-callback response.');
   }
 };
 const deployWorker=async()=>{
   const result=await run('worker',{DATABASE_URL,NEON_AUTH_URL,NEON_AUTH_COOKIE_SECRET,APP_ORIGIN:'https://'+fallback,BACKROW_ORIGIN:'https://'+domain});
   const output=String(result);
   const version=output.match(/Current Version ID:\s*([0-9a-f-]{36})/i)?.[1];
   if(!version)throw Error('Worker version was not reported; manual inspection required.');
   const deployed=(await current()).worker;
   if(deployed.version!==version)throw Error('Worker did not report the expected live version.');
   return deployed;
 };
 const deployPages=async()=>{
   const result=await run('pages');
   const url=String(result).match(/Deployment complete!.*?(https:\/\/[a-z0-9-]+\.covered-auy\.pages\.dev)/i)?.[1];
   if(!url)throw Error('Pages release URL was not reported; manual inspection required.');
   const deployed=(await current()).pages;
   if(deployed.url!==new URL(url).origin)throw Error('Pages did not report the expected live deployment.');
   return deployed;
 };
 const rollbackPages=async(before)=>{await api(pagesPath+'/deployments/'+before.id+'/rollback','POST');};
 const rollbackWorker=async(before)=>{await api(workerPath,'POST',{strategy:'percentage',versions:[{version_id:before.version,percentage:100}]});}; // Never force rollback across changed secrets.
 return {current,smoke,deployWorker,deployPages,rollbackPages,rollbackWorker,record:report};
}
async function wranglerRelease(kind,secrets){
 let dir;
 try{
   let args;
   if(kind==='worker'){
     dir=await mkdtemp(join(tmpdir(),'backrow-release-'));const file=join(dir,'secrets.json');
     await writeFile(file,JSON.stringify(secrets),{mode:0o600});
     args=['deploy','--config','cloudflare/wrangler.toml','--secrets-file',file];
   }else if(kind==='pages')args=['pages','deploy','web-dist','--project-name','covered','--branch','neon-cloudflare'];
   else throw Error('Unknown release component.');
   const result=spawnSync('npx',['--no-install','wrangler',...args],{encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'},timeout:300000,maxBuffer:4*1024*1024});
   if(result.error||result.status!==0)throw Error('Wrangler failed for '+kind+'.');
   // Only parsed version identifiers are surfaced; never print raw deploy logs.
   return result.stdout;
 }finally{if(dir)await rm(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.GITHUB_REF!=='refs/heads/neon-cloudflare'||process.env.BACKROW_RELEASE_CONFIRM!=='DEPLOY BACKROW')throw Error('Explicit approval on the production source branch is required.');
 await guardedRelease(cloudflareOperations({env:process.env,run:wranglerRelease,report:event=>console.log(JSON.stringify(event))}));
}
