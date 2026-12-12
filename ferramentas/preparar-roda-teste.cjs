const fs=require('node:fs');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const match=html.match(/const CFG=\{URL:"([^"]+)",KEY:"([^"]+)"\};/);
if(!match)throw new Error('Configuração padrão não encontrada.');
const url=new URL(process.env.RODA_TEST_SUPABASE_URL||'invalid:');
const key=process.env.RODA_TEST_SUPABASE_KEY||'';
if(url.origin===new URL(match[1]).origin||key===match[2])throw new Error('Use um projeto Supabase isolado da produção.');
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
const web=path.join(output,'web');
const setup=path.join(output,'configuracao');
fs.mkdirSync(web);
fs.mkdirSync(setup);
const build=randomUUID();
const config=JSON.stringify({URL:url.origin,KEY:key}).replace(/</g,'\\u003c');
const testHtml=html.replace(match[0],'const CFG='+config+';')
 .replace('<title>DISCÓRDIA</title>','<title>DISCÓRDIA Beta</title>')
 .replace('</head>','<style>#windows-download,.download-more{display:none!important}</style></head>');
fs.writeFileSync(path.join(web,'index.html'),testHtml);
for(const file of ['assets','icons','manifest.webmanifest','sw.js'])fs.cpSync(path.join(root,file),path.join(web,file),{recursive:true});
if(fs.existsSync(path.join(root,'.nojekyll')))fs.copyFileSync(path.join(root,'.nojekyll'),path.join(web,'.nojekyll'));
fs.copyFileSync(path.join(root,'docs','ROTEIRO_CHAMADAS.md'),path.join(output,'ROTEIRO_CHAMADAS.md'));
const migrationDir=path.join(root,'supabase','migrations');
const migrations=fs.readdirSync(migrationDir).filter(file=>/^\d+_.+\.sql$/.test(file)).sort();
if(!migrations.length)throw new Error('Migrações ausentes.');
const migrationSql=migrations.map(file=>{
 const sql=fs.readFileSync(path.join(migrationDir,file),'utf8').trim();
 // Preserve inner PL/pgSQL blocks and combine the explicit outer transaction wrappers.
 const body=/^begin;\s*$/im.test(sql)&&/\bcommit;$/i.test(sql)?
  sql.replace(/^begin;\s*$/im,'').replace(/\bcommit;$/i,''):sql;
 return '-- '+file+'\n'+body.trim();
});
const guard=[
 'begin;',
 'do $roda_beta$',
 'begin',
 " if to_regclass('public.profiles') is not null or to_regclass('public.servers') is not null then",
 "  raise exception 'Instale o RODA Beta somente em um projeto Supabase vazio.';",
 ' end if;',
 'end;',
 '$roda_beta$;'
].join('\n');
fs.writeFileSync(path.join(setup,'instalar-beta-vazio.sql'),
 [guard,...migrationSql,fs.readFileSync(path.join(root,'supabase','20261112_signup_invite_fallback.sql'),'utf8'),'commit;',''].join('\n\n'));
fs.copyFileSync(path.join(root,'supabase','functions','lk-token','index.ts'),path.join(setup,'lk-token.ts'));
fs.copyFileSync(path.join(root,'supabase','functions','invite-signup','index.ts'),path.join(setup,'invite-signup.ts'));
fs.writeFileSync(path.join(web,'roda-beta.json'),JSON.stringify({build,supabase:url.origin},null,2)+'\n');
fs.writeFileSync(path.join(output,'pacote-beta.json'),JSON.stringify({build,web:betaOrigin?.origin||null,supabase:url.origin},null,2)+'\n');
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
 fs.writeFileSync(path.join(output,'Abrir-Discordia-Beta.cmd'),launch+'\r\n');
}
console.log(output);
