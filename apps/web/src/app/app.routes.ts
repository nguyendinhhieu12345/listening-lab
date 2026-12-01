import { Routes } from '@angular/router';
import { LessonUploadComponent } from './features/lessons/lesson-upload.component';

export const routes: Routes = [
  { path: '', component: LessonUploadComponent },
  { path: '**', redirectTo: '' },
];
