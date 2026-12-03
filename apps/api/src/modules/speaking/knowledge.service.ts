import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { OllamaService } from './ollama.service';

export interface KnowledgeInput {
  title: string; content: string; level: string; topic: string; category?: string; source?: string;
}

const starter: KnowledgeInput[] = [
  { title: 'Daily routine grammar', level: 'A1', topic: 'Daily Life', category: 'grammar', content: 'Use the present simple for routines. I/you/we/they work; he/she/it works. Ask: What time do you wake up? What do you do every morning? Example: I usually wake up at seven and have breakfast.' },
  { title: 'Daily routine vocabulary', level: 'A1', topic: 'Daily Life', category: 'vocabulary', content: 'wake up: thức dậy; get dressed: mặc quần áo; have breakfast: ăn sáng; go to work: đi làm; take a bus: đi xe buýt; come home: về nhà; go to bed: đi ngủ.' },
  { title: 'Introducing yourself', level: 'A1', topic: 'Introduction', category: 'conversation', content: 'Useful phrases: My name is...; I am from...; I live in...; I work as...; In my free time, I like... Questions: What is your name? Where are you from? What do you do?' },
  { title: 'Talking about hobbies', level: 'A1', topic: 'Hobbies', category: 'conversation', content: 'Use like, love or enjoy + verb-ing: I like playing football. I enjoy listening to music. Useful words: hobby, free time, weekend, practice, relaxing. Ask: What do you do in your free time?' },
  { title: 'Past simple verbs', level: 'A1', topic: 'Daily Life', category: 'grammar', content: 'Use past simple for finished past actions. Regular verbs add -ed: work/worked, play/played. Irregular verbs: go/went, eat/ate, have/had, see/saw, do/did. Example: Yesterday I went to work. Ask: What did you do yesterday?' },
  { title: 'Ordering food', level: 'A1', topic: 'Food', category: 'conversation', content: 'Useful phrases: Can I have a coffee, please? I would like a sandwich. How much is it? Vocabulary: menu, bill, drink, meal, hungry, delicious.' },
  { title: 'Describing your job', level: 'A2', topic: 'Work', category: 'conversation', content: 'Useful language: I work as a frontend developer. I am responsible for building user interfaces. I usually work with a team. Use usually, sometimes and often to describe responsibilities.' },
  { title: 'Giving reasons', level: 'A2', topic: 'Opinions', category: 'grammar', content: 'Use because to give a reason: I like jogging because it helps me relax. Use so to show a result: I was tired, so I went to bed early. Give one reason and one example.' },
  { title: 'Asking for directions', level: 'A2', topic: 'Travel', category: 'conversation', content: 'Useful phrases: Excuse me, how can I get to the station? Is it far from here? Go straight ahead. Turn left or right. It is next to the bank.' },
  { title: 'Future plans', level: 'A2', topic: 'Plans', category: 'grammar', content: 'Use be going to + base verb for plans: I am going to study English tonight. She is going to visit her family. Ask: What are you going to do this weekend?' },
  { title: 'Making conversation', level: 'A2', topic: 'Socializing', category: 'conversation', content: 'Keep a conversation going with follow-up questions: Really? Why do you think so? How often? Who do you go with? What happened next? Answer briefly, then add a reason or example.' },
];

@Injectable()
export class KnowledgeService {
  constructor(private readonly prisma: PrismaService, private readonly ollama: OllamaService) {}

  async seed() {
    const existing = await this.prisma.knowledgeChunk.count({ where: { source: 'listening-lab-starter' } });
    if (existing >= starter.length) {
      return { seeded: 0, totalStarterItems: starter.length, alreadySeeded: true };
    }
    const result = await this.ingest(starter, 'listening-lab-starter');
    return { seeded: result.upserted, totalStarterItems: starter.length, alreadySeeded: false };
  }

  async ingest(documents: KnowledgeInput[], sourcePrefix = 'manual') {
    if (!Array.isArray(documents) || documents.length < 1 || documents.length > 100) {
      throw new BadRequestException('documents must contain between 1 and 100 items');
    }
    const prepared = documents.flatMap((document, index) => {
      if (!document.title?.trim() || !document.content?.trim() || !document.level?.trim() || !document.topic?.trim()) {
        throw new BadRequestException('Each document needs title, content, level and topic');
      }
      const parts = this.splitText(document.content.trim(), 900);
      return parts.map((content, chunkIndex) => ({
        ...document, content, chunkIndex, sourceKey: sourcePrefix + ':' + index + ':' + chunkIndex,
      }));
    });
    const embeddings = await this.ollama.embed(prepared.map(item => item.content));
    for (let index = 0; index < prepared.length; index += 1) {
      const item = prepared[index];
      await this.prisma.knowledgeChunk.upsert({
        where: { sourceKey: item.sourceKey },
        create: {
          sourceKey: item.sourceKey, title: item.title, content: item.content,
          level: item.level.toUpperCase(), topic: item.topic, category: item.category ?? 'general',
          source: item.source ?? sourcePrefix, chunkIndex: item.chunkIndex,
          embedding: JSON.stringify(embeddings[index]),
        },
        update: {
          title: item.title, content: item.content, level: item.level.toUpperCase(), topic: item.topic,
          category: item.category ?? 'general', source: item.source ?? sourcePrefix,
          embedding: JSON.stringify(embeddings[index]),
        },
      });
    }
    return { upserted: prepared.length };
  }

  async search(query: string, level = 'A1', topic?: string, limit = 5) {
    if (!query?.trim()) throw new BadRequestException('query is required');
    const [vectors, candidates] = await Promise.all([
      this.ollama.embed([query]),
      this.prisma.knowledgeChunk.findMany({
        where: { level: level.toUpperCase(), ...(topic ? { topic: { equals: topic, mode: 'insensitive' as const } } : {}) },
        take: 500,
        select: { id: true, title: true, content: true, level: true, topic: true, category: true, embedding: true },
      }),
    ]);
    const queryVector = vectors[0];
    return candidates.map(item => ({
      id: item.id, title: item.title, content: item.content, level: item.level,
      topic: item.topic, category: item.category,
      score: this.cosine(queryVector, JSON.parse(item.embedding) as number[]),
    })).sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 10)));
  }

  private splitText(text: string, maxLength: number): string[] {
    const chunks: string[] = [];
    for (let offset = 0; offset < text.length; offset += maxLength) chunks.push(text.slice(offset, offset + maxLength));
    return chunks;
  }

  private cosine(a: number[], b: number[]): number {
    if (a.length !== b.length || !a.length) return 0;
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i += 1) {
      dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i];
    }
    return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
  }
}
