const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const code = html.slice(html.indexOf('async function recoverMobileCallSession(){'), html.indexOf('function setupMobileCallSession(){'));
async function scenario(cancelAt) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const events = [];
  const active = {
    state: 'disconnected',
    async connect() { events.push('connect'); if (cancelAt === 'connect') await gate; },
    async disconnect() { events.push('disconnect'); },
    async startAudio() { events.push('audio'); },
    localParticipant: { isMicrophoneEnabled: false, async setMicrophoneEnabled() {} }
  };
  const context = vm.createContext({
    room: active, voiceChannel: { id: 'test' }, voiceAttempt: 1,
    mobileRecoveryBusy: false, mobileCallNeedsReconnect: true, mobileMicWasEnabled: true,
    mobileCallDevice: () => true, window: { LivekitClient: { ConnectionState: { Disconnected: 'disconnected' } } },
    navigator: {}, sb: { functions: { async invoke() {
      if (cancelAt === 'token') await gate;
      return { data: { url: 'test', token: 'test' } };
    } } },
    note() {}, toast() {}, scheduleDraw() {}, setupMobileCallSession() {},
    async startMobileCallKeepalive() {},
    async setCallMicrophone() { events.push('microphone'); },
    microphoneTrackEnded: () => true
  });
  vm.runInContext(code, context);
  const work = vm.runInContext('recoverMobileCallSession()', context);
  await new Promise(resolve => setImmediate(resolve));
  if (!cancelAt) {
    await work;
    assert.deepEqual(events, ['connect', 'audio', 'microphone']);
    assert.equal(context.mobileRecoveryBusy, false);
    return;
  }
  context.room = null;
  context.voiceAttempt++;
  // A subsequent call may already own the recovery lock.
  const nextOwner = {};
  context.mobileRecoveryBusy = nextOwner;
  release();
  await work;
  assert.equal(events.includes('microphone'), false, `${cancelAt}: must not restart microphone after leaving`);
  assert.equal(events.includes('audio'), false, `${cancelAt}: must not resume playback after leaving`);
  if (cancelAt === 'token') assert.equal(events.includes('connect'), false);
  else assert.equal(events.includes('disconnect'), true);
  assert.equal(context.mobileRecoveryBusy, nextOwner, 'old recovery must not clear new call lock');
}
(async () => {
  await scenario(null);
  await scenario('token');
  await scenario('connect');
  console.log('PASS: cancelled mobile recovery does not reconnect or restart media; lock ownership preserved');
})().catch(error => { console.error(error); process.exitCode = 1; });
