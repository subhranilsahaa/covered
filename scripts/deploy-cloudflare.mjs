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
// Attach only the owner-requested domain, and never replace existing DNS records.
// The Pages fallback stays live while DNS and TLS validation are pending.
const customDomain='backrow.site';
const customOrigin={};
const apiBase='https://api.cloudflare.com/client/v4';
const request=async(path,method='GET',body)=>{
  const response=await fetch(apiBase+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>({}));
  return {ok:response.ok&&data.success===true,status:response.status,result:data.result};
};
const domainPath='/accounts/'+account+'/pages/projects/'+project+'/domains';
let domain=await request(domainPath+'/'+customDomain);
if(domain.status===404){domain=await request(domainPath,'POST',{name:customDomain});}
if(!domain.ok){console.warn('Backrow custom domain is not attached (HTTP '+domain.status+'). Pages fallback will deploy.');}
else{
  // The Pages API associates the domain but does not create a zone DNS record.
  // Only add DNS if the exact apex is in this account, active, and has no conflicting record.
  const zones=await request('/zones?name='+encodeURIComponent(customDomain)+'&account.id='+account);
  const zone=zones.ok&&Array.isArray(zones.result)?zones.result.find(z=>z.name===customDomain&&z.account?.id===account):null;
  if(zone?.status==='active'){
    const dns=await request('/zones/'+zone.id+'/dns_records?name='+encodeURIComponent(customDomain));
    if(dns.ok&&Array.isArray(dns.result)){
      const records=dns.result.filter(r=>r.name===customDomain&&['A','AAAA','CNAME'].includes(r.type));
      if(!records.length){
        const created=await request('/zones/'+zone.id+'/dns_records','POST',{type:'CNAME',name:customDomain,content:pages.subdomain,ttl:1,proxied:true});
        console.log('Backrow apex CNAME '+(created.ok?'created.':'could not be created (HTTP '+created.status+').'));
      }else if(records.some(r=>r.type==='CNAME'&&r.content.replace(/\.$/,'')===pages.subdomain)){console.log('Backrow apex CNAME already points to Pages.');}
      else{console.warn('Backrow apex has an existing address record; left unchanged. Review DNS manually.');}
    }else{console.warn('Unable to inspect Backrow DNS records; no DNS changes made.');}
  }else{console.warn('Backrow DNS zone is not active or this token cannot inspect it. Finish custom-domain DNS in Cloudflare dashboard.');}
  const status=await request(domainPath+'/'+customDomain);
  if(status.ok&&status.result?.name===customDomain&&status.result.status==='active'){customOrigin.BACKROW_ORIGIN='https://'+customDomain;}
  console.log('Backrow domain status: '+(status.result?.status||'unverified'));
}
const APP_ORIGIN='https://'+pages.subdomain;
const dir=await mkdtemp(join(tmpdir(),'covered-deploy-'));
try{
  const file=join(dir,'secrets.json');
  await writeFile(file,JSON.stringify({DATABASE_URL,NEON_AUTH_URL,NEON_AUTH_COOKIE_SECRET,APP_ORIGIN,...customOrigin}),{mode:0o600});
  wrangler('deploy','--config','cloudflare/wrangler.toml','--secrets-file',file);
  wrangler('pages','deploy','web-dist','--project-name',project,'--branch',branch);
  console.log('Backrow staging URL: '+APP_ORIGIN);
  console.log(customOrigin.BACKROW_ORIGIN?'Backrow custom URL: '+customOrigin.BACKROW_ORIGIN:'Backrow custom URL pending Cloudflare validation; re-run deployment after the domain becomes active.');
}finally{await rm(dir,{recursive:true,force:true});}
