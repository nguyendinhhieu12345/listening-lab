import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SpeakingApiService, SpeakingFeedback, SpeakingHistoryItem, SpeakingSession } from './speaking-api.service';

interface ChatMessage { role: 'USER' | 'ASSISTANT'; content: string; feedback?: SpeakingFeedback; streaming?: boolean; }
@Component({selector:'ll-speaking-room',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./speaking-room.component.html',styleUrl:'./speaking-room.component.css'})
export class SpeakingRoomComponent implements OnInit,OnDestroy {
 level='A1';topic='Daily Life';mode='teacher';session:SpeakingSession|null=null;messages:ChatMessage[]=[];
 draft='';loading=false;connected=false;modelName='';error='';seeding=false;knowledgeReady=false;healthMessage='Checking local AI...';
 history:SpeakingHistoryItem[]=[];voiceMode=false;voiceListening=false;voiceProcessing=false;voiceSupported=false;interimTranscript='';voiceStatus='Voice mode is off';
 recording=false;transcribing=false;recordingSeconds=0;
 private recorder?:MediaRecorder;private stream?:MediaStream;private chunks:BlobPart[]=[];private recordingTimer?:ReturnType<typeof setInterval>;
 private recognition:any=null;private finalTranscript='';private restartTimer?:ReturnType<typeof setTimeout>;private aiSpeaking=false;voiceTranscript:string[]=[];
 constructor(private readonly api:SpeakingApiService){}

 async ngOnInit(){
  const SpeechRecognitionCtor=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
  this.voiceSupported=!!SpeechRecognitionCtor;
  try{
   const health=await firstValueFrom(this.api.health());this.connected=health.connected&&health.chatModelAvailable!==false;this.modelName=health.model;
   try{this.history=await firstValueFrom(this.api.listSessions());}catch{this.history=[];}
   this.healthMessage=this.connected?'Local AI ready':'Ollama or chat model is unavailable';
   if(this.connected){this.seeding=true;try{await firstValueFrom(this.api.seed());this.knowledgeReady=true;}catch(e){this.error='RAG preparation failed: '+this.errorMessage(e);}finally{this.seeding=false;}}
  }catch(e){this.connected=false;this.healthMessage='Cannot reach local AI';this.error=this.errorMessage(e);}
 }
 ngOnDestroy(){this.stopVoiceConversation();this.stopTracks();if(this.recordingTimer)clearInterval(this.recordingTimer);if('speechSynthesis'in window)window.speechSynthesis.cancel();}
 async start(){
  this.error='';this.loading=true;
  try{this.session=await firstValueFrom(this.api.createSession(this.level,this.topic,this.mode));const greeting='Hello! Let us talk about '+this.topic.toLowerCase()+'. What do you usually do?';this.messages=[{role:'ASSISTANT',content:greeting}];this.history=await firstValueFrom(this.api.listSessions());this.speak(greeting);}
  catch(e){this.error=this.errorMessage(e);}finally{this.loading=false;}
 }
 async openSession(id:string){
  this.error='';this.loading=true;
  try{const saved=await firstValueFrom(this.api.getSession(id));this.session={id:saved.id,level:saved.level,topic:saved.topic,mode:saved.mode};this.level=saved.level;this.topic=saved.topic;this.mode=saved.mode;this.messages=saved.messages.map(item=>{let feedback:SpeakingFeedback|undefined;if(item.feedback){try{feedback=JSON.parse(item.feedback) as SpeakingFeedback;}catch{feedback=undefined;}}return{role:item.role as 'USER'|'ASSISTANT',content:item.content,feedback};});}
  catch(e){this.error=this.errorMessage(e);}finally{this.loading=false;}
 }
 async startVoiceConversation(){
  if(!this.session){this.error='Start a practice session before turning on voice conversation.';return;}
  if(!this.voiceSupported){this.error='Live browser speech recognition is not supported in this browser. Use the Speak & transcribe fallback below, or open this page in the latest Chrome or Edge.';return;}
  this.error='';
  try{
   const permissionStream=await navigator.mediaDevices.getUserMedia({audio:true});permissionStream.getTracks().forEach(track=>track.stop());
   const Ctor=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
   this.recognition=new Ctor();this.recognition.lang='en-US';this.recognition.continuous=false;this.recognition.interimResults=true;this.recognition.maxAlternatives=1;
   this.recognition.onstart=()=>{this.voiceListening=true;this.voiceStatus='Listening — speak naturally';};
   this.recognition.onresult=(event:any)=>{
    let finalText='';let interim='';
    for(let i=event.resultIndex;i<event.results.length;i++){const part=event.results[i][0]?.transcript??'';if(event.results[i].isFinal)finalText+=part+' ';else interim+=part;}
    if(finalText.trim())this.finalTranscript=(this.finalTranscript+' '+finalText).trim();
    this.interimTranscript=[...this.voiceTranscript,this.finalTranscript,interim].filter(Boolean).join(' ');
   };
   this.recognition.onerror=(event:any)=>{
    if(event.error==='not-allowed'||event.error==='service-not-allowed'){this.error='Microphone or speech recognition permission was denied. Allow microphone access in the browser address bar.';this.voiceMode=false;this.voiceStatus='Microphone permission required';}
    else if(event.error!=='no-speech'&&event.error!=='aborted'){this.voiceStatus='Speech recognition interrupted. Reconnecting...';}
   };
   this.recognition.onend=()=>{
    this.voiceListening=false;
    const utterance=this.finalTranscript.trim();
    this.finalTranscript='';
    if(!this.voiceMode)return;
    if(utterance){
      this.voiceTranscript.push(utterance);
      this.interimTranscript=this.voiceTranscript.join(' ');
      if(this.restartTimer)clearTimeout(this.restartTimer);
      void this.submitTurn(utterance,true);
    }else if(!this.voiceProcessing&&!this.aiSpeaking)this.scheduleRecognitionRestart();
   };
   this.voiceTranscript=[];this.interimTranscript='';this.voiceMode=true;this.aiSpeaking=false;this.voiceStatus='Microphone ready — starting listener';this.startRecognition();
  }catch(e){this.error='Cannot access microphone. Click the lock icon beside the address and allow microphone access. '+this.errorMessage(e);}
 }
 stopVoiceConversation(){
  this.voiceMode=false;this.voiceListening=false;this.voiceProcessing=false;this.aiSpeaking=false;this.voiceStatus='Voice mode is off';this.interimTranscript='';this.finalTranscript='';
  if(this.restartTimer)clearTimeout(this.restartTimer);try{this.recognition?.abort();}catch{}this.recognition=null;
  if('speechSynthesis'in window)window.speechSynthesis.cancel();
 }
 private startRecognition(){
  if(!this.voiceMode||!this.recognition||this.loading||this.voiceProcessing||this.aiSpeaking)return;
  try{this.recognition.start();}catch{this.scheduleRecognitionRestart();}
 }
 private scheduleRecognitionRestart(){
  if(!this.voiceMode||this.voiceProcessing||this.aiSpeaking)return;if(this.restartTimer)clearTimeout(this.restartTimer);
  this.restartTimer=setTimeout(()=>{if(this.voiceMode&&!this.loading&&!this.voiceProcessing&&!this.aiSpeaking)this.startRecognition();},500);
 }
 private async submitTurn(text:string,fromVoice=false){
  if(!text.trim()||!this.session||this.loading)return;
  this.draft='';this.messages.push({role:'USER',content:text.trim()});
  const live:ChatMessage={role:'ASSISTANT',content:'',streaming:true};this.messages.push(live);this.loading=true;this.voiceProcessing=fromVoice;if(fromVoice){this.aiSpeaking=false;if(this.restartTimer)clearTimeout(this.restartTimer);this.voiceStatus='Thinking of a reply...';}
  let raw='';
  try{
   const result=await this.api.sendTurnStream(this.session.id,text.trim(),token=>{raw+=token;live.content=this.extractReplyPreview(raw)||'Thinking...';});
   live.content=result.feedback.reply;live.feedback=result.feedback;live.streaming=false;
   this.history=await firstValueFrom(this.api.listSessions());
   if(fromVoice&&this.voiceMode){this.voiceStatus='AI is speaking — microphone paused';this.aiSpeaking=true;}
   this.speak(result.feedback.reply,fromVoice&&this.voiceMode);
  }catch(e){this.messages=this.messages.filter(m=>m!==live);this.error=this.errorMessage(e);this.draft=text;if(fromVoice){this.voiceProcessing=false;this.voiceStatus='Could not get a response. Listening again...';this.scheduleRecognitionRestart();}}
  finally{this.loading=false;if(!fromVoice&&this.voiceMode)this.scheduleRecognitionRestart();}
 }
 async send(){const text=this.draft.trim();if(!text||this.loading)return;await this.submitTurn(text,false);}
 private extractReplyPreview(raw:string):string{
  const match=raw.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/s);if(!match)return'';const partial=match[1].replace(/\\$/g,'');
  try{return JSON.parse('"'+partial+'"');}catch{return partial.replace(/\\n/g,'\n').replace(/\\"/g,'"').replace(/\\\\/g,'\\');}
 }
 speak(text:string,resumeVoice=false){
  if(resumeVoice){this.aiSpeaking=true;this.voiceProcessing=true;this.voiceListening=false;if(this.restartTimer)clearTimeout(this.restartTimer);try{this.recognition?.abort();}catch{}}
  if(!('speechSynthesis'in window)){if(resumeVoice){this.aiSpeaking=false;this.voiceProcessing=false;this.voiceStatus='Your turn — listening';this.scheduleRecognitionRestart();}return;}
  window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='en-US';utterance.rate=this.level==='A1'?.82:this.level==='A2'?.9:.98;
  utterance.onend=()=>{if(resumeVoice&&this.voiceMode){this.aiSpeaking=false;this.voiceProcessing=false;this.voiceStatus='Your turn — listening';this.scheduleRecognitionRestart();}};
  utterance.onerror=()=>{if(resumeVoice&&this.voiceMode){this.aiSpeaking=false;this.voiceProcessing=false;this.voiceStatus='Speech playback ended. Listening again...';this.scheduleRecognitionRestart();}};
  window.speechSynthesis.speak(utterance);
 }
 // Fallback for browsers without SpeechRecognition: record, upload to local Faster-Whisper, then review the transcript.
 async toggleRecording(){
  if(this.recording){this.stopManualRecording();return;}this.error='';
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){this.error='This browser cannot record audio. Try the latest Chrome or Edge.';return;}
  try{this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});const type=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(x=>MediaRecorder.isTypeSupported(x));this.recorder=new MediaRecorder(this.stream,type?{mimeType:type}:undefined);this.chunks=[];this.recordingSeconds=0;
   this.recorder.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};this.recorder.onstop=()=>{this.recording=false;if(this.recordingTimer){clearInterval(this.recordingTimer);this.recordingTimer=undefined;}void this.processRecording();};this.recorder.start(250);this.recording=true;
   this.recordingTimer=setInterval(()=>{this.recordingSeconds++;if(this.recordingSeconds>=60)this.stopManualRecording();},1000);
  }catch(e){this.error='Cannot access microphone. Allow microphone permission and try again. '+this.errorMessage(e);this.stopTracks();}
 }
 private stopManualRecording():void{
  if(this.recordingTimer){clearInterval(this.recordingTimer);this.recordingTimer=undefined;}
  if(this.recorder?.state==='recording')this.recorder.stop();
  else this.recording=false;
 }
 private async processRecording(){
  this.stopTracks();
  const blob=new Blob(this.chunks,{type:this.recorder?.mimeType||'audio/webm'});
  this.chunks=[];
  if(!blob.size){this.error='No audio was recorded.';return;}
  this.transcribing=true;
  try{
   const result=await firstValueFrom(this.api.transcribeVoice(blob));
   const transcript=result.text?.trim();
   if(transcript)this.draft=[this.draft.trim(),transcript].filter(Boolean).join('\n');
  }catch(e){this.error='Transcription failed: '+this.errorMessage(e);}
  finally{this.transcribing=false;this.recorder=undefined;}
 }
 private stopTracks(){this.stream?.getTracks().forEach(track=>track.stop());this.stream=undefined;}
 private errorMessage(error:unknown):string{const v=error as{error?:{message?:string;detail?:string};message?:string};return v.error?.message??v.error?.detail??v.message??'Something went wrong. Check API and local AI services.';}
}
