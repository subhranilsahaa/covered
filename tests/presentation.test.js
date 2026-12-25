import test from 'node:test';
import assert from 'node:assert/strict';
import {avatarHTML,createCommunity} from '../src/community.js';
test('Google avatars retain the original URL, safe host rule and reserved square dimensions',()=>{
  const source='https://lh3.googleusercontent.com/synthetic-avatar';
  const markup=avatarHTML('Stage Student','google',source);
  assert.match(markup,/loading="lazy"/);
  assert.match(markup,/decoding="async"/);
  assert.match(markup,/width="64" height="64"/);
  assert.ok(markup.includes('src="'+source+'"'));
  assert.match(markup,/referrerpolicy="no-referrer"/);
  for(const url of ['https://evil.example/avatar','http://lh3.googleusercontent.com/avatar','https://user:pass@lh3.googleusercontent.com/avatar']){
    assert.doesNotMatch(avatarHTML('Stage Student','google',url),/<img/);
  }
  assert.doesNotMatch(avatarHTML('Stage Student','orange',source),/<img/);
});

test('initial community loading skeleton never replaces loaded posts or empty states',async()=>{
  let finish;
  const feed=createCommunity({api:()=>new Promise(resolve=>{finish=resolve;}),render:()=>{},toast:()=>{},modal:()=>{},close:()=>{},confirmAction:()=>true});
  const load=feed.load();assert.match(feed.page(),/aria-busy="true"/);assert.match(feed.page(),/class="discussion-skeleton"/);
  finish({posts:[{id:'synthetic',title:'Sample discussion',body:'Student discussion',display_name:'Stage Student',username:'stage',created_at:new Date().toISOString()}],next:null});
  await load;assert.match(feed.page(),/Sample discussion/);assert.doesNotMatch(feed.page(),/discussion-skeleton/);
  const refresh=feed.load();assert.match(feed.page(),/Sample discussion/);assert.doesNotMatch(feed.page(),/discussion-skeleton/);
  finish({posts:[],next:null});await refresh;assert.match(feed.page(),/No discussions here yet/);assert.doesNotMatch(feed.page(),/discussion-skeleton/);
});
