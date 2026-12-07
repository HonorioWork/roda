const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

let Gate;
const context=vm.createContext({
 AudioWorkletProcessor:class {},
 sampleRate:48000,
 currentFrame:0,
 registerProcessor(name,constructor){
  assert.equal(name,'roda-microphone-gate');
  Gate=constructor;
 }
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/microphone-gate.js'),'utf8'),context);
const gate=new Gate();
const lastSample=(amplitudes,threshold,blocks)=>{
 const input=amplitudes.map(amplitude=>new Float32Array(128).fill(amplitude));
 const output=input.map(()=>new Float32Array(128));
 for(let index=0;index<blocks;index++){
  assert.ok(gate.process([input],[output],{threshold:[threshold]}));
  context.currentFrame+=128;
 }
 return output.map(channel=>channel.at(-1));
};
assert.deepEqual(lastSample([.01,.01],.05,3),[0,0]);
assert.ok(lastSample([.01,.2],.05,3)[1]>.19,'voice above the threshold opens both channels');
assert.ok(lastSample([.01,.01],.05,20)[0]>.009,'hold preserves brief gaps');
assert.deepEqual(lastSample([.01,.01],.05,80),[0,0],'weak signal is silenced after hold and release');
assert.ok(lastSample([.01],0,3)[0]>.009,'push-to-talk bypass permits a weak signal');
assert.deepEqual(lastSample([0],0,2),[0],'disabled microphone never produces output');
console.log('PASS: microphone gate threshold, stereo, hold, release and push-to-talk bypass');
