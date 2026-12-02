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
    if (!['A1', 'A2', 'B1', 'B2', 'C1'].includes(level)) {
      throw new BadRequestException('level must be A1, A2, B1, B2 or C1');
    }
    return this.prisma.conversationSession.create({
      data: { level, topic: input.topic?.trim() || 'Daily Life', mode: input.mode ?? 'teacher' },
      select: { id: true, level: true, topic: true, mode: true, createdAt: true },
    });
  }

  async getSession(id: string) {
    const session = await this.prisma.conversationSession.findUnique({
      where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!session) throw new NotFoundException('Conversation session was not found');
    return session;
  }

  async sendTurn(sessionId: string, userText: string) {
    const text = userText?.trim();
    if (!text || text.length > 3000) throw new BadRequestException('message must contain 1 to 3000 characters');
    const session = await this.getSession(sessionId);
    const history = session.messages.slice(-10);
    const references = await this.knowledge.search(text, session.level, session.topic, 5);
    await this.prisma.conversationMessage.create({ data: { sessionId, role: 'USER', content: text } });

    const notes = references.map((item, index) =>
      '[' + (index + 1) + '] [' + item.level + ' | ' + item.topic + ' | ' + item.category + '] ' + item.content,
    ).join('\n');
    const systemPrompt = [
      'You are a kind, patient English conversation tutor for a Vietnamese learner.',
      'Learner CEFR level: ' + session.level + '. Topic: ' + session.topic + '. Mode: ' + session.mode + '.',
      'Use English for conversation and keep vocabulary and sentence complexity appropriate to the CEFR level.',
      'For A1/A2, use short sentences, one question at a time, and encourage the learner.',
      'Correct only meaningful errors. If the sentence is correct, do not invent a correction.',
      'Explain corrections briefly in Vietnamese. Do not overwhelm the learner.',
      'Use retrieved notes as guidance, not text to copy blindly.',
      'Return ONLY valid JSON with keys reply (string), correction (string or null), explanationVi (string or null), betterExpression (string or null), vocabulary (array of strings), nextQuestion (string).',
      'If the learner sentence is correct, set correction, explanationVi and betterExpression to null.',
      'reply should respond naturally to the meaning of the learner message. nextQuestion must be one simple follow-up question.',
      'Retrieved learning notes:\n' + (notes || 'No matching notes were found.'),
    ].join('\n\n');

    const raw = await this.ollama.chat([
      { role: 'system', content: systemPrompt },
      ...history.map(message => ({
        role: message.role === 'USER' ? 'user' as const : 'assistant' as const,
        content: message.content,
      })),
      { role: 'user', content: text },
    ]);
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
          ? parsed.vocabulary.filter((item): item is string => typeof item === 'string').slice(0, 5) : [],
        nextQuestion: typeof parsed.nextQuestion === 'string' ? parsed.nextQuestion : 'Can you tell me more?',
      };
    } catch {
      return {
        reply: raw, correction: null, explanationVi: null, betterExpression: null,
        vocabulary: [], nextQuestion: 'Can you tell me more?',
      };
    }
  }
}
