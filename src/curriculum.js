// MAKAUT 2026–27, Semester I. Group assignments from Part III, pages 7–8.
export const REGULATION='2026–27';
export const COMMON='MAKAUT Common', GROUP_A='MAKAUT Group A', GROUP_B='MAKAUT Group B';
export const CALCUTTA='University of Calcutta', JADAVPUR='Jadavpur University', CU_COMMON='CU Chemical Technology Common', CU_REG='2019–20', JU_REG='Supplied syllabus', JU_ME_REG='2025';
export const universities=['MAKAUT',CALCUTTA,JADAVPUR];
export const curriculumGroups=[COMMON,GROUP_A,GROUP_B,CU_COMMON];
const a=[
 ['CSE','Computer Science & Engineering'],['CSE (AI & ML)','Computer Science & Engineering (Artificial Intelligence and Machine Learning)'],
 ['CSBS','Computer Science and Business System'],['CSE (Data Science)','Computer Science & Engineering (Data Science)'],
 ['CSE (Cyber Security)','Computer Science & Engineering (Cyber Security)'],['CSE (IoT)','Computer Science & Engineering (Internet of Things)'],
 ['CSE (AI)','Computer Science & Engineering (Artificial Intelligence)'],['CSE (IoT & Cyber Security)','Computer Science & Engineering (IoT and Cyber Security including Blockchain Technology)'],
 ['CSD','Computer Science & Design'],['CSIT','Computer Science and Information Technology'],
 ['ECS','Electronics and Computer Science'],['EC Engineering','Electrical & Computer Engineering'],
 ['AI & ML','Artificial Intelligence and Machine Learning'],['AI & Data Science','Artificial Intelligence and Data Science'],['AI','Artificial Intelligence']
];
const b=[
 ['ECE','Electronics & Communications Engineering'],['EE','Electrical Engineering'],['ME','Mechanical Engineering'],
 ['CE','Civil Engineering'],['IT','Information Technology'],['EEE','Electrical & Electronics Engineering'],
 ['Textile Technology','Textile Technology'],['AEIE','Applied Electronics & Instrumentation Engineering'],
 ['Food Technology','Food Technology'],['Apparel & Production Management','Apparel & Production Management'],
 ['Civil & Environmental Engineering','Civil & Environmental Engineering'],['Biomedical Engineering','Biomedical Engineering'],
 ['Chemical Engineering','Chemical Engineering'],['Leather Technology','Leather Technology'],['Automobile Engineering','Automobile Engineering']
];
export const programs=[...a.map(([id,label])=>({id,label,group:GROUP_A,university:'MAKAUT'})),...b.map(([id,label])=>({id,label,group:GROUP_B,university:'MAKAUT'})),
 ...['Chemical Technology','Chemical Technology (Ceramic Engineering)','Chemical Technology (Oil Technology)','Chemical Technology (Petrochemicals & Petroleum Refinery)','Chemical Technology (Pharmaceutical & Fine Chemicals)'].map(id=>({id,label:id,group:CU_COMMON,university:CALCUTTA})),
 {id:'Construction Engineering',label:'Construction Engineering',university:JADAVPUR},
 {id:'Mechanical Engineering',label:'Mechanical Engineering',university:JADAVPUR,regulation:JU_ME_REG}].sort((a,b)=>a.label.localeCompare(b.label));
export const programFor=id=>programs.find(p=>p.id===id);
export const regulationFor=(university,stream)=>university===CALCUTTA?CU_REG:university===JADAVPUR?(programFor(stream)?.regulation||JU_REG):REGULATION;
export const programIds=programs.map(p=>p.id);
export const catalogStream=(value,stream,university,regulation,semester)=>{
  const p=programFor(stream);
  if(p&&p.university!==university)return false;
  if(value===stream)return true;
  if(university===CALCUTTA&&regulation===CU_REG&&p?.group===CU_COMMON)return value===CU_COMMON;
  return university==='MAKAUT'&&regulation===REGULATION&&semester===1&&!!p&&(value===COMMON||value===p.group);
};
export const isGroup=id=>curriculumGroups.includes(id);
