import fs from 'node:fs/promises';
await fs.rm('web-dist',{recursive:true,force:true});
await fs.mkdir('web-dist',{recursive:true});
for(const name of ['index.html','style.css','app.js','api-client.js','data.js','community.js','curriculum.js','semester-one.js','staff.js','community-topics.js','social.js','icons.js','appearance.js','backrow.svg']){
  let content=await fs.readFile('src/'+name,'utf8');
  if(name==='index.html')content=content.replace('<head>','<head><meta name="covered-mode" content="production">');
  await fs.writeFile('web-dist/'+name,content);
}
await fs.writeFile('web-dist/_headers',`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.googleusercontent.com; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
`);
await fs.writeFile('web-dist/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
