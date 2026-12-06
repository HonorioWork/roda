const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('async function toggleCallPictureInPicture('),html.indexOf('function focusCallTile('));
(async()=>{
 const events=[];
 const document={pictureInPictureEnabled:true,pictureInPictureElement:null,async exitPictureInPicture(){events.push('exit')}};
 const video={readyState:1,async requestPictureInPicture(){events.push('enter')}};
 const context=vm.createContext({document,toast:message=>events.push('notice')});vm.runInContext(code,context);
 await context.toggleCallPictureInPicture(video);assert.deepEqual(events.splice(0),['enter']);
 document.pictureInPictureElement=video;await context.toggleCallPictureInPicture(video);assert.deepEqual(events.splice(0),['exit']);
 document.pictureInPictureElement=null;video.readyState=0;await context.toggleCallPictureInPicture(video);assert.deepEqual(events.splice(0),['notice']);
 document.pictureInPictureEnabled=false;await context.toggleCallPictureInPicture(video);assert.deepEqual(events.splice(0),[]);
 document.pictureInPictureEnabled=true;video.readyState=1;video.requestPictureInPicture=async()=>{throw Error('blocked')};await context.toggleCallPictureInPicture(video);assert.deepEqual(events,['notice']);
 console.log('PASS: PiP feature detection, enter/exit, unloaded video and rejected permission');
})().catch(error=>{console.error(error);process.exitCode=1});
