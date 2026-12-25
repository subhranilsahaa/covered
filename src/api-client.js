// Read-only requests may time out rather than leave the UI waiting forever.
// Writes and authentication POSTs are deliberately not retried or timed out:
// the server may already have committed the operation.
export async function requestJSON(path,method='GET',body,{fetcher=fetch,timeoutMs=path==='/api/state'?120000:60000}={}){
 const read=method==='GET'||method==='HEAD';
 const controller=read&&typeof AbortController==='function'?new AbortController():null;
 let expired=false;
 const timer=controller?setTimeout(()=>{expired=true;controller.abort();},timeoutMs):null;
 try{
   const response=await fetcher(path,{method,credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),...(controller?{signal:controller.signal}:{})});
   const data=await response.json().catch(()=>({error:'Service unavailable'}));
   if(expired)throw Error('Request timed out. Please try again.');
   if(!response.ok){const err=new Error(data.error||'Request failed');err.status=response.status;throw err;}
   return data;
 }catch(e){
   if(expired)throw Error('Request timed out. Please try again.');
   throw e;
 }finally{if(timer!==null)clearTimeout(timer);}
}
