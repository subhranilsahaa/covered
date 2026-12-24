import {assets} from './assets.js';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/state'){
  const user=request.headers.get('oai-authenticated-user-id');
  if(!user)return json({error:'Sign in required'},401);
  if(!env.DB)return json({error:'Storage unavailable'},503);
  try{
   if(request.method==='GET'){
    const row=await env.DB.prepare('SELECT revision,state_json FROM workspace_state WHERE user_id=?').bind(user).first();
    return json(row?{revision:row.revision,state:JSON.parse(row.state_json)}:{revision:0,state:null});
   }
   if(request.method==='PUT'){
    if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON required'},415);
    const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'Origin mismatch'},403);
    const body=await request.text();if(body.length>3000000)return json({error:'Workspace too large'},413);
    const {revision,state}=JSON.parse(body);
    if(!Number.isInteger(revision)||revision<0||state?.version!==1||!Array.isArray(state.subjects)||!Array.isArray(state.resources)||typeof state.settings!=='object')return json({error:'Invalid state'},400);
    let result;
    if(revision===0)result=await env.DB.prepare('INSERT INTO workspace_state(user_id,revision,state_json) VALUES (?,1,?) ON CONFLICT(user_id) DO NOTHING').bind(user,JSON.stringify(state)).run();
    else result=await env.DB.prepare('UPDATE workspace_state SET revision=revision+1,state_json=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND revision=?').bind(JSON.stringify(state),user,revision).run();
    if(!result.meta.changes)return json({error:'Revision conflict'},409);
    return json({revision:revision+1});
   }
   return json({error:'Method not allowed'},405);
  }catch(e){return json({error:'Storage request failed'},500)}
 }
 const asset=assets[path==='/'?'/index.html':path];
 if(!asset)return new Response('Not found',{status:404});
 return new Response(asset.body,{headers:{'Content-Type':asset.type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"}});
}};
