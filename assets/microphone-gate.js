// Runs on the audio rendering thread. No microphone samples leave this processor.
class RodaMicrophoneGate extends AudioWorkletProcessor {
 static get parameterDescriptors() {
  return [{name:'threshold',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}];
 }

 gain=0;
 openUntil=0;

 process(inputs,outputs,parameters) {
  const input=inputs[0],output=outputs[0],first=input?.[0];
  if(!first||!output?.[0])return true;
  const threshold=parameters.threshold[0];
  let energy=0;
  for(const channel of input)for(const sample of channel)energy+=sample*sample;
  if(!threshold||energy>=threshold*threshold*first.length*input.length){
   this.openUntil=currentFrame+Math.round(sampleRate*.18);
  }
  const target=currentFrame<this.openUntil?1:0;
  const step=1/(sampleRate*(target ? .004 : .035));
  for(let frame=0;frame<first.length;frame++){
   this.gain=target?Math.min(1,this.gain+step):Math.max(0,this.gain-step);
   for(let channel=0;channel<output.length;channel++)output[channel][frame]=(input[channel]||first)[frame]*this.gain;
  }
  return true;
 }
}

registerProcessor('roda-microphone-gate',RodaMicrophoneGate);
