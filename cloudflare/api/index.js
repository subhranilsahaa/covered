import {neon} from '@neondatabase/serverless';
import {authService} from './auth.js';
import {ApiError,requireThat,json,readJSON,checkOrigin} from './security.js';
import {ensureProfile,accountAccess,workspace,setProgress,completeOnboarding,updateProfile,updatePrivate,resourceMark,rateLimit} from './database.js';
import {updateCatalog,updateResource} from './admin.js';
import {keyAuthRoute,keyCookie,keySession,revokeKeySession,clearKeyCookie} from './key-auth.js';
import {staffRoute} from './moderation.js';
import {communityRoute} from './community.js';
import {observeHandler} from './observability.js';

function database(env){
  requireThat(env.DATABASE_URL,503,'Database is not configured');
  const sql=neon(env.DATABASE_URL);
  return {query:(query,params=[])=>sql.query(query,params),batch:commands=>sql.transaction(commands.map(([query,params])=>sql.query(query,params)))};
}
// The injectable seams let tests exercise the full router against real PostgreSQL
// semantics without a deployed Neon database or credentials.
export function createHandler({connect=database,auth=authService}={}){
  return async function handle(request,env){
    let cookies=[];
    try{
      const url=new URL(request.url),origin=url.origin;
      // Retain the Pages fallback and scope CSRF and auth callbacks to the incoming host.
      const custom=env.BACKROW_ORIGIN==='https://backrow.site' && origin===env.BACKROW_ORIGIN;
      requireThat(origin===env.APP_ORIGIN||custom,403,'Incorrect deployment origin');
      checkOrigin(request,origin);
      const method=request.method,path=url.pathname;
      const identity=auth(env,origin);
      if(path.startsWith('/api/auth/key/'))return await keyAuthRoute(connect(env),request,env,path.slice('/api/auth/'.length));
      if(path==='/api/auth/sign-out'&&method==='POST'&&keyCookie(request)){
        await revokeKeySession(connect(env),request);
        const headers=new Headers({'Set-Cookie':clearKeyCookie()});
        // A prior Google session, if any, must not unexpectedly become the active account.
        try{const response=await identity.route(request,'sign-out');for(const cookie of response.headers.getSetCookie())headers.append('Set-Cookie',cookie);}catch{}
        return json({ok:true},200,headers);
      }
      if(path.startsWith('/api/auth/')){
        const response=await identity.route(request,path.slice('/api/auth/'.length));
        // Successful Google OAuth is an explicit account switch.
        if(path==='/api/auth/finish'&&keyCookie(request)&&response.headers.get('Location')===origin+'/'){
          await revokeKeySession(connect(env),request);
          const headers=new Headers(response.headers);headers.append('Set-Cookie',clearKeyCookie());return new Response(response.body,{status:response.status,headers});
        }
        return response;
      }
      if(path==='/api/health'&&method==='GET')return json({ok:true});
      requireThat(path.startsWith('/api/'),404,'Route not found');
      const db=connect(env);
      const user=keyCookie(request)?await keySession(db,request):await identity.session(request);cookies=user.cookies||[];
      const profile=await ensureProfile(db,user),access=await accountAccess(db,user.id),role=access.role,admin=role==='admin'||role==='master';
      requireThat(!access.banReason,403,'Account suspended: '+(access.banReason||''));
      if(!['GET','HEAD'].includes(method))await rateLimit(db,user.id,'write',120,60);
      let result;
      if(path!=='/api/state'&&path!=='/api/onboarding'&&profile.onboarding_complete!==true)throw new ApiError(409,'Complete your account setup first');
      if(path==='/api/state'&&method==='GET')result=await workspace(db,user,profile,role);
      else if(path==='/api/onboarding'&&method==='PUT')result=await completeOnboarding(db,user.id,await readJSON(request));
      else if(path==='/api/private'&&method==='PUT')result=await updatePrivate(db,user.id,await readJSON(request,300000),profile);
      else if(path==='/api/profile'&&method==='PUT')result=await updateProfile(db,user.id,await readJSON(request));
      else if(path==='/api/progress'&&method==='PUT')result=await setProgress(db,user.id,await readJSON(request),profile);
      else if(path==='/api/resource-mark'&&method==='PUT')result=await resourceMark(db,user.id,await readJSON(request));
      else if(path==='/api/admin/catalog'&&method==='PUT'){
        requireThat(role==='master',403,'Master Admin required');result=await updateCatalog(db,user.id,await readJSON(request,2000000));
      } else if(path==='/api/admin/resource'&&method==='PUT'){
        requireThat(admin,403,'Administrator required');result=await updateResource(db,user.id,await readJSON(request,250000));
      } else if(path.startsWith('/api/admin/'))result=await staffRoute(db,user.id,role,path.slice('/api/admin/'.length),method,request,readJSON);
      else if(path.startsWith('/api/community/')){requireThat(!user.id.startsWith('key_'),403,'Community requires Google sign-in');result=await communityRoute(db,user.id,path.slice('/api/community/'.length),method,request,role,readJSON);}
      else throw new ApiError(404,'Route not found');
      const headers=new Headers();for(const c of cookies)headers.append('Set-Cookie',c);
      return json(result,200,headers);
    }catch(e){
      const headers=new Headers();for(const c of cookies)headers.append('Set-Cookie',c);
      if(e instanceof ApiError)return json({error:e.message},e.status,headers);
      if(e?.code==='42501')return json({error:'You do not have permission to perform this action'},403,headers);
      if(e?.code==='P0002')return json({error:'Record not found'},404,headers);
      if(e?.code==='22023')return json({error:'Invalid moderation operation'},400,headers);
      if(e?.code==='23514'||e?.code==='23503'||e?.code==='22P02')return json({error:'Invalid or unavailable record'},400,headers);
      // Do not log request bodies, credentials, identity, or raw SQL errors.
      console.error(JSON.stringify({event:'api_unexpected_error'}));
      return json({error:'Service temporarily unavailable'},503,headers);
    }
  };
}
export default {fetch:observeHandler(createHandler()),scheduled(_event,env,ctx){ctx.waitUntil(database(env).query('SELECT covered.purge_expired_messages()'));}};
