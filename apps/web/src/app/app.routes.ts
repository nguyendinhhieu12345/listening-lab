import { Routes } from '@angular/router';
import { LessonUploadComponent } from './features/lessons/lesson-upload.component';
import { SpeakingRoomComponent } from './features/speaking/speaking-room.component';
import { DictationComponent } from './features/dictation/dictation.component';

export const routes: Routes = [
  { path: '', component: LessonUploadComponent },
  { path: 'speaking', component: SpeakingRoomComponent },
  { path: 'dictation', component: DictationComponent },
  { path: '**', redirectTo: '' },
];
