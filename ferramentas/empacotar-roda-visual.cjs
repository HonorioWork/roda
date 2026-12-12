const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const community=process.argv.includes('--comunidade');
const discordia=process.argv.includes('--discordia');
const tauri=process.argv.includes('--tauri');
const label=discordia?'DISCÓRDIA Beta · Demonstração local':community?'RODA — Comunidades':'RODA Black & Yellow 3.0';
const destination=path.join(root,'bin',tauri?'discordia-tauri':discordia?'discordia-beta-local':community?'roda-comunidade-local':'roda-black-yellow-3-local');
const web=path.join(destination,'web');
fs.mkdirSync(web,{recursive:true});
for(const directory of ['assets','icons'])fs.cpSync(path.join(root,directory),path.join(web,directory),{recursive:true});
for(const file of ['manifest.webmanifest'])fs.copyFileSync(path.join(root,file),path.join(web,file));
if(discordia){
 const folder=path.join(web,'downloads');
 fs.mkdirSync(folder,{recursive:true});
 const download=fs.readFileSync(path.join(root,'downloads','index.html'),'utf8')
  .replace('O instalador abre a versão online do DISCÓRDIA.','O instalador abre a demonstração local do DISCÓRDIA.');
 fs.writeFileSync(path.join(folder,'index.html'),download);
}
function isolateIndex(source){
 const index=(community?source.replace('<body>','<body data-community-preview>'):source)
 .replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/[^"]+"><\/script>/g,'')
 .replace(/^if\('serviceWorker' in navigator.*$/m,'')
 .replace(/const CFG=\{URL:"[^"]+",KEY:"[^"]+"\};/,'const CFG={URL:"https://roda-preview.example.invalid",KEY:"somente-previa"};')
 .replace(/<script>\r?\nconst CFG=/, '<script src="fixture.js"></script><script>\nconst CFG=');
 if(!index.includes('src="fixture.js"')||index.includes('.supabase.co')||index.includes('cdn.jsdelivr.net'))throw new Error('A configuração da prévia não ficou isolada.');
 return discordia?index.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; connect-src \'none\'; object-src \'none\'; base-uri \'self\'">'):index;
}
fs.writeFileSync(path.join(web,'index.html'),isolateIndex(fs.readFileSync(path.join(root,'index.html'),'utf8')));
if(community){
 const base=execFileSync('git',['show','64f1720:index.html'],{cwd:root,encoding:'utf8'});
 fs.writeFileSync(path.join(web,'antes.html'),isolateIndex(base));
 fs.writeFileSync(path.join(destination,'comparacao.html'),`<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Comunidades RODA — comparação</title><style>
:root{color-scheme:dark;background:#09090b;color:#f5f5f5;font:16px "Segoe UI",system-ui}
body{max-width:1800px;margin:auto;padding:24px}h1{margin:0}p,figcaption{color:#a1a1aa}
a{color:#ffd000}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}
figure{margin:0;min-width:0}figcaption{margin-bottom:8px}img{display:block;width:100%;border:1px solid #303034;border-radius:6px}
</style><body><h1>Comunidades RODA</h1>
<p>Os dois estados do RODA foram capturados no Edge a 1440 × 900 com os mesmos dados fictícios. Clique nas imagens para ampliar.</p>
<p><a href="http://127.0.0.1:41737/">Abrir prévia</a> · <a href="http://127.0.0.1:41737/antes.html">Abrir versão anterior</a> · <a href="LEIA-ME.txt">Iniciar a prévia local</a></p>
<section><figure><figcaption>Discord · imagem anexada pelo proprietário</figcaption><a href="referencia-discord.png"><img src="referencia-discord.png" alt="Discord, comunidade desktop"></a></figure>
<figure><figcaption>RODA Black &amp; Yellow 3.0 · 64f1720</figcaption><a href="antes.png"><img src="antes.png" alt="Comunidade RODA anterior"></a></figure>
<figure><figcaption>RODA · comunidade reconstruída</figcaption><a href="comunidade.png"><img src="comunidade.png" alt="Comunidade RODA reconstruída"></a></figure></section></body></html>`);
}
const fixture=fs.readFileSync(path.join(__dirname,'roda-visual-fixture.js'),'utf8');
fs.writeFileSync(path.join(web,'fixture.js'),discordia?fixture.replaceAll('Comunidade RODA','Comunidade DISCÓRDIA'):fixture);
fs.writeFileSync(path.join(destination,'abrir.cjs'),`const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const root=path.join(__dirname,'web');
const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
module.exports=http.createServer(async (request,response)=>{
  try{
    const url=new URL(request.url,'http://127.0.0.1');
    const relative=decodeURIComponent(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
    const isInstaller=${discordia}&&relative==='/downloads/Discordia-Beta-Setup-2.0.2.msi';
    const file=isInstaller?path.join(__dirname,'downloads','Discordia-Beta-Setup-2.0.2.msi'):path.resolve(root,'.'+relative);
    if(!isInstaller&&!file.startsWith(root+path.sep))throw new Error('Caminho inválido');
    const body=await fs.promises.readFile(file);
    response.writeHead(200,{'Content-Type':mime[path.extname(file).slice(1)]||'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'self'"}).end(body);
  }catch{response.writeHead(404).end();}
}).listen(${discordia?41739:41737},'127.0.0.1',()=>console.log('${label}'));
`);
fs.writeFileSync(path.join(destination,'LEIA-ME.txt'),[
 label+' — prévia local',
 'Execute node abrir.cjs e abra http://127.0.0.1:'+(discordia?41739:41737)+'/ no navegador.',
 'O pacote usa a interface do repositório, com dados exclusivamente fictícios, sem autenticação ou conexão externa.',
 community?'A tela inicial apresenta a comunidade reconstruída. Abra /antes.html para ver o Black & Yellow 3.0 com os mesmos dados.':'Use a barra de demonstração para abrir Comunidade, Amigos, Chamada e Configurações. Fontes de mídia são sintéticas.',
 'Abra comparacao.html para ver a galeria, quando incluída no pacote.',
 'A prévia é somente leitura. Para mídias e permissões reais, use o Beta isolado conforme o roteiro do projeto.'
].join('\n'));
if(!discordia&&!community&&process.argv.includes('--galeria')){
 const screenshots=path.join(destination,'capturas'),references=path.join(destination,'referencias');
 fs.mkdirSync(screenshots,{recursive:true});
 fs.cpSync(path.join(root,'docs','referencias','black-yellow'),references,{recursive:true});
 const pages=[
  ['Comunidade e mensagens','chat',1],['Chamadas e webcam','call',2],['Transmissão em foco','call-focus',2],
  ['Chamada no celular','call-mobile',4],['Amigos','amigos',1],['Mensagens privadas','dm',1],
  ['Perfil','preview-perfil',3],['Aparência','aparencia',3],['Voz e vídeo','voz-video',3],
  ['Navegação mobile','mobile',4],['Soundboard','soundboard-grid',2],['Login','login',1]
 ];
 const discordReferences={
  1:['Friends List e perfis','https://support.discord.com/hc/en-us/articles/217674288-Friends-List-101',
   'Busca e filtros','https://support.discord.com/hc/en-us/articles/115000468588-How-to-Use-Search-on-Discord'],
  2:['Grade, foco e compartilhamento','https://support.discord.com/hc/en-us/articles/360040816151-Go-Live-and-Screen-Share'],
  3:['Perfis e ações','https://support.discord.com/hc/en-us/articles/217674288-Friends-List-101'],
  4:['Navegação no celular','https://support.discord.com/hc/en-us/articles/12654190110999-New-Mobile-App-Updates-Layout']
 };
 const concepts=['01-comunidade.png','02-chamadas.png','03-perfis-configuracoes.png','04-mobile.png'];
 const sections=pages.map(([title,stem,concept])=>{
  const figures=[['by2','Black & Yellow 2.0'],['by3','Black & Yellow 3.0']].map(([version,label])=>{
   const file='roda-'+stem+'-'+version+'.png';
   fs.copyFileSync(path.join(root,'bin',file),path.join(screenshots,file));
   return '<figure><figcaption>'+label+'</figcaption><a href="capturas/'+file+'"><img loading="lazy" src="capturas/'+file+'" alt="'+title+' — '+label+'"></a></figure>';
  });
  const original='referencias/'+concepts[concept-1];
  const external=discordReferences[concept];
  const links=external.filter((_,index)=>index%2===0).map((label,index)=>'<a href="'+external[index*2+1]+'" rel="noreferrer">'+label+'</a>');
  return '<section><h2>'+title+'</h2><div>'+figures.join('')+
   '<figure><figcaption>Referência conceitual do RODA</figcaption><a href="'+original+'"><img loading="lazy" src="'+original+'" alt="Referência conceitual"></a></figure>'+
   '<aside><strong>Discord</strong><p>Referências oficiais de comportamento e interface.</p>'+links.join('<br>')+'</aside></div></section>';
 });
 fs.writeFileSync(path.join(destination,'comparacao.html'),`<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RODA Black &amp; Yellow 3.0</title><style>
:root{color-scheme:dark;background:#09090b;color:#f5f5f5;font:16px "Segoe UI",system-ui,sans-serif}body{max-width:1720px;margin:auto;padding:clamp(14px,3vw,42px)}h1{margin:0}p,figcaption{color:#a1a1aa}a{color:#ffd000}section{margin:30px 0}section div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px}figure{margin:0;min-width:0}figcaption{margin-bottom:6px}aside{align-self:start;border:1px solid #303034;border-radius:8px;padding:12px;background:#18181b}img{display:block;width:100%;border:1px solid #303034;border-radius:8px;box-sizing:border-box}
</style><body><h1>RODA Black &amp; Yellow 3.0</h1><p>Capturas do Edge com dados fictícios e mídia sintética. Selecione uma imagem para ampliá-la.</p>${sections.join('\n')}</body></html>`);
}
console.log(destination);
