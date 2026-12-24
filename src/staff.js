import {topicLabel} from './community-topics.js';
import {roleBadge} from './community.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(label,action,cls='')=>'<button class="btn '+cls+'" data-action="staff:'+esc(action)+'">'+esc(label)+'</button>';
const stamp=v=>esc(new Date(v).toLocaleString());
const searchForm=(kind,value,placeholder)=>'<form class="staff-search" data-form="staff:search:'+kind+'"><input name="q" maxlength="80" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'"><button type="submit" class="btn">Search</button></form>';
const labels={promote:'Promoted to Admin',demote:'Removed Admin role',ban:'Suspended account',unban:'Restored account',hide_post:'Hid post',restore_post:'Restored post',hide_comment:'Hid comment',restore_comment:'Restored comment',dismiss_report:'Dismissed report'};
export function createStaff({api,render,toast,modal,close,role}){
  let users=[],content=[],audit=[],usersNext=null,contentNext=null,usersQuery='',contentQuery='',kind='post',status='published',loading=false,error='',current='users';
  async function load(tab=current,append=false){
    if(loading)return;current=tab;loading=true;error='';render();
    try{
      if(tab==='users'){const r=await api('/api/admin/users?q='+encodeURIComponent(usersQuery)+'&offset='+(append?usersNext||0:0));users=append?[...users,...r.users]:r.users;usersNext=r.next;}
      if(tab==='content'){const r=await api('/api/admin/content?kind='+kind+'&status='+status+'&q='+encodeURIComponent(contentQuery)+'&offset='+(append?contentNext||0:0));content=append?[...content,...r.content]:r.content;contentNext=r.next;}
      if(tab==='audit')audit=(await api('/api/admin/audit')).actions;
    }catch(e){error=e.message;}finally{loading=false;render();}
  }
  const feedback=()=>error?'<div class="notice" role="alert">'+esc(error)+'</div>':loading?'<div class="notice">Loading…</div>':'';
  function userRow(u){
    const master=role()==='master',manageable=!u.self&&u.role!=='master'&&(master||u.role==='student');
    const actions=manageable?(master&&!u.key_account&&u.onboarding_complete&&!u.banned?btn(u.role==='admin'?'Remove Admin':'Promote to Admin','role:'+(u.student_id||u.username)+':'+(u.role==='admin'?'0':'1')):'')+btn(u.banned?'Unban':'Ban account','ban:'+(u.student_id||u.username)+':'+(u.banned?'0':'1'),u.banned?'':'danger'):'';
    return '<article class="item staff-entry"><div class="staff-info"><div class="row wrap"><b>'+esc(u.display_name)+'</b>'+roleBadge(u.role)+(u.banned?'<span class="role-badge suspended">Banned</span>':'')+(u.self?'<span class="small muted">You</span>':'')+'</div><div class="small muted">@'+esc(u.username)+' · '+esc(u.key_account?'JSON-key account':'Google account')+'</div><div class="small muted">'+esc([u.college,u.stream].filter(Boolean).join(' · '))+(u.onboarding_complete?'':' · Setup incomplete')+'</div>'+(u.banned?'<p class="small">Ban reason: '+esc(u.reason)+'</p>':'')+'</div><div class="staff-actions">'+actions+'</div></article>';
  }
  function page(tab){
    if(tab==='users')return '<div class="sectionhead"><h2>Accounts & roles</h2>'+btn('Refresh','refresh:users')+'</div><p class="small muted">'+(role()==='master'?'Promote verified Google students to Admin, revoke Admin roles, or suspend accounts. The Master Admin role is protected.':'Review student accounts and suspend or restore access. Staff roles are protected.')+'</p>'+searchForm('users',usersQuery,'Search by name or username')+feedback()+'<div class="list">'+(users.length?users.map(userRow).join(''):!loading?'<div class="empty">No matching accounts.</div>':'')+'</div>'+(usersNext!==null?btn('Load more','more:users'):'');
    if(tab==='content')return '<div class="sectionhead"><h2>Community content</h2>'+btn('Refresh','refresh:content')+'</div><div class="filterline">'+btn('Posts','kind:post',kind==='post'?'primary':'')+btn('Comments','kind:comment',kind==='comment'?'primary':'')+btn('Published','status:published',status==='published'?'primary':'')+btn('Hidden','status:hidden',status==='hidden'?'primary':'')+'</div>'+searchForm('content',contentQuery,'Search content or username')+feedback()+'<div class="list">'+(content.length?content.map(c=>'<article class="item staff-entry"><div class="staff-info"><div class="row wrap"><b>@'+esc(c.username)+'</b>'+roleBadge(c.role)+'<span class="small muted">'+stamp(c.created_at)+'</span></div>'+(c.title?'<h3>'+esc(c.title)+'</h3><span class="small muted">'+esc(topicLabel(c.category))+'</span>':'')+'<p class="post-body">'+esc(c.body)+'</p></div><div class="staff-actions">'+(role()==='master'||c.role==='student'||c.self?btn(status==='published'?'Hide':'Restore','moderate:'+c.id+':'+(status==='published'?'1':'0'),status==='published'?'danger':''):'<span class="small muted">Staff content protected</span>')+'</div></article>').join(''):!loading?'<div class="empty">No matching content.</div>':'')+'</div>'+(contentNext!==null?btn('Load more','more:content'):'');
    return '<div class="sectionhead"><h2>Moderation audit</h2>'+btn('Refresh','refresh:audit')+'</div><p class="small muted">The latest 100 privileged moderation actions. Only Master Admin can see this log.</p>'+feedback()+'<div class="list">'+(audit.length?audit.map(x=>'<div class="item"><div class="row between"><b>'+esc(labels[x.action]||x.action)+'</b><span class="small muted">'+stamp(x.created_at)+'</span></div><div class="small muted">@'+esc(x.actor_username)+' · '+esc(x.target_username?'@'+x.target_username:x.target)+'</div>'+(x.reason?'<p>'+esc(x.reason)+'</p>':'')+'</div>').join(''):!loading?'<div class="empty">No recorded moderation actions.</div>':'')+'</div>';
  }
  function reasonModal(title,id,action,v,required=true){
    modal(title,'<form class="form" data-form="staff:'+esc(action)+':'+esc(id)+':'+esc(v)+'"><label>Reason<textarea name="reason" maxlength="500" '+(required?'required':'')+' placeholder="Explain the moderation decision"></textarea></label><button class="btn primary" type="submit">Confirm</button></form>');
  }
  async function action(value){
    const [a,id,v]=value.split(':');const user=users.find(u=>(u.student_id||u.username)===id),handle=user?.username||id;
    if(a==='refresh')return load(id);
    if(a==='more')return load(id,true);
    if(a==='kind'){kind=id;return load('content');}
    if(a==='status'){status=id;return load('content');}
    if(a==='role'){
      if(!confirm((v==='1'?'Promote @':'Remove Admin role from @')+handle+'?'))return;
      try{await api('/api/admin/users/role','PUT',{...(user?.student_id?{studentId:id}:{username:id}),promote:v==='1'});toast('Role updated');await load('users');}catch(e){toast(e.message);}return;
    }
    if(a==='ban')return reasonModal((v==='1'?'Suspend @':'Restore @')+handle,id,'ban',v,v==='1');
    if(a==='moderate')return reasonModal((v==='1'?'Hide ':'Restore ')+kind,id,'moderate',v);
  }
  async function submit(form){
    const [,a,id,v]=form.dataset.form.split(':'),data=Object.fromEntries(new FormData(form)),button=form.querySelector('button[type=submit]');button.disabled=true;
    try{
      if(a==='search'){if(id==='users')usersQuery=data.q;else contentQuery=data.q;await load(id);return;}
      if(a==='ban')await api('/api/admin/users/ban','PUT',{...(users.some(u=>u.student_id===id)?{studentId:id}:{username:id}),banned:v==='1',reason:data.reason||''});
      else if(a==='moderate')await api('/api/admin/content','PUT',{id,kind,hide:v==='1',reason:data.reason});
      close();toast('Moderation decision saved');await load(a==='ban'?'users':'content');
    }catch(e){toast(e.message);}finally{button.disabled=false;}
  }
  return {page,load,action,submit};
}
