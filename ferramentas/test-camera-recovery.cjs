const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const start=html.indexOf("document.addEventListener('visibilitychange',async()=>{if(!room||!mobileCallDevice())return;");
const code=html.slice(start,html.indexOf("addEventListener('pageshow'",start));
assert.ok(start>=0);
async function run(stage){
 let callback,release;
 const gate=new Promise(resolve=>release=resolve),events=[];
 const active={localParticipant:{async setCameraEnabled(value){events.push('camera:'+value);if(stage==='camera')await gate}},async disconnect(){events.push('disconnect')}};
 const context=vm.createContext({room:active,voiceAttempt:1,mobileCallDevice:()=>true,
  document:{hidden:false,addEventListener(name,fn){callback=fn}},
  mobileCallBackgrounded:true,restoreCameraAfterBackground:true,
  async recoverMobileCallSession(){if(stage==='recovery')await gate},
  cameraOptions:()=>({}),async applyCameraFilter(){events.push('filter')}
 });
 vm.runInContext(code,context);
 const work=callback();await new Promise(resolve=>setImmediate(resolve));
 if(stage!=='normal'){context.room=null;context.voiceAttempt++}
 release();await work;
 assert.deepEqual(events,stage==='normal'?['camera:true','filter']:stage==='camera'?['camera:true','disconnect']:[]);
}
(async()=>{for(const stage of ['normal','recovery','camera'])await run(stage);console.log('PASS: camera restores only for active call; leaving during camera activation disconnects old room')})().catch(error=>{console.error(error);process.exitCode=1});
