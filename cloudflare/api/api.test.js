import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createHandler} from './index.js';
import {httpsURL} from './security.js';
import {semesterOneSubjects} from '../../src/semester-one.js';
import {subjects} from '../../src/data.js';

const origin='https://covered.example.org';
const env={APP_ORIGIN:origin,NEON_AUTH_COOKIE_SECRET:'test-cookie-secret-32-characters-only'};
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
    for(const file of ['001_core.sql','002_application.sql','003_catalog.sql','004_onboarding_sem1.sql','005_json_login.sql','006_admin_roles.sql','007_discussion_feed.sql','008_social_profiles.sql'])await db.exec(await fs.readFile(new URL('../../neon/'+file,import.meta.url),'utf8'));
    await t.test('custom domain requires activation and isolates request origins',async()=>{
      const domain='https://backrow.site', enabled={...env,BACKROW_ORIGIN:domain};
      const state=host=>new Request(host+'/api/state');
      assert.equal((await handler(state(domain),env)).status,403);
      assert.equal((await handler(state(domain),enabled)).status,401);
      assert.equal((await handler(state(origin),enabled)).status,401);
      assert.equal((await handler(state(domain+'.example.org'),enabled)).status,403);
      assert.equal((await handler(new Request(domain+'/api/progress',{method:'PUT',headers:{Origin:origin}}),enabled)).status,403);
    });
    await t.test('reject unauthenticated, spoofed and cross-origin requests',async()=>{
      assert.equal((await req(null,'/api/state','GET',undefined,{'oai-authenticated-user-id':one}))[0],401);
      assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed:true},{Origin:'https://evil.example'}))[0],403);
      assert.equal((await req(one,'/api/state','PUT',{state:{earned:{anything:1000}}}))[0],404);
      assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed:true}))[0],409);
      a=(await req(one,'/api/state'))[1];b=(await req(two,'/api/state'))[1];await req(admin,'/api/state');
      assert.equal(a.admin,false);assert.notEqual(a.state.profile.username,b.state.profile.username);
      await query("INSERT INTO covered.admins(user_id,role) VALUES($1,'master')",[admin]);
      // Run the request paths with the same grants as an application login.
      await db.exec('CREATE ROLE covered_app NOLOGIN');
      await db.exec(await fs.readFile(new URL('../../neon/grants.sql',import.meta.url),'utf8'));
      await db.exec('SET ROLE covered_app');
      for(const id of [one,two,admin]){
        const value={name:id,username:id,college:'Test college',stream:'IT'};
        assert.equal((await req(id,'/api/onboarding','PUT',{...value,stream:'fake'}))[0],400);
        assert.equal((await req(id,'/api/onboarding','PUT',value))[0],200);
        assert.equal((await req(id,'/api/onboarding','PUT',value))[0],409);
      }
      assert.equal((await req(one,'/api/state'))[1].state.profile.onboarded,true);
      assert.equal((await req(one,'/api/state'))[1].admin,false);
      assert.equal((await req(admin,'/api/state'))[1].admin,true);assert.equal((await req(admin,'/api/state'))[1].role,'master');
    });
    await t.test('admin publishes normalized syllabus/resources, students cannot publish',async()=>{
      const catalog={revision:a.catalogRevision,subjects:[{id:sid,name:'Mathematics',code:'Math',color:'#e7afee',semester:1,stream:'IT',regulation:'2026',status:'published',modules:[{id:mid,name:'Calculus',status:'published',topics:[{id:topic,name:'Limits',status:'published'},{id:hidden,name:'Hidden topic',status:'draft'}]}]}],resources:[{id:resource,kind:'materials',title:'Notes',category:'Notes',body:'Study material',url:'https://example.org/notes',topic,status:'published',duration:''}],colleges:[],streams:['IT'],settings:{name:'Covered',accent:'#ff765d',xp:10,features:{},university:'MAKAUT'},achievements:[]};
      assert.equal((await req(one,'/api/admin/catalog','PUT',catalog))[0],403);
      assert.deepEqual(await req(admin,'/api/admin/catalog','PUT',catalog),[200,{revision:a.catalogRevision+1}]);
      assert.equal((await req(admin,'/api/admin/catalog','PUT',catalog))[0],409);
      const [status,state]=await req(one,'/api/state');assert.equal(status,200);assert.equal(state.state.subjects.find(s=>s.id===sid).modules[0].topics.length,1);assert.equal(state.state.resources[0].id,resource);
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
      assert.equal((await req(one,'/api/private','PUT',{...data,revision:1,settings:{...data.settings,theme:'amoled',colourTheme:'violet'}}))[0],200);
      const prefs=(await req(one,'/api/state'))[1].state.settings,otherPrefs=(await req(two,'/api/state'))[1].state.settings;
      assert.equal(prefs.theme,'amoled');assert.equal(prefs.colourTheme,'violet');assert.equal(prefs.accent,'#ff765d');
      assert.equal(otherPrefs.theme,'dark');assert.equal(otherPrefs.colourTheme,'covered');
      assert.equal((await req(one,'/api/private','PUT',{...data,revision:2,settings:{...data.settings,theme:'bad'}}))[0],400);
      assert.equal((await req(one,'/api/private','PUT',{...data,revision:2,settings:{...data.settings,colourTheme:'url(evil)'}}))[0],400);
      const profile={name:'Alice',username:'alice',college:'Test college',stream:'IT',semester:1,bio:'',avatar:'https://evil.example/image.png',public:true};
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
    await t.test('programme selection automatically loads correct shared curriculum and limits progress',async()=>{
      const cse='cse-student',it='it-student';
      for(const [id,stream] of [[cse,'CSE'],[it,'IT']]){
        const [before,body]=await req(id,'/api/state');assert.equal(before,200);assert.equal(body.state.profile.onboarded,false);
        assert.equal((await req(id,'/api/onboarding','PUT',{name:id,username:id,college:'MAKAUT College',stream}))[0],200);
      }
      const cs=(await req(cse,'/api/state'))[1].state,other=(await req(it,'/api/state'))[1].state;
      assert.equal(subjects(cs).length,10);assert.equal(subjects(other).length,10);
      assert.ok(subjects(cs).some(s=>s.code==='26-BS-PH101'));assert.ok(!subjects(cs).some(s=>s.code==='26-BS-CH101'));
      assert.ok(subjects(other).some(s=>s.code==='26-BS-CH101'));assert.ok(!subjects(other).some(s=>s.code==='26-BS-PH101'));
      assert.equal(subjects(cs).reduce((n,s)=>n+s.credits,0),20);
      const wrong=semesterOneSubjects.find(s=>s.code==='26-BS-CH101').modules[0].topics[0].id;
      const right=semesterOneSubjects.find(s=>s.code==='26-BS-PH101').modules[0].topics[0].id;
      assert.equal((await req(cse,'/api/progress','PUT',{topicId:wrong,completed:true}))[0],404);
      assert.equal((await req(cse,'/api/progress','PUT',{topicId:right,completed:true}))[0],200);
      assert.equal((await req(it,'/api/state'))[1].state.progress[right],undefined);
      const p=cs.profile;
      assert.equal((await req(cse,'/api/profile','PUT',{name:p.name,username:p.username,college:p.college,stream:'IT',semester:1,bio:p.bio,avatar:p.avatar,public:false}))[0],200);
      const switched=(await req(cse,'/api/state'))[1].state;
      assert.equal(switched.settings.stream,'IT');assert.ok(subjects(switched).some(s=>s.code==='26-BS-CH101'));assert.ok(switched.progress[right]);
    });
    await t.test('JSON-key creation, isolation, hashed credentials, sign-out and re-login',async()=>{
      const call=async(path,method='GET',body,cookie='',originHeader=origin)=>{
        const r=await handler(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:originHeader,'Content-Type':'application/json'}),'CF-Connecting-IP':'192.0.2.5'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
        return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie'),headers:r.headers};
      };
      assert.equal((await call('/api/auth/key/create','POST',{},'','https://untrusted.example')).status,403);
      const created=await call('/api/auth/key/create','POST',{});
      assert.equal(created.status,201);const key=created.data.key,cookie=created.cookie.split(';')[0];
      assert.match(created.cookie,/HttpOnly/);assert.match(created.cookie,/Secure/);assert.match(created.cookie,/SameSite=Lax/);
      assert.equal(key.secret.length,64);assert.ok(!created.cookie.includes(key.secret));
      const row=(await query('SELECT key_hash FROM covered.key_accounts WHERE user_id=$1',[key.accountId]))[0];
      assert.notEqual(row.key_hash,key.secret);assert.equal(row.key_hash.length,64);assert.equal(created.headers.get('cache-control'),'no-store');
      const pre=await call('/api/state','GET',undefined,cookie);assert.equal(pre.data.state.profile.onboarded,false);assert.equal(pre.data.admin,false);
      const setup=await call('/api/onboarding','PUT',{name:'Key student',username:'key_student',college:'Test College',stream:'CSE'},cookie);assert.equal(setup.status,200);
      const topic=semesterOneSubjects[0].modules[0].topics[0].id;
      assert.equal((await call('/api/progress','PUT',{topicId:topic,completed:true},cookie)).status,200);
      assert.equal((await call('/api/admin/catalog','PUT',{},cookie)).status,403);
      assert.equal((await call('/api/community/feed','GET',undefined,cookie)).status,403);
      const signout=await call('/api/auth/sign-out','POST',{},cookie);assert.equal(signout.status,200);assert.match(signout.cookie,/Max-Age=0/);
      assert.equal((await call('/api/state','GET',undefined,cookie)).status,401);
      assert.equal((await call('/api/auth/key/login','POST',{...key,secret:'0'.repeat(64)})).status,401);
      const login=await call('/api/auth/key/login','POST',key);assert.equal(login.status,200);assert.notEqual(login.cookie,cookie);
      const after=await call('/api/state','GET',undefined,login.cookie.split(';')[0]);assert.equal(after.data.state.profile.username,'key_student');assert.ok(after.data.state.progress[topic]);assert.equal(after.data.admin,false);assert.equal(after.data.community,false);
      assert.equal((await req(one,'/api/state'))[1].state.progress[topic],undefined);
    });
    await t.test('Master-only role assignment, delegated resource publishing and moderation',async()=>{
      const promote=username=>({username,promote:true});
      assert.equal((await req(one,'/api/admin/users'))[0],403);
      assert.equal((await req(one,'/api/admin/users/role','PUT',promote(two)))[0],403);
      assert.equal((await req(admin,'/api/admin/users/role','PUT',promote(two)))[0],200);
      assert.equal((await req(two,'/api/state'))[1].role,'admin');
      assert.equal((await req(admin,'/api/admin/users/role','PUT',promote('key_student')))[0],403);
      assert.equal((await req(two,'/api/admin/users/role','PUT',promote(one)))[0],403);
      assert.equal((await req(admin,'/api/admin/users/role','PUT',{username:admin,promote:false}))[0],403);
      assert.equal((await req(two,'/api/community/enable','PUT',{enabled:false}))[0],403);
      assert.equal((await req(two,'/api/admin/catalog','PUT',{}))[0],403);
      const revision=(await req(two,'/api/state'))[1].catalogRevision;
      const rid=crypto.randomUUID();
      const r={id:rid,kind:'materials',title:'Delegated study guide',category:'Notes',body:'Verified resource',url:'',topic:semesterOneSubjects[0].modules[0].topics[0].id,status:'published',duration:''};
      assert.equal((await req(two,'/api/admin/resource','PUT',{revision,resource:r}))[0],200);
      assert.ok((await req(one,'/api/state'))[1].state.resources.some(x=>x.id===rid));
      assert.equal((await req(one,'/api/admin/resource','PUT',{revision:revision+1,resource:r}))[0],403);
      const users=(await req(two,'/api/admin/users?q=alice'))[1].users;assert.equal(users[0].username,one);assert.ok(!Object.hasOwn(users[0],'email'));
      assert.equal((await req(two,'/api/admin/users/ban','PUT',{username:admin,banned:true,reason:'Not allowed'}))[0],403);
      assert.equal((await req(two,'/api/admin/users/ban','PUT',{username:two,banned:true,reason:'Cannot ban self'}))[0],403);
      assert.equal((await req(two,'/api/admin/users/ban','PUT',{username:one,banned:true,reason:'Test moderation'}))[0],200);
      assert.equal((await req(one,'/api/state'))[0],403);
      assert.equal((await req(one,'/api/progress','PUT',{topicId:topic,completed:true}))[0],403);
      assert.equal((await req(two,'/api/community/feed'))[1].posts.length,0);
      assert.equal((await req(two,'/api/admin/users/ban','PUT',{username:one,banned:false,reason:'Restored'}))[0],200);
      assert.equal((await req(one,'/api/state'))[0],200);assert.ok((await req(one,'/api/state'))[1].state.progress[topic]);
      const list=(await req(two,'/api/admin/content?kind=post&status=published&q=alice'))[1].content;
      const post=list.find(x=>x.body==='Study material');assert.ok(post);
      assert.equal((await req(two,'/api/admin/content','PUT',{id:post.id,kind:'post',hide:true,reason:'Test moderation'}))[0],200);
      assert.ok(!(await req(one,'/api/community/feed'))[1].posts.some(x=>x.id===post.id));
      assert.equal((await req(two,'/api/admin/content','PUT',{id:post.id,kind:'post',hide:false,reason:'Reviewed'}))[0],200);
      assert.ok((await req(one,'/api/community/feed'))[1].posts.some(x=>x.id===post.id));
      assert.equal((await req(two,'/api/admin/audit'))[0],403);
      const audit=(await req(admin,'/api/admin/audit'))[1].actions;assert.ok(audit.some(x=>x.action==='promote'));assert.ok(audit.some(x=>x.action==='ban'));assert.ok(audit.some(x=>x.action==='hide_post'));
      await assert.rejects(query("UPDATE covered.admins SET role='master' WHERE user_id=$1",[two]),/permission denied/);
      await assert.rejects(query("INSERT INTO covered.bans(user_id,banned_by,reason) VALUES($1,$2,'test')",[admin,two]),/permission denied/);
      assert.equal((await req(admin,'/api/admin/users/role','PUT',{username:two,promote:false}))[0],200);
      assert.equal((await req(two,'/api/state'))[1].role,'student');
      assert.equal((await req(two,'/api/admin/users'))[0],403);
    });
    await t.test('discussion categories, scoped sorting, reversible voting and nested replies',async()=>{
      const postData={title:'Need help with matrices',body:'How should I study rank?',category:'study-help',url:'https://example.org/math'};
      assert.equal((await req(one,'/api/community/post','POST',postData))[0],200);
      assert.equal((await req(one,'/api/community/post','POST',{...postData,category:'milestones'}))[0],400);
      const feed=(await req(two,'/api/community/feed?category=study-help&scope=programme&sort=new&q=matrices'))[1];
      assert.equal(feed.posts.length,1);const p=feed.posts[0];assert.equal(p.title,postData.title);assert.equal(p.category,'study-help');
      assert.equal((await req(two,'/api/community/feed?category=exams'))[1].posts.length,0);
      assert.equal((await req('cse-student','/api/community/feed?category=study-help&scope=programme'))[1].posts.length,1); // switched to IT
      for(const [vote,expected] of [[1,1],[1,1],[-1,-1],[0,0]]){
        assert.equal((await req(two,'/api/community/vote','POST',{postId:p.id,vote}))[0],200);
        const result=(await req(two,'/api/community/feed?category=study-help&sort=top'))[1].posts[0];assert.equal(result.score,expected);assert.equal(result.my_vote,vote);
      }
      assert.equal((await req(two,'/api/community/vote','POST',{postId:p.id,vote:99}))[0],400);
      assert.equal((await req(two,'/api/community/comment','POST',{postId:p.id,body:'Try row reduction'}))[0],200);
      const parent=(await req(one,'/api/community/comments?post='+p.id))[1].comments[0];assert.equal(parent.depth,0);
      assert.equal((await req(one,'/api/community/comment','POST',{postId:p.id,body:'Thank you!',parentId:parent.id}))[0],200);
      const tree=(await req(two,'/api/community/comments?post='+p.id))[1].comments;assert.equal(tree.length,2);assert.equal(tree[1].parent_id,parent.id);assert.equal(tree[1].depth,1);
      const other=(await req(one,'/api/community/feed?category=general'))[1].posts.find(x=>x.id!==p.id);
      assert.equal((await req(one,'/api/community/comment','POST',{postId:other.id,body:'Wrong thread',parentId:parent.id}))[0],404);
      const after=(await req(two,'/api/community/feed?category=study-help'))[1].posts[0];assert.equal(after.comments,2);
    });
    await t.test('stable student IDs, private profiles, follow requests, mutual DMs and expiry',async()=>{
      const base='/api/community/social/',a=(await req(one,'/api/state'))[1].state.profile,b=(await req(two,'/api/state'))[1].state.profile;
      assert.match(a.studentId,/^student_[0-9a-f]{16}$/);assert.notEqual(a.studentId,b.studentId);
      const edit={name:a.name,username:'matrix.student',college:a.college,stream:a.stream,semester:a.semester,bio:'Study buddy',avatar:a.avatar,public:true};
      assert.equal((await req(one,'/api/profile','PUT',edit))[0],200);
      assert.equal((await req(one,'/api/state'))[1].state.profile.studentId,a.studentId);
      assert.equal((await req(two,'/api/profile','PUT',{...edit,username:'matrix.student'}))[0],409);
      assert.equal((await req(two,'/api/profile','PUT',{...edit,username:a.studentId}))[0],400);
      await assert.rejects(query("UPDATE covered.profiles SET student_id='changed' WHERE user_id=$1",[one]),/Student ID is permanent/);
      const rel=(who,target,operation)=>req(who,base+'relationship','POST',{studentId:target,operation});
      const prof=(who,target)=>req(who,base+'profile?studentId='+target);
      const dm=(who,target,body)=>req(who,base+'messages','POST',{studentId:target,body});
      const chat=(who,target)=>req(who,base+'messages?studentId='+target);
      const privacy=(who,privateAccount,shareActivity,allowMessages)=>req(who,base+'privacy','PUT',{privateAccount,shareActivity,allowMessages});
      const post=(await req(one,'/api/community/feed?category=study-help'))[1].posts[0];
      assert.equal((await privacy(one,true,false,true))[0],200);
      const search=(await req(two,base+'people?q=%40matrix.student'))[1].items;
      assert.equal(search.length,1);assert.equal(search[0].student_id,a.studentId);assert.ok(!Object.hasOwn(search[0],'user_id'));
      let p=(await prof(two,a.studentId))[1];assert.equal(p.profile.visible,false);assert.equal(p.profile.bio,null);assert.equal(p.profile.college,null);assert.deepEqual(p.activity,[]);
      assert.equal((await req(two,'/api/community/feed?studentId='+a.studentId))[1].posts.length,0);
      assert.equal((await req(two,'/api/community/comments?post='+post.id))[0],404);
      assert.equal((await req(two,'/api/community/vote','POST',{postId:post.id,vote:1}))[0],404);
      assert.equal((await req(two,base+'connections?studentId='+a.studentId+'&kind=followers'))[0],403);
      assert.equal((await rel(two,a.studentId,'follow'))[0],200);
      assert.equal((await prof(two,a.studentId))[1].profile.follow_status,'pending');
      assert.equal((await req(one,base+'requests'))[1].items[0].student_id,b.studentId);
      assert.equal((await dm(two,a.studentId,'Not yet'))[0],403);
      assert.equal((await rel(one,b.studentId,'accept'))[0],200);
      p=(await prof(two,a.studentId))[1];assert.equal(p.profile.visible,true);assert.equal(p.profile.followers,1);assert.equal(p.profile.bio,'Study buddy');assert.equal(p.profile.activity_visible,false);
      assert.equal((await req(two,'/api/community/feed?studentId='+a.studentId))[1].posts.length>0,true);
      assert.equal((await dm(two,a.studentId,'Still one-way'))[0],403);
      assert.equal((await req(two,base+'friends'))[1].items.length,0);
      assert.equal((await rel(one,b.studentId,'follow'))[0],200);
      assert.equal((await prof(two,a.studentId))[1].profile.can_message,true);
      const friends=(await req(two,base+'friends?q=matrix.student'))[1];assert.equal(friends.items.length,1);assert.equal(friends.items[0].student_id,a.studentId);assert.equal(friends.items[0].can_message,true);
      assert.equal((await req(two,base+'inbox'))[1].items.length,0);
      assert.equal((await req(two,base+'friends?q=nomatch'))[1].items.length,0);
      assert.equal((await dm(two,a.studentId,'Hello <script>test</script>'))[0],200);
      const m=(await chat(one,b.studentId))[1].items[0];
      assert.equal(m.body,'Hello <script>test</script>');assert.equal(m.own,false);assert.equal(Date.parse(m.expires_at)-Date.parse(m.created_at),7*86400000);
      assert.equal((await chat(admin,a.studentId))[0],403);
      assert.equal((await req(two,base+'inbox'))[1].items[0].student_id,a.studentId);
      await assert.rejects(query("UPDATE covered.messages SET body='changed' WHERE id=$1",[m.id]),/permission denied/);
      await assert.rejects(query("DELETE FROM covered.messages WHERE id=$1",[m.id]),/permission denied/);
      await db.exec('RESET ROLE');
      await query("INSERT INTO covered.messages(sender_id,recipient_id,body,created_at,expires_at) VALUES($1,$2,'Expired',now()-interval '8 days',now()-interval '1 day')",[one,two]);
      await db.exec('SET ROLE covered_app');
      assert.equal((await chat(one,b.studentId))[1].items.length,1);
      await query('SELECT covered.purge_expired_messages()');assert.equal((await query("SELECT count(*)::int AS n FROM covered.messages WHERE body='Expired'"))[0].n,0);
      assert.equal((await privacy(one,true,true,false))[0],200);
      assert.ok((await prof(two,a.studentId))[1].activity.length>0);
      assert.equal((await dm(two,a.studentId,'Disabled'))[0],403);assert.equal((await req(two,base+'friends'))[1].items[0].can_message,false);assert.equal((await chat(two,a.studentId))[0],403);
      assert.equal((await privacy(one,true,true,true))[0],200);
      assert.equal((await rel(two,a.studentId,'block'))[0],200);
      assert.equal((await prof(two,a.studentId))[0],404);assert.equal((await prof(one,b.studentId))[0],404);
      assert.equal((await chat(two,a.studentId))[0],404);assert.equal((await req(two,base+'friends'))[1].items.length,0);assert.equal((await req(two,base+'inbox'))[1].items.length,0);
      assert.equal((await rel(two,a.studentId,'unblock'))[0],200);
      assert.equal((await prof(two,a.studentId))[1].profile.follow_status,'none');
      assert.equal((await dm(two,a.studentId,'Unblocked but not followed'))[0],403);
      assert.equal((await rel(two,a.studentId,'follow'))[0],200);
      assert.equal((await rel(one,b.studentId,'decline'))[0],200);
      assert.equal((await prof(two,a.studentId))[1].profile.follow_status,'none');
    });
    await t.test('safe URL validation and server write rate limit',async()=>{
      assert.throws(()=>httpsURL('https://user:secret@example.org'));assert.throws(()=>httpsURL('data:text/html,hello'));assert.equal(httpsURL('https://example.org/'), 'https://example.org/');
      await query("UPDATE covered.rate_limits SET bucket=floor(extract(epoch from now())/600)::bigint,count=5 WHERE user_id=$1 AND action='post'",[one]);
      assert.equal((await req(one,'/api/community/post','POST',{body:'Too much',url:''}))[0],429);
    });
  }finally{await db.close();}
});
