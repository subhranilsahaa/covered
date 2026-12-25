-- Generated from the supplied university syllabus PDF. Stable, additive IDs; no student records are changed.
-- statement
INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES
('Jadavpur University','Supplied syllabus','Construction Engineering',4,'published')
ON CONFLICT(university,regulation,stream,semester) DO NOTHING;
-- statement
INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status,credits,course_type,option_group) VALUES
('cc3761c6-74fc-5364-99b9-1f1564ca4bbd',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=4),'Theory of Structure-II','UG/CNE/PC/TP/221','#a5dcca',0,'published',4.0,'Theory & practical',NULL),
('6b9dc95f-a7c9-5d4d-84bd-e35e8ad8c7fe',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=4),'Design of Structure-I (Steel)','UG/CNE/PC/TP/222','#e7afee',1,'published',5.0,'Theory & practical',NULL),
('4eb2e104-5b1e-54d3-8ce7-2b91ae01914b',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=4),'Soil Mechanics-II','UG/CNE/PC/TP/223','#e7bd76',2,'published',5.0,'Theory & practical',NULL),
('14f09b1b-7af6-5f2a-8812-560efb074e2b',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=4),'Environmental Engineering and Management','UG/CNE/HS/T/224','#b5b6f3',3,'published',3.0,'Theory',NULL)
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.modules(id,subject_id,name,position,status) VALUES
('d087f2dc-c920-5da9-9043-b9cb08d7b2ba','cc3761c6-74fc-5364-99b9-1f1564ca4bbd','Syllabus',0,'published'),
('6a775f19-698e-5497-a102-c0f7e535ba6f','6b9dc95f-a7c9-5d4d-84bd-e35e8ad8c7fe','Syllabus',0,'published'),
('82ff7d6e-2a95-5f65-b1f1-fa18452e1178','6b9dc95f-a7c9-5d4d-84bd-e35e8ad8c7fe','STRUCTURAL DESIGN SESSIONAL (STEEL)',1,'published'),
('2d63c812-dacd-5604-bf8c-71baefbf6364','4eb2e104-5b1e-54d3-8ce7-2b91ae01914b','Syllabus',0,'published'),
('eb1b075b-1a81-55fd-b5ee-74862813725c','4eb2e104-5b1e-54d3-8ce7-2b91ae01914b','Laboratory experiments · Part 1',1,'published'),
('3999f892-d37e-5cf1-b3e3-07eed121fbfa','4eb2e104-5b1e-54d3-8ce7-2b91ae01914b','Laboratory experiments · Part 2',2,'published'),
('413b8f09-a3e2-59ca-a985-f20cda08f01f','14f09b1b-7af6-5f2a-8812-560efb074e2b','Syllabus',0,'published')
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.topics(id,module_id,name,position,status) VALUES
('01899947-17b4-5a7a-a2f8-61acd78bd357','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Indeterminate structures: Advantage of Indeterminate structures, compatibility equations.',0,'published'),
('81a9e546-5fb6-59f7-a2aa-d743c05275ff','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Slope deflection method - Derivation of the method, Solution of different continuous beams and frame problems by slope deflection method',1,'published'),
('bca0c5b0-3b55-5c1f-9ef0-7a2ea1445043','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Consideration of support settlements, Sway of frame.',2,'published'),
('6588a4ed-91e9-5a79-9171-fb3812f0947e','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Moment distribution method - Derivation of the method, Solution of different continuous beams and frame problems.',3,'published'),
('065ee13a-fb63-586b-ae92-22ae6fd583bc','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Matrix method of analysis, Derivation of the elemental stiffness matrix, transformation matrix and global stiffness matrix.',4,'published'),
('c0f3f18e-a43f-5a42-9cbd-603078d1a017','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Solution of truss problems by matrix method of analysis, Computation of member forces by matrix method, Introduction to finite element method.',5,'published'),
('1cb25f6f-f2d2-50c0-9a04-d33957e7c6a7','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Demonstration of the method by hand computation compatible with the process by standard structural analysis computer software.',6,'published'),
('84f62c00-6ce5-5c51-82c1-8674308b630c','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Influence lines for determinate structures, application of rolling loads.',7,'published'),
('50bf500a-bbb2-5ff0-859c-5de45d670fcf','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Influence lines for indeterminate structures: Muller-Breslau’s principle, Computation of different problems of influenced lines.',8,'published'),
('3e07b353-11bd-5e03-8345-89ad19cf2da5','d087f2dc-c920-5da9-9043-b9cb08d7b2ba','Two hinged arches.',9,'published'),
('02f507ba-78dc-5158-b19b-219d2ce739f7','6a775f19-698e-5497-a102-c0f7e535ba6f','Design of steel structure - General consideration, advantages and disadvantage of steel structure.',0,'published'),
('f58fb9c0-8ce6-5b20-8c6e-8ce0ff8a3d4a','6a775f19-698e-5497-a102-c0f7e535ba6f','Rolled steel sections.',1,'published'),
('58c67d02-64c2-5c15-b1e5-128e62982173','6a775f19-698e-5497-a102-c0f7e535ba6f','Working stress and Limit state design concepts',2,'published'),
('07716764-de8c-5e2d-94ec-cb9d0da367e3','6a775f19-698e-5497-a102-c0f7e535ba6f','Design of tension and compression members, beams and beam- columns, column bases.',3,'published'),
('cc83b1b7-281c-5f4c-88df-163d24070ab2','6a775f19-698e-5497-a102-c0f7e535ba6f','Design of connections - riveted, bolted and welded connection, eccentric and moment connections, beam-column connections',4,'published'),
('a05bf822-516d-5a23-8965-60ac190c4660','6a775f19-698e-5497-a102-c0f7e535ba6f','Plate girders and trusses',5,'published'),
('7204c01e-6896-5867-bafd-a14a58b426f0','6a775f19-698e-5497-a102-c0f7e535ba6f','Plastic analysis of beams and frames.',6,'published'),
('dcdb4ba4-d639-5ac5-9d2c-e025020b8a53','6a775f19-698e-5497-a102-c0f7e535ba6f','Use of IS codes',7,'published'),
('6fdb49de-c241-5d62-90a7-e2a3f3ce1bf2','82ff7d6e-2a95-5f65-b1f1-fa18452e1178','Analysis and design of a Factory Work shop Building including preparation of design drawing.',0,'published'),
('1a89941b-f9c0-5c65-9a7d-e7a3a365538b','2d63c812-dacd-5604-bf8c-71baefbf6364','Sub-soil investigation: definition, different activities involved, Reconnaissance, Methods of boring and drilling',0,'published'),
('429dd3b9-dded-54bc-ae62-c56ca3a2e6e0','2d63c812-dacd-5604-bf8c-71baefbf6364','Collection of disturbed and undisturbed samples, Field tests like Standard Penetration Test, Plate load test, Cone Penetration test',1,'published'),
('00b2545a-23ed-5b9d-ab23-5add796077a0','2d63c812-dacd-5604-bf8c-71baefbf6364','Dilatometer test etc.',2,'published'),
('0f3abcbe-550c-5915-8cff-268b35461be0','2d63c812-dacd-5604-bf8c-71baefbf6364','Preparation of soil investigation report, Planning of soil investigation work.',3,'published'),
('abbd2bec-ef9f-5372-aa99-73c258e7633e','2d63c812-dacd-5604-bf8c-71baefbf6364','Stability of slopes - finite and infinite slopes, method of slices and Bishop’s method, Taylor’s stability chart',4,'published'),
('90d12dd6-a98c-5e9c-acf7-deab2cbadf5f','2d63c812-dacd-5604-bf8c-71baefbf6364','Earth pressure theories, Earth pressure at rest, active and passive earth pressure, Rankine and Coulomb''s theory of earth pressure',5,'published'),
('602193f8-dad5-5e90-b528-e16f7a03e762','2d63c812-dacd-5604-bf8c-71baefbf6364','Culmann''s graphical construction, estimation of lateral earth pressure for point load, line load, strip load.',6,'published'),
('28b15ae7-c738-5c30-8195-8dcb3103be6b','2d63c812-dacd-5604-bf8c-71baefbf6364','Seepage: Laplace''s equation, Construction and properties of flow nets.',7,'published'),
('a2442a23-3ecc-5254-8db6-232a56dc39d7','2d63c812-dacd-5604-bf8c-71baefbf6364','Construction of phreatic line through earth dam.',8,'published'),
('a06822b5-124c-5071-930d-2102f428191a','2d63c812-dacd-5604-bf8c-71baefbf6364','Case studies on failure of slopes and earth dam due to seepage.',9,'published'),
('a5893979-ae8e-5eb2-a61d-956cf12621cb','eb1b075b-1a81-55fd-b5ee-74862813725c','A course of laboratory experiments in soil mechanics.',0,'published'),
('b54f9ad8-9494-56d6-a556-ce5d25e0ef1d','eb1b075b-1a81-55fd-b5ee-74862813725c','The list of experiments are as follows.',1,'published'),
('a0a46929-0a01-53c9-839d-72888af565bc','eb1b075b-1a81-55fd-b5ee-74862813725c','Visual identification',2,'published'),
('d01cf8f1-a1b7-5a36-b6b5-f32db97fc485','eb1b075b-1a81-55fd-b5ee-74862813725c','Sieve analysis',3,'published'),
('bb37562d-7e53-5481-b6a8-9ca0fdf9edfc','eb1b075b-1a81-55fd-b5ee-74862813725c','Hydrometer analysis',4,'published'),
('79ca98f0-dda1-5e21-8709-ad029068e3d4','eb1b075b-1a81-55fd-b5ee-74862813725c','Specific gravity',5,'published'),
('9a346c07-ab71-5cc0-a084-dce4c5bd8aed','eb1b075b-1a81-55fd-b5ee-74862813725c','Moisture content',6,'published'),
('53d3bf18-19d7-5bba-828c-bf1cee8eca66','eb1b075b-1a81-55fd-b5ee-74862813725c','Bulk and Dry density',7,'published'),
('fb7abc0c-7a8e-56a4-bf1d-f9702361a139','eb1b075b-1a81-55fd-b5ee-74862813725c','Liquid Limit, Plastic Limit & Shrinkage Limit',8,'published'),
('9438bbf9-164c-5331-ba98-6d706b03e2bb','eb1b075b-1a81-55fd-b5ee-74862813725c','Consolidation test',9,'published'),
('a7bbe4ce-26f4-5bfe-a652-f6681887c557','eb1b075b-1a81-55fd-b5ee-74862813725c','Unconfined compression test',10,'published'),
('df5a4351-dcc8-59b8-a4cc-62d052ebe22e','eb1b075b-1a81-55fd-b5ee-74862813725c','Undrained triaxial test',11,'published'),
('696c6034-84b3-564a-a4ee-65b99abd0779','3999f892-d37e-5cf1-b3e3-07eed121fbfa','Direct shear test',0,'published'),
('fba644b4-aef0-510d-ba35-6c195c12aecd','3999f892-d37e-5cf1-b3e3-07eed121fbfa','Standard Proctor''s Compaction test',1,'published'),
('287811d2-63d9-5840-be4a-5038aab9129c','3999f892-d37e-5cf1-b3e3-07eed121fbfa','Modified Proctor''s compaction test',2,'published'),
('47359f52-db67-5c35-a73d-b17f3410d42a','3999f892-d37e-5cf1-b3e3-07eed121fbfa','Constant head and Falling head permeability test',3,'published'),
('a398a4e0-a162-5cfb-8194-ca0520c8aba8','413b8f09-a3e2-59ca-a985-f20cda08f01f','Sanitary wastewater and stormwater run off, quantity estimate.',0,'published'),
('e0a0701d-a51b-5c2f-ac7f-1cde7ffb8485','413b8f09-a3e2-59ca-a985-f20cda08f01f','Sewerage systems and their design principles, sewer construction materials, sewer appurtenances, estimating design sewerage discharge',1,'published'),
('c4b12a67-7535-5f10-ab77-7f3febe763e1','413b8f09-a3e2-59ca-a985-f20cda08f01f','design period & future forecast, estimating peak drainage discharge, hydraulic design of sewer system.',2,'published'),
('7c1c0e97-5d5d-5b49-9732-e81638ce6f48','413b8f09-a3e2-59ca-a985-f20cda08f01f','Characteristics of domestic wastewater.',3,'published'),
('ad28cf54-6ff6-5f19-8b9a-d62739b99dfd','413b8f09-a3e2-59ca-a985-f20cda08f01f','Quality & Characteristics of sanitary sewage and storm water runoff, typical flow sheet for primary and secondary treatment',4,'published'),
('01cd8d15-e281-5898-b828-5d8e18aa8e06','413b8f09-a3e2-59ca-a985-f20cda08f01f','design principles for screen.',5,'published'),
('8538da30-afe6-5fcd-9466-131fb8254fb5','413b8f09-a3e2-59ca-a985-f20cda08f01f','Conventional methods of wastewater treatment like sedimentation, coagulation, flocculation, grit removal, bio-filter',6,'published'),
('42049509-9c84-519c-8e76-4bac6692f2ef','413b8f09-a3e2-59ca-a985-f20cda08f01f','activated sludge process, trickling filter and septic tank',7,'published'),
('f3680a6a-edb1-5341-923e-90935321f3a3','413b8f09-a3e2-59ca-a985-f20cda08f01f','elements of rural sanitation.',8,'published')
ON CONFLICT(id) DO NOTHING;
