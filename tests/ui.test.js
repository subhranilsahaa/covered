import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {initial} from '../src/data.js';

const wait=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}throw Error('UI condition timed out');};
test('production UI gates sign-in, uses scoped API and renders escaped community content',async()=>{
  const window=new Window({url:'https://covered.example.org'});
  window.confirm=()=>true;
  window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
  Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
  // Throw if production attempts any browser-local persistence.
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('No localStorage in production');}});
  let signedIn=false,admin=false;
  const state=initial();state.demo=false;state.profile.name='Test student';state.profile.username='student_a';state.profile.avatar='orange';state.profile.onboarded=false;
  globalThis.fetch=async (url,options={})=>{
    const path=url.split('?')[0];
    if(path==='/api/state')return signedIn?Response.json({state,revision:0,catalogRevision:0,admin,community:true}):Response.json({error:'Sign in required'},{status:401});
    if(path==='/api/onboarding'){const data=JSON.parse(options.body);Object.assign(state.profile,data,{onboarded:true});state.settings.stream=data.stream;return Response.json({ok:true});}
    if(path==='/api/progress'){const {topicId,completed}=JSON.parse(options.body);if(completed){state.progress[topicId]=new Date().toISOString();state.earned[topicId]=10;}return Response.json({ok:true});}
    if(path==='/api/community/feed')return Response.json({posts:[{id:'post1',body:'Hello <script>alert(1)</script>',display_name:'Student',username:'classmate',avatar_key:'blue',created_at:new Date().toISOString(),own:false,following:false,reactions:0,comments:0}],next:null});
    return Response.json({ok:true});
  };
  try{
    await import('../src/app.js?unauthenticated');await wait(()=>document.querySelector('#google-login'));
    assert.equal(document.querySelector(".auth-card h1").textContent,"More than just classes.");
    assert.match(document.querySelector(".auth-card .brand").textContent,/backrow/i);
    assert.ok(document.querySelector(".auth-card .mark svg"));
    assert.equal(document.querySelector('.shell'),null);assert.ok(document.querySelector('#key-create'));assert.ok(document.querySelector('#key-login'));
    signedIn=true;
    // Fresh document simulates reloading after OAuth.
    const next=new Window({url:'https://covered.example.org'});
    next.confirm=()=>true;
    next.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
    Object.assign(globalThis,{window:next,document:next.document,location:next.location,FormData:next.FormData});
    await import('../src/app.js?authenticated');await wait(()=>document.querySelector('#onboarding-form'));
    assert.equal(document.querySelector('.shell'),null);
    const form=document.querySelector('#onboarding-form');
    form.querySelector('[name=college]').value='Test College';form.querySelector('[name=stream]').value='IT';
    form.dispatchEvent(new next.Event('submit',{bubbles:true,cancelable:true}));
    await wait(()=>document.querySelector('.shell'));
    assert.equal(state.profile.college,'Test College');
    assert.equal(document.querySelector('[data-action="go:admin"]'),null);
    const topicButton=document.querySelector('[data-action^="topic:"]');assert.ok(topicButton);topicButton.click();
    await wait(()=>document.querySelector('.check.done'));assert.equal(Object.values(state.earned)[0],10);
    document.querySelector('[data-action="go:community"]').click();await wait(()=>document.querySelector('.post-body'));
    assert.equal(document.querySelector('.post-body').textContent,'Hello <script>alert(1)</script>');
    assert.equal(document.querySelector('.post-body script'),null);
    document.querySelector('[data-action="go:profile"]').click();document.querySelector('[data-action="editprofile"]').click();
    assert.ok(document.querySelector('select[name="avatar"]'));assert.equal(document.querySelector('input[name="avatar"]'),null);
    await next.happyDOM.close();
  }finally{await window.happyDOM.close();delete globalThis.localStorage;}
});

