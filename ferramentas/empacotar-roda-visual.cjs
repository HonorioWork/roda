const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const destination=path.join(root,'bin','roda-black-yellow-local');
const web=path.join(destination,'web');
fs.mkdirSync(web,{recursive:true});
for(const directory of ['assets','icons'])fs.cpSync(path.join(root,directory),path.join(web,directory),{recursive:true});
for(const file of ['manifest.webmanifest'])fs.copyFileSync(path.join(root,file),path.join(web,file));
const index=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/[^"]+"><\/script>/g,'')
 .replace(/^if\('serviceWorker' in navigator.*$/m,'')
 .replace(/const CFG=\{URL:"[^"]+",KEY:"[^"]+"\};/,'const CFG={URL:"https://roda-preview.example.invalid",KEY:"somente-previa"};')
 .replace(/<script>\r?\nconst CFG=/, '<script src="fixture.js"></script><script>\nconst CFG=');
if(!index.includes('src="fixture.js"')||index.includes('.supabase.co')||index.includes('cdn.jsdelivr.net'))throw new Error('A configuração da prévia não ficou isolada.');
fs.writeFileSync(path.join(web,'index.html'),index);
fs.copyFileSync(path.join(__dirname,'roda-visual-fixture.js'),path.join(web,'fixture.js'));
fs.writeFileSync(path.join(destination,'abrir.cjs'),`const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const root=path.join(__dirname,'web');
const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
module.exports=http.createServer(async (request,response)=>{
  try{
    const url=new URL(request.url,'http://127.0.0.1');
    const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
    const file=path.resolve(root,'.'+relative);
    if(!file.startsWith(root+path.sep))throw new Error('Caminho inválido');
    const body=await fs.promises.readFile(file);
    response.writeHead(200,{'Content-Type':mime[path.extname(file).slice(1)]||'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'self'"}).end(body);
  }catch{response.writeHead(404).end();}
}).listen(41737,'127.0.0.1',()=>console.log('RODA Black & Yellow: http://127.0.0.1:41737/'));
`);
fs.writeFileSync(path.join(destination,'LEIA-ME.txt'),[
 'RODA BLACK & YELLOW — prévia local',
 'Execute node abrir.cjs e abra http://127.0.0.1:41737/ no navegador.',
 'O pacote usa a interface do repositório, com dados exclusivamente fictícios, sem autenticação ou conexão externa.',
 'Use a barra de demonstração para abrir Comunidade, Amigos, Chamada e Configurações. Fontes de mídia são sintéticas.',
 'A prévia é somente leitura. Para mídias e permissões reais, use o Beta isolado conforme o roteiro do projeto.'
].join('\n'));
console.log(destination);
