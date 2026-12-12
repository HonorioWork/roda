const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('async function join(c){');
const end = html.indexOf("\naddEventListener('pagehide'", start);
assert.ok(start >= 0 && end > start);

let cards = [];
let left = 0;
const channel = { id: 'voice-test' };
const context = vm.createContext({
  ch: channel, srv: {}, joining: false, room: null, voiceChannel: null, voiceAttempt: 0,
  LivekitClient: {
    RoomEvent: { Disconnected: 'disconnected' },
    VideoPresets: { h720: { resolution: {} } },
    Room: class {
      listeners = new Map();
      on(event, handler) { this.listeners.set(event, handler); return this; }
      async connect() {
        this.listeners.get('disconnected')();
        throw new Error('transport failed');
      }
    }
  },
  sb: { functions: { invoke: async () => ({ data: { url: 'wss://example.invalid', token: 'fake' } }) } },
  $: selector => selector === '#tiles' ? { replaceChildren: card => cards.push(card) } : null,
  console: { error() {} },
  updateVoiceDock() {}, note() {}, voiceView() {}, updateSpeaking() {},
  ErrorState: (title, message, retry) => ({ title, message, retry }),
});
context.window = context;
context.isSecureContext = true;
context.leaveVoice = async () => {
  left++;
  context.voiceAttempt++;
  context.room = null;
  context.joining = false;
};
vm.runInContext(html.slice(start, end), context);
(async () => {
  await context.join(channel);
  assert.equal(left, 1);
  assert.equal(cards.length, 1);
  assert.match(cards[0].title, /Não foi possível entrar/);
  assert.match(cards[0].message, /transporte de voz não completou/);
  assert.equal(typeof cards[0].retry, 'function');
  console.log('PASS: desconexão durante a entrada preserva o erro e a opção de tentar novamente');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
