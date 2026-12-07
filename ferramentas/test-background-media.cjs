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
let reloads = 0;
const image = {
  src: 'blob:https://example.test/original', currentSrc: '', dataset: {}, isConnected: true,
  removeAttribute(name) { if (name === 'src') this.src = ''; }
};
const publication = { isSubscribed: true, setSubscribed() { subscriptions++; } };
const context = vm.createContext({
  nativeWindows: true, nativeWindowHidden: false,
  image, reloadImage: () => { reloads++; image.src = 'blob:https://example.test/revalidated'; },
  document: {
    querySelector() { return null; },
    querySelectorAll(selector) { return selector === '.message-attachment img' ? [image] : []; }
  },
  room: { remoteParticipants: new Map([['peer', { videoTrackPublications: new Map([['video', publication]]) }]]) }
});
vm.runInContext(html.slice(start, end), context);
vm.runInContext('messageImageReloads.set(image, reloadImage)', context);
vm.runInContext('setNativeBackgroundMemory(true)', context);
assert.equal(context.nativeWindowHidden, true);
assert.equal(subscriptions, 0, 'minimizing must not unsubscribe remote video');
assert.equal(image.src, '');
// Leaving the room while hidden must not resurrect subscriptions from the old room.
context.room = null;
vm.runInContext('setNativeBackgroundMemory(false)', context);
assert.equal(subscriptions, 0);
assert.equal(image.src, 'blob:https://example.test/revalidated');
assert.equal(reloads, 1, 'restoring must request a fresh authenticated image');
vm.runInContext('setNativeBackgroundMemory(true); setNativeBackgroundMemory(false)', context);
assert.equal(image.src, 'blob:https://example.test/revalidated');
assert.equal(reloads, 2);
vm.runInContext('setNativeBackgroundMemory(true)', context);
image.isConnected = false;
vm.runInContext('setNativeBackgroundMemory(false)', context);
assert.equal(reloads, 2, 'detached images must not request another preview');
console.log('PASS: background preserves video subscriptions and restores parked images across room exit');
