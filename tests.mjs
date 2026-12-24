import test from 'node:test';import assert from 'node:assert/strict';import {initial,topics,stats,toggleTopic,xp,valid,subjects} from './src/data.js';
test('progress reflects actual completed topics and never awards duplicate XP',()=>{let d=initial(),t=topics(subjects(d)[0])[0];assert.equal(stats(d,[t]).pct,0);toggleTopic(d,t);assert.equal(stats(d,[t]).pct,100);assert.equal(xp(d),10);toggleTopic(d,t);assert.equal(stats(d,[t]).pct,0);toggleTopic(d,t);assert.equal(xp(d),10)});
test('semester filter and archived subjects',()=>{let d=initial();d.subjects[0].status='archived';assert.equal(subjects(d).length,3);d.settings.semester=2;assert.equal(subjects(d).length,0);assert.ok(valid(d))});


test('all appearance palettes are readable, AMOLED stays black, invalid values fall back safely',async()=>{
 const {displayModes,colourThemes,appearanceFor,contrast}=await import('./src/appearance.js');
 for(const mode of displayModes)for(const colour of colourThemes){
   const a=appearanceFor(mode.id,colour.id,'#ff765d');
   const against=mode.id==='light'?'#e9edf4':mode.id==='dark'?'#202431':'#121214';
   assert.ok(contrast(a.accent,against)>=4.5);assert.ok(contrast(a.accent,a.onAccent)>=4.5);
   if(mode.id==='amoled'){assert.equal(a.mode.bg,'#000000');assert.equal(a.hero,'#000000');}
 }
 assert.equal(appearanceFor('invalid','invalid','url(x)').theme.id,'covered');
});
