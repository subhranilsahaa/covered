import {ApiError,object,str,int,uuid,choice,list,httpsURL,statuses,kinds,bool,requireThat} from './security.js';
export async function updateCatalog(db,id,data){
  object(data,['revision','subjects','resources','colleges','streams','settings','achievements']);
  const revision=int(data.revision,0,2147483646),cmds=[['SELECT covered.claim_catalog_revision($1)',[revision]]];
  const statement=(text,...params)=>cmds.push([text,params]);
  const seen=new Set();const unique=v=>{const id=uuid(v);requireThat(!seen.has(id),400,'Duplicate identifier');seen.add(id);return id;};
  const statusesFor=v=>choice(v,statuses),settings=object(data.settings,['name','accent','xp','features','university']);
  const university=str(settings.university,100);
  const features=object(settings.features,['lectures','materials','questions','mocks','planner','activity','leaderboards','profile']);
  for(const value of Object.values(features))bool(value);
  const accent=str(settings.accent,7);requireThat(/^#[0-9a-f]{6}$/i.test(accent),400,'Invalid accent');
  const configs={site_name:str(settings.name,60),accent,xp_topic:int(settings.xp,0,1000),features,streams:list(data.streams,100).map(s=>str(s,64)),achievements:list(data.achievements,100).map(a=>({id:str(a.id,100),name:str(a.name,80),icon:str(a.icon,8),threshold:int(a.threshold,1,100000)}))};
  for(const [key,v] of Object.entries(configs))statement('INSERT INTO covered.settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',key,JSON.stringify(v));
  for(const s of list(data.colleges,500))statement("INSERT INTO covered.colleges(short_name,full_name,university,status) VALUES($1,$1,$2,'published') ON CONFLICT(university,short_name) DO NOTHING",str(s,32),university);
  let count=0;
  for(const [i,s] of list(data.subjects,500).entries()){
    const sid=unique(s.id),name=str(s.name,200),stream=str(s.stream,64),regulation=str(s.regulation,100),semester=int(s.semester,1,8),u=str(s.university||university,100),color=str(s.color,7);requireThat(/^#[0-9a-f]{6}$/i.test(color),400,'Invalid subject colour');
    statement("INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES($1,$2,$3,$4,'published') ON CONFLICT(university,regulation,stream,semester) DO NOTHING",u,regulation,stream,semester);
    statement(`INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status) VALUES($1,(SELECT id FROM covered.curricula WHERE university=$2 AND regulation=$3 AND stream=$4 AND semester=$5),$6,$7,$8,$9,$10)
      ON CONFLICT(id) DO UPDATE SET curriculum_id=EXCLUDED.curriculum_id,name=EXCLUDED.name,code=EXCLUDED.code,color=EXCLUDED.color,position=EXCLUDED.position,status=EXCLUDED.status`,sid,u,regulation,stream,semester,name,str(s.code,60,{required:false}),color,i,statusesFor(s.status));
    for(const [j,m] of list(s.modules,200).entries()){
      const mid=unique(m.id);statement('INSERT INTO covered.modules(id,subject_id,name,position,status) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,position=EXCLUDED.position,status=EXCLUDED.status',mid,sid,str(m.name,200),j,statusesFor(m.status));
      for(const [k,t] of list(m.topics,500).entries()){count++;requireThat(count<=5000,400,'Catalog too large');statement('INSERT INTO covered.topics(id,module_id,name,position,status) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,position=EXCLUDED.position,status=EXCLUDED.status',unique(t.id),mid,str(t.name,250),k,statusesFor(t.status));}
    }
  }
  for(const r of list(data.resources,2000))addResource(cmds,id,r,unique);
  requireThat(cmds.length<=7500,400,'Catalog too large for one update');
  try{await db.batch(cmds);}catch(e){if(e.code==='40001')throw new ApiError(409,'Another admin updated the catalog. Reload before editing.');throw e;}
  return {revision:revision+1};
}

function addResource(cmds,id,r,validateId=uuid){
  object(r,['id','kind','title','category','body','url','year','status','duration','topic','created']);
  const statement=(text,...p)=>cmds.push([text,p]);
  const rid=validateId(r.id);
  statement(`INSERT INTO covered.resources(id,author_id,kind,title,category,body,external_url,duration_minutes,verified_exam_reference,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(id) DO UPDATE SET kind=EXCLUDED.kind,title=EXCLUDED.title,category=EXCLUDED.category,body=EXCLUDED.body,external_url=EXCLUDED.external_url,duration_minutes=EXCLUDED.duration_minutes,verified_exam_reference=EXCLUDED.verified_exam_reference,status=EXCLUDED.status,updated_at=now()`,rid,id,choice(r.kind,kinds),str(r.title,250),str(r.category,100,{required:false}),str(r.body,200000,{required:false,trim:false}),httpsURL(r.url),r.duration===''||r.duration==null?null:int(Number(r.duration),0,100000),str(r.year,100,{required:false}),choice(r.status,statuses));
  statement('DELETE FROM covered.resource_topics WHERE resource_id=$1',rid);
  if(r.topic)statement('INSERT INTO covered.resource_topics(resource_id,topic_id) VALUES($1,$2)',rid,uuid(r.topic));
}
export async function updateResource(db,id,data){
  object(data,['revision','resource']);const revision=int(data.revision,0,2147483646),r=data.resource;
  const cmds=[['SELECT covered.claim_catalog_revision($1)',[revision]]];
  addResource(cmds,id,r);
  if(r.topic&&r.status==='published')requireThat((await db.query('SELECT id FROM covered.published_topics WHERE id=$1',[uuid(r.topic)])).length,400,'Link to a published topic or leave the resource general');
  try{await db.batch(cmds);}catch(e){if(e.code==='40001')throw new ApiError(409,'Another admin updated the catalog. Reload before editing.');throw e;}
  return {revision:revision+1};
}
