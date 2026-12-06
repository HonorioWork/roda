const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({me:{id:'one'}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/conversation-scroll.js'),'utf8'),context);
const box=()=>({isConnected:true,scrollTop:0,scrollHeight:2000,clientHeight:500,addEventListener(name,fn){this.save=fn}});
const first=box();assert.equal(context.restoreConversationScroll(first,'channel:a'),false);first.scrollTop=450;first.save();
const second=box();assert.equal(context.restoreConversationScroll(second,'channel:a'),true);assert.equal(second.scrollTop,450);
context.me={id:'two'};const third=box();assert.equal(context.restoreConversationScroll(third,'channel:a'),false);
context.me={id:'one'};second.scrollTop=1500;second.save();const fourth=box();context.restoreConversationScroll(fourth,'channel:a');assert.equal(fourth.scrollTop,2000);
for(let i=0;i<80;i++){const item=box();context.restoreConversationScroll(item,'dm:'+i);item.save()}
assert.equal(vm.runInContext('conversationScrollPositions.size',context),50);
console.log('PASS: reading position, bottom-following, account isolation and bounded storage');
