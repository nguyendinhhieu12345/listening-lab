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

  async chat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>): Promise<string> {
    const response = await this.request<ChatResponse>('/api/chat', {
      model: this.chatModel, stream: false, format: 'json', messages, keep_alive: '30m',
      options: { temperature: 0.3, num_ctx: 2048, num_predict: 160 },
    });
    const content = response.message?.content;
    if (!content) throw new ServiceUnavailableException('Ollama returned an empty response');
    return content;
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
