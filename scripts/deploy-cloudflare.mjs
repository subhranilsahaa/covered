import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,DATABASE_URL,NEON_AUTH_URL,NEON_AUTH_COOKIE_SECRET}=process.env;
const project='covered',branch='neon-cloudflare';
if(!token||!account||!DATABASE_URL||!NEON_AUTH_URL||!NEON_AUTH_COOKIE_SECRET||NEON_AUTH_COOKIE_SECRET.length<32)throw new Error('Missing required deployment secrets, or cookie secret is shorter than 32 characters.');
if(!/^[a-f0-9]{32}$/i.test(account))throw new Error('Invalid Cloudflare account ID.');
const auth=new URL(NEON_AUTH_URL);
if(auth.protocol!=='https:'||auth.username||auth.password||auth.search||auth.hash||!auth.pathname.endsWith('/auth')||!auth.hostname.endsWith('.neon.tech'))throw new Error('Invalid Neon Auth base URL.');
const db=new URL(DATABASE_URL);
if(!['postgres:','postgresql:'].includes(db.protocol)||!db.hostname.endsWith('.neon.tech')||decodeURIComponent(db.username)!=='covered_app')throw new Error('Use the restricted covered_app PostgreSQL connection, not the owner connection.');
const wrangler=(...args)=>{
  const result=spawnSync('npx',['--no-install','wrangler',...args],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
  if(result.error||result.status!==0)throw new Error('Wrangler command failed: '+args.slice(0,2).join(' '));
};
async function getProject(){
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+project,{headers:{Authorization:'Bearer '+token}});
  if(response.status===404)return null;
  if(!response.ok)throw new Error('Cloudflare rejected Pages project lookup (HTTP '+response.status+').');
  const data=await response.json();
  if(!data.success||!data.result)throw new Error('Cloudflare project lookup did not succeed.');
  return data.result;
}
let pages=await getProject();
if(!pages){
  wrangler('pages','project','create',project,'--production-branch',branch);
  pages=await getProject();
}
// Do not deploy into a project configured for a different branch or a different repo.
if(!pages||pages.production_branch!==branch||pages.source)throw new Error('Existing Pages project is not a Covered staging Direct Upload project. Review it in Cloudflare.');
if(!/^[a-z0-9-]+\.pages\.dev$/i.test(pages.subdomain))throw new Error('Invalid Pages subdomain.');
// Bind the extra origin only once this Pages project reports it as active.
const customDomain='backrow.site';
const customOrigin={};
if(pages.domains?.includes(customDomain)){
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+project+'/domains/'+customDomain,{headers:{Authorization:'Bearer '+token}});
  if(!response.ok)throw new Error('Cannot verify Backrow domain status.');
  const domain=(await response.json()).result;
  if(domain?.name===customDomain && domain.status==='active')customOrigin.BACKROW_ORIGIN='https://'+customDomain;
}
const APP_ORIGIN='https://'+pages.subdomain;
const dir=await mkdtemp(join(tmpdir(),'covered-deploy-'));
try{
  const file=join(dir,'secrets.json');
  await writeFile(file,JSON.stringify({DATABASE_URL,NEON_AUTH_URL,NEON_AUTH_COOKIE_SECRET,APP_ORIGIN,...customOrigin}),{mode:0o600});
  wrangler('deploy','--config','cloudflare/wrangler.toml','--secrets-file',file);
  wrangler('pages','deploy','web-dist','--project-name',project,'--branch',branch);
  console.log('Backrow staging URL: '+APP_ORIGIN);
  console.log('Add this exact origin to Neon Auth trusted domains before testing OAuth.');
}finally{await rm(dir,{recursive:true,force:true});}
