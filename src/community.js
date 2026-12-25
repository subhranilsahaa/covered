// Covered discussion UI. Server-authenticated identity and counts are authoritative.
import {discussionTopics,topicLabel} from './community-topics.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors={orange:'#edaa77',lime:'#d4e897',blue:'#9ed0fc',lavender:'#efb6cd',rose:'#efb6bd',slate:'#aeb7c9'};
export function avatarHTML(name,key,googleURL){if(key==='google'){try{const u=new URL(googleURL);if(u.protocol==='https:'&&u.hostname.endsWith('.googleusercontent.com')&&!u.username&&!u.password)return '<div class="avatar"><img alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" width="64" height="64" src="'+esc(u.href)+'"></div>';}catch{}}return '<div class="avatar" style="background:'+(colors[key]||colors.orange)+'">'+esc((name||'S')[0].toUpperCase())+'</div>';}
export const roleBadge=role=>role==='master'?'<span class="role-badge master">Master Admin</span>':role==='admin'?'<span class="role-badge delegated">Admin</span>':'';
const btn=(label,action,cls='',more='')=>'<button class="btn '+cls+'" data-action="'+esc(action)+'" '+more+'>'+esc(label)+'</button>';
const date=v=>esc(new Date(v).toLocaleString());
const relative=v=>{const d=Math.max(0,Date.now()-new Date(v).getTime()),m=Math.floor(d/60000);return !Number.isFinite(m)?'':m<1?'Just now':m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':m<10080?Math.floor(m/1440)+'d ago':esc(new Date(v).toLocaleDateString());};
const link=url=>{try{const u=new URL(url);if(u.protocol==='https:'&&!u.username&&!u.password)return '<a class="postlink" target="_blank" rel="noopener noreferrer nofollow" href="'+esc(u.href)+'"><span class="link-icon">↗</span><span class="grow"><strong>'+esc(u.hostname)+'</strong><small>'+esc(u.pathname.slice(0,100))+'</small></span><span>↗</span></a>';}catch{}return '';};
const scopes=[['all','Everyone'],['programme','My programme'],['college','My college'],['following','Following']];
const sorts=[['hot','Active'],['new','Newest'],['top','Top voted']];
export function createCommunity({relationshipPending=new Map(),api,render,toast,modal,close,confirmAction=window.confirm.bind(window),isMaster=()=>false,canPublish=()=>true}){
  let authorId='',authorName='',specificPost='',posts=[],next=null,scope='all',category='all',sort='hot',q='',loading=false,error='',thread=null,comments=[],commentNext=null,blocks=[],view='feed',reports=[],ranking=[],moderationEnabled=false,feedSerial=0,threadSerial=0,commentLoading=false;
  const pendingVotes=new Map(),pendingFollows=relationshipPending,pendingComments=new Map(),commentDrafts=new Map();
  const voteOf=p=>Number(p.my_vote??(p.reacted?1:0));
  const withVote=(p,v)=>({...p,my_vote:v,reacted:v===1,score:Number(p.score??p.reactions??0)+v-voteOf(p)});
  const authorKey=p=>p.student_id||p.username;
  const merge=(old,more)=>[...new Map([...old,...more].map(x=>[x.id,x])).values()];
  async function load(append=false){
    const serial=++feedSerial;loading=true;error='';render();
    try{
      if(view==='blocks'){const r=await api('/api/community/blocks');if(serial===feedSerial)blocks=r.blocks;}
      else{
        const params=new URLSearchParams({scope,category,sort,q,studentId:authorId,postId:specificPost,offset:String(append?next||0:0)});
        const data=await api('/api/community/feed?'+params);
        if(serial!==feedSerial)return;posts=append?merge(posts,data.posts):data.posts;next=data.next;
      }
    }catch(e){if(serial===feedSerial)error=e.message;}finally{if(serial===feedSerial){loading=false;render();}}
  }
  async function loadThread(post,append=false){
    const serial=++threadSerial;thread=post;commentLoading=true;render();
    try{const data=await api('/api/community/comments?post='+encodeURIComponent(post)+'&offset='+(append?commentNext||0:0));if(serial!==threadSerial)return;comments=append?merge(comments,data.comments):data.comments;commentNext=data.next;const pending=pendingComments.get(post);if(pending?.confirmed)pending.refreshed=true;}
    catch(e){if(serial===threadSerial){toast(e.message);thread=null;}}finally{if(serial===threadSerial){commentLoading=false;render();}}
  }
  function composer(){
    return '<form class="form discussion-form" data-form="community:post"><label>Discussion topic<select name="category" required>'+discussionTopics.filter(t=>t.id!=='milestones').map(t=>'<option value="'+esc(t.id)+'" '+(category===t.id?'selected':'')+'>'+esc(t.label)+'</option>').join('')+'</select></label><label>Title<input name="title" maxlength="120" required placeholder="Summarise your question or idea"></label><label>Post<textarea name="body" maxlength="2000" rows="5" required placeholder="Add context, ask a question, or share something useful."></textarea></label><label>Resource link (optional)<input name="url" type="url" maxlength="2048" placeholder="https://…"></label><span class="small muted">Text and HTTPS links only · No files or media</span><button type="submit" class="btn primary">Publish discussion</button></form>';
  }
  function commentForm(post,parent=null){
    const formKey='community:comment:'+post+(parent?':'+parent:''),pending=pendingComments.has(post);
    return '<form class="form discussion-reply" data-form="'+esc(formKey)+'"><label>'+ (parent?'Your reply':'Join the discussion')+'<textarea name="body" maxlength="1000" required rows="3" placeholder="Write a thoughtful reply…" '+(pending?'disabled':'')+'>'+esc(commentDrafts.get(formKey)||'')+'</textarea></label><button class="btn primary" type="submit" '+(pending?'disabled aria-busy="true"':'')+'>'+(pending?'Sending…':parent?'Reply':'Comment')+'</button></form>';
  }
  function commentArea(p){
    if(thread!==p.id)return '';
    const pending=pendingComments.get(p.id);
    const byId=new Map(comments.map(c=>[c.id,c])),children=new Map(),roots=[];
    for(const c of comments){if(c.parent_id&&byId.has(c.parent_id)){if(!children.has(c.parent_id))children.set(c.parent_id,[]);children.get(c.parent_id).push(c);}else roots.push(c);}
    const draw=(c,depth=0)=>'<div class="thread-comment">'+
      '<div class="comment-meta">'+avatarHTML(c.display_name,c.avatar_key,c.google_avatar_url)+'<div class="grow"><button class="author-link" data-action="network:profile:'+esc(c.student_id||'')+'"><b>'+esc(c.display_name)+'</b></button> '+roleBadge(c.role)+'<div class="small muted">@'+esc(c.username)+' · '+relative(c.created_at)+'</div></div></div>'+
      (c.parent_id&&!byId.has(c.parent_id)?'<div class="small muted">Reply to an unavailable comment</div>':'')+
      '<p class="post-body">'+esc(c.body)+'</p>'+
      (canPublish()?'<div class="comment-actions">'+(Number(c.depth??depth)<4?btn('Reply','community:reply:'+p.id+':'+c.id,'ghost'):'')+(c.own?btn('Remove','community:remove-comment:'+p.id+':'+c.id,'ghost danger'):btn('Report','community:report-comment:'+p.id+':'+c.id,'ghost'))+'</div>':'')+
      (depth<4&&children.has(c.id)?'<div class="thread-children">'+children.get(c.id).map(k=>draw(k,depth+1)).join('')+'</div>':'')+'</div>';
    return '<section class="discussion-thread"><div class="row between"><h3>Discussion</h3>'+btn('Close','community:thread:'+p.id,'ghost')+'</div>'+
      (canPublish()?commentForm(p.id):'')+
      (commentLoading?'<div class="small muted">Loading replies…</div>':'')+
      (roots.length?roots.map(c=>draw(c)).join(''):!commentLoading&&!pending?'<div class="small muted thread-empty">No replies yet.</div>':'')+
      (pending&&!pending.refreshed?'<div class="thread-comment optimistic-pending" role="status"><div class="small muted">'+(pending.confirmed?'Published · refreshing…':'Sending '+(pending.parent?'reply':'comment')+'…')+'</div><p class="post-body">'+esc(pending.body)+'</p></div>':'')+
      (commentNext!==null?btn('More replies','community:more-comments:'+p.id):'')+'</section>';
  }
  function postCard(p){
    const pendingVote=pendingVotes.get(p.id)?.desired,pendingFollow=pendingFollows.get(authorKey(p)),pendingComment=pendingComments.get(p.id);
    if(pendingVote!==undefined)p=withVote(p,pendingVote);
    const myVote=voteOf(p),score=Number(p.score??p.reactions??0),cat=p.category||'general';
    const disabled=(!canPublish()?'disabled ':'')+(pendingVote!==undefined?'aria-busy="true"':'');
    const voteButton=(v,icon,label)=>'<button type="button" class="vote-button '+(myVote===v?(v===1?'voted-up':'voted-down'):'')+'" data-action="community:vote:'+esc(p.id)+':'+v+'" aria-label="'+label+'" aria-pressed="'+(myVote===v)+'" '+disabled+'>'+icon+'</button>';
    return '<article class="discussion-card"><div class="discussion-main"><div class="vote-rail">'+voteButton(1,'↑','Upvote')+'<strong aria-label="Post score">'+esc(Number.isFinite(score)?score:0)+'</strong>'+voteButton(-1,'↓','Downvote')+'</div><div class="discussion-body">'+
      '<div class="discussion-meta"><span class="discussion-topic topic-'+esc(cat)+'">'+esc(topicLabel(cat))+'</span><span class="small muted">'+relative(p.created_at)+'</span></div>'+
      '<h2>'+esc(p.title||'Discussion')+'</h2><div class="discussion-author">'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<span><button class="author-link" data-action="network:profile:'+esc(p.student_id||'')+'"><b>'+esc(p.display_name)+'</b></button> '+roleBadge(p.role)+'<span class="small muted"> @'+esc(p.username)+(p.stream?' · '+esc(p.stream):'')+'</span></span></div>'+
      '<p class="post-body">'+esc(p.body)+'</p>'+link(p.external_url)+
      '<div class="discussion-actions">'+btn('◉ '+Math.max(Number(p.comments||0),pendingComment?pendingComment.count+1:0)+' comments','community:thread:'+p.id,thread===p.id?'primary':'ghost')+
      (canPublish()?(p.own?btn('Remove','community:remove:'+p.id,'ghost danger'):btn(pendingFollow!==undefined?(pendingFollow==='follow'?'Following…':'Unfollowing…'):p.follow_status==='pending'?'Requested':p.following?'Following':'Follow','community:follow:'+authorKey(p)+':'+(p.following||p.follow_status==='pending'?'0':'1'),'ghost',pendingFollow!==undefined?'disabled aria-busy="true"':'')+btn('Report','community:report:'+p.id,'ghost')+btn('Block','community:block:'+(p.student_id||p.username),'ghost')):'')+
      '</div></div></div>'+commentArea(p)+'</article>';
  }
  function page(){
    const initialLoading=loading&&!posts.length?'<div class="discussion-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>':'';

    if(view==='blocks')return '<div class="subpage"><h1>Blocked students</h1><p>Blocked accounts and their posts are hidden from you.</p>'+btn('Back to discussions','community:feed')+(error?'<div class="notice">'+esc(error)+'</div>':'')+'<div class="list">'+(blocks.length?blocks.map(b=>'<div class="item row"><div class="grow"><b>'+esc(b.display_name)+'</b><div class="small muted">@'+esc(b.username)+'</div></div>'+btn('Unblock','community:unblock:'+(b.student_id||b.username))+'</div>').join(''):'<div class="empty">No blocked accounts.</div>')+'</div></div>';
    return '<div class="subpage community-space"><header class="community-heading"><div><h1>Student discussions</h1><p>Ask questions, share resources, and learn together.</p></div>'+(canPublish()?btn('＋ New post','community:compose','primary'):'')+'</header>'+
      (!canPublish()?'<div class="notice">Master Admin preview · Student publishing is disabled. Enable it in Admin studio → Reports when ready.</div>':'')+
      ((authorId||specificPost)?'<div class="notice row between"><span>'+(specificPost?'Discussion result':'Posts by @'+esc(authorName))+'</span>'+btn('All discussions','community:feed','ghost')+'</div>':'')+'<div class="student-actions community-shortcuts"><button class="btn" data-action="go:people">Find students</button><button class="btn" data-action="go:messages">Messages</button></div><div class="discussion-toolbar"><div class="discussion-scopes">'+scopes.map(([id,label])=>btn(label,'community:scope:'+id,scope===id?'selected-scope':'ghost')).join('')+'</div>'+
      '<div class="discussion-topics">'+[['all','All topics'],...discussionTopics.map(t=>[t.id,t.label])].map(([id,label])=>btn(label,'community:category:'+id,category===id?'selected-topic':'ghost')).join('')+'</div>'+
      '<div class="discussion-filters"><form class="discussion-search" data-form="community:search"><input maxlength="120" name="q" value="'+esc(q)+'" placeholder="Search discussions" aria-label="Search discussions"><button class="btn" type="submit">Search</button></form>'+
      '<label class="sort-control"><span class="small muted">Sort by</span><select aria-label="Sort discussions" id="discussion-sort">'+sorts.map(([id,label])=>'<option value="'+id+'" '+(sort===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+btn('Refresh','community:refresh','ghost')+(canPublish()?btn('Blocked','community:blocks','ghost'):'')+'</div></div>'+
      (error?'<div class="notice" role="alert">'+esc(error)+'</div>':'')+
      '<div class="discussion-list" aria-busy="'+loading+'">'+posts.map(postCard).join('')+(loading?'<div class="notice" role="status">Loading discussions…</div>'+initialLoading:(!posts.length?'<div class="empty"><strong>No discussions here yet.</strong><span>Try another topic or filter'+(canPublish()?', or start the conversation.':'.')+'</span></div>':''))+'</div>'+
      (next!==null&&!loading?btn('Load more discussions','community:more'):'')+'</div>';
  }
  async function moderationLoad(){try{const data=await api('/api/community/moderation');reports=data.reports;moderationEnabled=data.enabled;render();}catch(e){toast(e.message);}}
  function moderationPage(){return '<div class="item row between"><div><h3>Community publishing</h3><p class="muted small">'+(moderationEnabled?'Enabled':'Disabled')+' · Enable only after testing authentication and moderation.</p></div>'+(isMaster()?btn(moderationEnabled?'Disable':'Enable','community:enable:'+(moderationEnabled?'0':'1'),moderationEnabled?'danger':'primary'):'<span class="small muted">Master Admin only</span>')+'</div><div class="sectionhead"><h2>Open reports</h2>'+btn('Refresh','community:moderation')+'</div><div class="list">'+(reports.length?reports.map(r=>'<div class="item"><div class="small muted">@'+esc(r.username)+' · '+date(r.created_at)+'</div><p><b>'+esc(r.post_title||'Reported content')+'</b></p><p class="post-body">'+esc(r.comment_body||r.post_body)+'</p><p><b>Reason:</b> '+esc(r.reason)+'</p><div class="post-actions">'+btn('Hide content','community:moderate:'+r.id+':hide','danger')+btn('Dismiss report','community:moderate:'+r.id+':dismiss')+'</div></div>').join(''):'<div class="empty">No open reports.</div>')+'</div>';}
  async function rankingLoad(){try{ranking=(await api('/api/community/leaderboard')).students;render();}catch(e){toast(e.message);}}
  function rankingPage(){return '<div class="subpage"><h1>Leaderboard</h1><p>Students who choose to share their study XP.</p><div class="list">'+(ranking.length?ranking.map((p,i)=>'<div class="item row"><b>'+ (i+1)+'</b>'+avatarHTML(p.display_name,p.avatar_key,p.google_avatar_url)+'<div class="grow"><button class="author-link" data-action="network:profile:'+esc(p.student_id||'')+'"><b>'+esc(p.display_name)+'</b></button> '+roleBadge(p.role)+'<div class="small muted">@'+esc(p.username)+' · '+esc(p.college||'')+'</div></div><b>'+esc(p.xp)+' XP</b></div>').join(''):'<div class="empty">No students have opted in.</div>')+'</div></div>';}
  async function post(path,body,method='POST'){return api('/api/community/'+path,method,body);}
  function resetThread(){threadSerial++;thread=null;comments=[];commentNext=null;}
  async function setSort(value){if(!sorts.some(([id])=>id===value))return;sort=value;resetThread();await load();}
  async function action(action){
    const [kind,id,value]=action.split(':');
    try{
      if(kind==='scope'||kind==='everyone'||kind==='following'||kind==='feed'){authorId='';authorName='';specificPost='';view='feed';scope=kind==='scope'?id:kind==='following'?'following':'all';resetThread();return load();}
      if(kind==='category'){category=id;resetThread();return load();}
      if(kind==='blocks'){view='blocks';resetThread();return load();}
      if(kind==='refresh')return load();
      if(kind==='more')return load(true);
      if(kind==='thread'){if(thread===id){resetThread();render();}else{comments=[];commentNext=null;await loadThread(id);}return;}
      if(kind==='more-comments')return loadThread(id,true);
      if(kind==='moderation')return moderationLoad();
      if(kind==='enable'){if(!isMaster()||!confirmAction(id==='1'?'Enable student discussions?':'Disable community publishing?'))return;await post('enable',{enabled:id==='1'},'PUT');location.reload();return;}
      if(kind==='moderate'){if(!confirmAction('Apply this moderation decision?'))return;await post('moderation',{id,decision:value});return moderationLoad();}
      if(!canPublish())return;
      if(kind==='compose')return modal('Start a discussion',composer());
      if(kind==='reply'){if(pendingComments.has(id))return toast('Please wait for the current reply.');return modal('Reply to comment',commentForm(id,value));}
      if(kind==='report'||kind==='report-comment')return modal('Report content','<form class="form" data-form="community:report:'+esc(id)+(value?':'+esc(value):'')+'"><label>Reason<textarea name="reason" required maxlength="500"></textarea></label><button class="btn primary" type="submit">Submit report</button></form>');
      if(kind==='follow'){
        if(pendingFollows.has(id))return;
        const following=value==='1';pendingFollows.set(id,following?'follow':'unfollow');render();
        try{
          if(/^student_[0-9a-f]{16}$/.test(id))await post('social/relationship',{studentId:id,operation:following?'follow':'unfollow'});else await post('follow',{username:id,active:following});
          // The server decides accepted vs requested; do not guess privacy.
          await load();
        }finally{pendingFollows.delete(id);render();}
        return;
      }
      else if(kind==='vote'){
        const p=posts.find(x=>x.id===id);if(!p)return;
        const vote=Number(value);if(![-1,1].includes(vote))return;
        const existing=pendingVotes.get(id),current=existing?.desired??voteOf(p),target=current===vote?0:vote;
        if(existing){existing.desired=target;existing.version++;render();return;}
        const op={desired:target,confirmed:voteOf(p),version:1,processed:0};
        pendingVotes.set(id,op);render();
        try{
          while(true){
            while(op.desired!==op.confirmed){
              const sent=op.desired,sentVersion=op.version;op.processed=sentVersion;
              try{
                await post('vote',{postId:id,vote:sent});op.confirmed=sent;
                posts=posts.map(x=>x.id===id?withVote(x,sent):x);
              }catch(e){
                if(op.version===sentVersion)op.desired=op.confirmed;
                toast(e.message+' — vote not confirmed');render();
                // If the user tapped again during the write, the newer
                // intent is handled after revalidation, not as a retry.
                break;
              }
            }
            await load();
            const server=posts.find(x=>x.id===id);
            if(server)op.confirmed=voteOf(server);
            if(op.version===op.processed||op.desired===op.confirmed){op.desired=op.confirmed;break;}
          }
        }finally{pendingVotes.delete(id);render();}
        return;
      }
      else if(kind==='react')await post('reaction',{postId:id,active:value==='1'});
      else if(kind==='block'||kind==='unblock'){if(pendingFollows.has(id))return toast('Please wait for the current connection update.');if(kind==='block'&&!confirmAction('Block this account? You will no longer see each other’s discussion posts.'))return;if(/^student_[0-9a-f]{16}$/.test(id))await post('social/relationship',{studentId:id,operation:kind});else await post('block',{username:id,active:kind==='block'});resetThread();}
      else if(kind==='remove'||kind==='remove-comment'){if(!confirmAction('Remove this content?'))return;await post('remove',{postId:id,commentId:value||null});if(kind==='remove-comment')await loadThread(id);else resetThread();}
      else if(kind==='milestone'){if(!confirmAction('Share this milestone to student discussions?'))return;await post('milestone',{topicId:id});toast('Milestone shared');return;}
      else return;
      await load();
    }catch(e){toast(e.message);}
  }
  async function submit(form){
    const [,kind,id,value]=form.dataset.form.split(':'),v=Object.fromEntries(new FormData(form)),button=form.querySelector('button[type=submit]');if(button)button.disabled=true;
    try{
      if(kind==='search'){q=v.q||'';resetThread();await load();return;}
      if(!canPublish())return;
      if(kind==='post'){await post('post',{title:v.title,category:v.category,body:v.body,url:v.url});close();scope='all';category=v.category;sort='new';q='';resetThread();await load();toast('Discussion published');return;}
      if(kind==='comment'){
        if(pendingComments.has(id))return;
        const formKey=form.dataset.form,body=String(v.body||'').trim();if(!body)return;
        const pending={body,parent:value||null,count:Number(posts.find(x=>x.id===id)?.comments||0),confirmed:false};
        pendingComments.set(id,pending);commentDrafts.delete(formKey);if(button)button.textContent='Sending…';render();
        try{
          await post('comment',{postId:id,parentId:value||null,body});
          pending.confirmed=true;commentDrafts.delete(formKey);
          if(value&&form.isConnected)close();
          if(thread===id)await loadThread(id);
          await load();toast('Reply published');
        }catch(e){
          commentDrafts.set(formKey,body);if(form.isConnected&&button)button.textContent=value?'Reply':'Comment';
          throw e;
        }finally{pendingComments.delete(id);render();}
        return;
      }
      if(kind==='report'){await post('report',{postId:id,commentId:value||null,reason:v.reason});close();toast('Report submitted');return;}
    }catch(e){toast(e.message);}finally{if(button)button.disabled=false;}
  }
  function showAuthor(id,name){specificPost='';authorId=id;authorName=name;view='feed';scope='all';category='all';q='';sort='new';resetThread();posts=[];return load();}
  function resetAuthor(){specificPost='';authorId='';authorName='';view='feed';posts=[];resetThread();return load();}
  async function showPost(id){specificPost=id;authorId='';authorName='';view='feed';scope='all';category='all';q='';sort='new';resetThread();posts=[];await load();if(posts.some(p=>p.id===id))await loadThread(id);}
  const input=el=>{const form=el.closest('[data-form^="community:comment:"]');if(form&&el.name==='body')commentDrafts.set(form.dataset.form,el.value);};
  return {input,page,load,showAuthor,showPost,resetAuthor,action,submit,setSort,moderationPage,moderationLoad,rankingPage,rankingLoad};
}
