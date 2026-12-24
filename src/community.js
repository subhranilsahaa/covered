// Shared UI only; the server is the authority for identity, counts and permissions.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors={orange:'#edaa77',lime:'#d4e897',blue:'#9ed0fc',lavender:'#c6baf6',rose:'#efb6cd',slate:'#aeb7c9'};
export function avatarHTML(name,key,googleURL){if(key==='google'){try{const u=new URL(googleURL);if(u.protocol==='https:'&&u.hostname.endsWith('.googleusercontent.com')&&!u.username&&!u.password)return '<div class="avatar"><img alt="" referrerpolicy="no-referrer" src="'+esc(u.href)+'"></div>';}catch{}}return '<div class="avatar" style="background:'+ (colors[key]||colors.orange)+'">'+esc((name||'S')[0].toUpperCase())+'</div>';}
export const roleBadge=role=>role==='master'?'<span class="role-badge master">Master Admin</span>':role==='admin'?'<span class="role-badge delegated">Admin</span>':'';
const btn=(label,action,cls='')=>'<button class="btn '+cls+'" data-action="'+esc(action)+'">'+esc(label)+'</button>';
const date=v=>esc(new Date(v).toLocaleString());
const link=url=>{try{const u=new URL(url);if(u.protocol==='https:'&&!u.username&&!u.password)return '<a class="postlink" target="_blank" rel="noopener noreferrer nofollow" href="'+esc(u.href)+'">'+esc(u.hostname+' '+u.pathname.slice(0,80))+' ↗</a>';}catch{} return '';};
export function createCommunity({api,render,toast,modal,close,confirmAction=window.confirm.bind(window),isMaster=()=>false}){
  let posts=[],next=null,following=false,loading=false,error='',thread=null,comments=[],commentNext=null,blocks=[],view='feed',reports=[],ranking=[],moderationEnabled=false;
  async function load(append=false){
    if(loading)return;loading=true;error='';render();
    try{if(view==='blocks')blocks=(await api('/api/community/blocks')).blocks;
      else{const data=await api('/api/community/feed?following='+following+'&offset='+(append?next||0:0));posts=append?[...posts,...data.posts]:data.posts;next=data.next;}
    }catch(e){error=e.message;}finally{loading=false;render();}
  }
  async function loadThread(post,append=false){
    thread=post;
    try{const data=await api('/api/community/comments?post='+encodeURIComponent(post)+'&offset='+(append?commentNext||0:0));comments=append?[...comments,...data.comments]:data.comments;commentNext=data.next;render();}
    catch(e){toast(e.message);thread=null;render();}
  }
  function composer(){return '<form class="form item" data-form="community:post"><label>Start a discussion<textarea name="body" maxlength="2000" required placeholder="What are you studying? Share a question or useful resource."></textarea></label><label>Resource link (optional)<input name="url" type="url" maxlength="2048" placeholder="https://…"></label><div class="row between"><span class="small muted">Text and HTTPS links only</span><button type="submit" class="btn primary">Publish</button></div></form>';}
  function commentArea(p){if(thread!==p.id)return '';
    return '<div class="comment-list">'+comments.map(c=>'<div class="row comment">'+avatarHTML(c.display_name,c.avatar_key,c.google_avatar_url)+'<div class="grow"><b>'+esc(c.display_name)+'</b> '+roleBadge(c.role)+' <span class="small muted">@'+esc(c.username)+'</span><p>'+esc(c.body)+'</p><div class="small muted">'+date(c.created_at)+'</div>'+ (c.own?btn('Remove','community:remove-comment:'+p.id+':'+c.id,'danger'):btn('Report','community:report-comment:'+p.id+':'+c.id))+'</div></div>').join('')+
      (commentNext!==null?btn('More comments','community:more-comments:'+p.id):'')+'<form class="form" data-form="community:comment:'+esc(p.id)+'"><label>Reply<textarea name="body" maxlength="1000" required placeholder="Write a comment"></textarea></label><button class="btn primary" type="submit">Comment</button></form></div>';
  }
  function page(){
    if(view==='blocks')return '<div class="subpage"><h1>Blocked students</h1><p>Blocked accounts and their posts are hidden from you.</p>'+btn('Back to feed','community:feed')+(error?'<div class="notice">'+esc(error)+'</div>':'')+'<div class="list">'+(blocks.length?blocks.map(b=>'<div class="item row"><div class="grow"><b>'+esc(b.display_name)+'</b><div class="small muted">@'+esc(b.username)+'</div></div>'+btn('Unblock','community:unblock:'+b.username)+'</div>').join(''):'<div class="empty">No blocked accounts.</div>')+'</div></div>';
    return '<div class="subpage"><h1>Community</h1><p>Discuss coursework, share links and celebrate real study milestones.</p>'+composer()+'<div class="filterline">'+btn('Everyone','community:everyone',!following?'primary':'')+btn('Following','community:following',following?'primary':'')+btn('Blocked accounts','community:blocks')+btn('Refresh','community:refresh')+'</div>'+(error?'<div class="notice">'+esc(error)+'</div>':'')+
      '<div class="list">'+posts.map(p=>'<article class="item post"><div class="row">'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<div class="grow"><b>'+esc(p.display_name)+'</b> '+roleBadge(p.role)+'<div class="small muted">@'+esc(p.username)+' · '+date(p.created_at)+'</div></div>'+(p.own?'':btn(p.following?'Following':'Follow','community:follow:'+p.username+':'+(p.following?'0':'1')))+ '</div>'+(p.milestone_topic_id?'<div class="tag post-tag">✦ Study milestone</div>':'')+'<p class="post-body">'+esc(p.body)+'</p>'+link(p.external_url)+'<div class="post-actions">'+btn((p.reacted?'♥':'♡')+' '+p.reactions,'community:react:'+p.id+':'+(p.reacted?'0':'1'),p.reacted?'primary':'')+btn('Comments '+p.comments,'community:thread:'+p.id)+(p.own?btn('Remove','community:remove:'+p.id,'danger'):btn('Report','community:report:'+p.id)+btn('Block','community:block:'+p.username,'danger'))+'</div>'+commentArea(p)+'</article>').join('')+(loading?'<div class="notice">Loading community…</div>':(!posts.length?'<div class="empty">No posts yet.</div>':''))+(next!==null&&!loading?btn('Load more','community:more'):'')+'</div></div>';
  }
  async function moderationLoad(){try{const data=await api('/api/community/moderation');reports=data.reports;moderationEnabled=data.enabled;render();}catch(e){toast(e.message);}}
  function moderationPage(){return '<div class="item row between"><div><h3>Community publishing</h3><p class="muted small">'+(moderationEnabled?'Enabled':'Disabled')+' · Enable only after testing authentication and moderation.</p></div>'+(isMaster()?btn(moderationEnabled?'Disable':'Enable','community:enable:'+(moderationEnabled?'0':'1'),moderationEnabled?'danger':'primary'):'<span class="small muted">Master Admin only</span>')+'</div><div class="sectionhead"><h2>Open reports</h2>'+btn('Refresh','community:moderation')+'</div><div class="list">'+(reports.length?reports.map(r=>'<div class="item"><div class="small muted">@'+esc(r.username)+' · '+date(r.created_at)+'</div><p><b>Reported content</b></p><p class="post-body">'+esc(r.comment_body||r.post_body)+'</p><p><b>Reason:</b> '+esc(r.reason)+'</p><div class="post-actions">'+btn('Hide content','community:moderate:'+r.id+':hide','danger')+btn('Dismiss report','community:moderate:'+r.id+':dismiss')+'</div></div>').join(''):'<div class="empty">No open reports.</div>')+'</div>';}
  async function rankingLoad(){try{ranking=(await api('/api/community/leaderboard')).students;render();}catch(e){toast(e.message);}}
  function rankingPage(){return '<div class="subpage"><h1>Leaderboard</h1><p>Students who choose to share their study XP.</p><div class="list">'+(ranking.length?ranking.map((p,i)=>'<div class="item row"><b>'+ (i+1)+'</b>'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<div class="grow"><b>'+esc(p.display_name)+'</b> '+roleBadge(p.role)+'<div class="muted small">@'+esc(p.username)+' · '+esc(p.college||'')+'</div></div><b>'+p.xp+' XP</b></div>').join(''):'<div class="empty">No students have opted in.</div>')+'</div></div>';}
  async function post(path,body,method='POST'){return api('/api/community/'+path,method,body);}
  async function action(action){
    const [kind,id,value]=action.split(':');
    try{
      if(kind==='everyone'||kind==='following'||kind==='feed'){view='feed';following=kind==='following';thread=null;return load();}
      if(kind==='blocks'){view='blocks';thread=null;return load();}
      if(kind==='refresh')return load();
      if(kind==='more')return load(true);
      if(kind==='thread'){if(thread===id){thread=null;render();}else{comments=[];await loadThread(id);}return;}
      if(kind==='more-comments')return loadThread(id,true);
      if(kind==='moderation')return moderationLoad();
      if(kind==='enable'){if(!confirmAction(value==='1'||id==='1'?'Enable community publishing?':'Disable community publishing?'))return;await post('enable',{enabled:id==='1'},'PUT');location.reload();return;}
      if(kind==='moderate'){if(!confirmAction('Apply this moderation decision?'))return;await post('moderation',{id,decision:value});return moderationLoad();}
      if(kind==='report'||kind==='report-comment'){
        return modal('Report content','<form class="form" data-form="community:report:'+esc(id)+(value?':'+esc(value):'')+'"><label>Reason<textarea name="reason" required maxlength="500"></textarea></label><button class="btn primary" type="submit">Submit report</button></form>');
      }
      if(kind==='follow')await post('follow',{username:id,active:value==='1'});
      else if(kind==='react')await post('reaction',{postId:id,active:value==='1'});
      else if(kind==='block'||kind==='unblock'){if(kind==='block'&&!confirmAction('Block this account? You will no longer see each other’s posts.'))return;await post('block',{username:id,active:kind==='block'});thread=null;}
      else if(kind==='remove'||kind==='remove-comment'){if(!confirmAction('Remove this content?'))return;await post('remove',{postId:id,commentId:value||null});if(kind==='remove-comment')await loadThread(id);else thread=null;}
      else if(kind==='milestone'){if(!confirmAction('Share this study milestone to the community?'))return;await post('milestone',{topicId:id});toast('Milestone shared');return;}
      else return;
      await load();
    }catch(e){toast(e.message);}
  }
  async function submit(form){
    const [,kind,id,value]=form.dataset.form.split(':'),v=Object.fromEntries(new FormData(form)),button=form.querySelector('button[type=submit]');if(button)button.disabled=true;
    try{
      if(kind==='post')await post('post',{body:v.body,url:v.url});
      if(kind==='comment'){await post('comment',{postId:id,body:v.body});await loadThread(id);}
      if(kind==='report'){await post('report',{postId:id,commentId:value||null,reason:v.reason});close();toast('Report submitted');return;}
      form.reset();await load();toast('Published');
    }catch(e){toast(e.message);}finally{if(button)button.disabled=false;}
  }
  return {page,load,action,submit,moderationPage,moderationLoad,rankingPage,rankingLoad};
}
