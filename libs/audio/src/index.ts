export interface AudioMetadata{mimeType:string;sizeBytes:number;durationMs?:number;sampleRateHz?:number;channels?:number}
export function isSupportedAudioMimeType(value:string):boolean{return ['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/ogg','audio/webm'].includes(value)}
