-- Generated from the supplied university syllabus PDF. Stable, additive IDs; no student records are changed.
-- statement
INSERT INTO covered.curricula(university,regulation,stream,semester,status) VALUES
('Jadavpur University','Supplied syllabus','Construction Engineering',5,'published')
ON CONFLICT(university,regulation,stream,semester) DO NOTHING;
-- statement
INSERT INTO covered.subjects(id,curriculum_id,name,code,color,position,status,credits,course_type,option_group) VALUES
('99389127-1e8b-513f-97c9-bd6583e3c4f9',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Design of Structure-II (Concrete)','UG/CNE/PC/TP/311','#a5dcca',0,'published',5.0,'Theory & practical',NULL),
('3d5bef96-393e-52b1-8f4a-7a728e02ee13',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Foundation Engineering','UG/CNE/PC/T/312','#e7afee',1,'published',3.0,'Theory',NULL),
('aba39196-2a65-550c-8fe2-a04c54f94a04',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Water Resources & Irrigation Engg','UG/CNE/PE/T/313A','#e7bd76',2,'published',3.0,'Theory','313'),
('2c0d36ad-9573-58d5-b841-da2dd8c77adc',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Fabrication Technology','UG/CNE/PE/T/313B','#b5b6f3',3,'published',3.0,'Theory','313'),
('4407315d-8030-5623-b2e0-31174c9d7573',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Pre-cast & Pre-stressed Concrete','UG/CNE/PC/T/314','#95d9aa',4,'published',3.0,'Theory',NULL),
('ee0dbd4a-f6a0-5ee9-9896-aac2e8e089c1',(SELECT id FROM covered.curricula WHERE university='Jadavpur University' AND regulation='Supplied syllabus' AND stream='Construction Engineering' AND semester=5),'Construction Management-II','UG/CNE/HS/T/315','#ffce77',5,'published',3.0,'Theory',NULL)
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.modules(id,subject_id,name,position,status) VALUES
('d7ce0e56-7909-564b-a7dd-622c72bf7ffc','99389127-1e8b-513f-97c9-bd6583e3c4f9','Syllabus',0,'published'),
('3b180b1b-8e54-5e9d-b7b8-afe9cab0ce5e','99389127-1e8b-513f-97c9-bd6583e3c4f9','STRUCTURAL DESIGN SESSIONAL (CONCRETE)',1,'published'),
('2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','3d5bef96-393e-52b1-8f4a-7a728e02ee13','Syllabus',0,'published'),
('702398ae-d4f4-5481-ae04-a93dd282e931','aba39196-2a65-550c-8fe2-a04c54f94a04','Syllabus',0,'published'),
('5b3afa61-0869-5d34-bac3-8cc218cb1419','2c0d36ad-9573-58d5-b841-da2dd8c77adc','Syllabus',0,'published'),
('45a5a3b5-2103-50ed-bc70-e02ef917bf6e','4407315d-8030-5623-b2e0-31174c9d7573','Syllabus',0,'published'),
('82d1f18b-8fc0-5974-bf35-57e36efedee6','ee0dbd4a-f6a0-5ee9-9896-aac2e8e089c1','Syllabus',0,'published')
ON CONFLICT(id) DO NOTHING;
-- statement
INSERT INTO covered.topics(id,module_id,name,position,status) VALUES
('9c45a1ca-8d9a-5c02-90e7-093f584d355c','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Introduction: General principle and method of design.',0,'published'),
('3c78f370-15b9-5323-bf3f-d873cf7b86af','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Working stress method and Limit state method of design. IS codal stipulations Design of Reinforced concrete slab and detailing of reinforcement.',1,'published'),
('9bc00baa-66db-5595-b618-061d8c63b8a2','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Design of rectangular and flanged beams.',2,'published'),
('cbceab47-6b1c-544e-969c-a70e8ab924c3','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Design of columns, Significance and design of Beam-Column problems.',3,'published'),
('10468003-1042-5dd3-9f00-7c482fcda69f','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Design of footing: Isolated footings, Combined footing.',4,'published'),
('aac5db57-12d8-5fe4-bb58-31e689e7e310','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Design of Retaining structures.',5,'published'),
('66cc4981-e478-55c8-8ed3-76489c524078','d7ce0e56-7909-564b-a7dd-622c72bf7ffc','Flat slab design consideration, Concentrated load on slab.',6,'published'),
('77255ada-8668-5159-acf3-a839123f18ff','3b180b1b-8e54-5e9d-b7b8-afe9cab0ce5e','Analysis and design of a multi-storied residential building considering dead load and live load and preparation of general arrangement and',0,'published'),
('b00e7f7e-5348-5d4f-9627-3ff09595911f','3b180b1b-8e54-5e9d-b7b8-afe9cab0ce5e','reinforcement drawing.',1,'published'),
('7bd33d64-d03e-5403-8888-bb1b9a4fff4a','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Analysis of bearing capacity and settlement of foundation from mechanistic approach.',0,'published'),
('1831aff6-bc98-5d5c-a9b0-11b96c08ae53','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Immediate and Long-term settlement.',1,'published'),
('fa8abd29-35bd-5052-a4ee-b54313370941','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Total and differential settlement.',2,'published'),
('2108be65-aea8-5d4a-af5f-8d0bacf68b00','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Types of foundations -shallow and deep foundation.',3,'published'),
('20e0d636-889f-5e51-8686-36bf2b6a36fe','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Shallow foundations - depth of foundation, isolated footings, strip foundation, raft and basements, combined footings.',4,'published'),
('bf07305c-6eb9-53bd-aec3-fcf8acde2a6b','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Empirical relationship for determination of bearing capacity and settlement from field test data.',5,'published'),
('eb0cb244-a287-54c8-a23f-8495e9e13135','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Selection of depth of foundation, bearing capacity and settlement.',6,'published'),
('f55b14a1-0f06-51fc-be99-b6d8e9bce847','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Deep foundations -Pile foundation: Classification of piles, construction techniques of different type of piles',7,'published'),
('a5918e73-9f4a-58dd-84c1-603634334fe7','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Static and dynamic formulae for determination of pile load capacity, Lateral load capacity, pile group capacity, settlement of pile groups',8,'published'),
('67ac4b15-5c01-5f88-9e31-1af492e9b44c','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Pile load test, Negative skin friction, pile caps.',9,'published'),
('494cf586-38c1-5834-88cc-1178fd27e7d5','2fc59ec6-f6c5-567e-97f4-0225b1e2a18d','Cassion /Well: Types of well, Sinking of wells, Tilt and Shift of well and their rectification, Calculation of scour depth.',10,'published'),
('a7ad46c6-1bad-537c-bd6e-2543e4c09474','702398ae-d4f4-5481-ae04-a93dd282e931','Water uses: Quantity, requirements, potable water quality.',0,'published'),
('ab530b53-0a89-539e-9d3a-cdebc109ce20','702398ae-d4f4-5481-ae04-a93dd282e931','Source of water, development of surface sources, reservoir volume, transmission of water.',1,'published'),
('fc0ecf5a-eb09-53a2-91ea-cb62a485f827','702398ae-d4f4-5481-ae04-a93dd282e931','Water distribution system including typical flow sheet.',2,'published'),
('9412f2d1-5fc3-52e8-a2ba-6efc327482d6','702398ae-d4f4-5481-ae04-a93dd282e931','Treatment of water- typical flowsheets for surface and underground sources, sedimentation, coagulation, flocculation, filtration',3,'published'),
('30442a3c-808d-5f7e-a11e-4dddb15b2a5a','702398ae-d4f4-5481-ae04-a93dd282e931','disinfections, hardness and chemical softening.',4,'published'),
('0e9c9c71-2757-5227-862a-ffe7106864d6','702398ae-d4f4-5481-ae04-a93dd282e931','Sedimentation and ion-exchange, elements of rural water supply.',5,'published'),
('65837268-afac-5a99-bbcc-4ab8776f61d0','702398ae-d4f4-5481-ae04-a93dd282e931','Role of Hydrology in engineering.',6,'published'),
('3cdddee7-09b1-5a81-bb28-9aa9d9c5bf58','702398ae-d4f4-5481-ae04-a93dd282e931','Hydrologic cycle-Precipitation, Infiltration capacity curve, Missing rainfall data, Mean rainfall over a drainage basin, Windex and ᴓ index',7,'published'),
('756d3d9b-f0c7-566e-beaa-0524413120d0','702398ae-d4f4-5481-ae04-a93dd282e931','Water stage and measurement, Stream flow measurement.',8,'published'),
('4d71a8c8-994f-5450-b946-b070aa867e6c','702398ae-d4f4-5481-ae04-a93dd282e931','Stage-discharge relationship and its significance, Components of runoff, Hydrograph.',9,'published'),
('6b94da7c-ce2f-5a4f-aa70-ed7612cb9de8','702398ae-d4f4-5481-ae04-a93dd282e931','Types of Irrigation systems and their detailed descriptions, soil water crop relationship, types of soil, water requirement of crops',10,'published'),
('c896148a-40b9-598e-8219-671082cb0a97','702398ae-d4f4-5481-ae04-a93dd282e931','Delta and Base Period, Duty.',11,'published'),
('6b069dd6-5449-527e-98cd-b4046863cb8a','702398ae-d4f4-5481-ae04-a93dd282e931','Classification of river, River regime theory, river training works.',12,'published'),
('798e9c83-e7b9-5e62-9776-5b3431883b65','702398ae-d4f4-5481-ae04-a93dd282e931','Irrigation canals: design principles of irrigation canals.',13,'published'),
('6b51a396-ebca-5eb0-a5ab-41969faf719a','5b3afa61-0869-5d34-bac3-8cc218cb1419','Introduction: Fabrication, Erection and Alignment.',0,'published'),
('b512f3ae-2964-569f-b864-6c9358895c16','5b3afa61-0869-5d34-bac3-8cc218cb1419','Importance of fabrication technology.',1,'published'),
('0e64f014-3e8f-506d-8954-d2b36284b707','5b3afa61-0869-5d34-bac3-8cc218cb1419','Fabrication procedure, Shop and site fabrication, sequence of activities: surface cleaning, cutting and machining, punching and drilling',2,'published'),
('0f48fe4b-1f50-5612-8593-4b9d1a61870b','5b3afa61-0869-5d34-bac3-8cc218cb1419','straightening, fitting and reaming.',3,'published'),
('1a083976-e61c-54be-a06b-5bc40ed2ddcb','5b3afa61-0869-5d34-bac3-8cc218cb1419','Fastening: riveting, bolting, welding.',4,'published'),
('9a937e7b-7faa-51a5-8d0e-e6ccdc36bb36','5b3afa61-0869-5d34-bac3-8cc218cb1419','Welding Technology: Weldability, Different processes of weld, Fillet and Butt weld, Weld defects and acceptance criterion',5,'published'),
('83e2f6c5-7806-5493-bfe1-636676d2537b','5b3afa61-0869-5d34-bac3-8cc218cb1419','Residual stress and distortion, Inspection & quality control of welding, Non-destructive test, radiographic and ultrasonic testing of welds.',6,'published'),
('16194fae-bdb8-57e3-83c0-0062f90d3115','5b3afa61-0869-5d34-bac3-8cc218cb1419','Erection planning, Treatment against corrosion.',7,'published'),
('14425a21-e0ee-5c23-a488-3d74d9f024a0','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Precast concrete: Advantages and Limitations, different types of pre-cast elements, Joints and connections of pre-cast elements',0,'published'),
('f9879e6c-a3af-5224-8217-a609b8bb2853','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','composite elements.',1,'published'),
('b58869ac-b14e-55cd-a09c-18b6a8cf1a71','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Pre-stressed concrete: Principle of pre-stressing, methods of pre-stressing, partial pre-stressing, two way pre-stressing',2,'published'),
('ba6c8d39-5d00-59f3-aaa1-03a0e37ed835','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','circular pre-stressing.',3,'published'),
('b738028f-c35f-566d-bfac-2fe81ca70268','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Pre-stress losses: slip, shrinkage, creep, relaxation, elastic shortening of concrete.',4,'published'),
('c075514e-c748-57b3-b7e2-7e6581bc2da0','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Evaluation of extreme fibre stresses at different stages of pre-stressing.',5,'published'),
('5e526fc9-1e64-5456-8263-a3ba5748d68b','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Lever Arm Concept: Pressure line and cable profile of pre-stressing, efficiency of pre-stressed section, Anchorage zone stresses.',6,'published'),
('17f9330a-e1c9-54c3-b47a-08e59026ae99','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Design of pre-stressed beams.',7,'published'),
('0d24c0a7-9810-5f7f-8d01-e74c92bd16db','45a5a3b5-2103-50ed-bc70-e02ef917bf6e','Composite construction with pre-stressing.',8,'published'),
('92158125-8f8b-53e6-b2f7-b2c649dd36fa','82d1f18b-8fc0-5974-bf35-57e36efedee6','Construction Infrastructure: power, water, access, housing, security, storage, plant, maintenance, communication, welfare.',0,'published'),
('f8b77aa5-4a14-54b9-b83b-dbbfce0485c2','82d1f18b-8fc0-5974-bf35-57e36efedee6','Enabling Works: Progress control, safety and Quality control, Planning and Scheduling like Gantt chart, Milestone chart, PERT and CPM.',1,'published'),
('d1acf66d-019e-5106-9eb0-aadb5ca18fe4','82d1f18b-8fc0-5974-bf35-57e36efedee6','Construction sustainability, Monitoring and updating, Material procurement, storage and inventory control, Elements of accounting.',2,'published'),
('a6dea727-ad39-5c55-9e48-d117997cefbc','82d1f18b-8fc0-5974-bf35-57e36efedee6','Labour management: Basic concepts in law, construction Acts like Contract Labour, Payment of Wages, Minimum Wages, Workman''s Compensation',3,'published'),
('99455552-2e7c-5326-b825-bc19a4e547e3','82d1f18b-8fc0-5974-bf35-57e36efedee6','Interstate Labour, Trade Union, Industrial Disputes etc.',4,'published')
ON CONFLICT(id) DO NOTHING;
