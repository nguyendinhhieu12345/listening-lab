import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type LessonStatus = 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED';

export interface UploadLessonResponse {
  id: string;
  title: string;
  status: LessonStatus;
  jobId: string;
}

export interface TranscriptSegment {
  id: string;
  sequence: number;
  startMs: number;
  endMs: number;
  text: string;
  words: Array<{ text: string; startMs: number; endMs: number }>;
}

export interface LessonHistoryItem {\n  id: string;\n  title: string;\n  originalName: string;\n  status: LessonStatus;\n  durationMs: number | null;\n  createdAt: string;\n}\n\nexport interface LessonDetail {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  durationMs: number | null;
  status: LessonStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  transcript: {
    language: string | null;
    provider: string | null;
    segments: TranscriptSegment[];
  } | null;
}

@Injectable({ providedIn: 'root' })
export class LessonsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/lessons';

  upload(file: File, title: string, language: string): Observable<UploadLessonResponse> {
    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    form.append('language', language);
    return this.http.post<UploadLessonResponse>(`${this.baseUrl}/upload`, form);
  }

  audioUrl(id: string): string {
    return `${this.baseUrl}/${encodeURIComponent(id)}/audio`;
  }

  getHistory(): Observable<LessonHistoryItem[]> {\n    return this.http.get<LessonHistoryItem[]>(this.baseUrl);\n  }\n\n  getById(id: string): Observable<LessonDetail> {
    return this.http.get<LessonDetail>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
}
