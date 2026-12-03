import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SpeakingApiService, SpeakingFeedback, SpeakingSession } from './speaking-api.service';

interface ChatMessage { role: 'USER' | 'ASSISTANT'; content: string; feedback?: SpeakingFeedback; streaming?: boolean; }

@Component({
  selector: 'll-speaking-room', standalone: true, imports: [CommonModule, FormsModule],
  templateUrl: './speaking-room.component.html', styleUrl: './speaking-room.component.css',
})
export class SpeakingRoomComponent implements OnInit {
  level = 'A1'; topic = 'Daily Life'; mode = 'teacher';
  session: SpeakingSession | null = null;
  messages: ChatMessage[] = [];
  draft = ''; loading = false; connected = false; modelName = ''; error = '';
  seeding = false; knowledgeReady = false; healthMessage = 'Checking local AI...';
  constructor(private readonly api: SpeakingApiService) {}

  async ngOnInit() {
    try {
      const health = await firstValueFrom(this.api.health());
      this.connected = health.connected && health.chatModelAvailable !== false;
      this.modelName = health.model;
      this.healthMessage = this.connected ? 'Local AI ready' : 'Ollama or chat model is unavailable';
      if (this.connected) {
        this.seeding = true;
        try {
          await firstValueFrom(this.api.seed());
          this.knowledgeReady = true;
        } catch (error) {
          this.error = 'AI is online, but RAG seed failed: ' + this.errorMessage(error);
        } finally { this.seeding = false; }
      }
    } catch (error) {
      this.connected = false; this.healthMessage = 'Cannot reach local AI';
      this.error = this.errorMessage(error);
    }
  }

  async start() {
    this.error = ''; this.loading = true;
    try {
      this.session = await firstValueFrom(this.api.createSession(this.level, this.topic, this.mode));
      const greeting = 'Hello! Let us talk about ' + this.topic.toLowerCase() + '. What do you usually do?';
      this.messages = [{ role: 'ASSISTANT', content: greeting }];
      this.speak(greeting);
    } catch (error) { this.error = this.errorMessage(error); }
    finally { this.loading = false; }
  }

  async send() {
    const text = this.draft.trim();
    if (!text || !this.session || this.loading) return;
    this.draft = ''; this.messages.push({ role: 'USER', content: text });
    const liveMessage: ChatMessage = { role: 'ASSISTANT', content: '', streaming: true };
    this.messages.push(liveMessage);
    this.loading = true; this.error = '';
    let raw = '';
    try {
      const result = await this.api.sendTurnStream(this.session.id, text, token => {
        raw += token;
        liveMessage.content = this.extractReplyPreview(raw) || 'AI is writing...';
      });
      liveMessage.content = result.feedback.reply;
      liveMessage.feedback = result.feedback;
      liveMessage.streaming = false;
      this.speak(result.feedback.reply);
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
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US'; utterance.rate = this.level === 'A1' ? 0.82 : 0.95;
    window.speechSynthesis.speak(utterance);
  }

  private errorMessage(error: unknown): string {
    const value = error as { error?: { message?: string }; message?: string };
    return value.error?.message ?? value.message ?? 'Something went wrong. Check the API and Ollama connection.';
  }
}
