import test from 'node:test';
import assert from 'node:assert/strict';
import {authService} from './auth.js';

const origin='https://backrow-stage.example.test';
const base='https://auth-stage.example.test/neondb/auth';
const env={NEON_AUTH_URL:base,NEON_AUTH_COOKIE_SECRET:'synthetic-cookie-secret-used-only-for-tests'};
const redirect='https://accounts.google.com/o/oauth2/v2/auth?state=synthetic';
const req=(path,options={})=>new Request(origin+'/api/auth/'+path,options);

// Exercise the installed Neon SDK's real server proxy against a deterministic
// fake upstream. No network calls, production credentials or user records.
test('Google authentication proxy contract, callback, and session boundaries',async()=>{
  const original=globalThis.fetch;
  const calls=[];
  const user={id:'synthetic-google-student',name:'Stage Student'};
  let response=(path)=>path==='sign-in/social'
    ?Response.json({url:redirect,redirect:true},{headers:{'Set-Cookie':'__Secure-neon-auth.session_challenge=synthetic; HttpOnly; Path=/','set-auth-token':'do-not-expose'}})
    :Response.json({user,session:{userId:user.id}});
  globalThis.fetch=async (url,options={})=>{
    const actual=new URL(url);
    assert.equal(actual.origin,new URL(base).origin);
    const path=actual.pathname.split('/auth/')[1];
    calls.push({path,query:actual.searchParams,options});
    return response(path);
  };
  try{
    const service=authService(env,origin);
    const start=await service.route(req('sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'google'})}),'sign-in/social');
    assert.equal(start.status,200);
    assert.equal((await start.json()).url,redirect);
    assert.deepEqual(JSON.parse(calls[0].options.body),{provider:'google',callbackURL:origin+'/api/auth/finish',errorCallbackURL:origin+'/?auth_error=1'});
    assert.equal(calls[0].options.headers.get('Origin'),origin);
    assert.equal(start.headers.get('cache-control'),'no-store');
    assert.equal(start.headers.get('set-auth-token'),null);
    assert.match(start.headers.get('set-cookie'),/httponly/i);
    assert.match(start.headers.get('set-cookie'),/secure/i);
    assert.match(start.headers.get('set-cookie'),/samesite=lax/i);
    await assert.rejects(service.route(req('sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'github'})}),'sign-in/social'),{status:400});
    const before=calls.length;
    const missing=await service.route(req('finish'),'finish');
    assert.equal(missing.status,303);
    assert.equal(missing.headers.get('location'),origin+'/?auth_error=1');
    assert.equal(calls.length,before);
    const callback=req('finish?neon_auth_session_verifier=synthetic',{headers:{Cookie:'__Secure-neon-auth.session_challenge=synthetic'}});
    const finish=await service.route(callback,'finish');
    assert.equal(finish.status,303);
    assert.equal(finish.headers.get('location'),origin+'/');
    assert.equal(calls.at(-1).query.get('neon_auth_session_verifier'),'synthetic');
    assert.equal(calls.at(-1).path,'get-session');
    response=()=>Response.json({error:'Verifier rejected'},{status:401});
    const failed=await service.route(callback,'finish');
    assert.equal(failed.headers.get('location'),origin+'/?auth_error=1');
    response=()=>Response.json({user,session:{userId:user.id}});
    const sessionReq=req('get-session',{headers:{Cookie:'__Secure-neon-auth.session_challenge=synthetic'}});
    assert.equal((await service.session(sessionReq)).id,user.id);
    response=()=>Response.json({user,session:{userId:'different-student'}});
    await assert.rejects(service.session(sessionReq),{status:401});
    await assert.rejects(service.session(req('get-session')),{status:401});
    response=()=>Response.json({error:'Temporary outage'},{status:503});
    await assert.rejects(service.session(sessionReq),{status:503});
    response=()=>Response.json({success:true},{headers:{'Set-Cookie':'__Secure-neon-auth.session_challenge=; HttpOnly; Max-Age=0; Path=/'}});
    const logout=await service.route(req('sign-out',{method:'POST'}),'sign-out');
    assert.equal(logout.status,200);
    assert.equal(logout.headers.get('cache-control'),'no-store');
    assert.equal(calls.at(-1).path,'sign-out');
  }finally{globalThis.fetch=original;}
});
