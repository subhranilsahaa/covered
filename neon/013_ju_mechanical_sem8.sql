-- Generated from the supplied university syllabus PDF. Stable, additive IDs; no student records are changed.
-- statement
INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES
('Jadavpur University','2025','Mechanical Engineering',8,'published')
ON CONFLICT(university,regulation,stream,semester) DO NOTHING;
-- statement
INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status,credits,course_type,option_group) VALUES
('72cd5f77-75af-58c2-9f56-0986f3dc2f83',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='2025' AND stream='Mechanical Engineering' AND semester=8),'Internship','ME/IN/421','#a5dcca',0,'published',12.0,'Internship',NULL)
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.modules(id,subject_id,name,position,status) VALUES
('65db3867-f130-59d6-b363-3e21894a5882','72cd5f77-75af-58c2-9f56-0986f3dc2f83','Internship choices',0,'published'),
('b2eca2c3-0075-5a7a-a025-247d375c6db4','72cd5f77-75af-58c2-9f56-0986f3dc2f83','Allotment and evaluation',1,'published')
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.topics(id,module_id,name,position,status) VALUES
('f011a1f9-94d7-5681-93a5-92ed3366425f','65db3867-f130-59d6-b363-3e21894a5882','Long-term industry internship (4–5 months)',0,'published'),
('e52f8421-c5cf-5f53-a972-d96a25d1b783','65db3867-f130-59d6-b363-3e21894a5882','Project at another academic or research institution (4–5 months)',1,'published'),
('d56435ec-ce04-54f2-ba8e-4b072048926f','65db3867-f130-59d6-b363-3e21894a5882','Research project with a faculty member in another JU department (4–5 months)',2,'published'),
('6988ceaf-c8c4-5b2e-93fd-dec2e7acd993','65db3867-f130-59d6-b363-3e21894a5882','Two short internships (2 months each)',3,'published'),
('0a2b11cc-2d4e-5eed-8622-7319621645d7','65db3867-f130-59d6-b363-3e21894a5882','Two-month internship plus two eligible open-elective online courses',4,'published'),
('e03c71b0-f26d-5615-a2f0-e17f60911a3d','65db3867-f130-59d6-b363-3e21894a5882','Three-month internship plus one eligible open-elective online course',5,'published'),
('740d271d-215a-52c2-ae29-5755f0be4a9f','65db3867-f130-59d6-b363-3e21894a5882','Departmental industry-collaborative/sponsored internship plus three eligible online courses (2-credit internship; course combinations as in Annexure 1)',6,'published'),
('69ee03a4-8473-5ed1-9398-10933e9ed66c','b2eca2c3-0075-5a7a-a025-247d375c6db4','Submit internship preferences by semester 6 to the monitoring committee',0,'published'),
('5f710c0c-c429-5630-8584-8cd62dec705e','b2eca2c3-0075-5a7a-a025-247d375c6db4','Obtain committee recommendation on online courses and notify committee of any self-arranged placement',1,'published'),
('2b502908-e67a-5a54-ab5b-47a46a1d4918','b2eca2c3-0075-5a7a-a025-247d375c6db4','Complete the assigned internship/project and eligible online courses',2,'published'),
('427e5b4d-dfeb-59ec-85a1-2b00fbe5a613','b2eca2c3-0075-5a7a-a025-247d375c6db4','Submit a report signed by the guide, research supervisor or industrial project supervisor before the final semester ends',3,'published'),
('a49da4f8-d67b-52b9-9079-cc91156902b1','b2eca2c3-0075-5a7a-a025-247d375c6db4','Provide endorsed attendance documentation',4,'published'),
('9000d8d0-d766-55e3-916b-587aff71d329','b2eca2c3-0075-5a7a-a025-247d375c6db4','Supervisor evaluation and departmental report assessment',5,'published'),
('a457dee0-f228-553b-9f6e-8a902e68f5ce','b2eca2c3-0075-5a7a-a025-247d375c6db4','15–20 minute presentation',6,'published')
ON CONFLICT(id) DO NOTHING;
