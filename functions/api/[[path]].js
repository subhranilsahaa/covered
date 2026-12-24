// Requests enter through the Pages origin, never through a publicly exposed API Worker.
export async function onRequest({request,env}){
  if(!env.COVERED_API)return Response.json({error:'API is not configured'},{status:503,headers:{'Cache-Control':'no-store'}});
  return env.COVERED_API.fetch(request);
}
