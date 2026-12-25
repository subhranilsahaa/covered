import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {initial} from '../src/data.js';
import {createCommunity} from '../src/community.js';
import {createNetwork} from '../src/social.js';

const wait=async f=>{for(let i=0;i<100;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}throw Error('timed out');};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
const sid='student_0123456789abcdef';
const sample=()=>({id:'p1',title:'Sample',body:'Study discussion',created_at:new Date().toISOString(),student_id:sid,display_name:'Student',username:'student',score:4,my_vote:0,comments:0,follow_status:'none',following:false,own:false});
const mount=()=>{const win=new Window({url:'https://covered.example.org'});win.confirm=()=>true;win.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');Object.assign(globalThis,{window:win,document:win.document,location:win.location,FormData:win.FormData,confirm:()=>true});return win;};

test('study actions update immediately, serialize writes, reconcile failed progress and keep earned XP once',async()=>{
 const w=mount(),state=initial();state.profile.onboarded=true;state.demo=false;
 const pending=[],calls=[];state.resources.push({id:'r1',title:'Notes',category:'Notes',kind:'materials',body:'Example',status:'published'});
 globalThis.fetch=async (url,options={})=>{
  if(url==='/api/state')return Response.json({state,revision:0,catalogRevision:1,admin:false,community:true,communityPublishing:true});
  if(url==='/api/progress'||url==='/api/resource-mark'){
   const v=JSON.parse(options.body),gate=deferred();calls.push({url,v});pending.push(gate);
   const ok=await gate.promise;if(!ok)return Response.json({error:'Not saved'},{status:400});
   if(url==='/api/progress'){if(v.completed){state.progress[v.topicId]=new Date().toISOString();state.earned[v.topicId]??=10;}else delete state.progress[v.topicId];}
   else state.bookmarks[v.resourceId]=v.value;
   return Response.json({ok:true});
  }
  throw Error('Unexpected API '+url);
 };
 try{
  await import('../src/app.js?optimistic-study');await wait(()=>document.querySelector('[data-action^="topic:"]'));
  const ids=[...document.querySelectorAll('[data-action^="topic:"]')].slice(0,2).map(e=>e.dataset.action);
  const click=id=>document.querySelector('[data-action="'+id+'"]').click(),checked=id=>document.querySelector('[data-action="'+id+'"]').getAttribute('aria-pressed')==='true';
  click(ids[0]);assert.equal(checked(ids[0]),true);await wait(()=>pending.length===1);
  click(ids[1]);assert.equal(checked(ids[1]),true);assert.equal(pending.length,1);
  pending[0].resolve(false);await wait(()=>pending.length===2);assert.equal(checked(ids[0]),false);assert.equal(checked(ids[1]),true);
  pending[1].resolve(true);await wait(()=>document.querySelector('#sync').textContent==='Check your changes');
  assert.equal(Object.keys(state.progress).length,1);assert.equal(Object.keys(state.earned).length,1);
  click(ids[0]);assert.equal(checked(ids[0]),true);await wait(()=>pending.length===3);
  click(ids[0]);assert.equal(checked(ids[0]),false);pending[2].resolve(true);await wait(()=>pending.length===4);
  assert.equal(calls[3].v.completed,false);pending[3].resolve(true);await wait(()=>document.querySelector('#sync').textContent==='Saved to account');
  assert.equal(checked(ids[0]),false);assert.equal(Object.keys(state.earned).length,2);
  document.querySelector('[data-action="go:materials"]').click();
  const mark=document.querySelector('[data-action="bookmark:r1"]');assert.ok(mark);mark.click();
  assert.match(document.querySelector('[data-action="bookmark:r1"]').textContent,/Saved|Remove|★/i);
  await wait(()=>pending.length===5);pending[4].resolve(false);
  await wait(()=>document.querySelector('#sync').textContent==='Check your changes');
  assert.ok(!state.bookmarks.r1);
 }finally{await w.happyDOM.close();}
});

test('optimistic votes display before acknowledgement, queue undo, roll back rejection and never duplicate',async()=>{
 const p=sample(),pending=[],requests=[],toasts=[];
 const view=createCommunity({api:async(path,method,body)=>{
  if(path.startsWith('/api/community/feed'))return {posts:[{...p}],next:null};
  if(path==='/api/community/vote'){requests.push(body.vote);const g=deferred();pending.push(g);await g.promise;p.score+=body.vote-p.my_vote;p.my_vote=body.vote;return {ok:true};}
  throw Error(path);
 },render:()=>{},toast:m=>toasts.push(m),modal:()=>{},close:()=>{},confirmAction:()=>true});
 await view.load();
 const first=view.action('vote:p1:1');assert.match(view.page(),/Post score">5/);assert.match(view.page(),/voted-up/);
 await view.action('vote:p1:1');assert.match(view.page(),/Post score">4/);assert.deepEqual(requests,[1]);
 pending[0].resolve();await wait(()=>pending.length===2);assert.deepEqual(requests,[1,0]);pending[1].resolve();await first;assert.equal(p.my_vote,0);
 const failure=view.action('vote:p1:-1');assert.match(view.page(),/Post score">3/);pending[2].reject(Error('Offline'));await failure;
 assert.match(view.page(),/Post score">4/);assert.doesNotMatch(view.page(),/voted-down/);assert.match(toasts.at(-1),/Offline/);assert.deepEqual(requests,[1,0,-1]);
});

test('comment pending text and count appear immediately, failure preserves draft, success reconciles server reply',async()=>{
 const w=mount(),p=sample(),gates=[],serverComments=[],toasts=[];
 let view;const render=()=>{document.querySelector('#app').innerHTML=view.page();};
 view=createCommunity({api:async(path,method,body)=>{
  if(path.startsWith('/api/community/feed'))return {posts:[{...p}],next:null};
  if(path.startsWith('/api/community/comments?'))return {comments:[...serverComments],next:null};
  if(path==='/api/community/comment'){const g=deferred();gates.push(g);await g.promise;p.comments++;serverComments.push({id:'c'+p.comments,body:body.body,created_at:new Date().toISOString(),display_name:'Me',username:'me',own:true});return {ok:true};}
  throw Error(path);
 },render,toast:m=>toasts.push(m),modal:()=>{},close:()=>{},confirmAction:()=>true});
 try{
  await view.load();await view.action('thread:p1');
  const send=()=>{const f=document.querySelector('[data-form="community:comment:p1"]');f.querySelector('textarea').value='Hello <img src=x>';return view.submit(f);};
  const failed=send();assert.match(view.page(),/Sending comment/);assert.match(view.page(),/1 comments/);assert.equal(document.querySelector('.optimistic-pending img'),null);
  gates[0].reject(Error('Offline'));await failed;assert.equal(document.querySelector('textarea').value,'Hello <img src=x>');assert.match(view.page(),/0 comments/);
  const ok=send();gates[1].resolve();await ok;assert.equal(serverComments.length,1);assert.match(view.page(),/1 comments/);assert.equal(document.querySelector('.optimistic-pending'),null);assert.equal(document.querySelector('.thread-comment .post-body').textContent,'Hello <img src=x>');
 }finally{await w.happyDOM.close();}
});

test('private follow remains pending until server response; failed messages restore draft, sent messages resolve to server copy',async()=>{
 const w=mount(),student={student_id:sid,username:'friend',display_name:'Friend',private_account:true,follow_status:'none',visible:false,can_message:false,followers:0,following:0},gates=[],messages=[];
 let view;const render=()=>{document.querySelector('#app').innerHTML=view.page();};
 view=createNetwork({api:async(path,method,body)=>{
  if(path.includes('/people?'))return {items:[{...student}],next:null};
  if(path.includes('/profile?'))return {profile:{...student},activity:[]};
  if(path.includes('/feed?'))return {posts:[]};
  if(path.endsWith('/relationship')){const g=deferred();gates.push(g);await g.promise;student.follow_status='pending';return {ok:true};}
  if(path.includes('/messages?'))return {items:[...messages],next:null};
  if(path.endsWith('/messages')){const g=deferred();gates.push(g);await g.promise;messages.unshift({id:'real',body:body.body,own:true,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+604800000).toISOString()});return {ok:true};}
  throw Error(path);
 },render,toast:()=>{},navigate:()=>{},ownProfile:()=>({studentId:'me'}),canPublish:()=>true,openFeed:()=>{},confirmAction:()=>true});
 try{
  await view.enter('people');const rejected=view.action('rel:'+sid+':follow');assert.match(view.page(),/Requesting…/);assert.doesNotMatch(view.page(),/network:chat:/);
  gates[0].reject(Error('Offline'));await rejected;assert.match(view.page(),/>Follow<\/button>/);assert.doesNotMatch(view.page(),/Requested/);
  const follow=view.action('rel:'+sid+':follow');assert.match(view.page(),/Requesting…/);gates[1].resolve();await follow;assert.match(view.page(),/Requested/);
  student.follow_status='accepted';student.can_message=true;student.visible=true;await view.action('chat:'+sid);
  const send=()=>{const f=document.querySelector('[data-form="network:message"]');f.querySelector('textarea').value='Hi <script>';return view.submit(f);};
  const fail=send();assert.match(view.page(),/Sending…/);assert.equal(document.querySelector('.optimistic-pending p').textContent,'Hi <script>');
  gates[2].reject(Error('Offline'));await fail;assert.equal(document.querySelector('textarea').value,'Hi <script>');assert.equal(messages.length,0);
  const ok=send();gates[3].resolve();await ok;assert.equal(document.querySelectorAll('.message-bubble').length,1);assert.equal(document.querySelector('.optimistic-pending'),null);assert.equal(messages.length,1);
 }finally{view.pause();await w.happyDOM.close();}
});