test('staff UI exposes Master-only promotion and settings, delegates resources and moderation',async()=>{
  for(const role of ['master','admin']){
    const window=new Window({url:'https://covered.example.org'});
    window.confirm=()=>true;
    window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
    Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
    const state=initial();state.demo=false;state.profile.onboarded=true;state.profile.name='Staff Test';
    const calls=[];
    globalThis.fetch=async (url,options={})=>{
      calls.push([url,options.method]);
      if(url==='/api/state')return Response.json({state,revision:0,catalogRevision:1,admin:true,role,community:false});
      if(url.startsWith('/api/admin/users?'))return Response.json({users:[{username:'regular',display_name:'Regular student',stream:'IT',college:'Test College',role:'student',self:false,onboarding_complete:true,key_account:false,banned:false},{username:'master',display_name:'Master',role:'master',self:false,onboarding_complete:true,key_account:false,banned:false}],next:null});
      return Response.json({ok:true});
    };
    try{
      await import('../src/app.js?role='+role);await wait(()=>document.querySelector('.shell'));
      document.querySelector('[data-action="go:profile"]').click();
      assert.equal(document.querySelector('.role-badge').textContent,role==='master'?'Master Admin':'Admin');
      document.querySelector('[data-action="go:admin"]').click();
      assert.ok(document.querySelector('[data-action="adm:resources"]'));
      assert.equal(Boolean(document.querySelector('[data-action="adm:branding"]')),role==='master');
      assert.equal(Boolean(document.querySelector('[data-action="adm:audit"]')),role==='master');
      document.querySelector('[data-action="adm:users"]').click();
      await wait(()=>document.querySelector('.staff-entry'));
      assert.equal(Boolean(document.querySelector('[data-action="staff:role:regular:1"]')),role==='master');
      assert.ok(document.querySelector('[data-action="staff:ban:regular:1"]'));
      assert.equal(document.querySelector('[data-action="staff:ban:master:1"]'),null);
      assert.ok(calls.some(([url])=>url.startsWith('/api/admin/users?')));
    }finally{await window.happyDOM.close();}
  }
});

test('discussion feed filters, composer, reversible voting and threaded reply controls',async()=>{
  const window=new Window({url:'https://covered.example.org'});window.confirm=()=>true;
  window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
  Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
  const state=initial();state.demo=false;state.profile.onboarded=true;
  const post={id:'post1',title:'Matrices study help',category:'study-help',body:'How do I calculate rank?',display_name:'Classmate',username:'classmate',avatar_key:'blue',created_at:new Date().toISOString(),score:0,my_vote:0,comments:2,own:false,following:false};
  const calls=[];
  globalThis.fetch=async (url,options={})=>{
    const path=url.split('?')[0],body=options.body?JSON.parse(options.body):null;calls.push({path,url,body});
    if(path==='/api/state')return Response.json({state,revision:0,catalogRevision:1,admin:false,role:'student',community:true,communityPublishing:true});
    if(path==='/api/community/feed')return Response.json({posts:[post],next:null,publishing:true});
    if(path==='/api/community/vote'){post.score=body.vote;post.my_vote=body.vote;return Response.json({ok:true});}
    if(path==='/api/community/comments')return Response.json({comments:[{id:'parent',parent_id:null,depth:0,body:'Try elementary row operations.',display_name:'Classmate',username:'classmate',created_at:post.created_at},{id:'child',parent_id:'parent',depth:1,body:'Thanks!',display_name:'Student',username:'student',created_at:post.created_at}],next:null});
    return Response.json({ok:true});
  };
  try{
    await import('../src/app.js?discussion-upgrade');await wait(()=>document.querySelector('.shell'));
    document.querySelector('[data-action="go:community"]').click();await wait(()=>document.querySelector('.discussion-card'));
    assert.equal(document.querySelector('.discussion-card h2').textContent,post.title);assert.equal(document.querySelector('.discussion-topic').textContent,'Study help');
    document.querySelector('[data-action="community:category:study-help"]').click();await wait(()=>calls.some(x=>x.url.includes('category=study-help')));
    const select=document.querySelector('#discussion-sort');select.value='top';select.dispatchEvent(new window.Event('change',{bubbles:true}));
    await wait(()=>calls.some(x=>x.url.includes('sort=top')));
    document.querySelector('[data-action="community:vote:post1:1"]').click();await wait(()=>document.querySelector('.voted-up'));
    assert.equal(post.score,1);
    document.querySelector('[data-action="community:vote:post1:1"]').click();await wait(()=>post.score===0);
    document.querySelector('[data-action="community:thread:post1"]').click();await wait(()=>document.querySelector('.thread-children'));
    assert.match(document.querySelector('.thread-children').textContent,/Thanks!/);
    document.querySelector('[data-action="community:reply:post1:parent"]').click();
    assert.ok(document.querySelector('[data-form="community:comment:post1:parent"]'));document.querySelector('[data-action="close"]').click();
    document.querySelector('[data-action="community:compose"]').click();assert.ok(document.querySelector('form[data-form="community:post"] input[name="title"]'));assert.ok(document.querySelector('form[data-form="community:post"] select[name="category"]'));
    assert.equal(document.querySelector('option[value="milestones"]'),null);
  }finally{await window.happyDOM.close();}
});

