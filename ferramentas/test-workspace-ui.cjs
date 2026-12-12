const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium } = require('C:/Users/Honorio/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const baseline=process.argv.includes('--baseline');
const baselineAssets=baseline?readBaselineAssets():null;
function readBaselineAssets(){
  const ref=process.env.RODA_BASE_REF||'c562e3d';
  const files=['index.html','assets/styles/theme-roda-yellow.css','assets/styles/theme.css','assets/styles/black-yellow.css','assets/message-menu.js','assets/history-window.js','assets/call-soundboard.js','icons/ui-symbols.svg'];
  const found=execFileSync('git',['ls-tree','-r','--name-only',ref,'--',...files],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/);
  return new Map(found.filter(Boolean).map(file=>[file,execFileSync('git',['show',ref+':'+file],{cwd:root})]));
}
const capture=process.argv.includes('--capture');
const screenshotPath=name=>path.join(root,'bin',name+'-'+(process.env.RODA_CAPTURE_LABEL||(baseline?'before':'after'))+'.png');
// Local fixture only: no authenticated session and no production API traffic.
const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const target = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
    if (!target.startsWith(root + path.sep)) throw Error('path');
    res.setHeader('Content-Type', ({'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'})[path.extname(target)] || 'application/octet-stream');
    const relative=path.relative(root,target).split(path.sep).join('/');
    res.end(baselineAssets?.get(relative) ?? await fs.readFile(target));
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
    if(capture){
      await fs.mkdir(path.join(root,'bin'),{recursive:true});
      await page.screenshot({path:screenshotPath('roda-login')});
    }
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
    if(process.argv.includes('--history-perf')){
      const windowed=process.argv.includes('--history-window');
      if(windowed&&!await page.evaluate(()=>typeof createHistoryWindow==='function'))await page.addScriptTag({url:'http://127.0.0.1:41732/assets/history-window.js'});
      // Experimental only: compare deferral without enabling it in the app.
      if(process.argv.includes('--history-defer'))await page.addStyleTag({content:
        '#msgs > .msg:nth-last-child(n+181):not(:hover):not(:focus-within){flex:none;content-visibility:auto;contain-intrinsic-block-size:auto 44px}'});

      for(const count of [1000,5000,10000]){
        const before=await session.send('Performance.getMetrics');
        const results=await page.evaluate(async ({count,windowed})=>{
          const box=document.querySelector('#view');
          const history=document.createElement('div');
          history.id='msgs';
          history.style.cssText='height:620px;max-height:620px;flex:none';
          const start=performance.now();
          const rows=Array.from({length:count},(_,i)=>({
            id:'hist-'+i,user_id:'another-user',content:'Mensagem '+i+(i%5?'':'\nSegunda linha'),created_at:'2026-12-07T17:00:00Z'
          }));
          let windowList;
          if(windowed){
            box.replaceChildren(history);
            windowList=createHistoryWindow(history,rows,row=>msgNode(row));
          }else{
            const all=document.createDocumentFragment();
            for(const row of rows)all.append(msgNode(row));
            history.append(all);box.replaceChildren(history);
          }
          const height=history.scrollHeight,mount=performance.now()-start;
          const frames=[];
          let last=performance.now();
          for(let i=0;i<=18;i++){
            history.scrollTop=(history.scrollHeight-history.clientHeight)*i/18;
            await new Promise(resolve=>requestAnimationFrame(resolve));
            const now=performance.now();
            if(i)frames.push(now-last);
            last=now;
          }
          if(windowList)windowList.scrollTo(120);
          const target=document.getElementById('mhist-120');
          if(!windowList){target.scrollIntoView({block:'center'});target.focus({preventScroll:true})}
          await new Promise(resolve=>requestAnimationFrame(resolve));
          if(windowList){
           target.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
           if(document.activeElement?.id!=='mhist-121')throw Error('Focus failed to advance');
           windowList.scrollTo(120);
           const before=target.getBoundingClientRect().top;
           windowList.replace([{id:'older',user_id:'another-user',content:'Mensagem anterior',created_at:'2026-12-06T17:00:00Z'},...rows,
            {id:'newer',user_id:'another-user',content:'Nova mensagem',created_at:'2026-12-08T17:00:00Z'}]);
           const after=document.getElementById('mhist-120').getBoundingClientRect().top;
           if(Math.abs(after-before)>2)throw Error('Reading anchor moved when messages changed');
          }
          const anchor=target.getBoundingClientRect(),viewport=history.getBoundingClientRect();
          const selection=getSelection(),range=document.createRange();
          const selected=target.querySelector('p');
          range.selectNodeContents(selected);
          selection.removeAllRanges();selection.addRange(range);
          const selectedText=selection.toString();
          selection.removeAllRanges();
          const style=getComputedStyle(history.children[0]).contentVisibility;
          const keyboard=document.activeElement===target && anchor.top>=viewport.top && anchor.bottom<=viewport.bottom;
          const descendants=history.querySelectorAll('*').length;
          windowList?.dispose();
          history.remove();
          return {count,mount,initialHeight:height,frameP95:frames.sort((a,b)=>a-b)[16],descendants,keyboard,selectedText,style};
        },{count,windowed});
        const after=await session.send('Performance.getMetrics');
        const cpu=metrics=>metrics.metrics.find(item=>item.name==='TaskDuration').value;
        assert.equal(results.keyboard,true);
        assert.match(results.selectedText,/Mensagem 120/);
        if(windowed)assert.ok(results.descendants<1000,'The DOM window must remain bounded');
        const browserSession=await browser.newBrowserCDPSession();
        const {processInfo}=await browserSession.send('SystemInfo.getProcessInfo');
        await browserSession.detach();
        const pids=processInfo.map(process=>process.id).filter(Number.isSafeInteger).join(',');
        const workingSet=execFileSync('powershell.exe',['-NoProfile','-Command',
          '(Get-Process -Id '+pids+' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum'],{encoding:'utf8'}).trim();
        console.log(JSON.stringify({...results,cpuMs:(cpu(after)-cpu(before))*1000,workingSetSumMiB:Number(workingSet)/1048576}));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox',{name:'Buscar destino'}).fill('configuracoes');
    assert.equal(await page.getByRole('option').count(),1);
    await page.keyboard.press('Enter');
    assert.equal(await page.getByRole('dialog',{name:baseline?'Configurações do Roda':'Configurações da DISCÓRDIA'}).isVisible(),true);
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
    if(!baseline&&!process.argv.includes('--performance')){
      const profileRoute='**/rest/v1/profiles?*';
      const provideProfile=async route=>{
        const id=new URL(route.request().url()).searchParams.get('id');
        if(id==='eq.another-user')await route.fulfill({json:{username:'Colega do canal',tag_number:42,bio:'Perfil em um canal'}});
        else if(id==='eq.fixture-user')await route.fulfill({json:{username:'Pessoa de teste',tag_number:1}});
        else await route.fallback();
      };
      await page.route(profileRoute,provideProfile);
      const author=page.locator('#mmenu-test .profile-trigger');
      await author.focus();await page.keyboard.press('Enter');
      const profile=page.getByRole('dialog',{name:/Perfil de/});
      await profile.getByText('Perfil em um canal',{exact:true}).waitFor();
      assert.equal(await profile.getByRole('heading',{name:'Colega do canal',exact:true}).isVisible(),true);
      assert.equal(await profile.getByText('Offline',{exact:true}).count(),1);
      assert.equal(await profile.getByText('Colega do canal#0042',{exact:true}).count(),1);
      assert.equal(await profile.getByRole('button',{name:'Iniciar chamada'}).count(),0);
      assert.equal(await profile.getByRole('button',{name:'Mensagem',exact:true}).count(),0);
      await page.evaluate(()=>{
        window.fixtureClipboardWrite=navigator.clipboard.writeText;
        navigator.clipboard.writeText=async value=>{window.fixtureCopiedProfile=value};
      });
      await profile.getByRole('button',{name:'Copiar identificador'}).click();
      assert.equal(await page.evaluate(()=>window.fixtureCopiedProfile),'Colega do canal#0042');
      if(capture)await page.screenshot({path:screenshotPath('roda-perfil-canal')});
      await page.keyboard.press('Escape');
      assert.equal(await author.evaluate(element=>document.activeElement===element),true);
      await page.locator('#mem').getByRole('button',{name:'Abrir perfil de Pessoa de teste'}).click();
      await profile.getByRole('button',{name:'Editar perfil',exact:true}).click();
      assert.equal(await page.getByRole('heading',{name:'Perfis',exact:true}).isVisible(),true);
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
      await page.evaluate(()=>{navigator.clipboard.writeText=window.fixtureClipboardWrite;delete window.fixtureClipboardWrite});
      await page.unroute(profileRoute,provideProfile);
    }
    await page.evaluate(()=>document.querySelector('#mmenu-test').remove());
    if(!baseline&&!process.argv.includes('--performance')){
      let downloads=0;
      await page.route('**/storage/v1/object/**',async route=>{
        assert.equal(route.request().method(),'GET');
        assert.ok(!route.request().url().includes('/sign/'));
        downloads++;
        await route.fulfill({contentType:'image/png',body:await fs.readFile(path.join(root,'icons','icon-192.png'))});
      });
      await page.evaluate(()=>document.querySelector('#view').append(attachmentNode({
        attachment_path:'fixture/image.png',attachment_type:'image/png',attachment_name:'Imagem fictícia',attachment_size:68
      })));
      await page.waitForFunction(()=>document.querySelector('.message-attachment img')?.naturalWidth===192);
      assert.equal(downloads,1);
      await page.evaluate(()=>document.querySelector('.message-attachment').remove());
      await page.unroute('**/storage/v1/object/**');
    }
    const before=await session.send('Performance.getMetrics');
    const durations=await page.evaluate(() => {
      const values=[];
      for(let i=0;i<20;i++){const start=performance.now();openSettings('appearance');document.querySelector('[aria-label="Fechar configurações"]').click();values.push(performance.now()-start)}
      return values.sort((a,b)=>a-b);
    });
    const after=await session.send('Performance.getMetrics');
    const metric=(data,name)=>data.metrics.find(m=>m.name===name)?.value;
    console.log(JSON.stringify({settingsMedianMs:durations[10],settingsP95Ms:durations[19],taskCpuMs:(metric(after,'TaskDuration')-metric(before,'TaskDuration'))*1000,jsHeapMiB:metric(after,'JSHeapUsedSize')/1048576,loadMs:await page.evaluate(()=>performance.getEntriesByType('navigation')[0].loadEventEnd)},null,2));
    if(process.argv.includes('--performance')){
      const frameGaps=await page.evaluate(async()=>{
        const gaps=[];
        let previous=await new Promise(requestAnimationFrame);
        const pages=['appearance','voice','accessibility'];
        for(let index=0;index<24;index++){
          openSettings(pages[index%pages.length]);
          const next=await new Promise(requestAnimationFrame);
          gaps.push(next-previous);previous=next;
          document.querySelector('[aria-label="Fechar configurações"]').click();
        }
        gaps.sort((a,b)=>a-b);
        return {p95Ms:gaps[Math.ceil(gaps.length*.95)-1],over25Ms:gaps.filter(gap=>gap>25).length,total:gaps.length};
      });
      await session.send('HeapProfiler.collectGarbage');
      const retained=await session.send('Performance.getMetrics');
      const historyBuildMs=await page.evaluate(()=>{
        const timings=[];
        for(let trial=0;trial<7;trial++){
          const start=performance.now();
          for(let index=0;index<240;index++)msgNode({id:'bench'+index,user_id:'another-user',content:'Mensagem de teste',created_at:'2026-12-07T17:00:00Z'});
          timings.push(performance.now()-start);
        }
        return timings.sort((a,b)=>a-b)[3];
      });
      const timing=await page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        return {domInteractiveMs:nav.domInteractive,domContentLoadedMs:nav.domContentLoadedEventEnd,
          vendorMs:performance.getEntriesByType('resource').filter(entry=>entry.name.includes('cdn.jsdelivr.net')).map(entry=>({sdk:entry.name.includes('supabase')?'Supabase':'LiveKit',duration:entry.duration}))};
      });
      const browserSession=await browser.newBrowserCDPSession();
      const {processInfo}=await browserSession.send('SystemInfo.getProcessInfo');
      const pids=processInfo.map(process=>process.id).filter(Number.isSafeInteger).join(',');
      const workingSet=execFileSync('powershell.exe',['-NoProfile','-Command',
        '(Get-Process -Id '+pids+' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum'],{encoding:'utf8'}).trim();
      console.log(JSON.stringify({...timing,historyBuildMs,frameGaps,heapAfterGcMiB:metric(retained,'JSHeapUsedSize')/1048576,browserWorkingSetSumMiB:Number(workingSet)/1048576}));
      assert.deepEqual(errors,[]);return;
    }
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
    assert.equal(await page.locator('.stream-dimensions:visible').count(),0);
    await page.evaluate(()=>{
      Object.defineProperties(window.fixtureVideo,{videoWidth:{value:1280,configurable:true},videoHeight:{value:720,configurable:true}});
      window.fixtureVideo.dispatchEvent(new Event('resize'));
    });
    if(!baseline){
      assert.equal(await page.locator('.stream-dimensions:visible').textContent(),'1280 × 720');
      await page.evaluate(()=>{
        Object.defineProperties(window.fixtureVideo,{videoWidth:{value:640},videoHeight:{value:360}});
        window.fixtureVideo.dispatchEvent(new Event('resize'));
      });
      assert.equal(await page.locator('.stream-dimensions:visible').textContent(),'640 × 360');
      const badge=await page.locator('.stream-dimensions').boundingBox();
      const control=await page.locator('.screen-share-tile .tile-open-media').boundingBox();
      assert.ok(badge.y>=control.y+control.height);
    }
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
    await page.evaluate(()=>{
      for(let i=1;i<=4;i++){
        const identity='fixture-guest-'+i;
        room.remoteParticipants.set(identity,{identity,name:'Convidado '+i,isMicrophoneEnabled:true,videoTrackPublications:new Map(),audioTrackPublications:new Map()});
      }
      draw();
    });
    if(capture){
      await page.evaluate(()=>{
        const participants=[...room.remoteParticipants.values()];
        const added=[];
        const tracks=[];
        const toolbar=document.querySelector('#ctl'),oldControls=[...toolbar.children];
        if(typeof showCallControls==='function')showCallControls(room,voiceChannel,voiceStage);
        function paintVideo(video,label,screen){
          const canvas=document.createElement('canvas');
          canvas.width=640;canvas.height=360;
          const ctx=canvas.getContext('2d'),stream=canvas.captureStream(0);
          tracks.push(stream.getVideoTracks()[0]);video.srcObject=stream;
          ctx.fillStyle=screen?'#101820':'#28232d';ctx.fillRect(0,0,640,360);
          ctx.fillStyle=screen?'#193847':'#534055';ctx.fillRect(32,32,576,296);
          if(screen){
            const colors=['#ffd000','#3bd6c6','#d178ff','#7897ff','#eb8676'];
            colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(80+i*105,260-i*28,56,48+i*28)});
          }else{
            ctx.fillStyle='#e3b645';ctx.beginPath();ctx.arc(320,163,58,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='#1e1719';ctx.font='bold 49px system-ui';ctx.textAlign='center';ctx.fillText(label[0],320,179);
          }
          ctx.fillStyle='#fff';ctx.font='22px system-ui';ctx.textAlign='start';ctx.fillText(screen?'Tela de teste':'Câmera de teste',51,73);
          stream.getVideoTracks()[0].requestFrame();
          video.play().catch(()=>{});
        }
        const video=document.querySelector('.screen-share-tile video');
        participants[0].isScreenShareEnabled=true;
        paintVideo(video,'Tela',true);
        for(const peer of participants.slice(1,5)){
          const video=document.createElement('video'),key='camera-'+peer.identity;
          const track={attach:()=>video,detach:()=>[]};
          peer.isCameraEnabled=true;
          peer.videoTrackPublications.set(key,{source:LivekitClient.Track.Source.Camera,trackSid:key,track});
          added.push([peer,key]);paintVideo(video,peer.name,false);
        }
        participants[1].isSpeaking=true;draw();
        window.cleanupVisualMedia=()=>{
          tracks.forEach(track=>track.stop());video.srcObject=null;
          for(const [peer,key] of added){peer.videoTrackPublications.delete(key);peer.isCameraEnabled=false}
          participants[0].isScreenShareEnabled=false;
          participants[1].isSpeaking=false;toolbar.replaceChildren(...oldControls);draw();
        };
      });
      await page.waitForFunction(()=>[...document.querySelectorAll('#tiles video')].filter(video=>video.readyState>=2).length>=5);
      await page.screenshot({path:screenshotPath('roda-call'),animations:'disabled'});
      await page.evaluate(()=>focusCallTile(document.querySelector('.screen-share-tile'),true));
      if(!baseline){
        const focused=await page.locator('#tiles>.big').boundingBox();
        const thumbnail=await page.locator('#tiles>.tile:not(.big)').first().boundingBox();
        const controls=await page.locator('#ctl').boundingBox();
        assert.ok(focused.width>thumbnail.width*2&&focused.height>thumbnail.height*2,'focus reserves a dominant stage');
        assert.ok(focused.y+focused.height<=controls.y+2,'call controls do not overlay the stage');
        const mounted=await page.locator('#tiles video').count();
        const filmstrip=page.getByRole('button',{name:'Ocultar miniaturas',exact:true});
        await filmstrip.click();
        assert.equal(await page.locator('#tiles>.tile:visible').count(),1);
        assert.equal(await page.locator('#tiles video').count(),mounted);
        await page.getByRole('button',{name:'Mostrar miniaturas',exact:true}).click();
      }
      await page.screenshot({path:screenshotPath('roda-call-focus'),animations:'disabled'});
      await page.evaluate(()=>focusCallTile(document.querySelector('.screen-share-tile'),false));
      await page.evaluate(()=>{
        window.visualSoundboardState={state:room.state,server:voiceServer};
        room.state='connected';voiceServer=null;callSoundboard.open(room);
      });
      await page.screenshot({path:screenshotPath('roda-soundboard-grid'),animations:'disabled'});
      await page.evaluate(()=>{
        callSoundboard.close(room);room.state=window.visualSoundboardState.state;voiceServer=window.visualSoundboardState.server;
      });
      await page.setViewportSize({width:390,height:844});
      if(!baseline){
        const screen=await page.locator('.screen-share-tile').boundingBox();
        const camera=await page.locator('.has-video:not(.screen-share-tile)').first().boundingBox();
        assert.ok(screen.y+screen.height<=camera.y,'mobile reserves space above webcams for the active screen share');
        const fps=page.getByRole('combobox',{name:'Quadros por segundo da transmissão'});
        const resolution=page.getByRole('combobox',{name:'Resolução do compartilhamento'});
        const more=page.locator('.call-options summary');
        await more.click();
        await resolution.selectOption('480');
        assert.equal(await fps.locator('option[value="60"]').isDisabled(),true);
        await fps.selectOption('15');assert.equal(await fps.inputValue(),'15');
        await resolution.selectOption('1080');
        assert.equal(await fps.locator('option[value="60"]').isDisabled(),false);
        await fps.selectOption('30');
        await more.click();
      }
      await page.screenshot({path:screenshotPath('roda-call-mobile'),animations:'disabled'});
      await page.setViewportSize({width:1440,height:900});
      await page.evaluate(()=>window.cleanupVisualMedia());
    }
    if(!baseline){
      const videos=page.getByRole('button',{name:'Só vídeos',exact:true});
      await videos.click();
      assert.equal(await page.locator('#tiles>.tile:visible').count(),1);
      await videos.click();
      assert.equal(await page.locator('#tiles>.tile:visible').count(),6);
      assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
      const original=page.locator('.screen-share-tile').first();
      await original.getByRole('button',{name:'Ajustar volumes de Participante de teste'}).click();
      const voice=original.getByRole('slider',{name:'Voz da pessoa de Participante de teste'});
      const systemAudio=original.getByRole('slider',{name:'Áudio da tela de Participante de teste'});
      await voice.fill('0.65');
      await original.getByRole('button',{name:'Silenciar ou restaurar Voz da pessoa de Participante de teste'}).click();
      assert.equal(await voice.inputValue(),'0');
      assert.equal(await systemAudio.inputValue(),'1');
      await original.getByRole('button',{name:'Silenciar ou restaurar Voz da pessoa de Participante de teste'}).click();
      assert.equal(await voice.inputValue(),'0.65');
      await page.keyboard.press('Escape');
      assert.equal(await voice.isVisible(),false);
      await page.evaluate(()=>{
        const guest=room.remoteParticipants.get('fixture-guest-1');
        guest.videoTrackPublications.set('second',{trackSid:'second',source:LivekitClient.Track.Source.ScreenShare,
         track:{attach:()=>document.createElement('video'),detach:()=>[]}});
        draw();
      });
      const streams=page.getByRole('combobox',{name:'Transmissão em destaque'});
      await streams.selectOption('fixture-guest-1:second');
      assert.equal(await page.locator('.screen-share-tile.big').getAttribute('data-key'),'fixture-guest-1:second');
      await streams.selectOption('fixture-peer:fixture-video');
      assert.equal(await page.locator('.screen-share-tile.big').getAttribute('data-key'),'fixture-peer:fixture-video');
      assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
      if(capture)await page.screenshot({path:screenshotPath('roda-multiplas-transmissoes')});
      await page.getByRole('button',{name:'Voltar à grade de participantes'}).click();
      assert.equal(await streams.inputValue(),'');
      await page.evaluate(()=>{room.remoteParticipants.get('fixture-guest-1').videoTrackPublications.clear();draw()});
      assert.equal(await streams.isVisible(),false);
      await page.getByRole('button',{name:'Configurações de voz e vídeo',exact:true}).click();
      assert.equal(await page.getByRole('heading',{name:'Voz e vídeo',exact:true}).isVisible(),true);
      assert.equal(await page.getByRole('slider',{name:'Limiar do microfone em dBFS'}).isDisabled(),true);
      assert.equal(await page.getByRole('meter',{name:'Intensidade do microfone em dBFS'}).isVisible(),true);
      assert.ok(await page.evaluate(async()=>{
        const context=new AudioContext(),oscillator=context.createOscillator(),source=context.createMediaStreamDestination();
        oscillator.connect(source);oscillator.start();
        const gate=createMicrophoneGate(-45);
        try{
          await context.resume();
          const raw=source.stream.getAudioTracks()[0],options={track:raw,audioContext:context};
          await gate.init(options);
          const processed=gate.isActive()&&gate.processedTrack?.kind==='audio'&&gate.processedTrack.readyState==='live';
          await context.suspend();
          await gate.restart(options);
          return processed&&!gate.isActive()&&gate.processedTrack===raw&&raw.readyState==='live';
        }finally{
          await gate.destroy();oscillator.stop();
          source.stream.getTracks().forEach(track=>track.stop());
          await context.close();
        }
      }));
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
      assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
      await page.evaluate(()=>{window.shareResult=toggleScreenShare(room.localParticipant,{})});
      await page.getByRole('dialog',{name:'Compartilhar tela com som'}).waitFor();
      await page.evaluate(()=>toggleScreenShare(room.localParticipant,{}));
      assert.equal(await page.getByRole('dialog',{name:'Compartilhar tela com som'}).count(),1);
      await page.keyboard.press('Escape');
      await page.evaluate(()=>window.shareResult);
      await page.evaluate(()=>{
        const participant=room.localParticipant;
        participant.setScreenShareEnabled=async (enabled,options)=>{window.screenCapture={enabled,audio:options.audio,systemAudio:options.systemAudio}};
        window.shareResult=toggleScreenShare(participant,{});
      });
      await page.getByRole('button',{name:'Compartilhar só imagem',exact:true}).click();
      assert.deepEqual(await page.evaluate(async()=>{await window.shareResult;return window.screenCapture}),{enabled:true,audio:false,systemAudio:'exclude'});
      assert.deepEqual(await page.evaluate(async()=>{
        const originalRoom=room,participant=room.localParticipant,steps=[];
        let release;
        participant.setScreenShareEnabled=async enabled=>{steps.push(enabled);if(enabled)await new Promise(resolve=>release=resolve)};
        try{
          const attempt=publishScreenShare(originalRoom,participant,{},true);
          room=null;release();
          return {result:await attempt,steps};
        }finally{room=originalRoom;delete participant.setScreenShareEnabled}
      }),{result:false,steps:[true,false]});
      await page.evaluate(()=>{
        const media=navigator.mediaDevices;
        window.fixtureGetUserMedia=media.getUserMedia;
        media.getUserMedia=()=>new Promise(resolve=>{window.finishPreview=resolve});
        openSettings('voice');
      });
      await page.getByRole('button',{name:'Prévia da câmera',exact:true}).click();
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
      assert.equal(await page.evaluate(async()=>{
        let stopped=false;
        window.finishPreview({getTracks:()=>[{stop(){stopped=true}}]});
        await Promise.resolve();
        navigator.mediaDevices.getUserMedia=window.fixtureGetUserMedia;
        return stopped;
      }),true);
      assert.deepEqual(await page.evaluate(async()=>{
        const participant=room.localParticipant,previousVoice=userSettings.voice,changes=[];
        participant.getTrackPublication=()=>({track:{applyConstraints:async values=>changes.push(values)}});
        try{
          await applyLiveMicrophoneSettings(participant,previousVoice);
          await applyLiveMicrophoneSettings({},previousVoice);
          await applyLiveMicrophoneSettings(participant,{...previousVoice,noiseSuppression:false});
          return changes;
        }finally{delete participant.getTrackPublication}
      }),[{noiseSuppression:true,echoCancellation:true,autoGainControl:true}]);
    }
    await page.evaluate(()=>{parkVoice();document.querySelector('#view').replaceChildren(document.createElement('p'));});
    assert.equal(await page.getByRole('button',{name:'Alternar câmera',exact:true}).isVisible(),true);
    await page.evaluate(()=>voiceView(voiceChannel));
    assert.equal(await page.evaluate(()=>window.fixtureVideo===document.querySelector('#tiles video')),true);
    await page.screenshot({path:path.join(root,'bin/workspace-call-ui.png')});
    for(const [width,height] of [[375,812],[390,844],[430,932],[768,900],[1280,720],[1366,768],[1920,1080],[844,390]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow ${width}`);
      const liteEffects=await page.evaluate(()=>{
        const before=userSettings.appearance.lite;
        userSettings.appearance.lite=true;applySettings();
        const active=document.body.classList.contains('discordia-lite')&&document.body.classList.contains('reduce-motion');
        userSettings.appearance.lite=before;applySettings();
        return active&&!document.body.classList.contains('discordia-lite');
      });
      assert.equal(liteEffects,true);
      await page.evaluate(()=>openSettings('appearance'));
      assert.equal(await page.getByRole('dialog').isVisible(),true);
      if(width===390){
        const category=page.getByRole('combobox',{name:'Categoria de configurações'});
        await category.selectOption('account');
        assert.equal(await category.inputValue(),'account');
        await category.selectOption('appearance');
        await page.screenshot({path:path.join(root,'bin/workspace-mobile-settings.png')});
      }
      if(capture&&width===1366)await page.screenshot({path:screenshotPath('roda-aparencia'),animations:'disabled'});
      if(!baseline&&width===1366){
        const AMOLED=page.getByRole('radio',{name:'AMOLED'});
        await AMOLED.check();
        assert.equal(await AMOLED.isChecked(),true);
        await page.getByRole('button',{name:'Redefinir',exact:true}).click();
      }
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
    }
    await page.setViewportSize({width:1440,height:900});
    if(capture){
      await page.evaluate(()=>openSettings('voice'));
      await page.screenshot({path:screenshotPath('roda-voz-video'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar configurações',exact:true}).click();
    }
    const messages=Array.from({length:64},(_,i)=>({
      id:'00000000-0000-4000-8000-'+String(64-i).padStart(12,'0'),
      channel_id:'general',user_id:'fixture-user',created_at:'2026-12-01T12:00:00+00:00',
      content:'Mensagem de histórico '+(64-i),pinned:i===63
    }));
    let historyRequests=0;
    await page.route('**/rest/v1/messages?*',async route=>{
      const params=new URL(route.request().url()).searchParams;
      assert.equal(params.get('channel_id'),'eq.general');
      if(params.get('pinned')){
        assert.equal(params.get('pinned'),'eq.true');
        assert.equal(params.get('user_id'),'eq.fixture-user');
        assert.equal(params.get('content'),'ilike.%histórico%');
        assert.equal(params.getAll('created_at').length,2);
        await route.fulfill({json:[messages.at(-1),{...messages.at(-1),id:'00000000-0000-4000-8000-000000000000',content:'Fixada fora do histórico carregado'}]});
        return;
      }
      historyRequests++;
      if(historyRequests===2){
        assert.equal(params.get('order'),'created_at.desc,id.desc');
        assert.match(params.get('or'),/id\.lt\.00000000-0000-4000-8000-000000000005/);
      }
      await route.fulfill({json:historyRequests===1?messages.slice(0,60):messages.slice(60)});
    });
    await page.evaluate(()=>{
      sb.channel=()=>({on(){return this},subscribe(){return this},async unsubscribe(){return 'ok'}});
      parkVoice();ch=chs[0];names[me.id]=prof.username;drawChs();document.querySelector('#title').textContent='geral';return textView(ch);
    });
    assert.equal(await page.locator('#msgs .msg').count(),60);
    assert.equal(historyRequests,1);
    const historyButton=page.getByRole('button',{name:'Carregar mensagens anteriores'});
    await page.locator('#msgs').evaluate(box=>{box.scrollTop=0});
    const anchor=page.getByText('Mensagem de histórico 5',{exact:true});
    const relativeAnchor=async()=>(await anchor.boundingBox()).y-(await page.locator('#msgs').boundingBox()).y;
    const anchorBefore=await relativeAnchor();
    const historyStarted=performance.now();
    await historyButton.click();
    await page.getByText('Início do histórico',{exact:true}).waitFor();
    assert.equal(await page.locator('#msgs .msg').count(),64);
    const anchorDelta=Math.abs(await relativeAnchor()-anchorBefore);
    assert.ok(anchorDelta<=8,'Reading anchor shifted by '+anchorDelta+'px');
    console.log('History fixture: 60 initial + 4 on demand in '+Math.round(performance.now()-historyStarted)+'ms; anchor shift '+anchorDelta+'px');
    assert.equal(historyRequests,2);
    {
      await page.getByRole('button',{name:'Buscar no histórico do canal'}).click();
      await page.getByRole('checkbox',{name:'Apenas fixadas'}).check();
      await page.getByRole('combobox',{name:'Autor',exact:true}).selectOption('fixture-user');
      await page.getByLabel('Data da mensagem').fill('2026-12-01');
      await page.getByLabel('Texto da mensagem').fill('histórico');
      await page.getByRole('button',{name:'Buscar',exact:true}).click();
      await page.getByText('Fixada fora do histórico carregado',{exact:true}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-search')});
      await page.getByRole('button',{name:'Ir à mensagem',exact:true}).click();
    }
    assert.equal(await page.evaluate(()=>document.activeElement.id),'m00000000-0000-4000-8000-000000000001');
    if(!baseline){
      const archive=Array.from({length:260},(_,i)=>({...messages[0],id:'00000000-0000-4000-8000-'+String(260-i).padStart(12,'0'),content:'Linha do canal '+(260-i)}));
      const compactRoute='**/rest/v1/messages?*';
      await page.unroute(compactRoute);
      await page.route(compactRoute,route=>{
        const params=new URL(route.request().url()).searchParams;
        if(params.get('content'))return route.fulfill({json:[archive.at(-61)]});
        const cursor=params.get('or')?.match(/id\.lt\.([^)]*)/)?.[1];
        return route.fulfill({json:archive.filter(row=>!cursor||row.id<cursor).slice(0,60)});
      });
      await page.evaluate(()=>{
       const original=sb.channel;
       sb.channel=name=>{
        if(name!=='mgeneral')return original(name);
        return {on(event,filter,handler){window.channelEvent=handler;return this},subscribe(){return this},async unsubscribe(){return 'ok'}};
       };
       return textView(ch);
      });
      const chat=page.locator('.community-chat');
      assert.equal(await chat.locator('footer #comp').count(),1);
      assert.equal(await page.locator('main>header #channel-actions button').count(),1);
      assert.equal(await chat.locator('#msgs').evaluate(box=>{
        const rows=[...box.querySelectorAll('.msg')];
        return rows.slice(1).every((row,index)=>row.getBoundingClientRect().top>=rows[index].getBoundingClientRect().bottom);
      }),true,'Channel message rows overlap');
      for(let pageNo=0;pageNo<3;pageNo++){
        await page.getByRole('button',{name:'Carregar mensagens anteriores'}).click();
        await page.waitForFunction(total=>document.querySelectorAll('#msgs .msg').length===total,120+pageNo*60);
      }
      await page.getByRole('button',{name:'Usar histórico compacto'}).click();
      assert.ok(await page.locator('#msgs .msg').count()<65);
      await page.getByRole('button',{name:'Buscar no histórico do canal'}).click();
      await page.getByLabel('Texto da mensagem').fill('Linha 61');
      await page.getByRole('button',{name:'Buscar',exact:true}).click();
      await page.getByRole('button',{name:'Ir à mensagem'}).click();
      await page.waitForFunction(id=>document.activeElement.id==='m'+id,archive.at(-61).id);
      const before=await page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return document.activeElement.getBoundingClientRect().top;
      });
      const extra={...archive[0],id:'00000000-0000-4000-8000-000000000261',user_id:'fixture-guest-1',content:'**Nova mensagem no canal**',
        attachment_path:'fixture/channel-compact.png',attachment_type:'image/png',attachment_name:'Imagem do canal',attachment_size:980};
      await page.route(url=>url.pathname.includes('/storage/v1/object/')&&url.pathname.endsWith('/channel-compact.png'),async route=>route.fulfill({
        contentType:'image/png',body:await fs.readFile(path.join(root,'icons','icon-192.png'))
      }));
      await page.evaluate(row=>window.channelEvent({eventType:'INSERT',new:row}),extra);
      await page.waitForFunction(()=>document.querySelector('#msgs [role=listitem]')?.getAttribute('aria-setsize')==='241');
      const settled=await page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return [document.activeElement.id,document.activeElement.getBoundingClientRect().top];
      });
      assert.equal(settled[0],'m'+archive.at(-61).id);
      assert.ok(Math.abs(settled[1]-before)<6,'Channel position changed '+before+' -> '+settled[1]);
      if(capture)await page.screenshot({path:screenshotPath('roda-canal-compacto'),animations:'disabled'});
      await page.getByRole('button',{name:'Ir para não lidas'}).click();
      await page.locator('#msgs strong').filter({hasText:'Nova mensagem no canal'}).waitFor({timeout:5000});
      await page.getByRole('button',{name:'Imagem do canal'}).scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>document.querySelector('#msgs img[alt="Imagem enviada: Imagem do canal"]')?.naturalWidth===192);
      await page.locator('#msgs').evaluate(box=>{box.scrollTop=box.scrollHeight/2});
      await page.waitForFunction(()=>Number(document.querySelector('#msgs [role=listitem]').getAttribute('aria-posinset'))<190);
      const selection=await page.locator('#msgs').evaluate(box=>{
        const selection=getSelection(),range=document.createRange();
        range.selectNodeContents(box.querySelector('[data-window-id] .message-body p'));
        selection.removeAllRanges();selection.addRange(range);
        box.scrollTop=box.scrollHeight;
        return selection.toString();
      });
      await page.getByRole('button',{name:'Usar histórico compacto'}).waitFor();
      assert.equal(await page.locator('#msgs .msg').count(),241);
      assert.equal(await page.evaluate(()=>getSelection().toString()),selection);
      await page.evaluate(()=>getSelection().removeAllRanges());
      const input=page.getByRole('textbox',{name:'Mensagem do canal'});
      await input.fill('Começo fim');
      await input.evaluate(node=>node.setSelectionRange(7,7));
      await page.getByRole('button',{name:'Abrir emojis'}).click();
      await page.getByRole('searchbox',{name:'Buscar emoji'}).fill('coracao');
      await page.getByRole('searchbox',{name:'Buscar emoji'}).press('ArrowDown');
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Coração');
      if(capture)await page.screenshot({path:screenshotPath('roda-seletor-emojis'),animations:'disabled'});
      await page.keyboard.press('Enter');
      assert.equal(await input.inputValue(),'Começo ❤️fim');
      await input.fill('');
    }
    await page.evaluate(()=>{userSettings.appearance.theme='amoled';applySettings()});
    assert.equal(await page.locator('body').evaluate(body=>getComputedStyle(body).backgroundColor),'rgb(0, 0, 0)');
    await page.screenshot({path:path.join(root,'bin/workspace-amoled-history.png')});
    if(capture){
      await page.evaluate(()=>{
        const box=document.querySelector('#msgs'),saved={rows:[...box.children],scroll:box.scrollTop,mem,roles,memberRoles};
        const fixture=[{id:'nina-fixture',username:'Nina',tag_number:18,status:'online'},
          {id:'caio-fixture',username:'Caio',tag_number:21,status:'away'},
          {id:'lia-fixture',username:'Lia',tag_number:23,status:'online'}];
        fixture.forEach(profile=>{names[profile.id]=profile.username});
        mem=[...mem,...fixture.map(profile=>({user_id:profile.id,role:'member',profiles:profile}))];
        roles=[...roles,{id:'visual-design',name:'Design',position:9,color:'#ffd000'}];
        memberRoles=[...memberRoles,{user_id:'nina-fixture',role_id:'visual-design'}];
        const lines=[
          ['nina-fixture','**Revisão da comunidade**\nAlguém consegue conferir os painéis no celular?'],
          ['nina-fixture','Deixei a lista de pontos em **#geral**.'],
          ['caio-fixture','Consigo conferir hoje. Vou testar a navegação e a troca de janelas.'],
          ['lia-fixture','A versão de teste já tem o novo visual. Segue a marca que usamos nas capas.'],
          ['lia-fixture','Quando terminarmos, revisamos os atalhos na sala de voz.'],
          ['caio-fixture','Combinado, @Nina#0018. A anotação ficou em https://exemplo.invalid/roteiro']
        ];
        box.replaceChildren(...lines.map(([user_id,content],index)=>msgNode({id:'visual-line-'+index,user_id,content,created_at:'2026-12-'+(index===5?'02':'01')+'T19:0'+index+':00Z'})));
        const preview=el('img',{src:'icons/roda-logo-yellow.png',alt:'Marca oficial do RODA',width:94,height:94,style:'border-radius:12px;margin-top:8px'});
        box.querySelector('#mvisual-line-3 .message-body').append(preview);
        if(typeof groupMessageList==='function')groupMessageList(box);
        userSettings.appearance.theme='dark';applySettings();drawMem();box.scrollTop=0;document.activeElement.blur();
        window.restoreVisualChat=()=>{
          box.replaceChildren(...saved.rows);box.scrollTop=saved.scroll;
          ({mem,roles,memberRoles}=saved);
          userSettings.appearance.theme='amoled';applySettings();drawMem();
        };
      });
      await page.locator('#mvisual-line-3 img').evaluate(image=>image.decode());
      if(!baseline){
        assert.equal(await page.locator('#msgs .message-followup').count(),2);
        assert.equal(await page.locator('#msgs [data-day-label]').count(),2);
        assert.equal(await page.locator('#msgs .message-mention').textContent(),'@Nina#0018');
        assert.equal(await page.locator('#msgs .message-link-preview').getAttribute('href'),'https://exemplo.invalid/roteiro');
        await page.evaluate(async()=>{
          const original=userSettings.notifications.desktop;
          userSettings.notifications.desktop=false;
          chs.push({id:'fixture-unread',server_id:srv.id,name:'projetos',kind:'text'});
          drawChs();await notifyChannelMessage({id:'fixture-unread-message',channel_id:'fixture-unread',user_id:'nina-fixture'});
          userSettings.notifications.desktop=original;
        });
        assert.equal(await page.locator('#srvs .sv.has-unread').count(),1);
        assert.equal(await page.locator('#chn [data-channel-id="fixture-unread"]').getAttribute('aria-description'),'Mensagens não lidas');
        await page.evaluate(()=>{unreadChannels.delete('fixture-unread');chs=chs.filter(channel=>channel.id!=='fixture-unread');drawSrvs();drawChs()});
      }
      await page.screenshot({path:screenshotPath('roda-chat'),animations:'disabled'});
      await page.evaluate(()=>window.restoreVisualChat());
    }
    if(!baseline){
      await page.getByRole('button',{name:'Central de notificações'}).click();
      const muteChannel=page.getByRole('button',{name:'Silenciar canal',exact:true});
      const muteServer=page.getByRole('button',{name:'Silenciar servidor',exact:true});
      await muteChannel.click();await muteServer.click();
      assert.equal(await muteChannel.getAttribute('aria-pressed'),'true');
      assert.equal(await muteServer.getAttribute('aria-pressed'),'true');
      if(capture)await page.screenshot({path:screenshotPath('roda-notification-scope'),animations:'disabled'});
      assert.deepEqual(await page.evaluate(async()=>{
        const user=me,mode=viewMode,current=ch;
        const before=appNotifications.length;
        viewMode='home';
        await notifyChannelMessage({id:'muted-fixture',user_id:'someone-else',channel_id:current.id,content:'Não notificar'});
        notificationMutePreference('channel',current.id,false);
        const previousServer=current.server_id;
        current.server_id=srv.id;
        await notifyChannelMessage({id:'muted-server-fixture',user_id:'someone-else',channel_id:current.id,content:'Não notificar'});
        current.server_id=previousServer;
        notificationMutePreference('channel',current.id,true);
        const accountMuted=notificationMutePreference('server',srv.id);
        me={id:'other-account'};
        const otherMuted=notificationMutePreference('server',srv.id);
        me=user;viewMode=mode;
        return [accountMuted,otherMuted,appNotifications.length-before];
      }),[true,false,0]);
      await muteChannel.click();await muteServer.click();
      await page.getByRole('dialog',{name:'Central de notificações'}).getByRole('button',{name:'Fechar',exact:true}).click();
      const preset=await page.evaluate(()=>{
        const low=chooseScreenSharePreset(LivekitClient.ScreenSharePresets,'480',15);
        const capped=chooseScreenSharePreset(LivekitClient.ScreenSharePresets,'480',60);
        const hd=chooseScreenSharePreset(LivekitClient.ScreenSharePresets,'720',15);
        return [low.resolution.height,low.resolution.frameRate,low.encoding.maxFramerate,capped.encoding.maxFramerate,hd.resolution.height,hd.encoding.maxFramerate];
      });
      assert.deepEqual(preset,[480,15,15,30,720,15]);
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator('#comp').waitFor();
    assert.ok(await page.evaluate(()=>document.querySelector('#comp').getBoundingClientRect().bottom<=document.querySelector('#voice-dock').getBoundingClientRect().top));
    await page.screenshot({path:path.join(root,'bin/workspace-amoled-mobile.png'),animations:'disabled'});
    if(capture)await page.screenshot({path:screenshotPath('roda-mobile'),animations:'disabled'});
    if(!baseline){
      const trigger=page.locator('#msgs .msg').first().getByRole('button',{name:'Mais ações da mensagem'});
      await trigger.click();
      assert.equal(await page.getByRole('menuitem',{name:'Responder',exact:true}).count(),1);
      await page.keyboard.press('Escape');
      assert.equal(await trigger.evaluate(button=>button===document.activeElement),true);
    }
    await page.setViewportSize({width:1440,height:900});
    const peerId='11111111-1111-4111-8111-111111111111';
    const dms=messages.map(message=>({...message,sender_id:peerId,recipient_id:'fixture-user'}));
    const archived={...dms.at(-1),id:'00000000-0000-4000-8000-000000000000',content:'DM arquivada fora da janela'};
    let polls=0,revision=0,gapRequests=0;
    const numberedId=index=>'00000000-0000-4000-8000-'+String(index).padStart(12,'0');
    const backlog=Array.from({length:125},(_,i)=>({...dms[0],id:numberedId(191-i),content:'DM desconectada '+(191-i)}));
    await page.route('**/rest/v1/direct_messages?*',async route=>{
      const params=new URL(route.request().url()).searchParams;
      const predicates=params.getAll('or');
      assert.match(predicates[0],/recipient_id\.eq\.fixture-user/);
      assert.ok(predicates[0].includes(peerId));
      if(params.has('content')){
        assert.equal(params.get('content'),'ilike.%arquivada%');
        assert.equal(params.get('sender_id'),'eq.'+peerId);
        assert.equal(params.getAll('created_at').length,2);
        assert.equal(params.get('limit'),'30');
        await route.fulfill({json:[archived]});return;
      }
      if(predicates.length>1){
        if(predicates.length===3){
          assert.match(predicates[1],/id\.gt\.00000000-0000-4000-8000-000000000066/);
          const boundary=predicates[2].match(/id\.lt\.(00000000-0000-4000-8000-\d+)/)?.[1];
          assert.ok(boundary);
          gapRequests++;
          if(gapRequests===1){
            revision=4;
            await page.evaluate(id=>{
              const event={new:{sender_id:id,recipient_id:me.id}};
              window.fixtureDM.hooks[0].handler(event);
              window.fixtureDM.hooks[0].handler(event);
            },peerId);
          }
          await route.fulfill({json:backlog.filter(message=>message.id<boundary).slice(0,60)});return;
        }
        if(predicates[1].includes('id.lte.00000000-0000-4000-8000-000000000000')){
          await route.fulfill({json:[archived]});return;
        }
        assert.match(predicates[1],/id\.lt\.00000000-0000-4000-8000-000000000005/);
        await route.fulfill({json:dms.slice(60)});return;
      }
      polls++;
      const latest={...dms[0],id:'00000000-0000-4000-8000-000000000065',content:'Mensagem recebida durante a leitura'};
      const recovered={...latest,id:'00000000-0000-4000-8000-000000000066',content:'Mensagem após reconexão'};
      const concurrent={...recovered,id:numberedId(192),content:'DM durante a recuperação'};
      const next={...concurrent,id:numberedId(193),content:'**DM na janela compacta**',attachment_path:'fixture/compact.png',
        attachment_name:'Imagem da janela',attachment_type:'image/png',attachment_size:980};
      const newest=revision===5?[next,concurrent,...backlog]:revision===4?[concurrent,...backlog]:revision===3?backlog:revision===2?[recovered,latest]:revision===1||baseline&&polls>1?[latest]:[];
      await route.fulfill({json:[...newest,...dms].slice(0,60)});
    });
    if(!baseline)await page.evaluate(()=>{
      const original=sb.channel.bind(sb),remove=sb.removeChannel.bind(sb);
      sb.channel=name=>{
        if(!name.startsWith('dm-view-'))return original(name);
        const hooks=[];
        return window.fixtureDM={name,hooks,on(event,filter,handler){hooks.push({filter,handler});return this},
          subscribe(callback){this.status=callback;callback('SUBSCRIBED');return this}};
      };
      sb.removeChannel=channel=>{if(channel===window.fixtureDM){window.fixtureDM.removed=true;return Promise.resolve('ok')}return remove(channel)};
    });
    await page.evaluate(id=>openDM({id,username:'Colega de teste',tag_number:2}),peerId);
    await page.getByText('Mensagem de histórico 64',{exact:true}).waitFor();
    if(capture&&baseline){
      await page.getByRole('button',{name:'Abrir perfil'}).click();
      await page.screenshot({path:screenshotPath('roda-preview-perfil'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar perfil'}).click();
    }
    if(!baseline){
      await page.route('**/rest/v1/profiles?*',async route=>{
        if(!new URL(route.request().url()).searchParams.get('select')?.includes('custom_status'))return route.fallback();
        await route.fulfill({json:{display_name:'Colega da Roda',bio:'Um perfil de teste.',custom_status:'Ouvindo música'}});
      });
      await page.getByRole('button',{name:'Abrir perfil'}).click();
      await page.getByText('Um perfil de teste.',{exact:true}).waitFor();
      await page.getByText('Ouvindo música',{exact:true}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-preview-perfil'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar perfil'}).click();
    }

    assert.equal(await page.locator('#msgs .msg').count(),60);
    if(!baseline){
      await page.getByRole('button',{name:'Buscar no histórico da conversa'}).click();
      await page.getByLabel('Texto da mensagem').fill('arquivada');
      await page.getByRole('combobox',{name:'Autor',exact:true}).selectOption(peerId);
      await page.getByLabel('Data da mensagem').fill('2026-12-01');
      await page.getByRole('button',{name:'Buscar',exact:true}).click();
      await page.getByText('DM arquivada fora da janela',{exact:true}).waitFor();
      const jump=page.getByRole('button',{name:'Ir à mensagem',exact:true});
      assert.equal(await jump.count(),1);
      if(capture)await page.screenshot({path:screenshotPath('roda-dm-search')});
      await jump.click();
      await page.getByRole('button',{name:'Voltar à conversa'}).waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'m00000000-0000-4000-8000-000000000000');
      if(capture)await page.screenshot({path:screenshotPath('roda-dm-context'),animations:'disabled'});
      await page.getByRole('button',{name:'Voltar à conversa'}).click();
      assert.equal(await page.locator('#msgs .msg').count(),60);
      const composer=page.getByRole('textbox',{name:'Mensagem privada'});
      await composer.fill('Primeira linha');await composer.press('Shift+Enter');await composer.pressSequentially('Segunda linha');
      assert.equal(await composer.inputValue(),'Primeira linha\nSegunda linha');
      assert.equal(await page.evaluate(id=>localStorage.getItem(draftKey('dm:'+id)),peerId),'Primeira linha\nSegunda linha');
      await composer.fill('');
      assert.deepEqual(await page.evaluate(()=>{
        const line='**Negrito** e '+String.fromCharCode(96)+'<img src=x>'+String.fromCharCode(96);
        const fence=String.fromCharCode(96).repeat(3);
        const node=messageBodyNode({content:line+'\n'+fence+'html\n<script>alert(1)</script>\n'+fence});
        return [node.querySelector('strong')?.textContent,node.querySelector('p code')?.textContent,node.querySelector('pre code')?.textContent,node.querySelectorAll('img,script').length];
      }),['Negrito','<img src=x>','<script>alert(1)</script>',0]);
    }
    await page.locator('#msgs').evaluate(box=>{box.scrollTop=0;window.dmAnchor=box.firstElementChild});
    if(!baseline){
      await page.getByRole('button',{name:'Carregar mensagens anteriores'}).click();
      await page.getByText('Início do histórico',{exact:true}).waitFor();
      assert.equal(await page.locator('#msgs .msg').count(),64);
      const pollBefore= polls;
      revision=1;
      const realtimeStarted=performance.now();
      await page.evaluate(id=>{
        const event={new:{sender_id:id,recipient_id:me.id}};
        window.fixtureDM.hooks[0].handler(event);
        window.fixtureDM.hooks[0].handler(event);
      },peerId);
      await page.getByText('Mensagem recebida durante a leitura',{exact:true}).waitFor({state:'attached',timeout:8000});
      assert.equal(polls,pollBefore+1);
      console.log('DM fixture: deduplicated realtime burst, one GET and rendered in '+Math.round(performance.now()-realtimeStarted)+'ms');
      assert.equal(await page.locator('#msgs .msg').count(),65);
      assert.equal(await page.evaluate(()=>window.dmAnchor.isConnected),true);
      revision=2;
      await page.evaluate(()=>{window.fixtureDM.status('CHANNEL_ERROR');window.fixtureDM.status('SUBSCRIBED')});
      await page.getByText('Mensagem após reconexão',{exact:true}).waitFor({state:'attached'});
      assert.equal(await page.locator('#msgs .msg').count(),66);
      revision=3;
      const gapStart=performance.now();
      await page.evaluate(()=>{window.fixtureDM.status('CHANNEL_ERROR');window.fixtureDM.status('SUBSCRIBED')});
      await page.getByText('DM desconectada 191',{exact:true}).waitFor({state:'attached'});
      await page.getByText('DM durante a recuperação',{exact:true}).waitFor({state:'attached'});
      assert.equal(gapRequests,2);
      assert.deepEqual(await page.locator('#msgs .msg').evaluateAll(rows=>rows.map(row=>Number(row.id.slice(-12)))),Array.from({length:192},(_,i)=>i+1));
      assert.equal(await page.evaluate(()=>window.dmAnchor.isConnected),true);
      console.log('DM fixture: 125 rows recovered, concurrent insert included; 2 latest GETs + 2 cursor pages in '+Math.round(performance.now()-gapStart)+'ms');
      await page.getByRole('button',{name:'Usar histórico compacto'}).click();
      await page.locator('#msgs [data-window-id]').first().waitFor();
      assert.ok(await page.locator('#msgs .msg').count()<60);
      await page.locator('#msgs').evaluate(box=>{box.scrollTop=box.scrollHeight/2});
      await page.waitForFunction(()=>Number(document.querySelector('#msgs [role=listitem]').getAttribute('aria-posinset'))>15);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const stable=await page.locator('#msgs').evaluate(box=>{
        const boundary=box.getBoundingClientRect().top;
        const row=[...box.querySelectorAll('.msg')].find(node=>node.getBoundingClientRect().bottom>boundary);
        return [row.id,row.getBoundingClientRect().top-boundary];
      });
      await page.route(url=>url.pathname.includes('/storage/v1/object/')&&url.pathname.endsWith('/compact.png'),async route=>route.fulfill({
        contentType:'image/png',body:await fs.readFile(path.join(root,'icons','icon-192.png'))
      }));
      revision=5;
      await page.evaluate(id=>window.fixtureDM.hooks[0].handler({new:{sender_id:id,recipient_id:me.id}}),peerId);
      await page.waitForFunction(()=>document.querySelector('#msgs [role=listitem]')?.getAttribute('aria-setsize')==='193');
      const now=await page.locator('#msgs').evaluate((box,id)=>document.getElementById(id).getBoundingClientRect().top-box.getBoundingClientRect().top,stable[0]);
      assert.ok(Math.abs(now-stable[1])<5,'Inserted message shifted the reading anchor by '+Math.abs(now-stable[1])+'px');
      await page.getByRole('button',{name:'Buscar no histórico da conversa'}).click();
      await page.getByLabel('Texto da mensagem').fill('arquivada');
      await page.getByRole('combobox',{name:'Autor',exact:true}).selectOption(peerId);
      await page.getByLabel('Data da mensagem').fill('2026-12-01');
      await page.getByRole('button',{name:'Buscar',exact:true}).click();
      await page.getByRole('button',{name:'Ir à mensagem',exact:true}).click();
      await page.waitForFunction(()=>document.activeElement.id==='m00000000-0000-4000-8000-000000000000');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'m00000000-0000-4000-8000-000000000000');
      await page.getByRole('button',{name:'Voltar à conversa'}).click();
      await page.waitForFunction(id=>!!document.getElementById(id),stable[0]);
      const returned=await page.locator('#msgs').evaluate((box,id)=>document.getElementById(id).getBoundingClientRect().top-box.getBoundingClientRect().top,stable[0]);
      assert.ok(Math.abs(returned-now)<5, 'Expected restored offset '+now+', got '+returned);
      const compactRow=page.locator('#msgs [data-window-id] .msg').nth(5);
      await compactRow.focus();
      const keyStart=await page.evaluate(()=>document.activeElement.id);
      await page.keyboard.press('ArrowDown');
      assert.notEqual(await page.evaluate(()=>document.activeElement.id),keyStart);
      if(capture)await page.screenshot({path:screenshotPath('roda-dm-compact-history'),animations:'disabled'});
      await page.locator('#msgs').evaluate(box=>{box.scrollTop=box.scrollHeight});
      await page.locator('#msgs strong').filter({hasText:'DM na janela compacta'}).waitFor();
      const attachment=page.getByRole('button',{name:'Imagem da janela'});
      await attachment.scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>document.querySelector('#msgs img[alt="Imagem enviada: Imagem da janela"]')?.naturalWidth===192);
      assert.equal(await attachment.isVisible(),true);
      await page.locator('#msgs').evaluate(box=>{box.scrollTop=box.scrollHeight/2});
      await page.waitForFunction(()=>{
        const first=document.querySelector('#msgs [role=listitem]');
        return first&&Number(first.getAttribute('aria-posinset'))<160;
      });

      const selection=await page.locator('#msgs').evaluate(box=>{
        const row=box.querySelector('[data-window-id] .message-body p');
        const selection=getSelection(),range=document.createRange();
        range.selectNodeContents(row);selection.removeAllRanges();selection.addRange(range);
        box.scrollTop=box.scrollHeight;
        return selection.toString();
      });
      await page.getByRole('button',{name:'Usar histórico compacto'}).waitFor();
      assert.equal(await page.locator('#msgs .msg').count(),193);
      assert.equal(await page.evaluate(()=>getSelection().toString()),selection);
      await page.evaluate(()=>getSelection().removeAllRanges());

      await page.evaluate(()=>{
        room.localParticipant.connectionQuality='poor';updateCallQuality();
      });
      assert.equal(await page.locator('#call-quality').textContent(),'Conexão de voz: Instável');
    }
    if(capture)await page.screenshot({path:screenshotPath('roda-dm'),animations:'disabled'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#comp').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.querySelector('#comp').getBoundingClientRect().bottom<=document.querySelector('#voice-dock').getBoundingClientRect().top));
    if(capture)await page.screenshot({path:screenshotPath('roda-dm-mobile'),animations:'disabled'});
    if(capture){
      await page.evaluate(()=>{
        const previous=mem[0].role;
        mem[0].role='admin';
        roles=[{id:'fixture-role',name:'Convidados',color:3461995,position:2},{id:'fixture-role-two',name:'Visitantes',color:3823471,position:1}];
        manageRoles();
        mem[0].role=previous;
      });
      const closeRoles=page.locator('.role-dialog button').filter({hasText:'×'});
      await page.screenshot({path:screenshotPath('roda-beta-cargos'),animations:'disabled'});
      await closeRoles.click();
    }

    if(!baseline){
      await page.evaluate(()=>{stopSocial();window.fixtureDM.hooks[0].handler({new:{sender_id:'11111111-1111-4111-8111-111111111111',recipient_id:me.id}})});
      assert.equal(await page.evaluate(()=>window.fixtureDM.removed),true);
      await page.setViewportSize({width:1440,height:900});
      await page.evaluate(()=>{
        mem[0].role='admin';
        roles=[{id:'fixture-role',name:'Convidados',color:3461995,position:2},{id:'fixture-role-two',name:'Visitantes',color:3823471,position:1}];
        manageRoles();
      });
      await page.route('**/rest/v1/roles?*',async route=>{
        if(route.request().method()!=='PATCH')return route.fallback();
        const payload=route.request().postDataJSON();
        assert.deepEqual(payload,{name:'Organização',color:0x2679af});
        await route.fulfill({json:{id:'fixture-role',position:1,...payload}});
      });
      await page.getByRole('button',{name:'Editar Convidados'}).click();
      await page.getByRole('textbox',{name:'Nome do cargo'}).fill('Organização');
      await page.getByLabel('Cor do cargo').fill('#2679af');
      await page.getByRole('button',{name:'Salvar cargo'}).click();
      await page.getByRole('button',{name:'Editar Organização'}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-beta-cargo-editado'),animations:'disabled'});
      await page.route('**/rest/v1/rpc/roda_reorder_roles',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{target_server:'fixture-server',
          expected_ids:['fixture-role','fixture-role-two'],ordered_ids:['fixture-role-two','fixture-role']});
        await route.fulfill({json:null});
      });
      await page.getByRole('button',{name:'Subir Visitantes'}).click();
      await page.getByText('Ordem dos cargos salva.',{exact:true}).waitFor();
      assert.equal(await page.locator('.role-manager-row b').first().textContent(),'Visitantes');
      await page.route('**/rest/v1/audit_log?*',route=>route.fulfill({json:[{
        id:1,actor_id:'fixture-user',action:'update',target_type:'roles',target_id:'fixture-role-two',
        changes:{depois:{name:'Visitantes'}},created_at:'2026-12-07T17:00:00Z'
      }]}));
      await page.getByRole('button',{name:'Histórico de cargos',exact:true}).click();
      await page.getByText('Alterou Visitantes',{exact:false}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-beta-historico-cargos'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar histórico de cargos'}).click();
      await page.getByRole('button',{name:'Fechar cargos'}).click();
      const mockInvite={code:'11111111-1111-4111-8111-111111111111',used:0,max_uses:1,duration_hours:24,created_at:new Date().toISOString()};
      await page.route('**/rest/v1/roda_server_invites?*',async route=>{
        if(route.request().method()==='POST'){
          assert.deepEqual(route.request().postDataJSON(),{server_id:'fixture-server',duration_hours:24,max_uses:1});
          return route.fulfill({json:mockInvite});
        }
        if(route.request().method()==='DELETE')return route.fulfill({json:{code:mockInvite.code}});
        await route.fulfill({json:[]});
      });
      await page.evaluate(()=>manageTemporaryInvites());
      await page.getByLabel('Validade',{exact:true}).selectOption('24');
      await page.getByRole('button',{name:'Gerar convite'}).click();
      await page.getByText('Convite gerado.',{exact:true}).waitFor();
      assert.match(await page.getByRole('textbox',{name:'Link do convite'}).inputValue(),/convite=11111111/);
      if(capture)await page.screenshot({path:screenshotPath('roda-beta-convites'),animations:'disabled'});
      await page.getByRole('button',{name:'Revogar',exact:true}).click();
      await page.getByRole('button',{name:'Revogar convite',exact:true}).click();
      await page.getByText('Convite revogado.',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Fechar convites'}).click();
      await page.route('**/rest/v1/members?*',async route=>{
        assert.equal(route.request().method(),'DELETE');
        await route.fulfill({json:{user_id:'fixture-removal'}});
      });
      await page.evaluate(()=>{
        window.originalServerPicker=pickSrv;pickSrv=async()=>{};
        mem.push({user_id:'fixture-removal',profiles:{username:'Conta removida'},role:'member'});
        chs.push({id:'fixture-revocation',name:'Voz de teste',kind:'voice',is_private:true});
        drawMem();
      });
      await page.route('**/functions/v1/lk-token',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{
          action:'reconcile_private_room',channel_id:'fixture-revocation',user_id:'fixture-removal'
        });
        await route.fulfill({json:{removed:1}});
      });
      await page.getByRole('button',{name:'Remover Conta removida'}).click();
      await page.getByRole('button',{name:'Remover membro',exact:true}).click();
      await page.getByText('Membro removido.',{exact:true}).waitFor();
      await page.unroute('**/functions/v1/lk-token');
      await page.unroute('**/rest/v1/members?*');
      await page.evaluate(()=>{
        pickSrv=window.originalServerPicker;delete window.originalServerPicker;
        mem=mem.filter(member=>member.user_id!=='fixture-removal');
        chs=chs.filter(channel=>channel.id!=='fixture-revocation');drawMem();
      });

      const catA='fixture-category-a',catB='fixture-category-b';
      let channelSchema='legacy';
      let channelReads=0;
      await page.route('**/rest/v1/channels?*',async route=>{
        const params=new URL(route.request().url()).searchParams;
        if(route.request().method()==='PATCH'){
          assert.equal(params.get('server_id'),'eq.fixture-server');
          assert.equal(params.get('id'),'eq.geral-movel');
          const categoryId=route.request().postDataJSON().category_id;
          assert.ok([catA,catB].includes(categoryId));
          await route.fulfill({json:{id:'geral-movel',category_id:categoryId}});return;
        }
        channelReads++;
        if(params.get('select')==='category_id'){
          assert.equal(params.get('limit'),'0');
          await route.fulfill({json:[]});return;
        }
        assert.equal(params.get('select'),'*');
        assert.equal(params.get('order'),'name.asc');
        const legacy={id:'geral-movel',name:'móvel',kind:'text'};
        const rows=channelSchema==='legacy'?[legacy]:channelSchema==='empty'?[]:[
          {...legacy,category_id:catA,position:2},
          {id:'ordem',name:'ordem',kind:'text',category_id:null,position:1}
        ];
        await route.fulfill({json:rows});
      });
      await page.route('**/rest/v1/categories?*',route=>route.fulfill({json:[]}));
      await page.route('**/rest/v1/rpc/reorder_roda_categories',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{target_server:'fixture-server',ordered_ids:[catB,catA]});
        await route.fulfill({json:null});
      });
      assert.equal(await page.evaluate(async()=>{const result=await loadChannelStructure(srv.id);return !result.ready&&result.channels.data[0].id==='geral-movel'}),true);
      assert.equal(channelReads,1);
      channelSchema='current';
      assert.equal(await page.evaluate(async()=>{const result=await loadChannelStructure(srv.id);return result.ready&&result.channels.data[0].id==='ordem'}),true);
      channelSchema='empty';
      assert.equal(await page.evaluate(async()=>{const result=await loadChannelStructure(srv.id);return result.ready&&result.channels.data.length===0}),true);
      channelSchema='legacy';
      await page.evaluate(([a,b])=>{
        viewMode='server';categoriesReady=true;
        serverCategories=[{id:a,name:'Projetos',position:0},{id:b,name:'Equipe',position:1}];
        mem[0].role='admin';
        chs.push({id:'geral-movel',name:'móvel',kind:'text',category_id:a});
        drawChs();
      },[catA,catB]);
      const projects=page.getByRole('region',{name:'Projetos'});
      const team=page.getByRole('region',{name:'Equipe'});
      await projects.getByRole('button',{name:'Projetos',exact:true}).click();
      assert.equal(await projects.getByRole('button',{name:'# móvel',exact:true}).isVisible(),false);
      await projects.getByRole('button',{name:'Projetos',exact:true}).click();
      await projects.getByRole('button',{name:'Mover móvel',exact:true}).click();
      await page.locator('#modal select').selectOption(catB);
      await page.locator('#modal').getByRole('button',{name:'Mover',exact:true}).click();
      await team.getByRole('button',{name:'# móvel',exact:true}).waitFor();
      await team.getByRole('button',{name:'# móvel',exact:true}).dragTo(projects.getByRole('button',{name:'Projetos',exact:true}));
      await projects.getByRole('button',{name:'# móvel',exact:true}).waitFor();
      await team.getByRole('button',{name:'Subir Equipe'}).click();
      await page.waitForFunction(()=>serverCategories[0]?.name==='Equipe');
      assert.equal(await page.locator('.channel-category').nth(1).getAttribute('aria-label'),'Equipe');
      await page.route('**/rest/v1/channels?*',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{is_private:true});
        await route.fulfill({json:{is_private:true}});
      });
      const grantUser='11111111-1111-4111-8111-111111111111';
      await page.route('**/rest/v1/channel_access_members?*',route=>route.fulfill({json:[]}));
      let grants=0;
      await page.route('**/rest/v1/channel_access_members',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{server_id:'fixture-server',channel_id:'geral-movel',user_id:grantUser});
        grants++;await route.fulfill({status:201});
      });
      await page.evaluate(id=>{
        chs.find(channel=>channel.id==='geral-movel').is_private=false;
        mem.push({user_id:id,role:'member',profiles:{username:'Membro convidado'}});
        drawChs();
      },grantUser);
      await page.getByRole('button',{name:'Acesso a móvel',exact:true}).click();
      await page.getByRole('button',{name:'Tornar canal privado'}).click();
      await page.getByRole('checkbox',{name:'Membro convidado'}).check();
      await page.waitForFunction(()=>!document.querySelector('#channel-access-dialog input')?.disabled);
      assert.equal(grants,1);
      if(capture)await page.screenshot({path:screenshotPath('roda-channel-access'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar acesso ao canal'}).click();
      await page.evaluate(()=>{
        chs.push({id:'fixture-private-voice',name:'Voz restrita',kind:'voice',is_private:true});
        drawChs();
      });
      await page.evaluate(()=>{
        const text=chs.find(item=>item.id==='geral-movel');
        text.inherit_access=true;text.category_id=serverCategories[0].id;
        drawChs();
      });
      let roleGrant;
      await page.route('**/rest/v1/roda_role_channel_access**',async route=>{
        if(route.request().method()==='POST'){
          roleGrant=route.request().postDataJSON();
          return route.fulfill({status:201});
        }
        return route.fulfill({json:[]});
      });
      await page.getByRole('button',{name:'Acesso a móvel',exact:true}).click();
      await page.getByRole('button',{name:'Acesso por cargo',exact:true}).click();
      await page.getByRole('checkbox',{name:'Organização',exact:true}).check();
      await page.getByText('Acesso por cargo salvo.',{exact:true}).waitFor();
      assert.deepEqual(roleGrant,{server_id:'fixture-server',role_id:'fixture-role',channel_id:'geral-movel'});
      if(capture)await page.screenshot({path:screenshotPath('roda-beta-acesso-por-cargo'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar acesso por cargo'}).click();
      await page.getByRole('button',{name:'Fechar acesso ao canal'}).click();
      let reviews=0;
      await page.route('**/functions/v1/lk-token',async route=>{
        assert.deepEqual(route.request().postDataJSON(),{action:'reconcile_private_room',channel_id:'fixture-private-voice'});
        reviews++;
        await route.fulfill(reviews===1?{status:502,json:{error:'fixture'}}:{json:{removed:1}});
      });
      await page.getByRole('button',{name:'Acesso a Voz restrita',exact:true}).click();
      await page.getByRole('button',{name:'Revisar acessos na voz'}).click();
      await page.getByText('A revisão da voz falhou.',{exact:false}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-beta-revisao-voz'),animations:'disabled'});
      await page.getByRole('button',{name:'Revisar acessos na voz'}).click();
      await page.getByText('Sala de voz revisada.',{exact:true}).waitFor();
      assert.equal(reviews,2);
      await page.getByRole('button',{name:'Fechar acesso ao canal'}).click();
      await page.unroute('**/functions/v1/lk-token');
      if(capture){
        await page.evaluate(()=>{ch=chs.find(item=>item.id==='general');drawChs();drawMem();$('#title').textContent=ch.name;return textView(ch)});
        await page.screenshot({path:screenshotPath('roda-channel-categories'),animations:'disabled'});
      }
      const customId='11111111-1111-4111-8111-111111111111';
      const soundsPath='**/rest/v1/roda_soundboard_sounds?*';
      let custom=null;
      await page.route(soundsPath,async route=>{
        if(route.request().method()==='PATCH'){
          custom.name=route.request().postDataJSON().name;
          return route.fulfill({json:{name:custom.name}});
        }
        return route.fulfill({json:custom?[custom]:[]});
      });
      await page.route('**/functions/v1/lk-token',async route=>{
        const payload=route.request().postDataJSON();
        assert.equal(payload.action,'upload_sound');
        assert.equal(payload.server_id,'fixture-server');
        assert.equal(payload.name,'Sino');
        assert.equal(Buffer.from(payload.audio,'base64').length,44);
        custom={id:customId,name:'Sino',duration_ms:150};
        await route.fulfill({json:{id:custom.id,duration_ms:custom.duration_ms}});
      });
      await page.evaluate(()=>manageServerSounds());
      await page.getByLabel('Nome do efeito',{exact:true}).fill('Sino');
      await page.getByLabel('Arquivo WAV',{exact:true}).setInputFiles({name:'sino.wav',mimeType:'audio/wav',buffer:Buffer.alloc(44)});
      await page.getByRole('button',{name:'Cadastrar efeito'}).click();
      await page.getByText('1/12 efeitos personalizados',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Renomear',exact:true}).click();
      await page.getByLabel('Novo nome do efeito').fill('Sino curto');
      await page.getByRole('button',{name:'Salvar nome'}).click();
      await page.getByText('Sino curto',{exact:true}).waitFor();
      if(capture)await page.screenshot({path:screenshotPath('roda-sons-personalizados'),animations:'disabled'});
      await page.getByRole('button',{name:'Fechar sons do servidor'}).click();
      await page.unroute('**/functions/v1/lk-token');
      await page.evaluate(()=>{
        voiceView(voiceChannel);
        room.state='connected';
        window.effects={tone:0,clips:0};
        voiceServer=srv;
        window.AudioContext=class{
          constructor(){this.state='suspended';this.currentTime=0;this.destination={}}
          async resume(){this.state='running'}
          async suspend(){this.state='suspended'}
          async close(){this.state='closed'}
          createOscillator(){return {frequency:{},connect:()=>this,start:()=>window.effects.tone++,stop(){},disconnect(){}}}
          createBuffer(channels,count){return {getChannelData:()=>new Float32Array(count)}}
          createBufferSource(){return {connect(){},disconnect(){},start:()=>window.effects.clips++}}
          createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
        };
        window.effectRoomId=voiceChannel.id;
      });
      const effects=[];
      await page.route('**/functions/v1/lk-token',async route=>{
        const payload=route.request().postDataJSON();
        assert.equal(payload.channel_id,await page.evaluate(()=>window.effectRoomId));
        assert.equal(payload.action,'send_sound');
        effects.push(payload.effect_id);
        await route.fulfill({json:{sent:true}});
      });
      await page.getByRole('button',{name:'Efeitos da chamada',exact:true}).click();
      await page.getByRole('button',{name:'Favoritar Toque'}).click();
      const favoritesOnly=page.getByRole('button',{name:'Só favoritos',exact:true});
      await favoritesOnly.click();
      assert.equal(await page.locator('.soundboard-row').count(),1);
      await favoritesOnly.click();
      assert.equal(await page.locator('.soundboard-row b').first().textContent(),'Toque');
      await page.getByRole('button',{name:'Fechar efeitos da chamada'}).click();
      await page.getByRole('button',{name:'Efeitos da chamada',exact:true}).click();
      assert.equal(await page.getByRole('button',{name:'Favoritar Toque'}).getAttribute('aria-pressed'),'true');
      await page.getByRole('button',{name:'Ouvir prévia de Brilho'}).click();
      assert.equal(effects.length,0);
      await page.getByRole('button',{name:'Enviar efeito Brilho'}).click();
      await page.getByRole('button',{name:'Enviar efeito Brilho'}).click();
      assert.deepEqual(effects,['brilho']);
      await page.getByRole('button',{name:'Ativar escuta de efeitos'}).click();
      assert.deepEqual(await page.evaluate(()=>{
        const dispatch=(identity,id,client=false)=>callSoundboard.receive(room,new TextEncoder().encode(JSON.stringify({id,sender:identity})),client?room.remoteParticipants.get(identity):undefined,'roda-sound-v2');
        const before=window.effects.tone;
        dispatch('fixture-guest-1','toque',true);dispatch('fixture-guest-1','não existe');dispatch('fixture-guest-1','toque');dispatch('fixture-guest-1','toque');
        return window.effects.tone-before;
      }),2);
      await page.locator('.soundboard-muting summary').click();
      await page.getByRole('checkbox',{name:'Convidado 2',exact:true}).check();
      assert.equal(await page.getByRole('checkbox',{name:'Convidado 2',exact:true}).isChecked(),true);
      assert.equal(await page.evaluate(()=>{
        const now=performance.now.bind(performance),before=window.effects.tone;
        performance.now=()=>now()+3000;
        try{
          const send=id=>callSoundboard.receive(room,new TextEncoder().encode(JSON.stringify({id:'toque',sender:id})),undefined,'roda-sound-v2');
          send('fixture-guest-2');send('fixture-guest-3');
          return window.effects.tone-before;
        }finally{delete performance.now}
      }),2);
      await page.getByRole('button',{name:'Favoritar Sino curto'}).click();
      assert.equal(await page.locator('.soundboard-row b').first().textContent(),'Toque');
      assert.equal(await page.evaluate(id=>{
        const real=performance.now.bind(performance);
        performance.now=()=>real()+6500;
        try{
          callSoundboard.receive(room,new TextEncoder().encode(JSON.stringify({id,sender:'fixture-guest-3',pcm:'gICAgICAgIA='})),undefined,'roda-sound-v2');
          return window.effects.clips;
        }finally{delete performance.now}
      },customId),1);
      if(capture)await page.screenshot({path:screenshotPath('roda-soundboard'),animations:'disabled'});
      await page.evaluate(()=>callSoundboard.close(room));
    }
    if(capture){
      await page.evaluate(async()=>{
        const original=fetchFriends;
        const members=['Nina','Caio','Lia'];
        fetchFriends=async()=>members.map((name,index)=>({
          id:'visual-friend-'+index,status:'accepted',peer:{id:'visual-peer-'+index,username:name,tag_number:index+12},
          commonServers:[srv].filter(Boolean)
        }));
        try{await showFriends()}finally{fetchFriends=original}
      });
      await page.getByText('Nina#0012',{exact:true}).last().waitFor();
      await page.screenshot({path:screenshotPath('roda-amigos'),animations:'disabled'});
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: isolated workspace fixture, settings and responsive layout; no real authentication/media tested');
  } finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
