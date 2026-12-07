const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const match=html.match(/const CFG=\{URL:"([^"]+)",KEY:"([^"]+)"\};/);
if(!match)throw new Error('Configuração padrão não encontrada.');
const url=new URL(process.env.RODA_TEST_SUPABASE_URL||'invalid:');
const key=process.env.RODA_TEST_SUPABASE_KEY||'';
if(url.origin===new URL(match[1]).origin||key===match[2])throw new Error('Use um projeto Supabase isolado da produção do Roda.');
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash){
 throw new Error('Informe a origem HTTPS do Supabase de teste.');
}
const jwtRole=()=>{
 try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role}catch{return null}
};
if(!/^sb_publishable_[\w-]+$/.test(key)&&jwtRole()!=='anon')throw new Error('Use apenas a chave pública publishable ou anon.');
const target=path.join(root,'bin');
fs.mkdirSync(target,{recursive:true});
const output=fs.mkdtempSync(path.join(target,'roda-teste-'));
const config=JSON.stringify({URL:url.origin,KEY:key}).replace(/</g,'\\u003c');
const testHtml=html.replace(match[0],'const CFG='+config+';')
 .replace('<title>Roda</title>','<title>Roda — teste isolado</title>')
 .replace('</head>','<style>#install-app,#install-auth,#windows-download,.download-more{display:none!important}</style></head>')
 .replace("navigator.serviceWorker.register('./sw.js').catch(()=>{})","Promise.resolve()");
fs.writeFileSync(path.join(output,'index.html'),testHtml);
for(const file of ['assets','icons','manifest.webmanifest'])fs.cpSync(path.join(root,file),path.join(output,file),{recursive:true});
fs.copyFileSync(path.join(root,'docs','ROTEIRO_CHAMADAS.md'),path.join(output,'ROTEIRO_CHAMADAS.md'));
console.log(output);
