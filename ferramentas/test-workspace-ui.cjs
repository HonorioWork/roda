const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Honorio/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname, '..');
// Local fixture only: no authenticated session and no production API traffic.
const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const target = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
    if (!target.startsWith(root + path.sep)) throw Error('path');
    res.setHeader('Content-Type', ({'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'})[path.extname(target)] || 'application/octet-stream');
    res.end(await fs.readFile(target));
  } catch { res.writeHead(404).end(); }
});
(async () => {
  await new Promise(resolve => server.listen(41732, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}, serviceWorkers:'block'});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return ['127.0.0.1','cdn.jsdelivr.net'].includes(url.hostname) ? route.continue() : route.abort();
    });
    const errors=[];page.on('pageerror', error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:41732/', {waitUntil:'networkidle'});
    await page.evaluate(() => {
      me={id:'fixture-user',email:'fixture@example.invalid'};
      prof={id:me.id,username:'Pessoa de teste',tag_number:1,status:'online'};
      srv={id:'fixture-server',name:'Comunidade Roda',owner:'someone-else'};servers=[srv];
      chs=[{id:'general',name:'geral',kind:'text'},{id:'voice',name:'Conversa',kind:'voice'}];ch=chs[1];
      mem=[{user_id:me.id,role:'member',profiles:prof}];viewMode='server';
      document.querySelector('#auth').hidden=true;document.querySelector('#app').hidden=false;
      drawSrvs();drawChs();drawMem();voiceView(ch);document.querySelector('#title').textContent='Conversa';
    });
    const session=await page.context().newCDPSession(page);await session.send('Performance.enable');
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox',{name:'Buscar destino'}).fill('configuracoes');
    assert.equal(await page.getByRole('option').count(),1);
    await page.keyboard.press('Enter');
    assert.equal(await page.getByRole('dialog',{name:'Configurações do Roda'}).isVisible(),true);
    await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
    await page.getByRole('button',{name:'Navegação rápida',exact:true}).click();
    await page.getByRole('combobox',{name:'Buscar destino'}).fill('inexistente');
    assert.equal(await page.getByRole('option').count(),0);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{
      const message=msgNode({id:'menu-test',user_id:'another-user',content:'Mensagem de teste',created_at:new Date().toISOString()},{reply:()=>window.fixtureReply=true});
      document.querySelector('#view').append(message);
    });
    await page.locator('#mmenu-test').focus();await page.keyboard.press('Shift+F10');
    assert.equal(await page.getByRole('menu',{name:'Ações da mensagem'}).isVisible(),true);
    assert.equal(await page.getByRole('menuitem',{name:'Excluir',exact:true}).count(),0);
    await page.getByRole('menuitem',{name:'Responder',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.fixtureReply),true);
    await page.evaluate(()=>document.querySelector('#mmenu-test').remove());
    const before=await session.send('Performance.getMetrics');
    const durations=await page.evaluate(() => {
      const values=[];
      for(let i=0;i<20;i++){const start=performance.now();openSettings('appearance');document.querySelector('[aria-label="Fechar configurações"]').click();values.push(performance.now()-start)}
      return values.sort((a,b)=>a-b);
    });
    const after=await session.send('Performance.getMetrics');
    const metric=(data,name)=>data.metrics.find(m=>m.name===name)?.value;
    console.log(JSON.stringify({settingsMedianMs:durations[10],settingsP95Ms:durations[19],taskCpuMs:(metric(after,'TaskDuration')-metric(before,'TaskDuration'))*1000,jsHeapMiB:metric(after,'JSHeapUsedSize')/1048576,loadMs:await page.evaluate(()=>performance.getEntriesByType('navigation')[0].loadEventEnd)},null,2));
    await fs.mkdir(path.join(root,'bin'),{recursive:true});
    await page.screenshot({path:path.join(root,'bin/workspace-ui.png')});
    const sideHandle=page.getByRole('separator',{name:'Largura dos canais'});
    await sideHandle.focus();await page.keyboard.press('ArrowRight');
    assert.equal(await sideHandle.getAttribute('aria-valuenow'),'344');
    const handleBox=await sideHandle.boundingBox();
    await page.mouse.move(handleBox.x+3,handleBox.y+100);await page.mouse.down();
    await page.mouse.move(handleBox.x+43,handleBox.y+100);await page.mouse.up();
    assert.equal(await sideHandle.getAttribute('aria-valuenow'),'384');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('roda-workspace-layout-v1')).side),384);
    await page.getByRole('button',{name:'Ocultar membros',exact:true}).click();
    assert.equal(await page.locator('#mem').isVisible(),false);
    await page.getByRole('button',{name:'Mostrar membros',exact:true}).click();
    assert.equal(await page.locator('#mem').isVisible(),true);
    await page.evaluate(()=>{
      voiceChannel=ch;voiceServer=srv;voiceStage=document.querySelector('.voice-screen');
      const track={attach(){return document.createElement('video')},detach(){return []}};
      const publication={trackSid:'fixture-video',source:LivekitClient.Track.Source.ScreenShare,track};
      const local={identity:me.id,name:prof.username,isLocal:true,isMicrophoneEnabled:true,videoTrackPublications:new Map(),audioTrackPublications:new Map()};
      room={localParticipant:local,remoteParticipants:new Map([['fixture-peer',{identity:'fixture-peer',name:'Participante de teste',isMicrophoneEnabled:true,videoTrackPublications:new Map([['video',publication]]),audioTrackPublications:new Map()}]])};
      draw();window.fixtureVideo=document.querySelector('#tiles video');
    });
    await page.evaluate(()=>{room.localParticipant.isCameraEnabled=true;room.localParticipant.isScreenShareEnabled=true;renderCallPeople()});
    assert.equal(await page.locator('.channel-person[data-participant="fixture-user"] [aria-label="Câmera ligada"]').count(),1);
    assert.equal(await page.locator('.channel-person[data-participant="fixture-user"] [aria-label="Compartilhando tela"]').count(),1);
    await page.evaluate(()=>{room.localParticipant.isCameraEnabled=false;room.localParticipant.isScreenShareEnabled=false;renderCallPeople()});
    assert.equal(await page.locator('.channel-person[data-participant="fixture-user"] [aria-label="Câmera ligada"]').count(),0);
    await page.locator('.screen-share-tile').hover();
    await page.getByRole('button',{name:/^Destacar Participante/}).click();
    assert.equal(await page.locator('#tiles.focus-mode').count(),1);
    await page.getByRole('button',{name:'Voltar à grade de participantes'}).click();
    assert.equal(await page.locator('#tiles.focus-mode').count(),0);
    assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
    await page.evaluate(()=>{parkVoice();document.querySelector('#view').replaceChildren(document.createElement('p'));});
    assert.equal(await page.getByRole('button',{name:'Alternar câmera',exact:true}).isVisible(),true);
    await page.evaluate(()=>voiceView(voiceChannel));
    assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
    await page.screenshot({path:path.join(root,'bin/workspace-call-ui.png')});
    for(const width of [390,768,1280,1440]){
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow ${width}`);
      await page.evaluate(()=>openSettings('appearance'));
      assert.equal(await page.getByRole('dialog').isVisible(),true);
      if(width===390){
        const category=page.getByRole('combobox',{name:'Categoria de configurações'});
        await category.selectOption('account');
        assert.equal(await category.inputValue(),'account');
        await category.selectOption('appearance');
        await page.screenshot({path:path.join(root,'bin/workspace-mobile-settings.png')});
      }
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: isolated workspace fixture, settings and responsive layout; no real authentication/media tested');
  } finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
