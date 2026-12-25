import {modeIds,colourIds} from '../../src/appearance.js';
import {programIds,programFor,catalogStream,isGroup,REGULATION,regulationFor,universities} from '../../src/curriculum.js';
import {initial,electiveKey} from '../../src/data.js';
import {ApiError,requireThat,object,isRecord,str,bool,int,uuid,choice,list,httpsURL,avatars,kinds,statuses,googleAvatar} from './security.js';

export const profileShape=p=>({id:p.user_id,name:p.display_name,username:p.username,studentId:p.student_id,privacy:{privateAccount:p.private_account,shareActivity:p.share_activity,allowMessages:p.allow_messages},college:p.college||'',university:p.university,stream:p.stream,semester:p.semester,bio:p.bio,avatar:p.avatar_key,googleAvatar:p.google_avatar_url,public:p.leaderboard_opt_in,onboarded:p.onboarding_complete});
export async function ensureProfile(db,user){
  const existing=await db.query('SELECT * FROM covered.profiles WHERE user_id=$1',[user.id]);
  if(existing.length){const image=googleAvatar(user.image);if(image!==existing[0].google_avatar_url){return (await db.query("UPDATE covered.profiles SET google_avatar_url=$2,avatar_key=CASE WHEN $2::text IS NULL AND avatar_key='google' THEN 'orange' ELSE avatar_key END WHERE user_id=$1 RETURNING *",[user.id,image]))[0];}return existing[0];}
  const username='student_'+crypto.randomUUID().replaceAll('-','').slice(0,16);
  const rows=await db.query('INSERT INTO covered.profiles(user_id,username,display_name,google_avatar_url,student_id) VALUES($1,$2,$3,$4,$2) ON CONFLICT(user_id) DO UPDATE SET user_id=EXCLUDED.user_id RETURNING *',[user.id,username,String(user.name).trim().slice(0,80)||'Student',googleAvatar(user.image)]);
  return rows[0];
}
export async function accountAccess(db,id){const rows=await db.query('SELECT covered.staff_role($1) AS role,(SELECT reason FROM covered.bans WHERE user_id=$1) AS ban_reason',[id]);const a=rows[0];return {role:a?.role||'student',banReason:a?.ban_reason||null};}
export async function communityEnabled(db){return (await db.query("SELECT value FROM covered.settings WHERE key='community_enabled'"))[0]?.value===true;}
export async function rateLimit(db,id,action,max,seconds){
  const rows=await db.query(`INSERT INTO covered.rate_limits(user_id,action,bucket,count)
    VALUES($1,$2,floor(extract(epoch from now())/$3::int)::bigint,1)
    ON CONFLICT(user_id,action) DO UPDATE SET bucket=EXCLUDED.bucket,
      count=CASE WHEN covered.rate_limits.bucket=EXCLUDED.bucket THEN covered.rate_limits.count+1 ELSE 1 END
    WHERE covered.rate_limits.bucket<>EXCLUDED.bucket OR covered.rate_limits.count<$4 RETURNING count`,[id,action,seconds,max]);
  requireThat(rows.length,429,'Too many requests. Please try again later.');
}
export async function workspace(db,user,profile,role){
  const admin=role==='master'||role==='admin';
  const id=user.id;
  const u=profile.university||'MAKAUT',pgr=programFor(profile.stream),scope=[profile.stream,...(pgr?.group?[pgr.group]:[]),...(u==='MAKAUT'?['MAKAUT Common']:[])];
  const [settings,schools,curriculum,subs,mods,ts,resources,links,progress,earned,rp,priv]=await Promise.all([
    db.query('SELECT key,value FROM covered.settings'),db.query("SELECT * FROM covered.colleges WHERE status='published' OR $1::boolean ORDER BY short_name",[admin]),
    db.query("SELECT * FROM covered.curricula WHERE status='published' OR $1::boolean ORDER BY semester,regulation,stream",[admin]),
    db.query("SELECT s.* FROM covered.subjects s JOIN covered.curricula c ON c.id=s.curriculum_id WHERE $1::boolean OR (c.university=$2 AND c.stream=ANY($3::text[]) AND c.status='published' AND s.status='published') ORDER BY s.position,s.id",[admin,u,scope]),
    db.query("SELECT m.* FROM covered.modules m JOIN covered.subjects s ON s.id=m.subject_id JOIN covered.curricula c ON c.id=s.curriculum_id WHERE $1::boolean OR (c.university=$2 AND c.stream=ANY($3::text[]) AND c.status='published' AND s.status='published' AND m.status='published') ORDER BY m.position,m.id",[admin,u,scope]),
    db.query("SELECT t.* FROM covered.topics t JOIN covered.modules m ON m.id=t.module_id JOIN covered.subjects s ON s.id=m.subject_id JOIN covered.curricula c ON c.id=s.curriculum_id WHERE $1::boolean OR (c.university=$2 AND c.stream=ANY($3::text[]) AND c.status='published' AND s.status='published' AND m.status='published' AND t.status='published') ORDER BY t.position,t.id",[admin,u,scope]),
    db.query("SELECT * FROM covered.resources WHERE status='published' OR $1::boolean ORDER BY created_at DESC LIMIT 2000",[admin]),
    db.query("SELECT rt.* FROM covered.resource_topics rt JOIN covered.resources r ON r.id=rt.resource_id WHERE $1::boolean OR (r.status='published' AND EXISTS(SELECT 1 FROM covered.published_topics t WHERE t.id=rt.topic_id))",[admin]),
    db.query('SELECT topic_id,completed_at FROM covered.progress WHERE user_id=$1',[id]),
    db.query('SELECT x.topic_id,x.points,x.earned_at,t.name FROM covered.xp_events x JOIN covered.topics t ON t.id=x.topic_id WHERE x.user_id=$1 ORDER BY earned_at DESC',[id]),
    db.query('SELECT * FROM covered.resource_progress WHERE user_id=$1',[id]),
    db.query('SELECT * FROM covered.private_workspace WHERE user_id=$1',[id])
  ]);
  const cfg=Object.fromEntries(settings.map(r=>[r.key,r.value]));
  const defaults=initial(),p=priv[0]||{},prefs=p.preferences||{},planner=p.planner||{};
  const stream=profile.stream,university=profile.university||'MAKAUT',sameProfile=prefs.university===university&&prefs.stream===stream,semester=sameProfile&&Number.isInteger(prefs.semester)?prefs.semester:profile.semester;
  const options=curriculum.filter(c=>c.status==='published'&&c.university===university&&catalogStream(c.stream,stream,c.university,c.regulation,c.semester));
  const c=options.find(c=>c.semester===semester&&sameProfile&&c.regulation===prefs.regulation)
    ||options.find(c=>c.semester===semester&&c.regulation===regulationFor(university,stream))||options.find(c=>c.semester===semester);
  const byId=new Map(curriculum.map(x=>[x.id,x]));
  const visibleSubs=admin?subs:subs.filter(s=>{const c=byId.get(s.curriculum_id);return c&&c.university===university&&catalogStream(c.stream,stream,c.university,c.regulation,c.semester);});
  const modulesBySubject=new Map(),topicsByModule=new Map();for(const m of mods){if(!modulesBySubject.has(m.subject_id))modulesBySubject.set(m.subject_id,[]);modulesBySubject.get(m.subject_id).push(m);}for(const t of ts){if(!topicsByModule.has(t.module_id))topicsByModule.set(t.module_id,[]);topicsByModule.get(t.module_id).push(t);}
  const visibleSubjectIds=new Set(visibleSubs.map(s=>s.id)),visibleModuleIds=new Set(mods.filter(m=>visibleSubjectIds.has(m.subject_id)).map(m=>m.id));
  const visibleTopicIds=new Set(ts.filter(t=>visibleModuleIds.has(t.module_id)).map(t=>t.id));
  const visibleResources=admin?resources:resources.filter(r=>!links.some(l=>l.resource_id===r.id)||links.some(l=>l.resource_id===r.id&&visibleTopicIds.has(l.topic_id)));
  return {revision:p.revision||0,catalogRevision:cfg.catalog_revision||0,admin,role,community:(cfg.community_enabled===true||role==='master')&&!id.startsWith('key_'),communityPublishing:cfg.community_enabled===true&&!id.startsWith('key_'),state:{
    ...defaults,demo:false,settings:{...defaults.settings,...prefs,name:(cfg.site_name&&cfg.site_name!=='Covered'?cfg.site_name:'Backrow'),accent:cfg.accent||defaults.settings.accent,xp:cfg.xp_topic??10,
      university,stream,regulation:c?.regulation||regulationFor(university,stream),semester,electives:prefs.electives||{},
      features:{...defaults.settings.features,...(cfg.features||{})}},
    profile:profileShape(profile),semesters:[...new Set([...Array.from({length:8},(_,i)=>i+1),...curriculum.map(x=>x.semester)])],
    colleges:schools.map(s=>s.short_name),programmes:curriculum.filter(c=>c.status==='published'&&!isGroup(c.stream)).map(c=>({id:c.stream,university:c.university})),streams:[...new Set([...programIds,...curriculum.filter(c=>c.status==='published'&&!isGroup(c.stream)).map(x=>x.stream),...(profile.onboarding_complete&&!isGroup(profile.stream)?[profile.stream]:[]),...(admin?(cfg.streams||[]).filter(x=>!isGroup(x)):[])])],
    subjects:visibleSubs.map(s=>{const c=byId.get(s.curriculum_id);return {id:s.id,name:s.name,code:s.code,color:s.color,semester:c.semester,stream:c.stream,regulation:c.regulation,university:c.university,status:s.status,short:s.short_name,credits:s.credits==null?null:Number(s.credits),courseType:s.course_type,optionGroup:s.option_group,contactHours:s.contact_hours,modules:(modulesBySubject.get(s.id)||[]).map(m=>({id:m.id,name:m.name,status:m.status,hours:m.contact_hours,topics:(topicsByModule.get(m.id)||[]).map(t=>({id:t.id,name:t.name,status:t.status}))}))}}),
    resources:visibleResources.map(r=>({id:r.id,kind:r.kind,title:r.title,category:r.category,body:r.body,url:r.external_url||'',duration:r.duration_minutes??'',year:r.verified_exam_reference||'',status:r.status,topic:links.find(x=>x.resource_id===r.id)?.topic_id||'',created:r.created_at})),
    progress:Object.fromEntries(progress.map(x=>[x.topic_id,x.completed_at])),earned:Object.fromEntries(earned.map(x=>[x.topic_id,x.points])),
    activity:earned.map(x=>({id:x.topic_id,type:'topic',text:'Completed '+x.name,date:x.earned_at})),bookmarks:Object.fromEntries(rp.map(x=>[x.resource_id,x.bookmarked])),
    watched:Object.fromEntries(rp.map(x=>[x.resource_id,x.finished])),solved:Object.fromEntries(rp.map(x=>[x.resource_id,x.finished])),
    exams:planner.exams||[],tasks:planner.tasks||[],attempts:planner.attempts||[],achievements:Array.isArray(cfg.achievements)?cfg.achievements:defaults.achievements,history:[],
  }};
}
export async function setProgress(db,id,v,profile){
  object(v,['topicId','completed']);const topic=uuid(v.topicId),done=bool(v.completed);
  if(done){
    const rows=await db.query('SELECT c.stream,c.university,c.regulation,c.semester,s.id,s.option_group AS "optionGroup" FROM covered.published_topics t JOIN covered.modules m ON m.id=t.module_id JOIN covered.subjects s ON s.id=m.subject_id JOIN covered.curricula c ON c.id=s.curriculum_id WHERE t.id=$1',[topic]);
    const row=rows.find(c=>c.university===profile.university&&catalogStream(c.stream,profile.stream,c.university,c.regulation,c.semester));
    requireThat(row,404,'Topic is not available in your programme');
    if(row.optionGroup){const prefs=(await db.query('SELECT preferences FROM covered.private_workspace WHERE user_id=$1',[id]))[0]?.preferences||{};requireThat(prefs.electives?.[electiveKey(row)]===row.id,400,'Select this elective before tracking progress');}
    await db.query('INSERT INTO covered.progress(user_id,topic_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,topic]);
  }else await db.query('DELETE FROM covered.progress WHERE user_id=$1 AND topic_id=$2',[id,topic]);
  return {ok:true};
}
async function validStream(db,value,university){
  const stream=str(value,64);
  requireThat(!isGroup(stream)&&(programFor(stream)?.university===university||(await db.query("SELECT 1 FROM covered.curricula WHERE stream=$1 AND university=$2 AND status='published' LIMIT 1",[stream,university])).length),400,'Choose a supported academic programme');
  return stream;
}
const validUsername=value=>{const username=str(value,32).toLowerCase();requireThat(/^[a-z0-9_.-]{3,32}$/.test(username),400,'Username must have 3–32 letters, digits, periods, dashes or underscores');return username;};
async function reservedUsername(db,id,username){
  if(!username.startsWith('student_'))return;
  const p=(await db.query('SELECT username,student_id FROM covered.profiles WHERE user_id=$1',[id]))[0];
  requireThat(username===p.username||username===p.student_id,400,'The student_ prefix is reserved for permanent student IDs');
}
export async function completeOnboarding(db,id,v){
  object(v,['name','username','college','stream','university','semester']);
  const university=str(v.university??'MAKAUT',100),semester=v.semester==null?1:int(Number(v.semester),1,8);
  const username=validUsername(v.username);await reservedUsername(db,id,username);const values=[str(v.name,80),username,str(v.college,120),await validStream(db,v.stream,university),university,semester,id];
  try{
    const rows=await db.query('UPDATE covered.profiles SET display_name=$1,username=$2,college=$3,stream=$4,university=$5,semester=$6,onboarding_complete=true WHERE user_id=$7 AND onboarding_complete=false RETURNING user_id',values);
    requireThat(rows.length,409,'Your account setup is already complete');
  }catch(e){if(e.code==='23505')throw new ApiError(409,'Username is already taken');throw e;}
  return {ok:true};
}
export async function updateProfile(db,id,v){
  object(v,['name','username','college','stream','semester','bio','avatar','public','university']);
  const previous=(await db.query('SELECT university,stream,semester FROM covered.profiles WHERE user_id=$1',[id]))[0],university=str(v.university??previous.university,100);
  const username=validUsername(v.username);await reservedUsername(db,id,username);
  if(v.avatar==='google')requireThat((await db.query('SELECT google_avatar_url FROM covered.profiles WHERE user_id=$1',[id]))[0]?.google_avatar_url,400,'Google profile picture unavailable');
  const values=[str(v.name,80),username,str(v.college,120),await validStream(db,v.stream,university),int(v.semester,1,8),str(v.bio,500,{required:false}),choice(v.avatar,avatars),bool(v.public),university,id];
  try{const cmds=[['UPDATE covered.profiles SET display_name=$1,username=$2,college=$3,stream=$4,semester=$5,bio=$6,avatar_key=$7,leaderboard_opt_in=$8,university=$9 WHERE user_id=$10',values]];if(previous.university!==university||previous.stream!==v.stream||previous.semester!==v.semester)cmds.push(["UPDATE covered.private_workspace SET revision=revision+1,preferences=preferences - 'semester' - 'regulation' - 'stream' - 'university' WHERE user_id=$1",[id]]);await db.batch(cmds);}catch(e){if(e.code==='23505')throw new ApiError(409,'Username is already taken');throw e;}
  return {ok:true};
}
export async function updatePrivate(db,id,v,profile){
  object(v,['revision','settings','exams','tasks','attempts']);const revision=int(v.revision,0,2147483646);
  const s=object(v.settings,['theme','colourTheme','goal','university','stream','regulation','semester','electives']);
  const prefs={theme:choice(s.theme,modeIds),colourTheme:choice(s.colourTheme??'covered',colourIds),goal:int(s.goal,1,100),university:profile.university,stream:profile.stream,regulation:str(s.regulation,100),semester:int(s.semester,1,8)};
  const elections=s.electives??{};requireThat(isRecord(elections)&&Object.keys(elections).length<=100,400,'Invalid elective selections');
  // Preserve selections from other programmes, but accept changes only to the active programme.
  const stored=(await db.query('SELECT preferences FROM covered.private_workspace WHERE user_id=$1',[id]))[0]?.preferences?.electives||{};const merged={...stored};
  for(const [key,value] of Object.entries(elections)){if(stored[key]===value)continue;const row=(await db.query("SELECT c.university,c.regulation,c.stream,c.semester,s.option_group AS \"optionGroup\" FROM covered.subjects s JOIN covered.curricula c ON c.id=s.curriculum_id WHERE s.id=$1 AND s.status='published' AND c.status='published'",[uuid(value)]))[0];requireThat(row?.optionGroup&&electiveKey(row)===key&&row.university===profile.university&&catalogStream(row.stream,profile.stream,row.university,row.regulation,row.semester),400,'Invalid elective selection');merged[key]=value;}prefs.electives=merged;
  const date=v=>{const date=str(v,10);requireThat(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date,400,'Invalid date');return date;};
  const exams=list(v.exams,200).map(x=>({id:uuid(x.id),name:str(x.name,160),date:date(x.date)}));
  const tasks=list(v.tasks,500).map(x=>({id:uuid(x.id),name:str(x.name,200),date:date(x.date),done:bool(x.done)}));
  const attempts=list(v.attempts,500).map(x=>{const max=int(x.max,1,100000);const d=str(x.date,40);requireThat(Number.isFinite(Date.parse(d)),400,'Invalid attempt date');return {id:uuid(x.id),resource:uuid(x.resource),score:int(x.score,0,max),max,date:new Date(d).toISOString()};});
  const planner={exams,tasks,attempts};
  let rows;
  if(revision===0)rows=await db.query('INSERT INTO covered.private_workspace(user_id,revision,preferences,planner) VALUES($1,1,$2::jsonb,$3::jsonb) ON CONFLICT(user_id) DO NOTHING RETURNING revision',[id,JSON.stringify(prefs),JSON.stringify(planner)]);
  else rows=await db.query('UPDATE covered.private_workspace SET revision=revision+1,preferences=$2::jsonb,planner=$3::jsonb WHERE user_id=$1 AND revision=$4 RETURNING revision',[id,JSON.stringify(prefs),JSON.stringify(planner),revision]);
  requireThat(rows.length,409,'Another device updated your workspace. Reload before editing.');
  return {revision:rows[0].revision};
}
export async function resourceMark(db,id,v){
  object(v,['resourceId','kind','value']);const resource=uuid(v.resourceId),kind=choice(v.kind,['bookmark','watched','solved']),value=bool(v.value);
  const rows=await db.query("SELECT kind FROM covered.resources WHERE id=$1 AND status='published'",[resource]);
  requireThat(rows.length&&(kind==='bookmark'||(kind==='watched'&&rows[0].kind==='lectures')||(kind==='solved'&&rows[0].kind==='questions')),404,'Resource is not published');
  // The selected column is a constant from a closed enum, not client-controlled SQL.
  const column=kind==='bookmark'?'bookmarked':'finished';
  await db.query(`INSERT INTO covered.resource_progress(user_id,resource_id,${column}) VALUES($1,$2,$3) ON CONFLICT(user_id,resource_id) DO UPDATE SET ${column}=EXCLUDED.${column}`,[id,resource,value]);
  return {ok:true};
}
