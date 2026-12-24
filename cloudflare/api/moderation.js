import {ApiError,requireThat,object,str,int,bool,uuid,choice} from './security.js';

// Only verified Google staff reach this router. The SQL functions independently
// enforce hierarchy, protect the single Master, and append moderation audit entries.
export async function staffRoute(db,actor,role,path,method,request,readJSON){
  requireThat(role==='master'||role==='admin',403,'Administrator required');
  if(path==='users'&&method==='GET'){
    const url=new URL(request.url),q=str(url.searchParams.get('q')||'',80,{required:false}).replace(/^@/,''),offset=int(Number(url.searchParams.get('offset')||0),0,100000);
    const rows=await db.query(`SELECT p.student_id,p.username,p.display_name,p.college,p.stream,p.onboarding_complete,
      COALESCE(a.role,'student') AS role,(p.user_id=$1) AS self,left(p.user_id,4)='key_' AS key_account,
      (b.user_id IS NOT NULL) AS banned,b.reason,b.banned_at
      FROM covered.profiles p LEFT JOIN covered.admins a ON a.user_id=p.user_id LEFT JOIN covered.bans b ON b.user_id=p.user_id
      WHERE ($2='' OR strpos(lower(p.username),lower($2))>0 OR strpos(lower(p.display_name),lower($2))>0 OR p.student_id=lower($2))
      ORDER BY CASE WHEN a.role='master' THEN 0 WHEN a.role='admin' THEN 1 ELSE 2 END,p.username LIMIT 31 OFFSET $3`,[actor,q,offset]);
    return {users:rows.slice(0,30),next:rows.length>30?offset+30:null};
  }
  if((path==='users/role'||path==='users/ban')&&method==='PUT'){
    const v=object(await readJSON(request),path==='users/role'?['username','studentId','promote']:['username','studentId','banned','reason']);
    const identifier=str(v.studentId||v.username,32).toLowerCase().replace(/^@/,'');
    const target=(await db.query('SELECT user_id FROM covered.profiles WHERE '+(v.studentId?'student_id':'username')+'=$1',[identifier]))[0];requireThat(target,404,'Account not found');
    if(path==='users/role'){requireThat(role==='master',403,'Master Admin required');await db.query('SELECT covered.change_admin_role($1,$2,$3)',[actor,target.user_id,bool(v.promote)]);}
    else{const banned=bool(v.banned);await db.query('SELECT covered.change_ban($1,$2,$3,$4)',[actor,target.user_id,banned,str(v.reason,500,{required:banned})]);}
    return {ok:true};
  }
  if(path==='content'&&method==='GET'){
    const url=new URL(request.url),kind=choice(url.searchParams.get('kind')||'post',['post','comment']),status=choice(url.searchParams.get('status')||'published',['published','hidden']),q=str(url.searchParams.get('q')||'',80,{required:false}),offset=int(Number(url.searchParams.get('offset')||0),0,100000);
    const table=kind==='post'?'posts':'comments';
    const rows=await db.query(`SELECT c.id,c.body,${kind==='post'?'c.title,c.category,':"NULL AS title,NULL AS category,"}c.status,c.created_at,p.username,COALESCE(a.role,'student') AS role,(p.user_id=$1) AS self
      FROM covered.${table} c JOIN covered.profiles p ON p.user_id=c.author_id LEFT JOIN covered.admins a ON a.user_id=p.user_id
      WHERE c.status=$2 AND ($3='' OR strpos(lower(p.username),lower($3))>0 OR strpos(lower(c.body),lower($3))>0${kind==='post'?" OR strpos(lower(c.title),lower($3))>0":''})
      ORDER BY c.created_at DESC,c.id DESC LIMIT 31 OFFSET $4`,[actor,status,q,offset]);
    return {content:rows.slice(0,30),next:rows.length>30?offset+30:null};
  }
  if(path==='content'&&method==='PUT'){
    const v=object(await readJSON(request),['id','kind','hide','reason']);
    await db.query('SELECT covered.moderate_content($1,$2,$3,$4,$5)',[actor,choice(v.kind,['post','comment']),uuid(v.id),bool(v.hide),str(v.reason,500)]);
    return {ok:true};
  }
  if(path==='audit'&&method==='GET'){
    requireThat(role==='master',403,'Master Admin required');
    return {actions:await db.query(`SELECT m.action,m.target,m.reason,m.created_at,p.username AS actor_username,
      (SELECT username FROM covered.profiles t WHERE t.user_id=m.target) AS target_username
      FROM covered.moderation_actions m JOIN covered.profiles p ON p.user_id=m.actor_id ORDER BY m.created_at DESC LIMIT 100`)};
  }
  throw new ApiError(404,'Admin route not found');
}
