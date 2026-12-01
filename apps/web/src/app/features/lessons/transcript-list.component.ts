import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TranscriptSegment } from './lessons-api.service';

@Component({ selector: 'll-transcript-list', standalone: true, imports: [CommonModule], templateUrl: './transcript-list.component.html', styleUrls: ['./transcript-list.component.css'] })
export class TranscriptListComponent {
  @Input() segments: TranscriptSegment[] = [];
  @Input() activeIndex = 0;
  @Input() activeWordIndex = -1;
  @Output() sentenceSelected = new EventEmitter<number>();
  @Output() wordSelected = new EventEmitter<number>();
  formatTime(milliseconds: number): string {
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }
}
