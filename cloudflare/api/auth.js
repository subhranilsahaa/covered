import {handleAuthProxyRequest,resolveNeonAuthLogging} from '@neon/auth/server';
const safeAuthLog=resolveNeonAuthLogging({logLevel:'silent'});
import {ApiError,requireThat,json,readJSON,object,googleAvatar} from './security.js';

function config(env,request,path){
  requireThat(env.NEON_AUTH_URL&&env.NEON_AUTH_COOKIE_SECRET?.length>=32,503,'Authentication is not configured');
  return {request,path,baseUrl:env.NEON_AUTH_URL,cookieSecret:env.NEON_AUTH_COOKIE_SECRET,sameSite:'lax',sessionDataTtl:60,log:safeAuthLog};
}
function noStore(response){const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');headers.delete('set-auth-token');headers.delete('set-auth-jwt');return new Response(response.body,{status:response.status,headers});}
function copyCookies(source,target){for(const cookie of source.headers.getSetCookie())target.append('Set-Cookie',cookie);}
export function authService(env,origin){
  return {
    async route(request,path){
      if(path==='sign-in/social'&&request.method==='POST'){
        const data=object(await readJSON(request),['provider']);
        requireThat(data.provider==='google',400,'Only Google sign-in is enabled');
        const headers=new Headers({'Content-Type':'application/json',Origin:origin});
        return noStore(await handleAuthProxyRequest(config(env,new Request(request.url,{method:'POST',headers,body:JSON.stringify({provider:'google',callbackURL:origin+'/api/auth/finish',errorCallbackURL:origin+'/?auth_error=1'})}),path)));
      }
      if(path==='finish'&&request.method==='GET'){
        const url=new URL(request.url);const headers=new Headers({Location:origin+'/', 'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
        if(!url.searchParams.has('neon_auth_session_verifier'))return new Response(null,{status:303,headers:{Location:origin+'/?auth_error=1','Cache-Control':'no-store'}});
        const result=await handleAuthProxyRequest(config(env,request,'get-session'));copyCookies(result,headers);
        if(!result.ok)headers.set('Location',origin+'/?auth_error=1');
        return new Response(null,{status:303,headers});
      }
      if(path==='sign-out'&&request.method==='POST'){
        return noStore(await handleAuthProxyRequest(config(env,request,path)));
      }
      throw new ApiError(404,'Authentication route not found');
    },
    async session(request){
      const headers=new Headers({Origin:origin});
      const cookie=request.headers.get('Cookie');if(!cookie)throw new ApiError(401,'Sign in required');
      headers.set('Cookie',cookie);
      // No untrusted identity headers, tokens, or body parameters are used.
      const result=await handleAuthProxyRequest(config(env,new Request(origin+'/api/auth/get-session',{headers}),'get-session'));
      if(result.status>=500)throw new ApiError(503,'Authentication service unavailable');
      if(!result.ok)throw new ApiError(401,'Sign in required');
      const data=await result.json();
      requireThat(typeof data?.user?.id==='string'&&data.user.id.length>0&&data.user.id.length<=200&&data.session?.userId===data.user.id,401,'Sign in required');
      return {id:data.user.id,name:data.user.name||'Student',image:googleAvatar(data.user.image),cookies:result.headers.getSetCookie()};
    }
  };
}
