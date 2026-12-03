import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class VoiceService {
  async transcribe(file: Express.Multer.File, language = 'en') {
    const baseUrl = (process.env.AI_SERVICE_URL ?? 'http://127.0.0.1:8001').replace(/\/$/, '');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype || 'audio/webm' }), file.originalname || 'speaking.webm');
    form.append('language', language);
    let response: Response;
    try {
      response = await fetch(baseUrl + '/v1/transcriptions', {
        method: 'POST', body: form,
        signal: AbortSignal.timeout(Number(process.env.SPEECH_TRANSCRIPTION_TIMEOUT_MS ?? 120000)),
      });
    } catch {
      throw new ServiceUnavailableException('Speech recognition service is unavailable. Start the local Faster-Whisper service on port 8001.');
    }
    if (!response.ok) {
      const detail = await response.text();
      if (response.status === 503) throw new ServiceUnavailableException(detail.slice(0, 400));
      throw new BadGatewayException('Speech recognition failed (' + response.status + '): ' + detail.slice(0, 300));
    }
    const result = await response.json() as { segments?: Array<{ text: string }>; language?: string; durationMs?: number };
    const text = (result.segments ?? []).map(segment => segment.text).join(' ').trim();
    if (!text) throw new BadGatewayException('No speech was detected. Please speak more clearly and try again.');
    return { text, language: result.language ?? language, durationMs: result.durationMs ?? null };
  }
}
