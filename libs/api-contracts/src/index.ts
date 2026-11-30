export interface CreateLessonResponse{id:string;title:string;status:'uploaded'|'processing'|'ready'|'failed'}
export interface AudioTranscriptSegment{id:string;startMs:number;endMs:number;text:string}
export interface TranscriptionJobResponse{jobId:string;lessonId:string;status:'queued'|'processing'|'completed'|'failed'}
