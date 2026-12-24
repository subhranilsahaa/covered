// Covered discussion spaces, not external communities or uploads.
export const discussionTopics=[
 {id:'general',label:'General',description:'Student discussions'},
 {id:'study-help',label:'Study help',description:'Ask for help with coursework'},
 {id:'resources',label:'Resources',description:'Share helpful academic links'},
 {id:'exams',label:'Exams',description:'Preparation and assessment discussion'},
 {id:'campus',label:'Campus life',description:'College and student life'},
 {id:'career',label:'Careers',description:'Projects, skills and opportunities'},
 {id:'milestones',label:'Milestones',description:'Verified study achievements'}
];
export const topicIds=discussionTopics.map(t=>t.id);
export const topicLabel=id=>discussionTopics.find(t=>t.id===id)?.label||'General';
