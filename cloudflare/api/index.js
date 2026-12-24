import {neon} from '@neondatabase/serverless';
import {authService} from './auth.js';
import {ApiError,requireThat,json,readJSON,checkOrigin} from './security.js';
import {ensureProfile,isAdmin,workspace,setProgress,updateProfile,updatePrivate,resourceMark,rateLimit} from './database.js';
import {updateCatalog} from './admin.js';
import {communityRoute} from './community.js';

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
      const url=new URL(request.url),origin=env.APP_ORIGIN;
      requireThat(origin&&url.origin===origin,403,'Incorrect deployment origin');
      checkOrigin(request,origin);
      const method=request.method,path=url.pathname;
      const identity=auth(env,origin);
      if(path.startsWith('/api/auth/'))return await identity.route(request,path.slice('/api/auth/'.length));
      if(path==='/api/health'&&method==='GET')return json({ok:true});
      requireThat(path.startsWith('/api/'),404,'Route not found');
      const user=await identity.session(request);cookies=user.cookies||[];
      const db=connect(env),profile=await ensureProfile(db,user),admin=await isAdmin(db,user.id);
      if(!['GET','HEAD'].includes(method))await rateLimit(db,user.id,'write',120,60);
      let result;
      if(path==='/api/state'&&method==='GET')result=await workspace(db,user,profile,admin);
      else if(path==='/api/private'&&method==='PUT')result=await updatePrivate(db,user.id,await readJSON(request,300000));
      else if(path==='/api/profile'&&method==='PUT')result=await updateProfile(db,user.id,await readJSON(request));
      else if(path==='/api/progress'&&method==='PUT')result=await setProgress(db,user.id,await readJSON(request));
      else if(path==='/api/resource-mark'&&method==='PUT')result=await resourceMark(db,user.id,await readJSON(request));
      else if(path==='/api/admin/catalog'&&method==='PUT'){
        requireThat(admin,403,'Administrator required');result=await updateCatalog(db,user.id,await readJSON(request,2000000));
      } else if(path.startsWith('/api/community/'))result=await communityRoute(db,user.id,path.slice('/api/community/'.length),method,request,admin,readJSON);
      else throw new ApiError(404,'Route not found');
      const headers=new Headers();for(const c of cookies)headers.append('Set-Cookie',c);
      return json(result,200,headers);
    }catch(e){
      const headers=new Headers();for(const c of cookies)headers.append('Set-Cookie',c);
      if(e instanceof ApiError)return json({error:e.message},e.status,headers);
      if(e?.code==='23514'||e?.code==='23503'||e?.code==='22P02')return json({error:'Invalid or unavailable record'},400,headers);
      // Do not log request bodies, credentials, identity, or raw SQL errors.
      console.error('Covered API request failed',e?.code||e?.name||'Error');
      return json({error:'Service temporarily unavailable'},503,headers);
    }
  };
}
export default {fetch:createHandler()};
