import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { KnowledgeService } from './knowledge.service';
import { OllamaService } from './ollama.service';

export interface TutorReply {
  reply: string; correction: string | null; explanationVi: string | null;
  betterExpression: string | null; vocabulary: string[]; nextQuestion: string;
}

@Injectable()
export class ConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledge: KnowledgeService,
    private readonly ollama: OllamaService,
  ) {}

  async createSession(input: { level?: string; topic?: string; mode?: string }) {
    const level = (input.level ?? 'A1').toUpperCase();
    if (!['A1', 'A2', 'B1', 'B2', 'C1'].includes(level)) throw new BadRequestException('level must be A1, A2, B1, B2 or C1');
    const session = await this.prisma.conversationSession.create({
      data: { level, topic: input.topic?.trim() || 'Daily Life', mode: input.mode ?? 'teacher' },
      select: { id: true, level: true, topic: true, mode: true, createdAt: true },
    });
    const greeting = 'Hello! Let us talk about ' + session.topic.toLowerCase() + '. What do you usually do?';
    await this.prisma.conversationMessage.create({
      data: { sessionId: session.id, role: 'ASSISTANT', content: greeting },
    });
    return session;
  }

  async listSessions() {
    return this.prisma.conversationSession.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 30,
      select: {
        id: true, level: true, topic: true, mode: true, createdAt: true, updatedAt: true,
        messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { content: true, role: true } },
      },
    });
  }

  async getSession(id: string) {
    const session = await this.prisma.conversationSession.findUnique({
      where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!session) throw new NotFoundException('Conversation session was not found');
    return session;
  }

  async sendTurn(sessionId: string, userText: string, onToken?: (token: string) => void) {
    const text = userText?.trim();
    if (!text || text.length > 3000) throw new BadRequestException('message must contain 1 to 3000 characters');
    const session = await this.getSession(sessionId);
    const history = session.messages.slice(-8);
    const references = await this.knowledge.search(text, session.level, session.topic, 3);
    await this.prisma.conversationMessage.create({ data: { sessionId, role: 'USER', content: text } });
    await this.prisma.conversationSession.update({ where: { id: sessionId }, data: { updatedAt: new Date() } });

    const notes = references.map((item, index) =>
      '[' + (index + 1) + '] [' + item.level + ' | ' + item.topic + '] ' + item.content.slice(0, 500),
    ).join('\n');
    const systemPrompt = [
      'You are a patient English tutor for a Vietnamese learner.',
      'Level: ' + session.level + '. Topic: ' + session.topic + '. Mode: ' + session.mode + '.',
      'Use level-appropriate English. For A1/A2 use short sentences and ask only one simple question.',
      'Correct meaningful learner errors and explain briefly in Vietnamese. Do not invent errors.',
      'Return ONLY valid compact JSON with keys reply, correction, explanationVi, betterExpression, vocabulary, nextQuestion.',
      'If there is no error, set correction, explanationVi and betterExpression to null. Limit vocabulary to 3 items.',
      'reply should answer naturally and nextQuestion should be one short follow-up.',
      'Relevant study notes:\n' + (notes || 'No matching notes.'),
    ].join('\n');
    const raw = await this.ollama.chat([
      { role: 'system', content: systemPrompt },
      ...history.map(message => ({
        role: message.role === 'USER' ? 'user' as const : 'assistant' as const,
        content: message.content,
      })),
      { role: 'user', content: text },
    ], onToken);
    const feedback = this.parseReply(raw);
    const saved = await this.prisma.conversationMessage.create({
      data: {
        sessionId, role: 'ASSISTANT', content: feedback.reply,
        feedback: JSON.stringify({
          correction: feedback.correction, explanationVi: feedback.explanationVi,
          betterExpression: feedback.betterExpression, vocabulary: feedback.vocabulary,
          nextQuestion: feedback.nextQuestion, retrievedChunkIds: references.map(item => item.id),
        }),
      },
    });
    return { message: saved, feedback };
  }

  private parseReply(raw: string): TutorReply {
    try {
      const parsed = JSON.parse(raw) as Partial<TutorReply>;
      if (typeof parsed.reply !== 'string' || !parsed.reply.trim()) throw new Error('reply missing');
      return {
        reply: parsed.reply, correction: parsed.correction ?? null,
        explanationVi: parsed.explanationVi ?? null, betterExpression: parsed.betterExpression ?? null,
        vocabulary: Array.isArray(parsed.vocabulary)
          ? parsed.vocabulary.filter((item): item is string => typeof item === 'string').slice(0, 3) : [],
        nextQuestion: typeof parsed.nextQuestion === 'string' ? parsed.nextQuestion : 'Can you tell me more?',
      };
    } catch {
      return { reply: raw, correction: null, explanationVi: null, betterExpression: null, vocabulary: [], nextQuestion: 'Can you tell me more?' };
    }
  }
}
