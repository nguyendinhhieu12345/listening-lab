import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'll-lesson-upload-form',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './lesson-upload-form.component.html',
  styleUrls: ['./lesson-upload-form.component.css'],
})
export class LessonUploadFormComponent {
  @Input() selectedFile: File | null = null;
  @Input() title = '';
  @Input() language = 'en';
  @Input() isUploading = false;
  @Input() isProcessing = false;
  @Input() errorMessage = '';
  @Output() fileChange = new EventEmitter<Event>();
  @Output() titleInput = new EventEmitter<Event>();
  @Output() languageChange = new EventEmitter<Event>();
  @Output() uploadRequested = new EventEmitter<void>();

  formatBytes(bytes: number): string {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
