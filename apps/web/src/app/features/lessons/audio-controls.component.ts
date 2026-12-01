import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({ selector: 'll-audio-controls', standalone: true, imports: [CommonModule], templateUrl: './audio-controls.component.html', styleUrls: ['./audio-controls.component.css'] })
export class AudioControlsComponent {
  @Input() repeatSentence = false;
  @Input() loopEnabled = false;
  @Input() loopStartLabel = '00:00';
  @Input() loopEndLabel = '00:00';
  @Input() loopValid = false;
  @Output() playbackRateChange = new EventEmitter<Event>();
  @Output() repeatToggle = new EventEmitter<void>();
  @Output() setA = new EventEmitter<void>();
  @Output() setB = new EventEmitter<void>();
  @Output() loopToggle = new EventEmitter<void>();
}
