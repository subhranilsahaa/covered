// Separate possession-based credentials for students without Google.
// Files contain a random 256-bit login key. Only hashes are stored in PostgreSQL;
// session tokens are independently generated, hashed, and expire in seven days.
import {ApiError,requireThat,json,readJSON,object} from './security.js';
const COOKIE='__Host-covered_key_session',DAYS=7;
// A classroom may share a single NAT address. Preserve IP-based abuse
// protection without limiting legitimate signups to five per hour.
const PUBLIC_HOURLY_LIMIT={create:60,login:180};
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',enc.encode(value)));
const tokenPattern=/^[a-f0-9]{64}$/;
const idPattern=/^key_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const cookieValue=(value,maxAge)=>COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+maxAge;
export const clearKeyCookie=()=>cookieValue('',0);
export const keyCookie=request=>{
  const value=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  return typeof value==='string'&&tokenPattern.test(value)?value:null;
};
function keyFile(v){
  object(v,['type','version','accountId','secret']);
  requireThat(v.type==='covered-login-key'&&v.version===1&&typeof v.accountId==='string'&&idPattern.test(v.accountId)&&typeof v.secret==='string'&&tokenPattern.test(v.secret),400,'Invalid Backrow login key file');
  return v;
}
async function ratePublic(db,request,env,action,max){
  requireThat(env.NEON_AUTH_COOKIE_SECRET?.length>=32,503,'Authentication is not configured');
  // Cloudflare supplies CF-Connecting-IP. The stored source identifier never includes a plaintext IP.
  const source=(request.headers.get('CF-Connecting-IP')||'unknown').slice(0,100);
  const key=await crypto.subtle.importKey('raw',enc.encode(env.NEON_AUTH_COOKIE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const h=hex(await crypto.subtle.sign('HMAC',key,enc.encode('covered-key-auth:'+action+':'+source)));
  const count=await db.query(`INSERT INTO covered.key_auth_limits(source_hash,bucket,count)
    VALUES($1,floor(extract(epoch from now())/3600)::bigint,1)
    ON CONFLICT(source_hash) DO UPDATE SET bucket=EXCLUDED.bucket,count=CASE WHEN covered.key_auth_limits.bucket=EXCLUDED.bucket THEN covered.key_auth_limits.count+1 ELSE 1 END
    WHERE covered.key_auth_limits.bucket<>EXCLUDED.bucket OR covered.key_auth_limits.count<$2 RETURNING count`,[h,max]);
  requireThat(count.length,429,'Too many attempts. Try again later.');
  // Opportunistically expire old source records and session hashes; never remove student data.
  if(crypto.getRandomValues(new Uint8Array(1))[0]===0){
    await db.query('DELETE FROM covered.key_auth_limits WHERE bucket<floor(extract(epoch FROM now())/3600)::bigint-24');
    await db.query('DELETE FROM covered.key_sessions WHERE expires_at<now()');
  }
}
async function sessionCommand(id,token){
  return ["INSERT INTO covered.key_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[await digest(token),id]];
}
export async function keyAuthRoute(db,request,env,path){
  requireThat(request.method==='POST',405,'POST required');
  if(path==='key/create'){
    object(await readJSON(request,1024),[]);
    await ratePublic(db,request,env,'create',PUBLIC_HOURLY_LIMIT.create);
    const id='key_'+crypto.randomUUID(),secret=random(),token=random();
    const username='student_'+crypto.randomUUID().replaceAll('-','').slice(0,16);
    await db.batch([
      ['INSERT INTO covered.profiles(user_id,username,display_name,student_id) VALUES($1,$2,$3,$2)',[id,username,'Student']],
      ['INSERT INTO covered.key_accounts(user_id,key_hash) VALUES($1,$2)',[id,await digest(secret)]],
      await sessionCommand(id,token)
    ]);
    return json({key:{type:'covered-login-key',version:1,accountId:id,secret}},201,{'Set-Cookie':cookieValue(token,DAYS*86400)});
  }
  if(path==='key/login'){
    const v=keyFile(await readJSON(request,2048));
    await ratePublic(db,request,env,'login',PUBLIC_HOURLY_LIMIT.login);
    const rows=await db.query('SELECT user_id FROM covered.key_accounts WHERE user_id=$1 AND key_hash=$2',[v.accountId,await digest(v.secret)]);
    requireThat(rows.length,401,'This login key is not valid');
    const token=random();
    await db.batch([
      ['DELETE FROM covered.key_sessions WHERE user_id=$1 AND expires_at<=now()',[v.accountId]],
      await sessionCommand(v.accountId,token)
    ]);
    return json({ok:true},200,{'Set-Cookie':cookieValue(token,DAYS*86400)});
  }
  throw new ApiError(404,'Authentication route not found');
}
export async function keySession(db,request){
  const token=keyCookie(request);requireThat(token,401,'Sign in required');
  const rows=await db.query(`SELECT p.user_id,p.display_name FROM covered.key_sessions s JOIN covered.profiles p ON p.user_id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()`,[await digest(token)]);
  requireThat(rows.length,401,'Your JSON-key session expired. Import your key to sign in again.');
  return {id:rows[0].user_id,name:rows[0].display_name,image:null,cookies:[]};
}
export async function revokeKeySession(db,request){
  const token=keyCookie(request);if(token)await db.query('DELETE FROM covered.key_sessions WHERE token_hash=$1',[await digest(token)]);
}
