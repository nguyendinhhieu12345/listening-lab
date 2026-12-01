import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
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
              <div class="player-panel">
                <audio #audioPlayer [src]="audioUrl(currentLesson.id)" controls preload="metadata" (timeupdate)="onAudioTimeUpdate()"></audio>
                <div class="player-tools">
                  <label>Playback speed
                    <select class="speed-select" (change)="setPlaybackRate($event)">
                      <option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option>
                    </select>
                  </label>
                  <button type="button" class="small-button" [class.active]="repeatSentence()" (click)="toggleRepeatSentence()">↻ Repeat sentence</button>
                </div>
                <p class="shortcut-note">Shortcuts: Space play/pause · ←/→ ±5s · R replay sentence · Shift+R repeat</p>
              </div>
              <nav class="mode-tabs" aria-label="Practice mode">
                <button type="button" [class.active]="practiceMode() === 'transcript'" (click)="setPracticeMode('transcript')">Transcript</button>
                <button type="button" [class.active]="practiceMode() === 'cloze'" (click)="setPracticeMode('cloze')">Cloze</button>
                <button type="button" [class.active]="practiceMode() === 'dictation'" (click)="setPracticeMode('dictation')">Dictation</button>
              </nav>
              @if (practiceMode() === 'transcript') {
                <ol class="transcript-list">
                  @for (segment of transcript.segments; track segment.id; let i = $index) {
                    <li [class.current]="activeSegmentIndex() === i" (click)="playSegment(i)" tabindex="0" (keydown.enter)="playSegment(i)">
                      <time>{{ formatTime(segment.startMs) }}</time>
                      <p>{{ segment.text }}</p>
                      <button type="button" class="sentence-play" (click)="$event.stopPropagation(); playSegment(i)" aria-label="Play sentence">▶</button>
                    </li>
                  }
                </ol>
              } @else {
                <section class="practice-panel">
                  <div class="practice-heading">
                    <span class="eyebrow">{{ practiceMode() === 'cloze' ? 'LISTEN AND COMPLETE' : 'LISTEN AND TYPE' }}</span>
                    <span class="muted">Sentence {{ exerciseIndex() + 1 }} / {{ transcript.segments.length }}</span>
                  </div>
                  @if (transcript.segments[exerciseIndex()]; as exerciseSegment) {
                    <button type="button" class="listen-button" (click)="playSegment(exerciseIndex())">▶ Listen to this sentence</button>
                    @if (practiceMode() === 'cloze') {
                      <p class="exercise-text">{{ clozePrompt(exerciseSegment.text) }}</p>
                      <input class="text-input answer-input" [value]="clozeAnswer()" (input)="clozeAnswer.set($any($event.target).value)" (keydown.enter)="checkCloze(exerciseSegment.text)" placeholder="Type the missing word..." />
                      <button type="button" class="primary-button" (click)="checkCloze(exerciseSegment.text)">Check answer</button>
                    } @else {
                      <p class="exercise-hint">Listen carefully and type the complete sentence.</p>
                      <textarea class="text-input dictation-input" [value]="dictationAnswer()" (input)="dictationAnswer.set($any($event.target).value)" (keydown.control.enter)="checkDictation(exerciseSegment.text)" placeholder="Type what you hear..."></textarea>
                      <button type="button" class="primary-button" (click)="checkDictation(exerciseSegment.text)">Check sentence</button>
                    }
                    @if (practiceFeedback()) {
                      <p class="practice-feedback" [class.correct]="practiceCorrect()">{{ practiceFeedback() }}</p>
                    }
                    <div class="exercise-actions">
                      <button type="button" class="small-button" (click)="previousExercise()" [disabled]="exerciseIndex() === 0">Previous</button>
                      <button type="button" class="small-button" (click)="nextExercise()" [disabled]="exerciseIndex() >= transcript.segments.length - 1">Skip / Next</button>
                    </div>
                  } @else {
                    <h3>Lesson completed!</h3>
                    <p class="muted">You have reached the end of this practice.</p>
                    <button type="button" class="small-button" (click)="restartExercise()">Practice again</button>
                  }
                </section>
              }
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
    audio{width:100%;height:40px}
    .player-panel{margin:14px 0;padding:14px;border:1px solid #e8ebf3;border-radius:14px;background:#fafbff}
    .player-tools{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:#667085}
    .speed-select{margin-left:7px;border:1px solid #dfe3ed;border-radius:8px;padding:5px;background:#fff}
    .small-button,.sentence-play{border:1px solid #dfe3ed;border-radius:8px;padding:7px 10px;background:#fff;color:#344054;cursor:pointer;font-size:12px}
    .small-button.active{background:#eef0ff;border-color:#6875db;color:#4657d5}
    .small-button:disabled{opacity:.4;cursor:not-allowed}
    .shortcut-note{font-size:10px;color:#98a0b0;margin:10px 0 0}
    .mode-tabs{display:flex;gap:6px;margin:18px 0 10px;border-bottom:1px solid #edf0f5}
    .mode-tabs button{border:0;background:transparent;padding:10px 13px;color:#7b8498;font-weight:700;cursor:pointer;border-bottom:2px solid transparent}
    .mode-tabs button.active{color:#4657d5;border-color:#4657d5}
    .transcript-list{list-style:none;padding:0;margin:0;max-height:480px;overflow:auto}
    .transcript-list li{display:grid;grid-template-columns:48px 1fr 28px;gap:12px;padding:12px 8px;border-top:1px solid #edf0f5;cursor:pointer;border-radius:8px;align-items:start}
    .transcript-list li.current{background:#eef0ff}
    .sentence-play{padding:4px 6px;color:#4657d5}
    .transcript-list time{font-size:11px;color:#6672c9;font-variant-numeric:tabular-nums;padding-top:3px}
    .transcript-list p{margin:0;font-size:14px;line-height:1.55}
    .practice-panel{padding:16px;border:1px solid #e8ebf3;border-radius:14px;background:#fafbff}
    .practice-heading{display:flex;justify-content:space-between;gap:10px;align-items:center}
    .listen-button{margin:16px 0 8px;border:0;border-radius:9px;padding:10px 14px;background:#eef0ff;color:#4657d5;font-weight:700;cursor:pointer}
    .exercise-text{font-size:18px;line-height:1.7;font-weight:650;letter-spacing:.01em}
    .exercise-hint{font-size:13px;color:#667085}
    .answer-input,.dictation-input{margin:8px 0}
    .dictation-input{min-height:100px;resize:vertical}
    .practice-feedback{font-size:13px;color:#b42318;font-weight:650}
    .practice-feedback.correct{color:#187443}
    .exercise-actions{display:flex;justify-content:space-between;margin-top:14px}
    footer{text-align:center;color:#98a0b0;font-size:11px;margin-top:55px}
    @media(max-width:760px){.page{padding:20px 16px}.intro{margin:54px auto 30px}.workspace{grid-template-columns:1fr}.top-note{display:none}}
  `],
})
export class LessonUploadComponent {
  @ViewChild('audioPlayer') private audioPlayer?: ElementRef<HTMLAudioElement>;
  private readonly api = inject(LessonsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedFile = signal<File | null>(null);
  readonly title = signal('');
  readonly language = signal('en');
  readonly lesson = signal<LessonDetail | null>(null);
  readonly isUploading = signal(false);
  readonly errorMessage = signal('');
  readonly practiceMode = signal<'transcript' | 'cloze' | 'dictation'>('transcript');
  readonly activeSegmentIndex = signal(0);
  readonly exerciseIndex = signal(0);
  readonly clozeAnswer = signal('');
  readonly dictationAnswer = signal('');
  readonly practiceFeedback = signal('');
  readonly practiceCorrect = signal(false);
  readonly repeatSentence = signal(false);
  readonly sentencePlayback = signal(false);


  audioUrl(id: string): string { return this.api.audioUrl(id); }

  toggleRepeatSentence(): void {
    this.repeatSentence.update(value => !value);
  }

  setPracticeMode(mode: 'transcript' | 'cloze' | 'dictation'): void {
    this.practiceMode.set(mode);
    this.exerciseIndex.set(0);
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.practiceFeedback.set('');
  }

  playSegment(index: number): void {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const segment = segments[index];
    const audio = this.audioPlayer?.nativeElement;
    if (!segment || !audio) return;
    this.activeSegmentIndex.set(index);
    this.sentencePlayback.set(true);
    audio.currentTime = segment.startMs / 1000;
    void audio.play();
  }

  onAudioTimeUpdate(): void {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const audio = this.audioPlayer?.nativeElement;
    if (!audio || !segments.length) return;
    const timeMs = audio.currentTime * 1000;
    if (this.sentencePlayback()) {
      const selected = segments[this.activeSegmentIndex()];
      if (selected && timeMs >= selected.endMs) {
        if (this.repeatSentence()) {
          audio.currentTime = selected.startMs / 1000;
          void audio.play();
        } else {
          audio.pause();
          this.sentencePlayback.set(false);
        }
      }
      return;
    }
    const index = segments.findIndex(item => timeMs >= item.startMs && timeMs <= item.endMs);
    if (index >= 0) this.activeSegmentIndex.set(index);
  }

  setPlaybackRate(event: Event): void {
    const rate = Number((event.target as HTMLSelectElement).value);
    if (this.audioPlayer?.nativeElement && Number.isFinite(rate)) this.audioPlayer.nativeElement.playbackRate = rate;
  }

  clozePrompt(text: string): string {
    const words = text.split(/\\s+/);
    if (words.length < 2) return '_____';
    const index = Math.floor(words.length / 2);
    return words.map((word, i) => i === index ? '________' : word).join(' ');
  }

  checkCloze(text: string): void {
    const words = text.trim().split(/\\s+/);
    const target = (words[Math.floor(words.length / 2)] ?? '').replace(/^[^\\p{L}\\p{N}']+|[^\\p{L}\\p{N}']+$/gu, '');
    const answer = this.normalizeAnswer(this.clozeAnswer());
    if (answer && answer === this.normalizeAnswer(target)) {
      this.practiceCorrect.set(true);
      this.practiceFeedback.set('Correct! Moving to the next sentence.');
      this.nextExercise(false);
    } else {
      this.practiceCorrect.set(false);
      this.practiceFeedback.set('Not quite. Listen again and try once more.');
    }
  }

  checkDictation(text: string): void {
    if (this.normalizeAnswer(this.dictationAnswer()) === this.normalizeAnswer(text)) {
      this.practiceCorrect.set(true);
      this.practiceFeedback.set('Correct! Moving to the next sentence.');
      this.nextExercise();
    } else {
      this.practiceCorrect.set(false);
      this.practiceFeedback.set('There are some differences. Listen again and correct your sentence.');
    }
  }

  private normalizeAnswer(value: string): string {
    return value.toLocaleLowerCase().replace(/[^\\p{L}\\p{N}' ]/gu, ' ').replace(/\\s+/g, ' ').trim();
  }

  nextExercise(clearFeedback = true): void {
    const count = this.lesson()?.transcript?.segments.length ?? 0;
    if (this.exerciseIndex() < count - 1) this.exerciseIndex.update(value => value + 1);
    else this.exerciseIndex.set(count);
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    if (clearFeedback) this.practiceFeedback.set('');
  }

  previousExercise(): void {
    this.exerciseIndex.update(value => Math.max(0, value - 1));
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.practiceFeedback.set('');
  }

  restartExercise(): void {
    this.exerciseIndex.set(0);
    this.practiceFeedback.set('');
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
  }

  @HostListener('window:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const audio = this.audioPlayer?.nativeElement;
    if (!audio || !this.lesson()?.transcript) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (audio.paused) void audio.play(); else audio.pause();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault(); audio.currentTime = Math.min(audio.duration || Infinity, audio.currentTime + 5);
    } else if (event.key.toLowerCase() === 'r' && event.shiftKey) {
      event.preventDefault(); this.repeatSentence.update(value => !value);
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault(); this.playSegment(this.activeSegmentIndex());
    }
  }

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
