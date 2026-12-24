import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createHandler} from './index.js';
import {httpsURL} from './security.js';

const origin='https://covered.example.org';
const env={APP_ORIGIN:origin};
const db=new PGlite();
const query=async (sql,args=[]) => (await db.query(sql,args)).rows;
const batch=async commands=>db.transaction(async tx=>{for(const [sql,args] of commands)await tx.query(sql,args);});
const handler=createHandler({connect:()=>({query,batch}),auth:()=>({session:async req=>{
  // Only the test harness uses this identity seam. Production verifies Neon sessions.
  const id=req.headers.get('x-test-user');if(!id)throw new (await import('./security.js')).ApiError(401,'Sign in required');return {id,name:id};
}})});
async function req(user,path,method='GET',body,headers={}){
  const res=await handler(new Request(origin+path,{method,headers:{...(user?{'x-test-user':user}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  return [res.status,await res.json()];
}
const one='alice',two='bob',admin='admin';
const topic=crypto.randomUUID(),hidden=crypto.randomUUID(),sid=crypto.randomUUID(),mid=crypto.randomUUID(),resource=crypto.randomUUID();
let a,b;
test('relational application, authorization and community boundaries',async t=>{
  try{
    for(const file of ['001_core.sql','002_application.sql','003_catalog.sql'])await db.exec(await fs.readFile(new URL('../../neon/'+file,import.meta.url),'utf8'));
    await t.test('reject unauthenticated, spoofed and cross-origin requests',async()=>{
      assert.equal((await req(null,'/api/state','GET',undefined,{'oai-authenticated-user-id':one}))[0],401);
      assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed:true},{Origin:'https://evil.example'}))[0],403);
      assert.equal((await req(one,'/api/state','PUT',{state:{earned:{anything:1000}}}))[0],404);
      a=(await req(one,'/api/state'))[1];b=(await req(two,'/api/state'))[1];await req(admin,'/api/state');
      assert.equal(a.admin,false);assert.notEqual(a.state.profile.username,b.state.profile.username);
      await query('INSERT INTO covered.admins(user_id) VALUES($1)',[admin]);
      // Run the request paths with the same grants as an application login.
      await db.exec('CREATE ROLE covered_app NOLOGIN');
      await db.exec(await fs.readFile(new URL('../../neon/grants.sql',import.meta.url),'utf8'));
      await db.exec('SET ROLE covered_app');
    });
    await t.test('admin publishes normalized syllabus/resources, students cannot publish',async()=>{
      const catalog={revision:0,subjects:[{id:sid,name:'Mathematics',code:'Math',color:'#e7afee',semester:1,stream:'IT',regulation:'2026',status:'published',modules:[{id:mid,name:'Calculus',status:'published',topics:[{id:topic,name:'Limits',status:'published'},{id:hidden,name:'Hidden topic',status:'draft'}]}]}],resources:[{id:resource,kind:'materials',title:'Notes',category:'Notes',body:'Study material',url:'https://example.org/notes',topic,status:'published',duration:''}],colleges:[],streams:['IT'],settings:{name:'Covered',accent:'#ff765d',xp:10,features:{},university:'MAKAUT'},achievements:[]};
      assert.equal((await req(one,'/api/admin/catalog','PUT',catalog))[0],403);
      assert.deepEqual(await req(admin,'/api/admin/catalog','PUT',catalog),[200,{revision:1}]);
      assert.equal((await req(admin,'/api/admin/catalog','PUT',catalog))[0],409);
      const [status,state]=await req(one,'/api/state');assert.equal(status,200);assert.equal(state.state.subjects[0].modules[0].topics.length,1);assert.equal(state.state.resources[0].id,resource);
    });
    await t.test('progress is scoped, hidden topics cannot earn XP and recompletion earns XP once',async()=>{
      assert.equal((await req(one,'/api/progress','PUT',{topicId:hidden,completed:true}))[0],404);
      for(const completed of [true,false,true,true])assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed}))[0],200);
      assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed:true,userId:two,points:10000}))[0],400);
      const x=(await req(one,'/api/state'))[1].state,y=(await req(two,'/api/state'))[1].state;
      assert.equal(x.earned[topic],10);assert.equal(Object.keys(x.progress).length,1);assert.deepEqual(y.earned,{});assert.deepEqual(y.progress,{});
      await assert.rejects(query('INSERT INTO covered.xp_events(user_id,topic_id,points) VALUES($1,$2,999)',[two,topic]),/permission denied/);
      await assert.rejects(query('INSERT INTO covered.admins(user_id) VALUES($1)',[two]),/permission denied/);
    });
    await t.test('private settings revision, avatar policy and resource state isolation',async()=>{
      const data={revision:0,settings:{theme:'dark',goal:5,university:'MAKAUT',stream:'IT',regulation:'2026',semester:1},exams:[],tasks:[{id:crypto.randomUUID(),name:'Study',done:false,date:'2026-12-25'}],attempts:[]};
      assert.deepEqual(await req(one,'/api/private','PUT',data),[200,{revision:1}]);
      assert.equal((await req(one,'/api/private','PUT',data))[0],409);
      assert.equal((await req(two,'/api/state'))[1].state.tasks.length,0);
      const profile={name:'Alice',username:'alice',college:'',stream:'IT',semester:1,bio:'',avatar:'https://evil.example/image.png',public:true};
      assert.equal((await req(one,'/api/profile','PUT',profile))[0],400);
      profile.avatar='lime';assert.equal((await req(one,'/api/profile','PUT',profile))[0],200);
      assert.equal((await req(one,'/api/resource-mark','PUT',{resourceId:resource,kind:'bookmark',value:true}))[0],200);
      assert.equal((await req(two,'/api/state'))[1].state.bookmarks[resource],undefined);
    });
    await t.test('community is off by default; text, links, generated milestones, comment, reaction, follow, report and block',async()=>{
      assert.equal((await req(one,'/api/community/feed'))[0],403);
      assert.equal((await req(one,'/api/community/enable','PUT',{enabled:true}))[0],403);
      assert.equal((await req(admin,'/api/community/enable','PUT',{enabled:true}))[0],200);
      assert.equal((await req(one,'/api/community/post','POST',{body:'hello',url:'javascript:alert(1)'}))[0],400);
      assert.equal((await req(one,'/api/community/post','POST',{body:'hello',url:'https://example.org/material',file:'upload'}))[0],400);
      assert.equal((await req(one,'/api/community/post','POST',{body:'Study material',url:'https://example.org/material'}))[0],200);
      assert.equal((await req(two,'/api/community/milestone','POST',{topicId:topic}))[0],409);
      assert.equal((await req(one,'/api/community/milestone','POST',{topicId:topic}))[0],200);
      assert.equal((await req(one,'/api/community/milestone','POST',{topicId:topic}))[0],409);
      const feed=(await req(two,'/api/community/feed'))[1].posts;assert.equal(feed.length,2);const post=feed.find(p=>p.body==='Study material').id;
      assert.equal((await req(two,'/api/community/comment','POST',{postId:post,body:'Thanks'}))[0],200);
      const comments=(await req(one,'/api/community/comments?post='+post))[1].comments;assert.equal(comments.length,1);
      assert.equal((await req(two,'/api/community/reaction','POST',{postId:post,active:true}))[0],200);
      assert.equal((await req(two,'/api/community/follow','POST',{username:'alice',active:true}))[0],200);
      assert.equal((await req(two,'/api/community/feed?following=true'))[1].posts.length,2);
      assert.equal((await req(two,'/api/community/remove','POST',{postId:post}))[0],404);
      assert.equal((await req(one,'/api/community/report','POST',{postId:post,commentId:comments[0].id,reason:'Review comment'}))[0],200);
      assert.equal((await req(two,'/api/community/moderation'))[0],403);
      const report=(await req(admin,'/api/community/moderation'))[1].reports[0];
      assert.equal((await req(admin,'/api/community/moderation','POST',{id:report.id,decision:'hide'}))[0],200);
      assert.equal((await req(one,'/api/community/comments?post='+post))[1].comments.length,0);
      assert.equal((await req(two,'/api/community/block','POST',{username:'alice',active:true}))[0],200);
      assert.equal((await req(two,'/api/community/feed'))[1].posts.length,0);
      assert.equal((await req(two,'/api/community/comment','POST',{postId:post,body:'Blocked'}))[0],404);
      assert.equal((await req(one,'/api/community/leaderboard'))[1].students[0].username,'alice');
      assert.equal((await req(two,'/api/community/blocks'))[1].blocks.length,1);
      assert.equal((await req(two,'/api/community/block','POST',{username:'alice',active:false}))[0],200);
      assert.equal((await req(two,'/api/community/feed'))[1].posts.length,2);
    });
    await t.test('safe URL validation and server write rate limit',async()=>{
      assert.throws(()=>httpsURL('https://user:secret@example.org'));assert.throws(()=>httpsURL('data:text/html,hello'));assert.equal(httpsURL('https://example.org/'), 'https://example.org/');
      await query("UPDATE covered.rate_limits SET bucket=floor(extract(epoch from now())/600)::bigint,count=5 WHERE user_id=$1 AND action='post'",[one]);
      assert.equal((await req(one,'/api/community/post','POST',{body:'Too much',url:''}))[0],429);
    });
  }finally{await db.close();}
});
