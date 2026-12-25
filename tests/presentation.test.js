import test from 'node:test';
import assert from 'node:assert/strict';
import {avatarHTML} from '../src/community.js';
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
