const fs = require('node:fs');
const path = require('node:path');

async function checkPublished(file, request = fetch) {
 const expected = JSON.parse(fs.readFileSync(file, 'utf8'));
 if (!expected.web) throw new Error('Gere o pacote com RODA_BETA_WEB_URL antes de verificar a publicação.');
 const web = new URL(expected.web);
 const supabase = new URL(expected.supabase);
 if ([web,supabase].some(url=>url.protocol!=='https:'||url.origin!==url.href.slice(0,-1)||url.username||url.password) ||
     web.hostname==='honoriowork.github.io' || web.origin===supabase.origin) {
  throw new Error('O pacote precisa apontar para duas origens HTTPS isoladas.');
 }
 const fixture = JSON.parse(fs.readFileSync(path.join(path.dirname(file),'web','roda-beta.json'),'utf8'));
 if (fixture.build!==expected.build || fixture.supabase!==supabase.origin) throw new Error('O manifesto do pacote local não confere.');
 const options={cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)};
 const [manifest,home] = await Promise.all([
  request(new URL('/roda-beta.json',web),options),request(web,options)
 ]);
 if (!manifest.ok || !home.ok) throw new Error('A publicação não apresentou o manifesto e a página do Beta.');
 const remote=await manifest.json();
 if (remote.build!==expected.build || remote.supabase!==supabase.origin) {
  throw new Error('A publicação aponta para outra versão ou outro projeto Supabase.');
 }
 const installed=await home.text();
 const config=installed.match(/const CFG=(\{"URL":"[^"]+","KEY":"[^"]+"\});/);
 if (!config || JSON.parse(config[1]).URL!==supabase.origin || !installed.includes('Roda — teste isolado')) {
  throw new Error('A página publicada não está usando o projeto Supabase deste pacote.');
 }
 console.log('Página e manifesto publicados conferem com o pacote local. Autenticação e voz devem ser testadas com as duas contas.');
}
if(require.main===module){
 const file=process.argv[2];
 if(!file){console.error('Informe o arquivo pacote-beta.json.');process.exitCode=1}
 else checkPublished(file).catch(error=>{console.error(error.message);process.exitCode=1});
}
module.exports={checkPublished};
