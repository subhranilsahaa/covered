import {writeFileSync} from 'node:fs';
import {semesterOneSubjects as subjects} from '../src/semester-one.js';
import {curriculumGroups,REGULATION} from '../src/curriculum.js';
const lit=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
const rows=xs=>xs.map(row=>'  ('+row.join(', ')+')').join(',\n');
const curriculum="(SELECT id FROM covered.curricula WHERE university='MAKAUT' AND regulation="+lit(REGULATION)+" AND stream=";
let sql=`-- Generated from src/semester-one.js (MAKAUT AY 2026–27, Part III rotation).
-- Additive migration; does not overwrite student profiles, progress or admin content.
BEGIN;
ALTER TABLE covered.profiles ADD COLUMN onboarding_complete boolean NOT NULL DEFAULT false;
ALTER TABLE covered.subjects ADD COLUMN short_name text;
ALTER TABLE covered.subjects ADD COLUMN credits numeric(4,1);
ALTER TABLE covered.subjects ADD COLUMN course_type text;
ALTER TABLE covered.subjects ADD COLUMN contact_hours integer;
ALTER TABLE covered.modules ADD COLUMN contact_hours integer;
INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES
${rows(curriculumGroups.map(g=>['MAKAUT',REGULATION,g,1,'published'].map(lit)))}
ON CONFLICT(university,regulation,stream,semester) DO NOTHING;
INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status,short_name,credits,course_type,contact_hours) VALUES
${rows(subjects.map(s=>[lit(s.id),curriculum+lit(s.stream)+" AND semester=1)",...([s.name,s.code,s.color,s.position,s.status,s.short,s.credits,s.courseType,s.contactHours].map(lit))]))}
ON CONFLICT(id) DO NOTHING;
INSERT INTO covered.modules(id,subject_id,name,position,status,contact_hours) VALUES
${rows(subjects.flatMap(s=>s.modules.map((m,i)=>[m.id,s.id,m.name,i,m.status,m.hours].map(lit))))}
ON CONFLICT(id) DO NOTHING;
INSERT INTO covered.topics(id,module_id,name,position,status) VALUES
${rows(subjects.flatMap(s=>s.modules.flatMap(m=>m.topics.map((t,i)=>[t.id,m.id,t.name,i,t.status].map(lit)))))}
ON CONFLICT(id) DO NOTHING;
UPDATE covered.settings SET value=to_jsonb((value #>> '{}')::int+1) WHERE key='catalog_revision';
COMMIT;
`;
writeFileSync(new URL('../neon/004_onboarding_sem1.sql',import.meta.url),sql);
