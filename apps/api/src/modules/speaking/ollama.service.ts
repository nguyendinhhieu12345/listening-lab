import { Injectable, ServiceUnavailableException } from '@nestjs/common';

interface EmbedResponse { embeddings?: number[][]; }
interface ChatResponse { message?: { content?: string }; }

@Injectable()
export class OllamaService {
  private readonly baseUrl = (process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434').replace(/\/$/, '');
  private readonly chatModel = process.env.OLLAMA_CHAT_MODEL ?? 'qwen2.5:1.5b';
  private readonly embeddingModel = process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts.length) return [];
    const response = await this.request<EmbedResponse>('/api/embed', {
      model: this.embeddingModel, input: texts, keep_alive: '30m',
    });
    if (!response.embeddings || response.embeddings.length !== texts.length) {
      throw new ServiceUnavailableException('Ollama returned an invalid embedding response');
    }
    return response.embeddings;
  }

  async chat(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    onToken?: (token: string) => void,
  ): Promise<string> {
    if (!onToken) {
      const response = await this.request<ChatResponse>('/api/chat', {
        model: this.chatModel, stream: false, format: 'json', messages, keep_alive: '30m',
        options: { temperature: 0.3, num_ctx: 2048, num_predict: 160 },
      });
      const content = response.message?.content;
      if (!content) throw new ServiceUnavailableException('Ollama returned an empty response');
      return content;
    }

    let response: Response;
    try {
      response = await fetch(this.baseUrl + '/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.chatModel, stream: true, format: 'json', messages, keep_alive: '30m',
          options: { temperature: 0.3, num_ctx: 2048, num_predict: 160 },
        }),
        signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS ?? 120000)),
      });
    } catch {
      throw new ServiceUnavailableException('Cannot reach Ollama. Check that the local Ollama server is running.');
    }
    if (!response.ok || !response.body) {
      throw new ServiceUnavailableException('Ollama streaming request failed (' + response.status + ')');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let complete = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const chunk = JSON.parse(line) as { message?: { content?: string }; error?: string; done?: boolean };
          if (chunk.error) throw new ServiceUnavailableException(chunk.error);
          const token = chunk.message?.content ?? '';
          if (token) { complete += token; onToken(token); }
        }
      }
      if (buffer.trim()) {
        const chunk = JSON.parse(buffer) as { message?: { content?: string }; error?: string };
        if (chunk.error) throw new ServiceUnavailableException(chunk.error);
        const token = chunk.message?.content ?? '';
        if (token) { complete += token; onToken(token); }
      }
    } finally { reader.releaseLock(); }
    if (!complete) throw new ServiceUnavailableException('Ollama returned an empty streamed response');
    return complete;
  }

  async health() {
    try {
      const response = await fetch(this.baseUrl + '/api/tags', { signal: AbortSignal.timeout(5000) });
      const payload = await response.json() as { models?: Array<{ name: string }> };
      const models = payload.models ?? [];
      return {
        connected: response.ok,
        model: this.chatModel,
        embeddingModel: this.embeddingModel,
        chatModelAvailable: models.some(item => item.name === this.chatModel || item.name.startsWith(this.chatModel + ':')),
        embeddingModelAvailable: models.some(item => item.name === this.embeddingModel || item.name.startsWith(this.embeddingModel + ':')),
      };
    } catch {
      return { connected: false, model: this.chatModel, embeddingModel: this.embeddingModel, chatModelAvailable: false, embeddingModelAvailable: false };
    }
  }

  private async request<T>(path: string, body: unknown): Promise<T> {
    try {
      const response = await fetch(this.baseUrl + path, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS ?? 120000)),
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new ServiceUnavailableException('Ollama request failed (' + response.status + '): ' + detail.slice(0, 300));
      }
      return await response.json() as T;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Cannot reach Ollama. Start Ollama and pull the configured models.');
    }
  }
}
