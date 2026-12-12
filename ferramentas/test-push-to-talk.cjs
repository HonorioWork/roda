const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const start = html.indexOf('const TALK_KEYS=');
const end = html.indexOf('async function startMobileCallKeepalive()',start);
assert.ok(start>=0 && end>start);
const listeners = new Map(), events = [];
let finishUnmute;
const track = {
  mediaStreamTrack:{enabled:true,readyState:'live'},
  async mute(){events.push('mute');this.mediaStreamTrack.enabled=false},
  async unmute(){
    events.push('unmute');
    this.mediaStreamTrack.enabled=true;
    if(finishUnmute===false)await new Promise(resolve=>finishUnmute=resolve);
  }
};
const participant={getTrackPublication:()=>({track})};
const context=vm.createContext({
  room:{localParticipant:participant},joining:false,experimentalTauri:true,setTimeout,clearTimeout,mobileCallDevice:()=>false,draw(){},toast(){},
  userSettings:{voice:{talkKey:'KeyB'}},window:{LivekitClient:{Track:{Source:{Microphone:'mic'}}}},
  document:{hidden:false,hasFocus:()=>false,querySelector:()=>null,addEventListener:(name,fn)=>listeners.set(name,fn)},
  addEventListener:(name,fn)=>listeners.set(name,fn)
});
vm.runInContext(html.slice(start,end),context);
const queue=()=>vm.runInContext('pushToTalk?.queue',context);
const key=(name,code='KeyB',blocked=false)=>listeners.get(name)({code,target:{closest:()=>blocked},preventDefault(){}});
(async()=>{
  context.togglePushToTalk();
  assert.equal(track.mediaStreamTrack.enabled,false);
  await queue();
  key('keydown','KeyV');key('keydown','KeyB',true);await queue();
  assert.equal(events.includes('unmute'),false);
  key('keydown');await queue();assert.equal(track.mediaStreamTrack.enabled,true);
  key('keyup');assert.equal(track.mediaStreamTrack.enabled,false);await queue();
  key('keydown');await queue();listeners.get('blur')();assert.equal(track.mediaStreamTrack.enabled,false);await queue();
  finishUnmute=false;key('keydown');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(track.mediaStreamTrack.enabled,true);
  const released=context.releasePushToTalk(true);
  context.room=null;
  assert.equal(track.mediaStreamTrack.enabled,false);
  finishUnmute();await released;
  assert.equal(track.mediaStreamTrack.enabled,false);
  assert.equal(await queue(),undefined);
  context.room={localParticipant:participant};
  context.document.hidden=true;
  context.togglePushToTalk();
  await queue();
  listeners.get('discordia-global-talk')({detail:true});
  await queue();
  assert.equal(track.mediaStreamTrack.enabled,true);
  listeners.get('discordia-global-talk')({detail:false});
  assert.equal(track.mediaStreamTrack.enabled,false);
  await queue();
  context.releasePushToTalk(true);
  listeners.get('discordia-global-talk')({detail:true});
  assert.equal(track.mediaStreamTrack.enabled,false);
  console.log('PASS: PTT local/global, foco, release, saída e ausência de áudio sem adesão');
})().catch(error=>{console.error(error);process.exitCode=1});
