// Never log request URLs, query strings, headers, bodies, user IDs, provider
// messages, tokens, database parameters or error objects. Route labels are
// selected from this static vocabulary, not copied from the request.
const exact=new Map([
 ['/api/health','health'],['/api/state','workspace'],['/api/onboarding','onboarding'],
 ['/api/private','private'],['/api/profile','profile'],['/api/progress','progress'],
 ['/api/resource-mark','resource-mark'],['/api/auth/sign-in/social','google-start'],
 ['/api/auth/finish','google-finish'],['/api/auth/sign-out','sign-out'],
 ['/api/auth/key/create','key-create'],['/api/auth/key/login','key-login']
]);
const methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']);
export function routeLabel(request){
 const path=new URL(request.url).pathname;
 return exact.get(path)??(path.startsWith('/api/admin/')?'admin':path.startsWith('/api/community/social/')?'social':path.startsWith('/api/community/')?'community':path.startsWith('/api/auth/')?'auth-other':'unknown');
}
export function observeHandler(handler,{write=event=>console.info(JSON.stringify(event)),clock=()=>performance.now(),random=()=>Math.random()}={}){
 return async(request,env,ctx)=>{
   const enabled=env?.BACKROW_OBSERVABILITY==='1',started=clock();
   let status=500;
   try{const response=await handler(request,env,ctx);status=response.status;return response;}
   finally{
     // Always log server failures; sample successful/4xx requests only when
     // explicitly enabled. Logging failures must not change a user response.
     if(status>=500||(enabled&&random()<0.1)){
       try{
         write({event:'api_request',route:routeLabel(request),method:methods.has(request.method)?request.method:'OTHER',status,duration_ms:Math.max(0,Math.round(clock()-started)),sample_rate:status>=500?1:0.1});
       }catch{}
     }
   }
 };
}
