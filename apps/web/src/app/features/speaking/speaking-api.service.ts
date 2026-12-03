import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface SpeakingSession { id: string; level: string; topic: string; mode: string; }
export interface SpeakingFeedback {
  reply: string; correction: string | null; explanationVi: string | null;
  betterExpression: string | null; vocabulary: string[]; nextQuestion: string;
}
export interface SpeakingTurn { message: { id: string; role: string; content: string }; feedback: SpeakingFeedback; }
export interface SpeakingHistoryItem { id: string; level: string; topic: string; mode: string; createdAt: string; updatedAt: string; messages: Array<{ content: string; role: string }>; }
export interface SpeakingHistoryDetail extends SpeakingSession { messages: Array<{ id: string; role: string; content: string; feedback?: string | null }>; }

@Injectable({ providedIn: 'root' })
export class SpeakingApiService {
  constructor(private readonly http: HttpClient) {}
  health(): Observable<{ connected: boolean; model: string; embeddingModel: string; chatModelAvailable?: boolean }> {
    return this.http.get<{ connected: boolean; model: string; embeddingModel: string; chatModelAvailable?: boolean }>('/api/v1/speaking/health');
  }
  seed(): Observable<{ seeded: number }> { return this.http.post<{ seeded: number }>('/api/v1/speaking/knowledge/seed', {}); }
  listSessions(): Observable<SpeakingHistoryItem[]> { return this.http.get<SpeakingHistoryItem[]>('/api/v1/speaking/conversations'); }
  getSession(id: string): Observable<SpeakingHistoryDetail> { return this.http.get<SpeakingHistoryDetail>('/api/v1/speaking/conversations/' + id); }
  createSession(level: string, topic: string, mode: string): Observable<SpeakingSession> {
    return this.http.post<SpeakingSession>('/api/v1/speaking/conversations', { level, topic, mode });
  }
  transcribeVoice(blob: Blob): Observable<{ text: string; language: string; durationMs: number | null }> {
    const form = new FormData();
    form.append('file', blob, 'speaking-recording.webm');
    form.append('language', 'en');
    return this.http.post<{ text: string; language: string; durationMs: number | null }>('/api/v1/speaking/voice/transcribe', form);
  }
  sendTurn(id: string, message: string): Observable<SpeakingTurn> {
    return this.http.post<SpeakingTurn>('/api/v1/speaking/conversations/' + id + '/turn', { message });
  }
  async sendTurnStream(id: string, message: string, onToken: (token: string) => void): Promise<SpeakingTurn> {
    const response = await fetch('/api/v1/speaking/conversations/' + id + '/turn/stream', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify({ message }),
    });
    if (!response.ok || !response.body) throw new Error('Streaming request failed: HTTP ' + response.status);
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n'); buffer = events.pop() ?? '';
        for (const event of events) {
          const line = event.split('\n').find(item => item.startsWith('data: ')); if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as { type: string; token?: string; result?: SpeakingTurn; message?: string };
          if (payload.type === 'token' && payload.token) onToken(payload.token);
          if (payload.type === 'error') throw new Error(payload.message ?? 'AI response failed');
          if (payload.type === 'done' && payload.result) return payload.result;
        }
      }
    } finally { reader.releaseLock(); }
    throw new Error('The AI stream ended before a complete response was received.');
  }
}
