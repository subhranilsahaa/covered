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
