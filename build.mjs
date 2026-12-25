import fs from 'node:fs';
const assets={};
for(const name of ['index.html','style.css','app.js','api-client.js','data.js','community.js','curriculum.js','semester-one.js','staff.js','community-topics.js','social.js','icons.js','appearance.js','backrow.svg'])assets['/'+name]={body:fs.readFileSync('src/'+name,'utf8'),type:name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.svg')?'image/svg+xml':'text/javascript; charset=utf-8'};
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
const code='const assets='+JSON.stringify(assets)+';\n'+fs.readFileSync('worker/index.js','utf8').replace("import {assets} from './assets.js';","");
fs.writeFileSync('dist/server/index.js',code);
if(fs.existsSync(".openai/hosting.json"))fs.copyFileSync(".openai/hosting.json","dist/.openai/hosting.json");
