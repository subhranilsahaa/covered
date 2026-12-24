export class ApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export function requireThat(ok,status,message){if(!ok)throw new ApiError(status,message);}
export function json(data,status=200,extra={}) {
  const headers=new Headers(extra);
  headers.set('Content-Type','application/json; charset=utf-8');headers.set('Cache-Control','no-store');
  headers.set('X-Content-Type-Options','nosniff');
  return new Response(JSON.stringify(data),{status,headers});
}
export const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function object(v,keys){requireThat(isRecord(v),400,'Expected an object');requireThat(Object.keys(v).every(k=>keys.includes(k)),400,'Unexpected field');return v;}
export function str(v,max,{required=true,trim=true}={}){
  if(v==null&&!required)return '';
  requireThat(typeof v==='string',400,'Expected text');const s=trim?v.trim():v;
  requireThat(s.length<=max&&(!required||s.length>0),400,'Invalid text length');return s;
}
export function bool(v){requireThat(typeof v==='boolean',400,'Expected true or false');return v;}
export function int(v,min,max){requireThat(Number.isInteger(v)&&v>=min&&v<=max,400,'Invalid number');return v;}
export function uuid(v){requireThat(typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),400,'Invalid identifier');return v;}
export function httpsURL(v){if(v==null||v==='')return null;const s=str(v,2048);let u;try{u=new URL(s)}catch{throw new ApiError(400,'Use a valid HTTPS link');}requireThat(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&u.href.length<=2048&&!/[\x00-\x20\x7f]/.test(s),400,'Use a valid HTTPS link without credentials');return u.href;}
export function choice(v,values){requireThat(values.includes(v),400,'Invalid option');return v;}
export function list(v,max){requireThat(Array.isArray(v)&&v.length<=max,400,'Invalid list');return v;}
export async function readJSON(req,max=65536){
  requireThat(req.headers.get('content-type')?.split(';')[0].trim()==='application/json',415,'JSON required');
  requireThat(!req.headers.get('content-length')||Number(req.headers.get('content-length'))<=max,413,'Request too large');
  const reader=req.body?.getReader();requireThat(reader,400,'JSON body required');
  let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new ApiError(413,'Request too large');}chunks.push(value);}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new ApiError(400,'Invalid JSON');}
}
export function checkOrigin(request,origin){
  if(!['GET','HEAD'].includes(request.method))requireThat(request.headers.get('origin')===origin,403,'Origin mismatch');
}
export const avatars=['orange','lime','blue','lavender','rose','slate','google'];
export function googleAvatar(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.endsWith('.googleusercontent.com')&&u.href.length<=2048?u.href:null;}catch{return null;}}
export const kinds=['materials','lectures','questions','mocks'];
export const statuses=['draft','published','archived'];
