import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SpeakingApiService, SpeakingFeedback, SpeakingHistoryItem, SpeakingSession } from './speaking-api.service';

interface ChatMessage { role: 'USER' | 'ASSISTANT'; content: string; feedback?: SpeakingFeedback; streaming?: boolean; }
@Component({
  selector: 'll-speaking-room', standalone: true, imports: [CommonModule, FormsModule],
  templateUrl: './speaking-room.component.html', styleUrl: './speaking-room.component.css',
})
export class SpeakingRoomComponent implements OnInit, OnDestroy {
  level = 'A1'; topic = 'Daily Life'; mode = 'teacher';
  session: SpeakingSession | null = null; messages: ChatMessage[] = [];
  draft = ''; loading = false; connected = false; modelName = ''; error = '';
  seeding = false; knowledgeReady = false; healthMessage = 'Checking local AI...';
  recording = false; transcribing = false; recordingSeconds = 0; history: SpeakingHistoryItem[] = [];
  private recorder?: MediaRecorder; private stream?: MediaStream; private chunks: BlobPart[] = [];
  private recordingTimer?: ReturnType<typeof setInterval>;
  constructor(private readonly api: SpeakingApiService) {}

  async ngOnInit() {
    try {
      const health = await firstValueFrom(this.api.health());
      this.connected = health.connected && health.chatModelAvailable !== false;
      this.modelName = health.model;
      try { this.history = await firstValueFrom(this.api.listSessions()); } catch { this.history = []; }
      this.healthMessage = this.connected ? 'Local AI ready' : 'Ollama or chat model is unavailable';
      if (this.connected) {
        this.seeding = true;
        try { await firstValueFrom(this.api.seed()); this.knowledgeReady = true; }
        catch (error) { this.error = 'AI is online, but RAG seed failed: ' + this.errorMessage(error); }
        finally { this.seeding = false; }
      }
    } catch (error) { this.connected = false; this.healthMessage = 'Cannot reach local AI'; this.error = this.errorMessage(error); }
  }
  ngOnDestroy() {
    this.stopTracks();
    if (this.recordingTimer) clearInterval(this.recordingTimer);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }
  async start() {
    this.error = ''; this.loading = true;
    try {
      this.session = await firstValueFrom(this.api.createSession(this.level, this.topic, this.mode));
      const greeting = 'Hello! Let us talk about ' + this.topic.toLowerCase() + '. What do you usually do?';
      this.messages = [{ role: 'ASSISTANT', content: greeting }]; this.history = await firstValueFrom(this.api.listSessions()); this.speak(greeting);
    } catch (error) { this.error = this.errorMessage(error); }
    finally { this.loading = false; }
  }
  async openSession(id: string) {
    this.error = ''; this.loading = true;
    try {
      const saved = await firstValueFrom(this.api.getSession(id));
      this.session = { id: saved.id, level: saved.level, topic: saved.topic, mode: saved.mode };
      this.level = saved.level; this.topic = saved.topic; this.mode = saved.mode;
      this.messages = saved.messages.map(item => {
        let feedback: SpeakingFeedback | undefined;
        if (item.feedback) { try { feedback = JSON.parse(item.feedback) as SpeakingFeedback; } catch { feedback = undefined; } }
        return { role: item.role as 'USER' | 'ASSISTANT', content: item.content, feedback };
      });
    } catch (error) { this.error = this.errorMessage(error); }
    finally { this.loading = false; }
  }
  async toggleRecording() {
    if (this.recording) { this.recorder?.stop(); return; }
    this.error = '';
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.error = 'This browser does not support microphone recording. Try the latest Chrome or Edge over HTTPS or localhost.'; return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
      this.chunks = []; this.recordingSeconds = 0;
      this.recorder.ondataavailable = event => { if (event.data.size) this.chunks.push(event.data); };
      this.recorder.onerror = () => { this.error = 'Microphone recording failed.'; this.recording = false; this.stopTracks(); };
      this.recorder.onstop = () => void this.processRecording();
      this.recorder.start(250); this.recording = true;
      this.recordingTimer = setInterval(() => {
        this.recordingSeconds += 1;
        if (this.recordingSeconds >= 60 && this.recorder?.state === 'recording') this.recorder.stop();
      }, 1000);
    } catch (error) {
      this.error = 'Cannot access microphone. Please allow microphone permission and try again. ' + this.errorMessage(error);
      this.stopTracks();
    }
  }
  private async processRecording() {
    this.recording = false; this.stopTracks();
    if (this.recordingTimer) clearInterval(this.recordingTimer);
    const blob = new Blob(this.chunks, { type: this.recorder?.mimeType || 'audio/webm' });
    if (!blob.size) { this.error = 'No audio was recorded. Please try again.'; return; }
    this.transcribing = true; this.error = '';
    try {
      const result = await firstValueFrom(this.api.transcribeVoice(blob));
      this.draft = [this.draft.trim(), result.text].filter(Boolean).join(' ');
    } catch (error) { this.error = 'Could not transcribe the recording: ' + this.errorMessage(error); }
    finally { this.transcribing = false; }
  }
  private stopTracks() { this.stream?.getTracks().forEach(track => track.stop()); this.stream = undefined; }
  async send() {
    const text = this.draft.trim();
    if (!text || !this.session || this.loading) return;
    this.draft = ''; this.messages.push({ role: 'USER', content: text });
    const liveMessage: ChatMessage = { role: 'ASSISTANT', content: '', streaming: true };
    this.messages.push(liveMessage); this.loading = true; this.error = '';
    let raw = '';
    try {
      const result = await this.api.sendTurnStream(this.session.id, text, token => {
        raw += token; liveMessage.content = this.extractReplyPreview(raw) || 'AI is writing...';
      });
      liveMessage.content = result.feedback.reply; liveMessage.feedback = result.feedback; liveMessage.streaming = false;
      this.speak(result.feedback.reply); this.history = await firstValueFrom(this.api.listSessions());
    } catch (error) {
      this.messages = this.messages.filter(message => message !== liveMessage);
      this.error = this.errorMessage(error); this.draft = text;
    } finally { this.loading = false; }
  }
  private extractReplyPreview(raw: string): string {
    const match = raw.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/s);
    if (!match) return '';
    const partial = match[1].replace(/\\$/g, '');
    try { return JSON.parse('"' + partial + '"'); }
    catch { return partial.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\'); }
  }
  speak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US'; utterance.rate = this.level === 'A1' ? 0.82 : 0.95; window.speechSynthesis.speak(utterance);
  }
  private errorMessage(error: unknown): string {
    const value = error as { error?: { message?: string; detail?: string }; message?: string };
    return value.error?.message ?? value.error?.detail ?? value.message ?? 'Something went wrong. Check the API and local AI services.';
  }
}