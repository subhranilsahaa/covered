import {avatarHTML,roleBadge} from './community.js';
import {navIcon} from './icons.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(label,action,cls='',attrs='')=>'<button type="button" class="btn '+cls+'" data-action="network:'+esc(action)+'" '+attrs+'>'+esc(label)+'</button>';
const empty=t=>'<div class="empty">'+esc(t)+'</div>';
const stamp=v=>esc(new Date(v).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));
const hostlink=v=>{try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password)return '<a target="_blank" rel="noopener noreferrer nofollow" href="'+esc(u.href)+'">'+esc(u.hostname)+' ↗</a>';}catch{}return '';};
export function createNetwork({relationshipPending=new Map(),api,render,toast,navigate,ownProfile,canPublish,openFeed,confirmAction=window.confirm.bind(window)}){
 let inboxTab='friends',friendQuery='';
 const pendingRelationships=relationshipPending,pendingMessages=new Map(),failedDrafts=new Map();
 let screen='people',studentId='',kind='followers',q='',items=[],next=null,profile=null,activity=[],posts=[],loading=false,error='',serial=0,draft='',timer=null,active=false,privacy=null;
 const request=(path,method='GET',body)=>api('/api/community/social/'+path,method,body);
 const query=(path,params)=>path+'?'+new URLSearchParams(params);
 const ownId=()=>ownProfile().studentId;
 const permitted=()=>canPublish();
 const pause=()=>{active=false;serial++;clearTimeout(timer);};
 const schedule=()=>{clearTimeout(timer);if(active&&screen==='chat'&&!pendingMessages.has(studentId))timer=window.setTimeout(()=>{if(document.visibilityState!=='hidden')load(false,true);else schedule();},15000);};
 const start=(view,id='',type='followers',navigatePage=true)=>{pause();active=true;if(view==='inbox'&&screen!=='chat'){inboxTab='friends';friendQuery='';}screen=view;studentId=id;kind=type;items=[];next=null;profile=null;activity=[];posts=[];error='';draft=view==='chat'?(failedDrafts.get(id)||''):'';privacy=null;if(navigatePage)navigate(view==='privacy'?'privacy':['inbox','chat'].includes(view)?'messages':'people');return load();};
 function enter(page){return start(page==='messages'?'inbox':page==='privacy'?'privacy':'people','', 'followers',false);}
 async function load(append=false,quiet=false){
  if(!active)return;
  if(screen==='chat'&&pendingMessages.has(studentId)&&!pendingMessages.get(studentId).confirmed)return;
  const token=++serial,offset=append?next||0:0;if(!quiet){loading=true;error='';render();}
  try{
   let result,detail;
   if(screen==='people')result=await request(query('people',{q,offset}));
   if(screen==='requests')result=await request(query('requests',{offset}));
   if(screen==='connections')result=await request(query('connections',{studentId,kind,offset}));
   if(screen==='blocks')result={items:(await api('/api/community/blocks')).blocks,next:null};
   if(screen==='inbox')result=inboxTab==='friends'?await request(query('friends',{q:friendQuery,offset})):await request(query('inbox',{offset}));
   if(screen==='profile'){
    detail=await request(query('profile',{studentId}));if(token!==serial)return;
    const feed=detail.profile.visible?await api('/api/community/feed?'+new URLSearchParams({studentId,sort:'new'})):{posts:[]};
    if(token!==serial)return;profile=detail.profile;activity=detail.activity;posts=feed.posts;
   }
   if(screen==='chat'){
    if(!profile){detail=await request(query('profile',{studentId}));if(token!==serial)return;profile=detail.profile;}
    result=await request(query('messages',{studentId,offset}));
   }
   if(screen==='privacy'){detail=await request('privacy');if(token!==serial)return;privacy=detail;}
   if(token!==serial)return;
   if(result){if(screen==='chat'&&pendingMessages.get(studentId)?.confirmed)pendingMessages.delete(studentId);const incoming=result.items||[],old=items;if(append)items=[...new Map([...items,...incoming].map(x=>[x.id||x.student_id,x])).values()];else if(quiet&&screen==='chat'){
      const ids=new Set(incoming.map(x=>x.id)),oldest=incoming[incoming.length-1]?.created_at;
      items=[...incoming,...old.filter(x=>!ids.has(x.id)&&oldest&&x.created_at<oldest&&Date.parse(x.expires_at)>Date.now())];if(old.length<=50)next=result.next;
    }else items=incoming;
    if(!quiet)next=result.next;
    if(quiet&&JSON.stringify(old)!==JSON.stringify(items))render();
   }
   if(quiet&&error){error='';render();}
   return true;
  }catch(e){if(token===serial){error=e.message;if(screen==='chat'||screen==='profile'||screen==='connections'){items=[];profile=null;posts=[];activity=[];}if(screen==='chat'&&[403,404].includes(e.status))active=false;render();}return false;}
  finally{if(token===serial){loading=false;if(!quiet)render();schedule();}}
 }
 const person=(p,extra='')=>'<div class="item student-row"><button class="student-identity grow" data-action="network:profile:'+esc(p.student_id)+'">'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<span class="grow"><b>'+esc(p.display_name)+'</b> '+roleBadge(p.role)+'<span class="small muted student-handle">@'+esc(p.username)+(p.private_account?' · Private':'')+'</span></span></button><div class="student-actions">'+extra+'</div></div>';
 const followButton=p=>{
  if(p.student_id===ownId()||!permitted())return '';
  const pending=pendingRelationships.get(p.student_id),label=pending==='follow'?(p.private_account?'Requesting…':'Following…'):pending==='unfollow'?'Unfollowing…':p.follow_status==='accepted'?'Following':p.follow_status==='pending'?'Requested':'Follow';
  return btn(label,'rel:'+p.student_id+':'+(p.follow_status==='none'?'follow':'unfollow'),p.follow_status==='none'?'primary':'',pending?'disabled aria-busy="true"':'');
 };
 const messageButton=p=>p.can_message&&permitted()?btn('Message','chat:'+p.student_id):'';
 const header=(title,description,actions='')=>'<header class="network-header"><div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div><div class="student-actions">'+actions+'</div></header>';
 function page(){
  const pending=loading?'<div class="notice">Loading…</div>':'',err=error?'<div class="notice" role="alert">'+esc(error)+'</div>':'',more=next!==null&&!loading?btn('Load more','more'):'';
  const wrap=body=>'<div class="subpage network-space">'+body+err+pending+'</div>';
  if(screen==='privacy'){
   return wrap(header('Account privacy','Choose who can see your account and contact you.')+(privacy?'<form class="form item privacy-form" data-form="network:privacy"><div class="privacy-row"><div><b>Private account</b><p class="small muted">Only approved followers can see your posts, comments, profile details and connections. Existing followers keep access.</p></div><input aria-label="Private account" type="checkbox" name="privateAccount" '+(privacy.private_account?'checked':'')+'></div><div class="privacy-row"><div><b>Share study activity</b><p class="small muted">Show recent completed syllabus topics on your profile. Your planner, tasks and scores stay private.</p></div><input aria-label="Share study activity" type="checkbox" name="shareActivity" '+(privacy.share_activity?'checked':'')+'></div><div class="privacy-row"><div><b>Allow direct messages</b><p class="small muted">Only mutual followers with messages enabled can chat. Messages expire after seven days.</p></div><input aria-label="Allow direct messages" type="checkbox" name="allowMessages" '+(privacy.allow_messages?'checked':'')+'></div><button type="submit" class="btn primary">Save privacy settings</button></form>':'')+(permitted()?'<div class="item row between"><div><b>Blocked accounts</b><p class="small muted">Review or unblock students.</p></div><button class="btn" data-action="network:blocks">Manage</button></div>':''));
  }
  if(screen==='profile'){
   const p=profile;
   return wrap(btn('← Students','people','ghost')+(p?'<div class="item student-profile"><div class="student-profile-head">'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<div class="grow"><h1>'+esc(p.display_name)+'</h1>'+roleBadge(p.role)+'<div class="muted">@'+esc(p.username)+(p.private_account?' · Private':'')+'</div><div class="small muted student-id">'+esc(p.student_id)+'</div></div></div><div class="student-stats">'+btn(p.followers+' followers','connections:'+p.student_id+':followers')+btn(p.following+' following','connections:'+p.student_id+':following')+'</div><div class="student-actions">'+(p.own?btn('Privacy settings','privacy'):followButton(p)+messageButton(p)+(permitted()?btn('Block','rel:'+p.student_id+':block','danger ghost'):''))+'</div>'+(p.follows_you&&!p.own?'<div class="small muted">Follows you</div>':'')+(p.visible?'<p class="post-body">'+esc(p.bio||'')+'</p><div class="small muted">'+esc([p.college,p.stream,p.semester?'Semester '+p.semester:''].filter(Boolean).join(' · '))+'</div>':'')+'</div>'+
   (p.visible?'<div class="sectionhead"><h2>Posts</h2>'+btn('View discussions','author:'+p.student_id)+'</div><div class="list">'+(posts.length?posts.slice(0,8).map(x=>'<article class="item profile-post"><div class="small muted">'+stamp(x.created_at)+'</div><h3>'+esc(x.title)+'</h3><p class="post-body">'+esc(x.body)+'</p>'+hostlink(x.external_url)+'<div class="small muted">'+Number(x.score||0)+' votes · '+Number(x.comments||0)+' comments</div></article>').join(''):empty('No posts yet.'))+'</div><div class="sectionhead"><h2>Study activity</h2></div>'+(p.activity_visible?(activity.length?'<div class="list">'+activity.map(x=>'<div class="item row"><div class="grow"><b>'+esc(x.name)+'</b><div class="small muted">'+stamp(x.earned_at)+'</div></div><span>+'+Number(x.points)+' XP</span></div>').join('')+'</div>':empty('No study activity yet.')):empty('Study activity is private.')):'<div class="empty">'+navIcon('privacy')+'<strong>Private account</strong><span>Follow this student and wait for their approval to see their posts and activity.</span></div>'):''));
  }
  if(screen==='connections')return wrap(header(kind==='followers'?'Followers':'Following','Accepted connections',btn('Back to profile','profile:'+studentId,'ghost'))+'<div class="list">'+items.map(p=>person(p,followButton(p)+(kind==='followers'&&studentId===ownId()&&permitted()?btn('Remove','rel:'+p.student_id+':remove-follower','ghost'):messageButton(p)))).join('')+(!items.length&&!loading?empty('No connections yet.'): '')+'</div>'+more);
  if(screen==='requests')return wrap(header('Follow requests','Approve or decline people who want to follow you.',btn('Students','people','ghost'))+'<div class="list">'+items.map(p=>person(p,permitted()?btn('Accept','rel:'+p.student_id+':accept','primary')+btn('Decline','rel:'+p.student_id+':decline'):'')).join('')+(!items.length&&!loading?empty('No pending requests.'): '')+'</div>'+more);
  if(screen==='blocks')return wrap(header('Blocked accounts','Blocking removes both follows and prevents profiles, activity and DMs from appearing to either account.',btn('Privacy','privacy','ghost'))+'<div class="list">'+items.map(p=>'<div class="item row"><div class="grow"><b>'+esc(p.display_name)+'</b><div class="small muted">@'+esc(p.username)+'</div></div>'+btn('Unblock','rel:'+p.student_id+':unblock')+'</div>').join('')+(!items.length&&!loading?empty('No blocked accounts.'): '')+'</div>');
  if(screen==='inbox'){
   const friends=inboxTab==='friends';
   const tabs='<div class="dm-tabs" role="group" aria-label="Messages view"><button class="btn '+(!friends?'primary':'ghost')+'" data-action="network:inbox-tab:chats" aria-pressed="'+(!friends)+'">Chats</button><button class="btn '+(friends?'primary':'ghost')+'" data-action="network:inbox-tab:friends" aria-pressed="'+friends+'">Friends</button></div>';
   const search=friends?'<form class="discussion-search dm-friend-search" data-form="network:friend-search"><input name="q" value="'+esc(friendQuery)+'" maxlength="80" placeholder="Find a friend" aria-label="Find a friend"><button class="btn" type="submit">Search</button></form>':'';
   const rows=friends?items.map(p=>person(p,p.can_message&&permitted()?btn('Message','chat:'+p.student_id,'primary'):'<span class="small muted">Messaging unavailable</span>')).join(''):items.map(p=>'<button class="item inbox-row" data-action="network:chat:'+esc(p.student_id)+'">'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<span class="grow"><b>'+esc(p.display_name)+'</b><span class="small muted inbox-preview">'+esc(p.body)+'</span></span><span class="small muted">'+stamp(p.created_at)+'</span></button>').join('');
   return wrap(header('Messages','Chat with students you follow who follow you back.',btn('Find students','people'))+tabs+'<p class="small muted dm-note">Messages expire after seven days. They are not end-to-end encrypted; recipients can still save them.</p>'+search+'<div class="sectionhead"><h2>'+(friends?'Your friends':'Recent chats')+'</h2>'+btn('Refresh','refresh','ghost')+'</div><div class="list dm-list">'+rows+(!items.length&&!loading?empty(friends?(friendQuery?'No matching friends.':'No mutual friends yet. Follow students and ask them to follow you back.'):'No active conversations. Choose a friend to start a chat.'):'')+'</div>'+more+(!friends&&!items.length&&!loading?btn('View friends','inbox-tab:friends','primary'):''));
  }
  if(screen==='chat'){
   const sending=pendingMessages.get(studentId);
   return wrap(header(profile?'@'+profile.username:'Conversation','Messages expire seven days after sending.',btn('Inbox','inbox','ghost')+(profile?btn('Profile','profile:'+studentId):'')+btn('Refresh','refresh','ghost'))+(next!==null&&!loading?btn('Older messages','more'):'')+'<div class="message-list">'+items.filter(m=>Date.parse(m.expires_at)>Date.now()).slice().reverse().map(m=>'<div class="message-bubble '+(m.own?'mine':'theirs')+'"><p>'+esc(m.body)+'</p><time datetime="'+esc(m.created_at)+'">'+stamp(m.created_at)+'</time></div>').join('')+(sending?'<div class="message-bubble mine optimistic-pending" role="status"><p>'+esc(sending.body)+'</p><span class="small muted">'+(sending.confirmed?'Sent · refreshing…':'Sending…')+'</span></div>':'')+(!items.length&&!loading&&!error&&!sending?empty('Start the conversation.'): '')+'</div>'+(profile?.can_message&&permitted()&&!error?'<form class="message-composer" data-form="network:message"><textarea name="body" aria-label="Message" placeholder="Write a message…" maxlength="2000" required rows="2" '+(sending?'disabled':'')+'>'+esc(draft)+'</textarea><button class="btn primary" type="submit" '+(sending?'disabled aria-busy="true"':'')+'>'+(sending?'Sending…':'Send')+'</button></form>':''));
  }
  return wrap(header('Find students','Search by custom username or display name.',btn('Requests','requests')+(ownId()?btn('My profile','profile:'+ownId()):'')+btn('Messages','inbox'))+'<form class="discussion-search" data-form="network:search"><input name="q" value="'+esc(q)+'" maxlength="80" placeholder="Search @username" aria-label="Search students"><button class="btn primary" type="submit">Search</button></form><div class="list student-list">'+items.map(p=>person(p,followButton(p)+messageButton(p))).join('')+(!items.length&&!loading?empty('No students found.'): '')+'</div>'+more);
 }
 async function action(value){
  const [op,id,sub]=value.split(':');
  try{
   if(op==='people'||op==='privacy'||op==='requests'||op==='inbox')return start(op);
   if(op==='profile'||op==='chat'||op==='connections'||op==='blocks')return start(op,id||'',sub||'followers');
   if(op==='author'){pause();return openFeed(id,profile?.username||'');}
   if(op==='inbox-tab'&&screen==='inbox'&&['friends','chats'].includes(id)){inboxTab=id;items=[];next=null;return load();}
   if(op==='refresh')return load();
   if(op==='more')return load(true);
   if(op==='rel'&&permitted()){
    if(['block','remove-follower','unfollow'].includes(sub)&&!confirmAction(sub==='block'?'Block this student? Both follows will be removed and messages will be inaccessible.':sub==='remove-follower'?'Remove this follower?':'Unfollow or cancel this request?'))return;
    if(pendingRelationships.has(id))return;
    if(sub==='follow'||sub==='unfollow'){
     pendingRelationships.set(id,sub);render();
     try{await request('relationship','POST',{studentId:id,operation:sub});toast('Connection updated');await load();}
     finally{pendingRelationships.delete(id);render();}
     return;
    }
    await request('relationship','POST',{studentId:id,operation:sub});toast(sub==='block'?'Student blocked':'Connection updated');
    if(screen==='profile'&&sub==='block')return start('people');
    await load();
   }
  }catch(e){toast(e.message);}
 }
 async function submit(form){
  const action=form.dataset.form.split(':')[1],v=new FormData(form),button=form.querySelector('button[type=submit]');if(button)button.disabled=true;
  try{
   if(action==='friend-search'){friendQuery=String(v.get('q')||'');items=[];next=null;return await load();}
   if(action==='search'){q=String(v.get('q')||'');return await load();}
   if(action==='privacy'){const p=await request('privacy','PUT',{privateAccount:v.has('privateAccount'),shareActivity:v.has('shareActivity'),allowMessages:v.has('allowMessages')});privacy=p;ownProfile().privacy={privateAccount:p.private_account,shareActivity:p.share_activity,allowMessages:p.allow_messages};render();toast('Privacy settings saved');}
   if(action==='message'&&permitted()){
    const recipient=studentId,body=String(v.get('body')||'').trim();
    if(screen!=='chat'||!profile?.can_message||!body||pendingMessages.has(recipient))return;
    const pending={body,confirmed:false};pendingMessages.set(recipient,pending);
    draft='';failedDrafts.delete(recipient);clearTimeout(timer);serial++;loading=false;render();
    try{
     await request('messages','POST',{studentId:recipient,body});
     pending.confirmed=true;inboxTab='chats';
     if(active&&screen==='chat'&&studentId===recipient){
      const refreshed=await load();
      if(!refreshed)toast('Message sent. Refresh to view it.');
     }
    }catch(e){
     failedDrafts.set(recipient,body);
     if(active&&screen==='chat'&&studentId===recipient)draft=body;
     throw e;
    }finally{
     if(pendingMessages.get(recipient)===pending)pendingMessages.delete(recipient);
     if(active&&screen==='chat'&&studentId===recipient){if(!pending.confirmed&&!profile)await load();render();schedule();}
    }
   }
  }catch(e){toast(e.message);}finally{if(button)button.disabled=false;}
 }
 const input=el=>{if(el.closest('[data-form="network:message"]')){draft=el.value;if(failedDrafts.has(studentId))failedDrafts.set(studentId,draft);}};
 return {enter,pause,page,action,submit,input,searchPeople(value){q=value;return start('people');}};
}