test('student discovery, stable profile ID, privacy panel, icons and messages',async()=>{
 const window=new Window({url:'https://covered.example.org'});window.confirm=()=>true;
 window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
 Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
 const sid='student_0123456789abcdef',own='student_abcdef0123456789',state=initial();state.profile.onboarded=true;state.profile.studentId=own;state.profile.id='google-test';state.resources.push({id:'resource1',title:'Rank study notes',kind:'materials',category:'Notes',body:'Matrix rank',status:'published'});
 const student={student_id:sid,username:'study.buddy',display_name:'Study buddy',follow_status:'accepted',follows_you:true,can_message:true,visible:true,followers:1,following:1,activity_visible:true};
 const calls=[],messages=[];
 globalThis.fetch=async(url,options={})=>{
  const path=url.split('?')[0],body=options.body?JSON.parse(options.body):null;calls.push({path,url,body});
  if(path==='/api/state')return Response.json({state,revision:0,catalogRevision:1,admin:false,community:true,communityPublishing:true});
  if(path==='/api/community/social/people'||path==='/api/community/social/friends')return Response.json({items:[student],next:null});
  if(path==='/api/community/social/inbox')return Response.json({items:messages.length?[{...student,body:messages[0].body,created_at:messages[0].created_at}]:[],next:null});
  if(path==='/api/community/social/profile')return Response.json({profile:student,activity:[{name:'Matrix rank',points:10,earned_at:new Date().toISOString()}]});
  if(path==='/api/community/feed')return Response.json({posts:[{id:'post1',username:'study.buddy',title:'Help with rank',body:'Any tips?',score:2,comments:1,created_at:new Date().toISOString()}]});
  if(path==='/api/community/social/messages'&&options.method==='POST'){messages.unshift({id:'m1',body:body.body,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+604800000).toISOString(),own:true});return Response.json({ok:true});}
  if(path==='/api/community/social/messages')return Response.json({items:messages,next:null});
  if(path==='/api/community/social/privacy')return Response.json({student_id:own,private_account:body?.privateAccount??false,share_activity:body?.shareActivity??false,allow_messages:body?.allowMessages??true});
  return Response.json({items:[],next:null});
 };
 try{
  await import('../src/app.js?network');await wait(()=>document.querySelector('.shell'));
  document.querySelector('.top [aria-label="Direct messages"]').click();await wait(()=>document.querySelector('.dm-list [data-action="network:chat:'+sid+'"]'));
  assert.match(document.querySelector('.network-space').textContent,/Your friends/);
  document.querySelector('[data-action="network:inbox-tab:chats"]').click();await wait(()=>document.querySelector('.network-space').textContent.includes('No active conversations'));
  document.querySelector('[data-action="network:inbox-tab:friends"]').click();await wait(()=>document.querySelector('.dm-list [data-action="network:chat:'+sid+'"]'));
  document.querySelector('.dm-list [data-action="network:chat:'+sid+'"]').click();await wait(()=>document.querySelector('[data-form="network:message"]'));
  document.querySelector('[data-action="network:inbox"]').click();await wait(()=>document.querySelector('.dm-list'));
  document.querySelector('[data-action="more"]').click();assert.ok(document.querySelector('.explore-menu [data-action="go:syllabus"] svg'));
  document.querySelector('.explore-menu [data-action="go:people"]').click();await wait(()=>document.querySelector('.student-identity'));
  document.querySelector('.student-identity').click();await wait(()=>document.querySelector('.student-profile'));
  assert.match(document.querySelector('.student-profile').textContent,new RegExp(sid));
  assert.match(document.querySelector('.network-space').textContent,/Matrix rank/);
  document.querySelector('[data-action="network:chat:'+sid+'"]').click();await wait(()=>document.querySelector('[data-form="network:message"]'));
  const form=document.querySelector('[data-form="network:message"]');form.querySelector('textarea').value='Hi <img src=x onerror=alert(1)>';
  form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await wait(()=>document.querySelector('.message-bubble'));
  assert.equal(document.querySelector('.message-bubble p').textContent,'Hi <img src=x onerror=alert(1)>');assert.equal(document.querySelector('.message-bubble img'),null);
  document.querySelector('[data-action="go:privacy"]').click();await wait(()=>document.querySelector('[data-form="network:privacy"]'));
  const pf=document.querySelector('[data-form="network:privacy"]');pf.querySelector('[name=privateAccount]').checked=true;pf.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>calls.some(x=>x.path.endsWith('/privacy')&&x.body?.privateAccount));assert.ok(document.querySelector('[name=privateAccount]').checked);
  const globalForm=document.querySelector('[data-form="global-search"]');globalForm.querySelector('[name=q]').value='rank';globalForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>document.querySelector('.global-results [data-action="network:profile:'+sid+'"]'));
  assert.deepEqual([...document.querySelectorAll('.global-results h2')].map(x=>x.textContent),['People','Discussions','Study materials']);
  assert.ok(document.querySelector('.global-results [data-action="global:post:post1"]'));
  document.querySelector('.global-results [data-action="global:resource:resource1"]').click();assert.match(document.querySelector('.article').textContent,/Matrix rank/);
 }finally{await window.happyDOM.close();}
});


