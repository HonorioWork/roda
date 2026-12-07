const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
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
const betaOrigin=process.env.RODA_BETA_WEB_URL ? new URL(process.env.RODA_BETA_WEB_URL) : null;
if(betaOrigin&&(betaOrigin.protocol!=='https:'||betaOrigin.username||betaOrigin.password||
 betaOrigin.pathname!=='/'||betaOrigin.search||betaOrigin.hash||
 !/^[a-z0-9.-]+$/.test(betaOrigin.hostname)||betaOrigin.origin===url.origin||
 betaOrigin.hostname==='honoriowork.github.io')){
 throw new Error('Informe uma origem HTTPS exclusiva para a interface Beta.');
}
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
if(betaOrigin){
 const profile=createHash('sha256').update(betaOrigin.origin).digest('hex').slice(0,12);
 const launch=[
  '@echo off',
  'setlocal',
  'set "edge=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
  'if not exist "%edge%" set "edge=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
  'if not exist "%edge%" (',
  '  echo Microsoft Edge indisponivel. Abra '+betaOrigin.origin+' no navegador.',
  '  pause',
  '  exit /b 1',
  ')',
  'start "" "%edge%" --app="'+betaOrigin.origin+'" "--user-data-dir=%LOCALAPPDATA%\\RodaBeta\\'+profile+'"'
 ].join('\r\n');
 fs.writeFileSync(path.join(output,'Abrir-Roda-Beta.cmd'),launch+'\r\n');
}
console.log(output);
