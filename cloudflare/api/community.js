import {topicIds} from '../../src/community-topics.js';
import {ApiError,requireThat,object,str,uuid,bool,int,httpsURL,choice} from './security.js';
import {communityEnabled,rateLimit} from './database.js';
import {privacyRoute,socialRoute} from './social.js';

// SQL uses the authenticated user ID in $1. Mutual blocks hide both parties.
const noBlock=(other)=>`NOT EXISTS (SELECT 1 FROM covered.blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=${other}) OR (b.blocker_id=${other} AND b.blocked_id=$1))`;
const notBanned=other=>`NOT EXISTS (SELECT 1 FROM covered.bans ban WHERE ban.user_id=${other})`;
const visiblePost=`p.status='published' AND covered.social_visible($1,p.author_id)`;
async function postVisible(db,id,post){
  const rows=await db.query(`SELECT p.id FROM covered.posts p WHERE p.id=$2 AND ${visiblePost}`,[id,post]);requireThat(rows.length,404,'Post not found');
}
async function otherUser(db,id,username,{allowBlocked=false}={}){
  const u=str(username,32).toLowerCase();
  const rows=await db.query(`SELECT p.user_id FROM covered.profiles p WHERE p.username=$2 AND p.user_id<>$1 AND left(p.user_id,4)<>'key_' ${allowBlocked?'':'AND '+noBlock('p.user_id')+' AND '+notBanned('p.user_id')}`,[id,u]);
  requireThat(rows.length,404,'Student not found');return rows[0].user_id;
}
export async function communityRoute(db,id,path,method,request,role,readJSON){
  const admin=role==='admin'||role==='master';
  if(path==='moderation'&&method==='GET'){
    requireThat(admin,403,'Administrator required');
    return {enabled:await communityEnabled(db),reports:await db.query(`SELECT r.id,r.reason,r.created_at,r.post_id,r.comment_id,r.status,
      p.title AS post_title,p.category AS category,p.body AS post_body,c.body AS comment_body,a.username FROM covered.reports r JOIN covered.posts p ON p.id=r.post_id
      LEFT JOIN covered.comments c ON c.id=r.comment_id JOIN covered.profiles a ON a.user_id=COALESCE(c.author_id,p.author_id)
      WHERE r.status='open' ORDER BY r.created_at LIMIT 100`)};
  }
  if(path==='moderation'&&method==='POST'){
    requireThat(admin,403,'Administrator required');
    const v=object(await readJSON(request),['id','decision']),reportId=uuid(v.id),decision=choice(v.decision,['hide','dismiss']);
    await db.query('SELECT covered.resolve_report($1,$2,$3)',[id,reportId,decision==='hide']);return {ok:true};
  }
  if(path==='enable'&&method==='PUT'){
    requireThat(role==='master',403,'Master Admin required');const v=object(await readJSON(request),['enabled']);
    await db.query("UPDATE covered.settings SET value=$1::jsonb WHERE key='community_enabled'",[JSON.stringify(bool(v.enabled))]);return {ok:true};
  }
  if(path==='social/privacy')return privacyRoute(db,id,method,request,readJSON);
  const publishing=await communityEnabled(db);
  requireThat(publishing||(role==='master'&&method==='GET'),403,'Community is not enabled yet');
  if(path.startsWith('social/'))return socialRoute(db,id,path.slice(7),method,request,readJSON);
  if(path==='feed'&&method==='GET'){
    const url=new URL(request.url),offset=int(Number(url.searchParams.get('offset')||0),0,3000);
    const sort=choice(url.searchParams.get('sort')||'hot',['hot','new','top']);
    const scope=choice(url.searchParams.get('scope')||(url.searchParams.get('following')==='true'?'following':'all'),['all','following','programme','college']);
    const category=choice(url.searchParams.get('category')||'all',['all',...topicIds]);
    const q=str(url.searchParams.get('q')||'',120,{required:false}),studentId=str(url.searchParams.get('studentId')||'',40,{required:false}),postId=url.searchParams.get('postId')?uuid(url.searchParams.get('postId')):null;
    const posts=await db.query(`SELECT p.id,p.title,p.category,p.body,p.external_url,p.created_at,p.milestone_topic_id,a.student_id,a.display_name,a.username,a.stream,a.avatar_key,COALESCE((SELECT role FROM covered.admins WHERE user_id=a.user_id),'student') AS role,CASE WHEN a.avatar_key='google' THEN a.google_avatar_url END AS google_avatar_url,(p.author_id=$1) AS own,
      votes.score,votes.upvotes AS reactions,COALESCE((SELECT vote FROM covered.reactions r WHERE r.post_id=p.id AND r.user_id=$1),0) AS my_vote,
      EXISTS(SELECT 1 FROM covered.reactions r WHERE r.post_id=p.id AND r.user_id=$1 AND r.vote=1) AS reacted,
      EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=$1 AND f.followed_id=p.author_id AND status='accepted') AS following,
      COALESCE((SELECT f.status FROM covered.follows f WHERE f.follower_id=$1 AND f.followed_id=p.author_id),'none') AS follow_status,
      replies.comments
      FROM covered.posts p JOIN covered.profiles a ON a.user_id=p.author_id JOIN covered.profiles viewer ON viewer.user_id=$1
      CROSS JOIN LATERAL (SELECT COALESCE(sum(r.vote),0)::int AS score,count(*) FILTER(WHERE r.vote=1)::int AS upvotes FROM covered.reactions r WHERE r.post_id=p.id AND ${noBlock('r.user_id')} AND ${notBanned('r.user_id')}) votes
      CROSS JOIN LATERAL (SELECT count(*)::int AS comments FROM covered.comments c WHERE c.post_id=p.id AND c.status='published' AND covered.social_visible($1,c.author_id)) replies
      WHERE ${visiblePost}
      AND ($2='all' OR ($2='following' AND (p.author_id=$1 OR EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=$1 AND f.followed_id=p.author_id AND f.status='accepted'))) OR ($2='programme' AND viewer.stream=a.stream AND viewer.university=a.university) OR ($2='college' AND length(btrim(COALESCE(viewer.college,'')))>0 AND lower(btrim(viewer.college))=lower(btrim(a.college))))
      AND ($3='all' OR p.category=$3) AND ($7='' OR a.student_id=$7) AND ($8::uuid IS NULL OR p.id=$8)
      AND ($4='' OR strpos(lower(p.title),lower($4))>0 OR strpos(lower(p.body),lower($4))>0 OR strpos(lower(a.username),lower($4))>0)
      ORDER BY CASE WHEN $5='hot' THEN (1.0+votes.score+2*ln(1.0+replies.comments))/power(2.0+greatest(0,extract(epoch FROM now()-p.created_at)/3600.0),1.1) END DESC,
      CASE WHEN $5='top' THEN votes.score END DESC,p.created_at DESC,p.id DESC LIMIT 31 OFFSET $6`,[id,scope,category,q,sort,offset,studentId,postId]);
    return {posts:posts.slice(0,30),next:posts.length>30?offset+30:null,publishing};
  }
  if(path==='comments'&&method==='GET'){
    const url=new URL(request.url),post=uuid(url.searchParams.get('post')),offset=int(Number(url.searchParams.get('offset')||0),0,3000);await postVisible(db,id,post);
    const comments=await db.query(`SELECT c.id,c.parent_id,c.depth,c.body,c.created_at,a.student_id,a.display_name,a.username,a.avatar_key,COALESCE((SELECT role FROM covered.admins WHERE user_id=a.user_id),'student') AS role,CASE WHEN a.avatar_key='google' THEN a.google_avatar_url END AS google_avatar_url,c.author_id=$1 AS own FROM covered.comments c
      JOIN covered.profiles a ON a.user_id=c.author_id WHERE c.post_id=$2 AND c.status='published' AND covered.social_visible($1,c.author_id) ORDER BY c.created_at,c.id LIMIT 51 OFFSET $3`,[id,post,offset]);
    return {comments:comments.slice(0,50),next:comments.length>50?offset+50:null};
  }
  if(path==='blocks'&&method==='GET')return {blocks:await db.query('SELECT p.student_id,p.username,p.display_name FROM covered.blocks b JOIN covered.profiles p ON p.user_id=b.blocked_id WHERE b.blocker_id=$1 ORDER BY p.username',[id])};
  if(path==='leaderboard'&&method==='GET')return {students:await db.query(`SELECT p.student_id,p.username,p.display_name,p.avatar_key,COALESCE((SELECT role FROM covered.admins WHERE user_id=p.user_id),'student') AS role,CASE WHEN p.avatar_key='google' THEN p.google_avatar_url END AS google_avatar_url,p.college,COALESCE(sum(x.points),0)::int AS xp FROM covered.profiles p
    LEFT JOIN covered.xp_events x ON x.user_id=p.user_id WHERE p.leaderboard_opt_in AND covered.social_visible($1,p.user_id) GROUP BY p.user_id ORDER BY xp DESC,p.username LIMIT 50`,[id])};
  if(method!=='POST')throw new ApiError(404,'Community route not found');
  const v=await readJSON(request);
  if(path==='post'){
    object(v,['title','body','url','category']);
    const body=str(v.body,2000),title=str(v.title??body.replace(/\s+/g,' ').slice(0,120),120);
    const category=choice(v.category||'general',topicIds.filter(t=>t!=='milestones')),url=httpsURL(v.url);
    await rateLimit(db,id,'post',5,600);
    await db.query('INSERT INTO covered.posts(author_id,title,category,body,external_url) VALUES($1,$2,$3,$4,$5)',[id,title,category,body,url]);return {ok:true};
  }
  if(path==='milestone'){
    object(v,['topicId']);const t=uuid(v.topicId);await rateLimit(db,id,'post',5,600);
    const rows=await db.query(`INSERT INTO covered.posts(author_id,title,category,body,milestone_topic_id)
      SELECT $1,'Study milestone','milestones','Completed '||t.name||' · +'||x.points||' XP',t.id FROM covered.xp_events x JOIN covered.published_topics t ON t.id=x.topic_id
      WHERE x.user_id=$1 AND t.id=$2 ON CONFLICT DO NOTHING RETURNING id`,[id,t]);requireThat(rows.length,409,'Milestone unavailable or already shared');return {ok:true};
  }
  if(path==='comment'){
    object(v,['postId','body','parentId']);const post=uuid(v.postId),body=str(v.body,1000),parent=v.parentId?uuid(v.parentId):null;
    await rateLimit(db,id,'comment',20,600);await postVisible(db,id,post);
    let depth=0;
    if(parent){const row=(await db.query(`SELECT c.depth FROM covered.comments c WHERE c.id=$2 AND c.post_id=$3 AND c.status='published' AND covered.social_visible($1,c.author_id)`,[id,parent,post]))[0];requireThat(row,404,'Reply target is unavailable');depth=row.depth+1;requireThat(depth<=4,400,'Maximum reply depth reached');}
    await db.query('INSERT INTO covered.comments(post_id,author_id,body,parent_id,depth) VALUES($1,$2,$3,$4,$5)',[post,id,body,parent,depth]);return {ok:true};
  }
  if(path==='vote'||path==='reaction'){
    const v2=object(v,path==='vote'?['postId','vote']:['postId','active']),post=uuid(v2.postId),vote=path==='vote'?choice(v2.vote,[-1,0,1]):bool(v2.active)?1:0;
    await postVisible(db,id,post);
    if(vote)await db.query('INSERT INTO covered.reactions(post_id,user_id,vote) VALUES($1,$2,$3) ON CONFLICT(post_id,user_id) DO UPDATE SET vote=EXCLUDED.vote',[post,id,vote]);
    else await db.query('DELETE FROM covered.reactions WHERE post_id=$1 AND user_id=$2',[post,id]);return {ok:true};
  }
  if(path==='follow'||path==='block'){
    object(v,['username','active']);const active=bool(v.active),target=await otherUser(db,id,v.username,{allowBlocked:path==='block'});
    await rateLimit(db,id,'relationship',60,600);
    await db.query('SELECT covered.social_relationship($1,$2,$3)',[id,target,path==='follow'?(active?'follow':'unfollow'):(active?'block':'unblock')]);
    return {ok:true};
  }
  if(path==='report'){
    object(v,['postId','commentId','reason']);const post=uuid(v.postId),comment=v.commentId?uuid(v.commentId):null,reason=str(v.reason,500);await rateLimit(db,id,'report',10,3600);await postVisible(db,id,post);
    if(comment){const rows=await db.query(`SELECT id FROM covered.comments c WHERE c.id=$2 AND c.post_id=$3 AND c.status='published' AND covered.social_visible($1,c.author_id)`,[id,comment,post]);requireThat(rows.length,404,'Comment not found');}
    await db.query('INSERT INTO covered.reports(reporter_id,post_id,comment_id,reason) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,post,comment,reason]);return {ok:true};
  }
  if(path==='remove'){
    object(v,['postId','commentId']);const post=uuid(v.postId),comment=v.commentId?uuid(v.commentId):null;
    const result=comment?await db.query("UPDATE covered.comments SET status='archived' WHERE id=$1 AND post_id=$2 AND author_id=$3 AND status='published' RETURNING id",[comment,post,id]):await db.query("UPDATE covered.posts SET status='archived' WHERE id=$1 AND author_id=$2 AND status='published' RETURNING id",[post,id]);
    requireThat(result.length,404,'Content not found');return {ok:true};
  }
  throw new ApiError(404,'Community route not found');
}
