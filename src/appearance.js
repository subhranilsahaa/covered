// Personal appearance is independent of the administrator's site-wide brand.
export const displayModes=[
 {id:'light',label:'Bright',bg:'#f7f9fc',panel:'#ffffff',ink:'#17212e'},
 {id:'dark',label:'Dark',bg:'#10121a',panel:'#181b25',ink:'#f5f5f7'},
 {id:'amoled',label:'AMOLED Black',bg:'#000000',panel:'#0b0b0d',ink:'#fafafa'}
];
export const colourThemes=[
 {id:'covered',label:'Covered',color:'#ff765d'},
 {id:'ocean',label:'Ocean',color:'#5da9ff'},
 {id:'emerald',label:'Emerald',color:'#4ed8a3'},
 {id:'violet',label:'Violet',color:'#b39aff'},
 {id:'rose',label:'Rose',color:'#ff8cbb'},
 {id:'amber',label:'Amber',color:'#fbbf52'},
 {id:'cyan',label:'Cyan',color:'#54d9e5'},
 {id:'monochrome',label:'Monochrome',color:'#c3c9d2'}
];
export const modeIds=displayModes.map(x=>x.id);
export const colourIds=colourThemes.map(x=>x.id);
const isHex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=rgb=>'#'+rgb.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v+(rgb(b)[i]-v)*t));
const luminance=c=>rgb(c).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
export const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
export function appearanceFor(modeId,colourId,brand){
 const mode=displayModes.find(x=>x.id===modeId)||displayModes[1];
 const theme=colourThemes.find(x=>x.id===colourId)||colourThemes[0];
 const base=theme.id==='covered'&&isHex(brand)?brand:theme.color;
 const against=mode.id==='light'?'#e9edf4':mode.id==='dark'?'#202431':'#121214';
 const end=mode.id==='light'?'#000000':'#ffffff';
 let accent=base;
 // Accent text should remain readable on the strongest normal surface.
 for(let i=1;contrast(accent,against)<4.5&&i<=100;i++)accent=mix(base,end,i/100);
 const onAccent=contrast(accent,'#ffffff')>=contrast(accent,'#101018')?'#ffffff':'#101018';
 const signature=theme.id==='covered'&&mode.id!=='amoled';
 return {mode,theme,accent,onAccent,base,
  hero:signature?'#e6edaf':mode.id==='amoled'?'#000000':mode.id==='light'?mix('#ffffff',base,.12):mix('#181b25',base,.12),
  heroRing:signature?'#c5d28d':mode.id==='amoled'?'#242428':mode.id==='light'?mix('#ffffff',base,.24):mix('#181b25',base,.26),
  heroInk:signature?'#20241d':mode.ink,heroAccent:signature?'#233d2a':accent,heroOnAccent:signature?'#f4f5de':onAccent};
}