test('appearance picker previews modes and syncs personal colour without changing branding',async()=>{
 const window=new Window({url:'https://covered.example.org'});window.confirm=()=>true;
 window.document.write('<html><head><meta name="covered-mode" content="production"><meta name="theme-color" content="#10121a"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
 Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
 const state=initial();state.profile.onboarded=true;state.profile.id='google-student';let revision=0;const calls=[];
 globalThis.fetch=async(url,options={})=>{
  if(url==='/api/state')return Response.json({state,revision,catalogRevision:1,admin:true,role:'master',community:true,communityPublishing:true});
  if(url==='/api/private'){const v=JSON.parse(options.body);calls.push(v);Object.assign(state.settings,v.settings);return Response.json({revision:++revision});}
  throw Error('Unexpected request '+url);
 };
 try{
  await import('../src/app.js?appearance');await wait(()=>document.querySelector('.shell'));
  document.querySelector('.top [aria-label="Appearance settings"]').click();
  assert.equal(document.querySelectorAll('.appearance-mode').length,3);assert.equal(document.querySelectorAll('.appearance-colour').length,8);
  document.querySelector('[data-appearance-mode="amoled"]').click();assert.ok(document.body.classList.contains('amoled'));assert.equal(document.querySelector('meta[name=theme-color]').content,'#000000');
  document.querySelector('[data-appearance-colour="violet"]').click();assert.equal(document.querySelector('[data-appearance-colour="violet"]').getAttribute('aria-pressed'),'true');
  await new Promise(r=>setTimeout(r,350));await wait(()=>calls.length>0);
  assert.equal(calls.at(-1).settings.theme,'amoled');assert.equal(calls.at(-1).settings.colourTheme,'violet');assert.equal(state.settings.accent,'#ff765d');
  document.querySelector('[data-appearance-mode="light"]').click();assert.ok(document.body.classList.contains('light'));assert.ok(!document.body.classList.contains('amoled'));
  document.querySelector('[data-action="close"]').click();await new Promise(r=>setTimeout(r,350));
  assert.equal(calls.at(-1).settings.theme,'light');
 }finally{await window.happyDOM.close();}
});

test('university programme selector and optional paper controls are functional on mobile',async()=>{
 const window=new Window({url:'https://covered.example.org',width:390,height:844});window.confirm=()=>true;
 window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
 Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
 const {electiveKey}=await import('../src/data.js');
 const state=initial(),university='University of Calcutta',stream='Chemical Technology (Oil Technology)';
 state.profile.onboarded=false;state.profile.username='student_test';state.profile.name='Test student';state.profile.university='MAKAUT';state.demo=false;
 const sample=(id,name,optionGroup)=>({id,name,code:id,color:'#a5dcca',semester:5,stream:'CU Chemical Technology Common',university,regulation:'2019–20',status:'published',optionGroup,modules:[{id:id+'m',name:'Study topics',status:'published',topics:[{id:id+'t',name:'Topic',status:'published'}]}]});
 const a=sample('elective-a','Safety & Hazard Analysis','CT503'),b=sample('elective-b','Project Engineering','CT503');
 state.subjects=[sample('core','Reaction Engineering',null),a,b];
 state.semesters=[1,2,3,4,5,6,7,8];let rev=0;const saves=[];
 globalThis.fetch=async(url,opt={})=>{
  if(url==='/api/state')return Response.json({state,revision:rev,catalogRevision:1,admin:false,role:'student',community:false});
  if(url==='/api/onboarding'){const v=JSON.parse(opt.body);Object.assign(state.profile,v,{onboarded:true,semester:Number(v.semester)});Object.assign(state.settings,{university:v.university,stream:v.stream,regulation:'2019–20',semester:Number(v.semester)});return Response.json({ok:true});}
  if(url==='/api/private'){const v=JSON.parse(opt.body);saves.push(v);Object.assign(state.settings,v.settings);return Response.json({revision:++rev});}
  throw Error('Unexpected request '+url);
 };
 try{
  await import('../src/app.js?universities');await wait(()=>document.querySelector('#onboarding-form'));
  const f=document.querySelector('#onboarding-form'),u=f.querySelector('[name=university]'),prog=f.querySelector('[name=stream]');
  u.value='Jadavpur University';u.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.ok([...prog.options].some(x=>x.value==='Mechanical Engineering'));
  assert.ok([...prog.options].some(x=>x.value==='Construction Engineering'));
  assert.ok(![...prog.options].some(x=>x.value==='ME'));
  u.value=university;u.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.ok([...prog.options].some(x=>x.value===stream));assert.ok(![...prog.options].some(x=>x.value==='IT'));
  f.querySelector('[name=college]').value='University campus';prog.value=stream;f.querySelector('[name=semester]').value='5';
  f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await wait(()=>document.querySelector('[data-elective]'));
  assert.equal(document.querySelectorAll('.subject-tab').length,1);
  const e=document.querySelector('[data-elective]');e.value=a.id;e.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(document.querySelectorAll('.subject-tab').length,2);assert.ok(document.querySelector('[data-action="subject:elective-a"]'));assert.ok(!document.querySelector('[data-action="subject:elective-b"]'));
  await wait(()=>saves.length>0);assert.equal(saves.at(-1).settings.electives[electiveKey(a)],a.id);
 }finally{await window.happyDOM.close();}
});

test('Google sign-in recovery remains optional and preserves the JSON-key controls',async()=>{
  const window=new Window({url:'https://covered.example.org/?auth_error=1'});window.confirm=()=>true;
  window.document.write('<html><head><meta name="covered-mode" content="production"></head><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog></body></html>');
  Object.assign(globalThis,{window,document:window.document,location:window.location,FormData:window.FormData,confirm:()=>true});
  const calls=[];
  globalThis.fetch=async (url,options={})=>{calls.push(url);return Response.json({error:'Sign in required'},{status:401});};
  try{
    await import('../src/app.js?google-recovery');
    await wait(()=>document.querySelector('#google-login'));
    assert.match(document.querySelector('.auth-card').textContent,/Google sign-in could not be completed/);
    const help=document.querySelector('.google-login-help');
    assert.ok(help.open);
    assert.match(help.textContent,/Use secure DNS/);
    assert.match(help.textContent,/same Google account/);
    assert.ok(document.querySelector('#key-create'));
    assert.ok(document.querySelector('#key-login'));
    assert.deepEqual(calls,['/api/state']);
    const button=document.querySelector('#google-login');
    button.disabled=true;
    const show=new window.Event('pageshow');
    Object.defineProperty(show,'persisted',{value:true});
    window.dispatchEvent(show);
    assert.equal(button.disabled,false);
    assert.deepEqual(calls,['/api/state']);
  }finally{await window.happyDOM.close();}
});
