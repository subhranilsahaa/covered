import {ApiError,requireThat,object,str,bool,int,choice} from './security.js';
import {rateLimit} from './database.js';

const publicId=v=>{const s=str(v,40);requireThat(/^student_[0-9a-f]{16}$/.test(s),400,'Invalid student ID');return s;};
const pageOffset=url=>int(Number(url.searchParams.get('offset')||0),0,5000);
const page=(items,offset,size=30)=>({items:items.slice(0,size),next:items.length>size?offset+size:null});
const identity=`p.student_id,p.username,p.display_name,p.avatar_key,CASE WHEN p.avatar_key='google' THEN p.google_avatar_url END AS google_avatar_url,COALESCE((SELECT role FROM covered.admins WHERE user_id=p.user_id),'student') AS role,p.private_account`;
const relation=`COALESCE((SELECT f.status FROM covered.follows f WHERE f.follower_id=$1 AND f.followed_id=p.user_id),'none') AS follow_status,EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=p.user_id AND f.followed_id=$1 AND f.status='accepted') AS follows_you,covered.dm_allowed($1,p.user_id) AS can_message`;
const available='covered.social_available($1,p.user_id)';
const visible='covered.social_visible($1,p.user_id)';
async function target(db,id,studentId,allowBlocked=false){
  const p=(await db.query(`SELECT p.user_id FROM covered.profiles p WHERE p.student_id=$2 AND ($1::text IS NOT NULL) AND left(p.user_id,4)<>'key_' ${allowBlocked?'':'AND '+available}`,allowBlocked?[id,studentId]:[id,studentId]))[0];
  requireThat(p,404,'Student not found');return p.user_id;
}
export async function privacyRoute(db,id,method,request,readJSON){
  if(method==='GET'){
    const [p]=await db.query('SELECT student_id,private_account,share_activity,allow_messages FROM covered.profiles WHERE user_id=$1',[id]);return p;
  }
  requireThat(method==='PUT',404,'Route not found');
  const v=object(await readJSON(request),['privateAccount','shareActivity','allowMessages']);
  const [p]=await db.query('UPDATE covered.profiles SET private_account=$2,share_activity=$3,allow_messages=$4 WHERE user_id=$1 RETURNING student_id,private_account,share_activity,allow_messages',[id,bool(v.privateAccount),bool(v.shareActivity),bool(v.allowMessages)]);return p;
}
export async function socialRoute(db,id,path,method,request,readJSON){
  const url=new URL(request.url);
  if(path==='people'&&method==='GET'){
    const q=str((url.searchParams.get('q')||'').replace(/^@/,''),80,{required:false}),offset=pageOffset(url);
    const items=await db.query(`SELECT ${identity},${relation} FROM covered.profiles p WHERE ${available} AND p.user_id<>$1 AND ($2='' OR strpos(lower(p.username),lower($2))>0 OR strpos(lower(p.display_name),lower($2))>0) ORDER BY (p.username=lower($2)) DESC,p.username LIMIT 31 OFFSET $3`,[id,q,offset]);
    return page(items,offset);
  }
  if(path==='profile'&&method==='GET'){
    const studentId=publicId(url.searchParams.get('studentId'));
    const [profile]=await db.query(`SELECT ${identity},${relation},p.user_id=$1 AS own,${visible} AS visible,
      CASE WHEN ${visible} THEN p.bio END AS bio,CASE WHEN ${visible} THEN p.college END AS college,
      CASE WHEN ${visible} THEN p.stream END AS stream,CASE WHEN ${visible} THEN p.semester END AS semester,
      (SELECT count(*)::int FROM covered.follows f WHERE f.followed_id=p.user_id AND f.status='accepted' AND covered.social_available($1,f.follower_id)) AS followers,
      (SELECT count(*)::int FROM covered.follows f WHERE f.follower_id=p.user_id AND f.status='accepted' AND covered.social_available($1,f.followed_id)) AS following,
      (p.share_activity AND ${visible}) AS activity_visible FROM covered.profiles p WHERE p.student_id=$2 AND ${available}`,[id,studentId]);
    requireThat(profile,404,'Student not found');
    const activity=profile.activity_visible?await db.query(`SELECT t.name,x.points,x.earned_at FROM covered.xp_events x JOIN covered.published_topics t ON t.id=x.topic_id JOIN covered.profiles p ON p.user_id=x.user_id WHERE p.student_id=$2 AND p.share_activity AND ${visible} ORDER BY x.earned_at DESC LIMIT 30`,[id,studentId]):[];
    return {profile,activity};
  }
  if(path==='connections'&&method==='GET'){
    const studentId=publicId(url.searchParams.get('studentId')),kind=choice(url.searchParams.get('kind')||'followers',['followers','following']),offset=pageOffset(url);
    const owner=await target(db,id,studentId);
    requireThat((await db.query('SELECT covered.social_visible($1,$2) AS visible',[id,owner]))[0]?.visible,403,'This profile is private');
    const column=kind==='followers'?'f.follower_id':'f.followed_id',match=kind==='followers'?'f.followed_id':'f.follower_id';
    const items=await db.query(`SELECT ${identity},${relation} FROM covered.follows f JOIN covered.profiles p ON p.user_id=${column} WHERE ${match}=$2 AND f.status='accepted' AND covered.social_visible($1,$2) AND ${available} ORDER BY p.username LIMIT 31 OFFSET $3`,[id,owner,offset]);
    return page(items,offset);
  }
  if(path==='requests'&&method==='GET'){
    const offset=pageOffset(url);
    const items=await db.query(`SELECT ${identity},${relation} FROM covered.follows f JOIN covered.profiles p ON p.user_id=f.follower_id WHERE f.followed_id=$1 AND f.status='pending' AND ${available} ORDER BY f.created_at DESC,p.student_id LIMIT 31 OFFSET $2`,[id,offset]);return page(items,offset);
  }
  if(path==='relationship'&&method==='POST'){
    const v=object(await readJSON(request),['studentId','operation']),operation=choice(v.operation,['follow','unfollow','accept','decline','remove-follower','block','unblock']);
    const other=await target(db,id,publicId(v.studentId),['block','unblock','unfollow','remove-follower','decline'].includes(operation));
    await rateLimit(db,id,'relationship',60,600);
    await db.query('SELECT covered.social_relationship($1,$2,$3)',[id,other,operation]);return {ok:true};
  }
  if(path==='friends'&&method==='GET'){
    const q=str((url.searchParams.get('q')||'').replace(/^@/,''),80,{required:false}),offset=pageOffset(url);
    const items=await db.query(`SELECT ${identity},${relation} FROM covered.follows f
      JOIN covered.follows reverse ON reverse.follower_id=f.followed_id AND reverse.followed_id=f.follower_id AND reverse.status='accepted'
      JOIN covered.profiles p ON p.user_id=f.followed_id
      WHERE f.follower_id=$1 AND f.status='accepted' AND ${available}
        AND ($2='' OR strpos(lower(p.username),lower($2))>0 OR strpos(lower(p.display_name),lower($2))>0)
      ORDER BY (p.username=lower($2)) DESC,p.username,p.student_id LIMIT 31 OFFSET $3`,[id,q,offset]);
    return page(items,offset);
  }
  if(path==='inbox'&&method==='GET'){
    const offset=pageOffset(url);
    const items=await db.query(`WITH recent AS (
      SELECT DISTINCT ON(other_id) other_id,created_at,body FROM (
       SELECT recipient_id AS other_id,created_at,body FROM covered.messages WHERE sender_id=$1 AND expires_at>now()
       UNION ALL SELECT sender_id AS other_id,created_at,body FROM covered.messages WHERE recipient_id=$1 AND expires_at>now()
      ) pairs ORDER BY other_id,created_at DESC
    ) SELECT ${identity},r.created_at,r.body FROM recent r JOIN covered.profiles p ON p.user_id=r.other_id WHERE covered.dm_allowed($1,p.user_id) ORDER BY r.created_at DESC,p.student_id LIMIT 31 OFFSET $2`,[id,offset]);return page(items,offset);
  }
  if(path==='messages'&&method==='GET'){
    const other=await target(db,id,publicId(url.searchParams.get('studentId'))),offset=pageOffset(url);
    requireThat((await db.query('SELECT covered.dm_allowed($1,$2) AS allowed',[id,other]))[0]?.allowed,403,'Messages require mutual following and enabled DMs');
    const rows=await db.query(`SELECT id,body,created_at,expires_at,sender_id=$1 AS own FROM covered.messages WHERE ((sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1)) AND expires_at>now() AND covered.dm_allowed($1,$2) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $3`,[id,other,offset]);
    return page(rows,offset,50);
  }
  if(path==='messages'&&method==='POST'){
    const v=object(await readJSON(request),['studentId','body']),other=await target(db,id,publicId(v.studentId)),body=str(v.body,2000);
    await rateLimit(db,id,'dm',30,60);
    requireThat((await db.query('SELECT covered.dm_allowed($1,$2) AS allowed',[id,other]))[0]?.allowed,403,'Messages require mutual following and enabled DMs');
    await db.query('SELECT covered.send_message($1,$2,$3)',[id,other,body]);return {ok:true};
  }
  throw new ApiError(404,'Social route not found');
}
