import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface SpeakingSession { id: string; level: string; topic: string; mode: string; }
export interface SpeakingFeedback {
  reply: string; correction: string | null; explanationVi: string | null;
  betterExpression: string | null; vocabulary: string[]; nextQuestion: string;
}
export interface SpeakingTurn {
  message: { id: string; role: string; content: string };
  feedback: SpeakingFeedback;
}

@Injectable({ providedIn: 'root' })
export class SpeakingApiService {
  constructor(private readonly http: HttpClient) {}
  health(): Observable<{ connected: boolean; model: string; embeddingModel: string }> {
    return this.http.get<{ connected: boolean; model: string; embeddingModel: string }>('/api/v1/speaking/health');
  }
  seed(): Observable<{ seeded: number }> {
    return this.http.post<{ seeded: number }>('/api/v1/speaking/knowledge/seed', {});
  }
  createSession(level: string, topic: string, mode: string): Observable<SpeakingSession> {
    return this.http.post<SpeakingSession>('/api/v1/speaking/conversations', { level, topic, mode });
  }
  sendTurn(id: string, message: string): Observable<SpeakingTurn> {
    return this.http.post<SpeakingTurn>('/api/v1/speaking/conversations/' + id + '/turn', { message });
  }
}
