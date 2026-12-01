import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { timer, switchMap, takeWhile } from 'rxjs';
import { LessonDetail, LessonHistoryItem, LessonsApiService } from './lessons-api.service';\nimport { LessonHistoryComponent } from './lesson-history.component';\nimport { AudioControlsComponent } from './audio-controls.component';\nimport { TranscriptListComponent } from './transcript-list.component';

interface SpeechRecognitionResultLike {
  transcript: string;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

@Component({
  selector: 'll-lesson-upload',
  standalone: true,
  imports: [CommonModule, LessonHistoryComponent, AudioControlsComponent, TranscriptListComponent],
  templateUrl: './lesson-upload.component.html',
  styleUrls: ['./lesson-upload.component.css'],
})
export class LessonUploadComponent {
  @ViewChild('audioPlayer') private audioPlayer?: ElementRef<HTMLAudioElement>;
  private readonly api = inject(LessonsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly history = signal<LessonHistoryItem[]>([]);\n  readonly selectedFile = signal<File | null>(null);
  readonly title = signal('');
  readonly language = signal('en');
  readonly lesson = signal<LessonDetail | null>(null);
  readonly isUploading = signal(false);
  readonly errorMessage = signal('');
  readonly practiceMode = signal<'transcript' | 'cloze' | 'dictation' | 'vocabulary' | 'shadowing' | 'comprehension'>('transcript');
  readonly activeSegmentIndex = signal(0);
  readonly exerciseIndex = signal(0);
  readonly clozeAnswer = signal('');
  readonly dictationAnswer = signal('');
  readonly practiceFeedback = signal('');
  readonly practiceCorrect = signal(false);
  readonly clozeResult = signal<'correct' | 'incorrect' | ''>('');
  readonly clozeCorrectCount = signal(0);
  readonly clozeAnsweredCount = signal(0);
  private clozeAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
  readonly repeatSentence = signal(false);
  readonly sentencePlayback = signal(false);
  readonly loopEnabled = signal(false);
  readonly loopStartMs = signal(0);
  readonly loopEndMs = signal(0);
  readonly currentTimeMs = signal(0);
  readonly clozeBlankCount = signal(1);
  readonly clozeHintVisible = signal(false);
  readonly dictationDiff = signal<string[]>([]);
  readonly savedVocabulary = signal<string[]>([]);
  readonly isRecording = signal(false);
  readonly recordingUrl = signal('');
  readonly comprehensionAnswer = signal('');
  readonly comprehensionFeedback = signal('');
  readonly comprehensionScore = signal(0);
  readonly comprehensionAnswered = signal(false);
  private recorder: MediaRecorder | null = null;
  private recordingChunks: BlobPart[] = [];

  readonly vocabularyLevelFilter = signal<'A2+' | 'all'>('A2+');
  readonly flashcardIndex = signal(0);
  readonly flashcardRevealed = signal(false);
  readonly shadowTranscript = signal('');
  readonly shadowScore = signal<number | null>(null);
  readonly shadowFeedback = signal('');
  readonly isRecognizing = signal(false);
  private speechRecognition: SpeechRecognitionLike | null = null;


  ngOnInit(): void { this.loadHistory(); }\n\n  loadHistory(): void {\n    this.api.getHistory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({\n      next: items => this.history.set(items),\n      error: () => this.errorMessage.set('Không thể tải lịch sử bài nghe. Hãy kiểm tra kết nối API.'),\n    });\n  }\n\n  openHistoryLesson(id: string): void {\n    this.errorMessage.set('');\n    this.selectedFile.set(null);\n    this.api.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({\n      next: lesson => { this.lesson.set(lesson); this.title.set(lesson.title); this.language.set(lesson.transcript?.language || 'en'); },\n      error: error => this.errorMessage.set(this.getErrorMessage(error)),\n    });\n  }\n\n  audioUrl(id: string): string { return this.api.audioUrl(id); }

  toggleRepeatSentence(): void {
    this.repeatSentence.update(value => !value);
  }

  setPracticeMode(mode: 'transcript' | 'cloze' | 'dictation' | 'vocabulary' | 'shadowing' | 'comprehension'): void {
    this.practiceMode.set(mode);
    this.exerciseIndex.set(0);
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.practiceFeedback.set('');
    this.clozeResult.set('');
    this.clozeCorrectCount.set(0);
    this.clozeAnsweredCount.set(0);
    if (this.clozeAdvanceTimer) clearTimeout(this.clozeAdvanceTimer);
  }

  playSegment(index: number): void {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const segment = segments[index];
    const audio = this.audioPlayer?.nativeElement;
    if (!segment || !audio) return;

    // Pause first and wait for the media element to finish seeking to this sentence.
    audio.pause();
    this.activeSegmentIndex.set(index);
    this.sentencePlayback.set(true);
    const targetTime = Math.max(0, segment.startMs / 1000);
    const onSeeked = (): void => {
      audio.removeEventListener('seeked', onSeeked);
      if (!this.sentencePlayback() || this.activeSegmentIndex() !== index) return;
      void audio.play().catch(() => {
        this.sentencePlayback.set(false);
        this.errorMessage.set('Không thể phát câu này. Hãy thử phát lại audio.');
      });
    };

    if (Math.abs(audio.currentTime - targetTime) < 0.04 && !audio.seeking) {
      onSeeked();
      return;
    }
    audio.addEventListener('seeked', onSeeked, { once: true });
    audio.currentTime = targetTime;
  }

  onAudioTimeUpdate(): void {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const audio = this.audioPlayer?.nativeElement;
    if (!audio || !segments.length) return;
    const timeMs = audio.currentTime * 1000;
    this.currentTimeMs.set(timeMs);
    if (this.loopEnabled() && this.loopEndMs() > this.loopStartMs() && timeMs >= this.loopEndMs()) {
      audio.currentTime = this.loopStartMs() / 1000;
      void audio.play();
      return;
    }
    if (this.sentencePlayback()) {
      const selected = segments[this.activeSegmentIndex()];
      if (selected && timeMs >= selected.endMs - 30) {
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

  setLoopStart(): void {
    const audio = this.audioPlayer?.nativeElement;
    if (!audio) return;
    this.loopStartMs.set(Math.round(audio.currentTime * 1000));
    if (this.loopEndMs() <= this.loopStartMs()) this.loopEndMs.set(Math.min(Math.round(audio.duration * 1000) || this.loopStartMs() + 5000, this.loopStartMs() + 5000));
  }

  setLoopEnd(): void {
    const audio = this.audioPlayer?.nativeElement;
    if (!audio) return;
    const end = Math.round(audio.currentTime * 1000);
    if (end <= this.loopStartMs()) {
      this.errorMessage.set('Loop end must be after loop start.');
      return;
    }
    this.loopEndMs.set(end);
    this.loopEnabled.set(true);
    this.errorMessage.set('');
    audio.currentTime = this.loopStartMs() / 1000;
    void audio.play();
  }

  toggleAudioLoop(): void {
    this.loopEnabled.update(value => !value);
  }

  activeWordIndex(segmentIndex: number): number {
    const segment = this.lesson()?.transcript?.segments[segmentIndex];
    if (!segment?.words?.length) return -1;
    const time = this.currentTimeMs();
    return segment.words.findIndex(word => time >= word.startMs && time < word.endMs);
  }

  playWord(startMs: number): void {
    const audio = this.audioPlayer?.nativeElement;
    if (!audio) return;
    this.sentencePlayback.set(false);
    audio.currentTime = startMs / 1000;
    void audio.play();
  }

  setPlaybackRate(event: Event): void {
    const rate = Number((event.target as HTMLSelectElement).value);
    if (this.audioPlayer?.nativeElement && Number.isFinite(rate)) this.audioPlayer.nativeElement.playbackRate = rate;
  }

  private clozeWordIndex(text: string): number {
    const words = text.trim().split(/\s+/);
    return words.length > 1 ? Math.floor(words.length / 2) : 0;
  }

  clozePrompt(text: string): string {
    const words = text.trim().split(/\s+/);
    const blankIndex = this.clozeWordIndex(text);
    return words.map((word, index) => index === blankIndex ? '________' : word).join(' ');
  }

  clozeTarget(text: string): string {
    const words = text.trim().split(/\s+/);
    return (words[this.clozeWordIndex(text)] ?? '').replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
  }

  checkCloze(text: string): void {
    if (this.clozeResult() === 'correct') return;
    const answer = this.normalizeAnswer(this.clozeAnswer());
    const target = this.normalizeAnswer(this.clozeTarget(text));
    if (!answer) {
      this.clozeResult.set('incorrect');
      this.practiceCorrect.set(false);
      this.practiceFeedback.set('Bạn chưa nhập đáp án. Hãy nghe lại và điền từ còn thiếu.');
      return;
    }

    this.clozeAnsweredCount.update(value => value + 1);
    if (answer === target) {
      this.clozeResult.set('correct');
      this.practiceCorrect.set(true);
      this.clozeCorrectCount.update(value => value + 1);
      this.practiceFeedback.set('Chính xác! Bạn đã điền đúng từ còn thiếu.');
      if (this.clozeAdvanceTimer) clearTimeout(this.clozeAdvanceTimer);
      this.clozeAdvanceTimer = setTimeout(() => {
        this.nextExercise();
        this.clozeResult.set('');
        this.clozeAdvanceTimer = null;
      }, 900);
    } else {
      this.clozeResult.set('incorrect');
      this.practiceCorrect.set(false);
      this.practiceFeedback.set('Chưa chính xác. Đáp án đúng là: ' + this.clozeTarget(text));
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
    return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  nextExercise(clearFeedback = true): void {
    if (this.clozeAdvanceTimer) { clearTimeout(this.clozeAdvanceTimer); this.clozeAdvanceTimer = null; }
    this.clozeResult.set('');
    const count = this.lesson()?.transcript?.segments.length ?? 0;
    if (this.exerciseIndex() < count - 1) this.exerciseIndex.update(value => value + 1);
    else this.exerciseIndex.set(count);
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.comprehensionAnswered.set(false);
    this.comprehensionAnswer.set('');
    this.comprehensionFeedback.set('');
    this.shadowTranscript.set('');
    this.shadowScore.set(null);
    this.shadowFeedback.set('');
    if (clearFeedback) this.practiceFeedback.set('');
  }

  previousExercise(): void {
    this.exerciseIndex.update(value => Math.max(0, value - 1));
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.practiceFeedback.set('');
    this.clozeResult.set('');
    this.comprehensionAnswered.set(false);
    this.comprehensionAnswer.set('');
    this.comprehensionFeedback.set('');
    this.shadowTranscript.set('');
    this.shadowScore.set(null);
  }

  restartExercise(): void {
    this.exerciseIndex.set(0);
    this.practiceFeedback.set('');
    this.clozeCorrectCount.set(0);
    this.clozeAnsweredCount.set(0);
    this.clozeResult.set('');
    this.clozeAnswer.set('');
    this.dictationAnswer.set('');
    this.comprehensionAnswered.set(false);
    this.comprehensionAnswer.set('');
    this.comprehensionFeedback.set('');
    this.shadowTranscript.set('');
    this.shadowScore.set(null);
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


  comprehensionOptions(): string[] {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const current = segments[this.exerciseIndex()];
    if (!current) return [];
    const distractors = segments.filter((item, index) => index !== this.exerciseIndex() && item.text !== current.text);
    const selected = distractors.slice(0, 3).map(item => item.text);
    return [current.text, ...selected].sort((a, b) => a.localeCompare(b));
  }

  checkComprehension(answer: string): void {
    if (this.comprehensionAnswered()) return;
    const expected = this.lesson()?.transcript?.segments[this.exerciseIndex()]?.text ?? '';
    this.comprehensionAnswered.set(true);
    this.comprehensionAnswer.set(answer);
    if (this.normalizeAnswer(answer) === this.normalizeAnswer(expected)) {
      this.comprehensionScore.update(value => value + 1);
      this.comprehensionFeedback.set('Đúng. Lựa chọn này khớp với nội dung được phát. Các lựa chọn còn lại là những câu khác trong cùng bài nghe, không khớp với câu ở thời điểm này.');
    } else {
      this.comprehensionFeedback.set('Chưa đúng. Đáp án đúng là câu: “' + expected + '”. Lựa chọn của bạn là một câu khác trong transcript nên không khớp với âm thanh vừa nghe. Hãy phát lại và chú ý các từ khóa phân biệt.');
    }
  }

  vocabularyLevel(word: string): string {
    const a2 = new Set(['appointment','arrange','available','borrow','business','careful','choose','comfortable','customer','decide','different','enough','experience','explain','future','healthy','important','invite','message','minute','necessary','offer','order','possible','prepare','problem','promise','remember','restaurant','service','special','suggest','travel','usually','weather']);
    const b1 = new Set(['achieve','although','audience','behavior','benefit','challenge','compare','consider','conversation','culture','develop','environment','improve','include','increase','opportunity','opinion','organize','probably','purpose','relationship','similar','solution','support','technology','understand']);
    const b2 = new Set(['accurate','alternative','approach','assume','circumstance','consequence','effective','essential','evaluate','evidence','factor','indicate','individual','issue','maintain','occur','particularly','participate','require','specific','strategy','therefore']);
    if (b2.has(word)) return 'B2';
    if (b1.has(word)) return 'B1';
    if (a2.has(word)) return 'A2';
    return 'Unclassified';
  }

  private readonly vocabularyMeanings: Record<string, string> = {
    appointment: 'cuộc hẹn', arrange: 'sắp xếp', available: 'có sẵn; rảnh', borrow: 'mượn',
    business: 'việc kinh doanh; doanh nghiệp', careful: 'cẩn thận', choose: 'lựa chọn',
    comfortable: 'thoải mái', customer: 'khách hàng', decide: 'quyết định', different: 'khác nhau',
    enough: 'đủ', experience: 'kinh nghiệm; trải nghiệm', explain: 'giải thích', future: 'tương lai',
    healthy: 'khỏe mạnh; lành mạnh', important: 'quan trọng', invite: 'mời', message: 'tin nhắn; thông điệp',
    minute: 'phút', necessary: 'cần thiết', offer: 'đề nghị; lời mời', order: 'đặt hàng; thứ tự',
    possible: 'có thể; khả thi', prepare: 'chuẩn bị', problem: 'vấn đề', promise: 'hứa; lời hứa',
    remember: 'nhớ', restaurant: 'nhà hàng', service: 'dịch vụ', special: 'đặc biệt',
    suggest: 'gợi ý; đề xuất', travel: 'du lịch; đi lại', usually: 'thường xuyên',
    weather: 'thời tiết', achieve: 'đạt được', although: 'mặc dù', audience: 'khán giả',
    behavior: 'hành vi', benefit: 'lợi ích', challenge: 'thử thách', compare: 'so sánh',
    consider: 'cân nhắc', conversation: 'cuộc trò chuyện', culture: 'văn hóa', develop: 'phát triển',
    environment: 'môi trường', improve: 'cải thiện', include: 'bao gồm', increase: 'tăng lên',
    opportunity: 'cơ hội', opinion: 'ý kiến', organize: 'tổ chức; sắp xếp', purpose: 'mục đích',
    relationship: 'mối quan hệ', similar: 'tương tự', solution: 'giải pháp', support: 'hỗ trợ',
    technology: 'công nghệ', understand: 'hiểu', accurate: 'chính xác', alternative: 'phương án thay thế',
    approach: 'cách tiếp cận', assume: 'cho rằng; giả định', circumstance: 'hoàn cảnh',
    consequence: 'hậu quả', effective: 'hiệu quả', essential: 'thiết yếu', evaluate: 'đánh giá',
    evidence: 'bằng chứng', factor: 'yếu tố', indicate: 'chỉ ra', individual: 'cá nhân',
    issue: 'vấn đề', maintain: 'duy trì', occur: 'xảy ra', particularly: 'đặc biệt là',
    participate: 'tham gia', require: 'yêu cầu; đòi hỏi', specific: 'cụ thể',
    strategy: 'chiến lược', therefore: 'vì vậy'
  };

  vocabularyMeaning(word: string): string {
    return this.vocabularyMeanings[word.toLowerCase()] ?? 'Chưa có nghĩa trong từ điển tích hợp';
  }

  vocabularyExample(word: string): string {
    const segment = this.lesson()?.transcript?.segments.find(item =>
      item.text.toLowerCase().split(/\\W+/).includes(word.toLowerCase())
    );
    return segment?.text ?? '';
  }

  toggleFlashcard(): void {
    this.flashcardRevealed.update(value => !value);
  }

  moveFlashcard(direction: number): void {
    const count = this.vocabularyEntries().length;
    if (!count) return;
    this.flashcardIndex.update(value => (value + direction + count) % count);
    this.flashcardRevealed.set(false);
  }

  resetFlashcards(): void {
    this.flashcardIndex.set(0);
    this.flashcardRevealed.set(false);
  }

  vocabularyEntries(): Array<{ word: string; level: string; count: number }> {
    const counts = new Map<string, number>();
    for (const segment of this.lesson()?.transcript?.segments ?? []) {
      for (const match of segment.text.toLowerCase().matchAll(/[a-z']{3,}/g)) {
        const word = match[0];
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([word, count]) => ({ word, count, level: this.vocabularyLevel(word) }))
      .filter(item => this.vocabularyLevelFilter() === 'all' || item.level !== 'Unclassified')
      .sort((a, b) => {
        const rank: Record<string, number> = { B2: 0, B1: 1, A2: 2, Unclassified: 3 };
        return rank[a.level] - rank[b.level] || b.count - a.count;
      }).slice(0, 80);
  }

  async startShadowRecognition(): Promise<void> {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      this.shadowFeedback.set('Trình duyệt chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome/Edge và cấp quyền microphone.');
      return;
    }
    const recognition = new Recognition();
    if (!recognition) return;
    this.speechRecognition = recognition;
    recognition.lang = this.language() === 'en' ? 'en-US' : this.language();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = event => {
      const spoken = Array.from(event.results).map((result: ArrayLike<SpeechRecognitionResultLike>) => result[0]?.transcript ?? '').join(' ').trim();
      this.shadowTranscript.set(spoken);
      const expected = this.lesson()?.transcript?.segments[this.exerciseIndex()]?.text ?? '';
      this.shadowScore.set(this.wordMatchPercent(expected, spoken));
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
    recognition.start();
  }

  stopShadowRecognition(): void {
    this.speechRecognition?.stop();
    this.isRecognizing.set(false);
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

  vocabularyWords(): string[] {
    const segments = this.lesson()?.transcript?.segments ?? [];
    const stop = new Set(['the','and','for','you','are','was','were','with','that','this','have','has','but','not','can','will','your','from','they','then','there','what','when','where','how','why','to','of','in','on','at','is','it','be','as','or','we']);
    const counts = new Map<string, number>();
    for (const segment of segments) {
      for (const match of segment.text.toLowerCase().matchAll(/[a-z']{3,}/g)) {
        const word = match[0];
        if (!stop.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([word]) => word).slice(0, 50);
  }

  toggleVocabulary(word: string): void {
    this.savedVocabulary.update(words => words.includes(word) ? words.filter(item => item !== word) : [...words, word]);
  }

  async startRecording(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.errorMessage.set('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.recordingChunks = [];
      this.recorder = new MediaRecorder(stream);
      this.recorder.ondataavailable = event => { if (event.data.size) this.recordingChunks.push(event.data); };
      this.recorder.onstop = () => {
        const blob = new Blob(this.recordingChunks, { type: this.recorder?.mimeType || 'audio/webm' });
        if (this.recordingUrl()) URL.revokeObjectURL(this.recordingUrl());
        this.recordingUrl.set(URL.createObjectURL(blob));
        stream.getTracks().forEach(track => track.stop());
      };
      this.recorder.start();
      this.isRecording.set(true);
    } catch {
      this.errorMessage.set('Microphone permission was denied or unavailable.');
    }
  }

  stopRecording(): void {
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.isRecording.set(false);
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
          this.loadHistory();\n          this.pollLesson(response.id);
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
      next: lesson => { this.lesson.set(lesson); if (lesson.status === 'READY' || lesson.status === 'FAILED') this.loadHistory(); },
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
