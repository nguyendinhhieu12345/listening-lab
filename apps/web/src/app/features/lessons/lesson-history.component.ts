import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { LessonHistoryItem } from './lessons-api.service';

@Component({
  selector: 'll-lesson-history',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './lesson-history.component.html',
  styleUrls: ['./lesson-history.component.css'],
})
export class LessonHistoryComponent {
  @Input() lessons: LessonHistoryItem[] = [];
  @Input() selectedId: string | null = null;
  @Output() lessonSelected = new EventEmitter<string>();

  statusLabel(status: string): string {
    return ({ READY: 'Sẵn sàng', PROCESSING: 'Đang xử lý', UPLOADED: 'Đã tải lên', FAILED: 'Thất bại' } as Record<string, string>)[status] ?? status;
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }
}
