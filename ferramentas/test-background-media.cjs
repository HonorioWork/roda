const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

// Exercise the actual page handler without requiring a live account or media room.
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('const nativeParkedImages=');
const end = html.indexOf('\n}', start) + 2;
assert.ok(start >= 0 && end > start, 'background handler must be found');
let subscriptions = 0;
const image = {
  src: 'https://example.test/image.png', currentSrc: '', dataset: {}, isConnected: true,
  removeAttribute(name) { if (name === 'src') this.src = ''; }
};
const publication = { isSubscribed: true, setSubscribed() { subscriptions++; } };
const context = vm.createContext({
  nativeWindows: true, nativeWindowHidden: false,
  document: {
    querySelector() { return null; },
    querySelectorAll(selector) { return selector === '.message-attachment img' ? [image] : []; }
  },
  room: { remoteParticipants: new Map([['peer', { videoTrackPublications: new Map([['video', publication]]) }]]) }
});
vm.runInContext(html.slice(start, end), context);
vm.runInContext('setNativeBackgroundMemory(true)', context);
assert.equal(context.nativeWindowHidden, true);
assert.equal(subscriptions, 0, 'minimizing must not unsubscribe remote video');
assert.equal(image.src, '');
// Leaving the room while hidden must not resurrect subscriptions from the old room.
context.room = null;
vm.runInContext('setNativeBackgroundMemory(false)', context);
assert.equal(subscriptions, 0);
assert.equal(image.src, 'https://example.test/image.png');
assert.equal(image.dataset.rodaMemorySrc, undefined);
vm.runInContext('setNativeBackgroundMemory(true); setNativeBackgroundMemory(false)', context);
assert.equal(image.src, 'https://example.test/image.png');
console.log('PASS: background preserves video subscriptions and restores parked images across room exit');
