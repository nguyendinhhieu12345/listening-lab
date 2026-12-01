import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { TranscriptSegment } from './lessons-api.service';

export type TextPracticeMode = 'cloze' | 'dictation';

@Component({
  selector: 'll-text-practice',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './text-practice.component.html',
  styleUrls: ['./text-practice.component.css'],
})
export class TextPracticeComponent {
  @Input() segments: TranscriptSegment[] = [];
  @Input() mode: TextPracticeMode = 'cloze';
  @Output() playSentence = new EventEmitter<number>();
  readonly index = signal(0);
  readonly clozeAnswer = signal('');
  readonly dictationAnswer = signal('');
  readonly feedback = signal('');
  readonly clozeResult = signal<'correct' | 'incorrect' | ''>('');
  readonly correctCount = signal(0);
  readonly answeredCount = signal(0);
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;

  get currentSegment(): TranscriptSegment | undefined { return this.segments[this.index()]; }
  clozePrompt(text: string): string {
    const words = text.trim().split(/\s+/);
    const blank = words.length > 1 ? Math.floor(words.length / 2) : 0;
    return words.map((word, i) => i === blank ? '________' : word).join(' ');
  }
  private clozeTarget(text: string): string {
    const words = text.trim().split(/\s+/);
    const blank = words.length > 1 ? Math.floor(words.length / 2) : 0;
    return (words[blank] ?? '').replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
  }
  private normalize(value: string): string {
    return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  checkCloze(): void {
    const text = this.currentSegment?.text ?? '';
    if (this.clozeResult() === 'correct') return;
    const answer = this.normalize(this.clozeAnswer());
    const target = this.normalize(this.clozeTarget(text));
    this.answeredCount.update(value => value + 1);
    if (!answer) {
      this.clozeResult.set('incorrect');
      this.feedback.set('Bạn chưa nhập đáp án. Hãy nghe lại và điền từ còn thiếu.');
      return;
    }
    if (answer === target) {
      this.clozeResult.set('correct');
      this.correctCount.update(value => value + 1);
      this.feedback.set('Chính xác! Bạn đã điền đúng từ còn thiếu.');
      if (this.advanceTimer) clearTimeout(this.advanceTimer);
      this.advanceTimer = setTimeout(() => { this.next(); this.advanceTimer = null; }, 900);
    } else {
      this.clozeResult.set('incorrect');
      this.feedback.set('Chưa chính xác. Đáp án đúng là: ' + this.clozeTarget(text));
    }
  }
  checkDictation(): void {
    const expected = this.currentSegment?.text ?? '';
    if (this.normalize(this.dictationAnswer()) === this.normalize(expected)) {
      this.feedback.set('Correct! Moving to the next sentence.');
      this.next();
    } else {
      this.feedback.set('There are some differences. Listen again and correct your sentence.');
    }
  }
  next(): void {
    if (this.advanceTimer) { clearTimeout(this.advanceTimer); this.advanceTimer = null; }
    this.index.update(value => Math.min(this.segments.length, value + 1));
    this.resetAnswer();
  }
  previous(): void { this.index.update(value => Math.max(0, value - 1)); this.resetAnswer(); }
  restart(): void { this.index.set(0); this.correctCount.set(0); this.answeredCount.set(0); this.resetAnswer(); }
  private resetAnswer(): void {
    this.clozeAnswer.set(''); this.dictationAnswer.set(''); this.feedback.set(''); this.clozeResult.set('');
  }
}
