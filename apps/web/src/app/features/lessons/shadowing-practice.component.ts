import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, OnDestroy, signal } from '@angular/core';
import { TranscriptSegment } from './lessons-api.service';

interface RecognitionResult { transcript: string; }
interface RecognitionEvent { results: ArrayLike<ArrayLike<RecognitionResult>>; }
interface RecognitionLike {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

@Component({
  selector: 'll-shadowing-practice',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './shadowing-practice.component.html',
  styleUrls: ['./shadowing-practice.component.css'],
})
export class ShadowingPracticeComponent implements OnDestroy {
  @Input() segments: TranscriptSegment[] = [];
  @Input() language = 'en';
  @Output() playSentence = new EventEmitter<number>();
  readonly exerciseIndex = signal(0);
  readonly shadowTranscript = signal('');
  readonly shadowScore = signal<number | null>(null);
  readonly shadowFeedback = signal('');
  readonly isRecognizing = signal(false);
  readonly videoRecording = signal(false);
  readonly videoUrl = signal<string | null>(null);
  readonly videoError = signal('');
  private videoRecorder: MediaRecorder | null = null;
  private videoStream: MediaStream | null = null;
  private videoChunks: BlobPart[] = [];
  private speechRecognition: RecognitionLike | null = null;

  ngOnDestroy(): void {
    this.stopShadowRecognition();
    this.stopVideoRecording();
    const url = this.videoUrl();
    if (url) URL.revokeObjectURL(url);
  }

  async startVideoRecording(): Promise<void> {
    this.videoError.set('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.videoError.set('Trình duyệt không hỗ trợ quay video. Hãy dùng Chrome hoặc Edge.');
      return;
    }
    try {
      this.videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
        .find(type => MediaRecorder.isTypeSupported(type));
      this.videoRecorder = new MediaRecorder(this.videoStream, mimeType ? { mimeType } : undefined);
      this.videoChunks = [];
      this.videoRecorder.ondataavailable = event => {
        if (event.data.size) this.videoChunks.push(event.data);
      };
      this.videoRecorder.onstop = () => {
        const blob = new Blob(this.videoChunks, { type: this.videoRecorder?.mimeType || 'video/webm' });
        this.stopVideoTracks();
        if (!blob.size) {
          this.videoError.set('Không có dữ liệu video. Hãy thử quay lại.');
          return;
        }
        const previous = this.videoUrl();
        if (previous) URL.revokeObjectURL(previous);
        this.videoUrl.set(URL.createObjectURL(blob));
      };
      this.videoRecorder.start(250);
      this.videoRecording.set(true);
    } catch {
      this.stopVideoTracks();
      this.videoError.set('Không thể truy cập camera/microphone. Hãy cấp quyền camera và microphone cho trình duyệt.');
    }
  }

  stopVideoRecording(): void {
    if (this.videoRecorder?.state === 'recording') this.videoRecorder.stop();
    this.videoRecording.set(false);
  }

  private stopVideoTracks(): void {
    this.videoStream?.getTracks().forEach(track => track.stop());
    this.videoStream = null;
  }

  async startShadowRecognition(): Promise<void> {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => RecognitionLike;
      webkitSpeechRecognition?: new () => RecognitionLike;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      this.shadowFeedback.set('Trình duyệt chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome/Edge và cấp quyền microphone.');
      return;
    }
    const recognition = new Recognition();
    this.speechRecognition = recognition;
    recognition.lang = this.language === 'en' ? 'en-US' : this.language;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = event => {
      const spoken = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').trim();
      this.shadowTranscript.set(spoken);
      this.shadowScore.set(this.wordMatchPercent(this.segments[this.exerciseIndex()]?.text ?? '', spoken));
      this.shadowFeedback.set('Đây là độ khớp từ sau khi chuyển giọng nói thành văn bản, không phải điểm phát âm/accent.');
    };
    recognition.onerror = () => {
      this.isRecognizing.set(false);
      this.shadowFeedback.set('Không nhận diện được giọng nói. Kiểm tra quyền microphone và thử lại.');
    };
    recognition.onend = () => this.isRecognizing.set(false);
    this.shadowTranscript.set('');
    this.shadowScore.set(null);
    this.shadowFeedback.set('Đang nghe bạn đọc câu này…');
    this.isRecognizing.set(true);
    try { recognition.start(); } catch {
      this.isRecognizing.set(false);
      this.shadowFeedback.set('Không thể bắt đầu microphone. Hãy kiểm tra quyền truy cập và thử lại.');
    }
  }

  stopShadowRecognition(): void { this.speechRecognition?.stop(); this.isRecognizing.set(false); }
  previousSentence(): void { this.changeSentence(-1); }
  nextSentence(): void { this.changeSentence(1); }
  restartPractice(): void { this.exerciseIndex.set(0); this.resetAttempt(); }
  private changeSentence(direction: number): void {
    this.exerciseIndex.update(value => Math.max(0, Math.min(this.segments.length - 1, value + direction)));
    this.resetAttempt();
  }
  private resetAttempt(): void {
    this.shadowTranscript.set(''); this.shadowScore.set(null); this.shadowFeedback.set('');
    if (this.isRecognizing()) this.stopShadowRecognition();
  }
  private normalizeAnswer(value: string): string {
    return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  private wordMatchPercent(expected: string, actual: string): number {
    const a = this.normalizeAnswer(expected).split(' ').filter(Boolean);
    const b = this.normalizeAnswer(actual).split(' ').filter(Boolean);
    if (!a.length) return 0;
    const dp = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
    return Math.round((dp[a.length][b.length] / a.length) * 100);
  }
}
