import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { TranscriptSegment } from './lessons-api.service';

@Component({
  selector: 'll-comprehension-practice',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './comprehension-practice.component.html',
  styleUrls: ['./comprehension-practice.component.css'],
})
export class ComprehensionPracticeComponent {
  @Input() segments: TranscriptSegment[] = [];
  @Output() playSentence = new EventEmitter<number>();
  readonly questionIndex = signal(0);
  readonly answer = signal('');
  readonly feedback = signal('');
  readonly score = signal(0);
  readonly answered = signal(false);

  options(): string[] {
    const current = this.segments[this.questionIndex()];
    if (!current) return [];
    const distractors = this.segments.filter((item, index) => index !== this.questionIndex() && item.text !== current.text);
    return [current.text, ...distractors.slice(0, 3).map(item => item.text)].sort((a, b) => a.localeCompare(b));
  }

  checkAnswer(value: string): void {
    if (this.answered()) return;
    const expected = this.segments[this.questionIndex()]?.text ?? '';
    this.answer.set(value);
    this.answered.set(true);
    if (this.normalize(value) === this.normalize(expected)) {
      this.score.update(current => current + 1);
      this.feedback.set('Đúng. Lựa chọn này khớp với nội dung được phát. Các lựa chọn còn lại là những câu khác trong cùng bài nghe, không khớp với câu ở thời điểm này.');
    } else {
      this.feedback.set('Chưa đúng. Đáp án đúng là câu: “' + expected + '”. Lựa chọn của bạn là một câu khác trong transcript nên không khớp với âm thanh vừa nghe. Hãy phát lại và chú ý các từ khóa phân biệt.');
    }
  }

  previousQuestion(): void { this.questionIndex.update(value => Math.max(0, value - 1)); this.resetQuestion(); }
  nextQuestion(): void { this.questionIndex.update(value => Math.min(this.segments.length, value + 1)); this.resetQuestion(); }
  restartPractice(): void { this.questionIndex.set(0); this.score.set(0); this.resetQuestion(); }
  private resetQuestion(): void { this.answered.set(false); this.answer.set(''); this.feedback.set(''); }
  private normalize(value: string): string {
    return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
}
