-- Generated from the supplied university syllabus PDF. Stable, additive IDs; no student records are changed.
-- statement
INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES
('Jadavpur University','Supplied syllabus','Construction Engineering',8,'published')
ON CONFLICT(university,regulation,stream,semester) DO NOTHING;
-- statement
INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status,credits,course_type,option_group) VALUES
('be7de8ad-4b29-55f9-85be-c91c92aabceb',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=8),'Internship','UG/CNE/IN/420 / UG/CNE/IN/421 / UG/CNE/IN/422','#a5dcca',0,'published',12.0,'Internship',NULL)
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.modules(id,subject_id,name,position,status) VALUES
('263e9fa0-55aa-5e94-b1fb-d28d0964c48a','be7de8ad-4b29-55f9-85be-c91c92aabceb','Syllabus',0,'published')
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.topics(id,module_id,name,position,status) VALUES
('bb18ac0d-d1b2-53ea-807c-da9b5cc0913f','263e9fa0-55aa-5e94-b1fb-d28d0964c48a','Internship (12 credits; specific placement and assessment as assigned by the department).',0,'published')
ON CONFLICT(id) DO NOTHING;
