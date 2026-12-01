import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { timer, switchMap, takeWhile } from 'rxjs';
import { LessonDetail, LessonsApiService } from './lessons-api.service';

@Component({
  selector: 'll-lesson-upload',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="page">
      <header class="topbar">
        <a class="brand" href="/">
          <span class="brand-mark">LL</span>
          <span>Listening Lab</span>
        </a>
        <span class="top-note">ENGLISH LISTENING WORKSPACE</span>
      </header>

      <section class="intro">
        <p class="eyebrow">LISTEN · UNDERSTAND · REPEAT</p>
        <h1>Turn your audio into a learning lesson.</h1>
        <p class="subtitle">Upload an MP3 and Listening Lab will generate a timestamped transcript for you to practice with.</p>
      </section>

      <section class="workspace">
        <div class="upload-card">
          <div class="card-heading">
            <div>
              <p class="eyebrow">NEW LESSON</p>
              <h2>Upload audio</h2>
            </div>
            <span class="file-limit">MP3 · WAV · M4A · OGG</span>
          </div>

          <label class="dropzone" [class.has-file]="selectedFile()">
            <input type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg" (change)="onFileSelected($event)" />
            <span class="upload-icon">↑</span>
            <strong>{{ selectedFile()?.name ?? 'Choose an audio file' }}</strong>
            <span class="muted">{{ selectedFile() ? formatBytes(selectedFile()!.size) : 'Select a file from your device' }}</span>
            <span class="browse">Browse files</span>
          </label>

          <label class="field-label" for="lesson-title">Lesson title</label>
          <input id="lesson-title" class="text-input" [value]="title()" (input)="onTitleInput($event)" placeholder="e.g. A request from your boss" />

          <label class="field-label" for="lesson-language">Audio language</label>
          <select id="lesson-language" class="text-input" [value]="language()" (change)="onLanguageChange($event)">
            <option value="en">English</option>
            <option value="vi">Vietnamese</option>
            <option value="zh">Chinese</option>
            <option value="ja">Japanese</option>
            <option value="ko">Korean</option>
          </select>

          <button class="primary-button" type="button" [disabled]="!selectedFile() || isUploading() || isProcessing()" (click)="upload()">
            @if (isUploading()) { Uploading... } @else if (isProcessing()) { Processing audio... } @else { Upload and transcribe }
          </button>
          @if (errorMessage()) {
            <p class="error-message" role="alert">{{ errorMessage() }}</p>
          }
        </div>

        @if (lesson(); as currentLesson) {
          <section class="result-card">
            <div class="result-heading">
              <div>
                <p class="eyebrow">TRANSCRIPTION JOB</p>
                <h2>{{ currentLesson.title }}</h2>
              </div>
              <span class="status" [class.ready]="currentLesson.status === 'READY'" [class.failed]="currentLesson.status === 'FAILED'">
                {{ statusLabel(currentLesson.status) }}
              </span>
            </div>
            @if (currentLesson.status === 'PROCESSING' || currentLesson.status === 'UPLOADED') {
              <div class="progress-track"><span></span></div>
              <p class="muted">Your audio is being processed in the background. This page checks for the transcript automatically.</p>
            }
            @if (currentLesson.status === 'FAILED') {
              <p class="error-message">{{ currentLesson.errorMessage || 'Transcription failed. Please try again.' }}</p>
            }
            @if (currentLesson.status === 'READY' && currentLesson.transcript; as transcript) {
              <div class="transcript-meta">
                <span>{{ transcript.segments.length }} segments</span>
                <span>{{ transcript.language || 'Language detected' }}</span>
                <span>{{ currentLesson.durationMs ? formatDuration(currentLesson.durationMs) : '' }}</span>
              </div>
              <ol class="transcript-list">
                @for (segment of transcript.segments; track segment.id) {
                  <li>
                    <time>{{ formatTime(segment.startMs) }}</time>
                    <p>{{ segment.text }}</p>
                  </li>
                }
              </ol>
            }
          </section>
        }
      </section>
      <footer>Listening Lab · Your personal listening practice space</footer>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f5f7fb;color:#172033}
    .page{max-width:1040px;margin:auto;padding:28px 24px 40px}
    .topbar{display:flex;align-items:center;justify-content:space-between}
    .brand{display:flex;align-items:center;gap:11px;color:#172033;text-decoration:none;font-weight:750}
    .brand-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:#4657d5;color:#fff}
    .top-note,.eyebrow{font-size:11px;letter-spacing:.14em;font-weight:750;color:#6672c9}
    .intro{max-width:680px;margin:76px auto 42px}
    h1{font-size:clamp(36px,5vw,56px);line-height:1.06;letter-spacing:-.045em;margin:14px 0}
    .subtitle{font-size:17px;line-height:1.65;color:#667085}
    .workspace{display:grid;grid-template-columns:minmax(0,430px) minmax(0,1fr);gap:22px;align-items:start}
    .upload-card,.result-card{background:#fff;border:1px solid #e6e9f2;border-radius:20px;padding:24px;box-shadow:0 10px 30px #1d2b5508}
    .card-heading,.result-heading{display:flex;justify-content:space-between;gap:12px;align-items:center}
    h2{font-size:21px;margin:6px 0 18px}
    .file-limit,.muted{font-size:12px;color:#7b8498}
    .dropzone{min-height:170px;border:1.5px dashed #cbd1e5;border-radius:15px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:#fafbff;text-align:center;padding:18px}
    .dropzone input{display:none}
    .dropzone.has-file{border-color:#6875db;background:#f8f9ff}
    .upload-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:12px;background:#eceeff;color:#4657d5;font-size:24px}
    .dropzone strong{max-width:100%;overflow-wrap:anywhere;font-size:14px}
    .browse{color:#4657d5;font-size:12px;font-weight:700}
    .field-label{display:block;font-size:12px;font-weight:700;margin:18px 0 7px}
    .text-input{width:100%;border:1px solid #dfe3ed;border-radius:10px;padding:12px 13px;background:#fff;color:#172033;outline:none}
    .text-input:focus{border-color:#6875db;box-shadow:0 0 0 3px #6875db20}
    .primary-button{width:100%;margin-top:22px;padding:13px;border:0;border-radius:11px;background:#4657d5;color:#fff;font-weight:700;cursor:pointer}
    .primary-button:disabled{opacity:.48;cursor:not-allowed}
    .error-message{color:#b42318;font-size:13px;line-height:1.5}
    .status{white-space:nowrap;border-radius:999px;padding:7px 10px;background:#fff3d6;color:#986500;font-size:11px;font-weight:750}
    .status.ready{background:#e8f7ed;color:#187443}.status.failed{background:#ffebe9;color:#b42318}
    .progress-track{height:6px;border-radius:99px;background:#edf0f7;overflow:hidden;margin:8px 0 13px}
    .progress-track span{display:block;width:40%;height:100%;border-radius:99px;background:#6875db;animation:progress 1.5s ease-in-out infinite alternate}
    @keyframes progress{from{transform:translateX(-10%)}to{transform:translateX(160%)}}
    .transcript-meta{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0;color:#7b8498;font-size:11px}
    .transcript-meta span{padding:6px 9px;border-radius:99px;background:#f4f5fa}
    .transcript-list{list-style:none;padding:0;margin:0;max-height:480px;overflow:auto}
    .transcript-list li{display:grid;grid-template-columns:48px 1fr;gap:12px;padding:12px 0;border-top:1px solid #edf0f5}
    .transcript-list time{font-size:11px;color:#6672c9;font-variant-numeric:tabular-nums;padding-top:3px}
    .transcript-list p{margin:0;font-size:14px;line-height:1.55}
    footer{text-align:center;color:#98a0b0;font-size:11px;margin-top:55px}
    @media(max-width:760px){.page{padding:20px 16px}.intro{margin:54px auto 30px}.workspace{grid-template-columns:1fr}.top-note{display:none}}
  `],
})
export class LessonUploadComponent {
  private readonly api = inject(LessonsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedFile = signal<File | null>(null);
  readonly title = signal('');
  readonly language = signal('en');
  readonly lesson = signal<LessonDetail | null>(null);
  readonly isUploading = signal(false);
  readonly errorMessage = signal('');

  isProcessing(): boolean {
    const status = this.lesson()?.status;
    return status === 'UPLOADED' || status === 'PROCESSING';
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile.set(file);
    this.lesson.set(null);
    this.errorMessage.set('');
    if (file && !this.title().trim()) {
      this.title.set(file.name.replace(/\.[^.]+$/, ''));
    }
  }

  onTitleInput(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  onLanguageChange(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value);
  }

  upload(): void {
    const file = this.selectedFile();
    if (!file || this.isUploading() || this.isProcessing()) return;

    this.isUploading.set(true);
    this.errorMessage.set('');
    this.api.upload(file, this.title().trim() || file.name, this.language())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.isUploading.set(false);
          this.lesson.set({
            id: response.id,
            title: response.title,
            originalName: file.name,
            mimeType: file.type,
            durationMs: null,
            status: response.status,
            errorMessage: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            transcript: null,
          });
          this.pollLesson(response.id);
        },
        error: error => {
          this.isUploading.set(false);
          this.errorMessage.set(this.getErrorMessage(error));
        },
      });
  }

  private pollLesson(id: string): void {
    timer(0, 2500).pipe(
      switchMap(() => this.api.getById(id)),
      takeWhile(lesson => lesson.status === 'UPLOADED' || lesson.status === 'PROCESSING', true),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: lesson => this.lesson.set(lesson),
      error: error => this.errorMessage.set(this.getErrorMessage(error)),
    });
  }

  statusLabel(status: string): string {
    return ({ UPLOADED: 'UPLOADED', PROCESSING: 'PROCESSING', READY: 'READY', FAILED: 'FAILED' } as Record<string, string>)[status] ?? status;
  }

  formatBytes(bytes: number): string {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  formatTime(milliseconds: number): string {
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  formatDuration(milliseconds: number): string {
    return this.formatTime(milliseconds);
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      return Array.isArray(message) ? message.join(', ') : message || error.message;
    }
    return 'Something went wrong. Please try again.';
  }
}
