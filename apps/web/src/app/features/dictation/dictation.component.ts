import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface DictationItem { id: string; level: string; topic: string; sentence: string; }
const ITEMS: DictationItem[] = [
  { id: 'a1-daily-1', level: 'A1', topic: 'Daily Life', sentence: 'I usually wake up at seven in the morning.' },
  { id: 'a1-daily-2', level: 'A1', topic: 'Daily Life', sentence: 'I have breakfast before I go to work.' },
  { id: 'a1-hobby-1', level: 'A1', topic: 'Hobbies', sentence: 'I like playing football with my friends.' },
  { id: 'a1-food-1', level: 'A1', topic: 'Food', sentence: 'Can I have a glass of water, please?' },
  { id: 'a2-work-1', level: 'A2', topic: 'Work', sentence: 'I am responsible for building user interfaces.' },
  { id: 'a2-travel-1', level: 'A2', topic: 'Travel', sentence: 'We are going to visit the museum this weekend.' },
  { id: 'a2-hobby-1', level: 'A2', topic: 'Hobbies', sentence: 'I often go jogging because it helps me relax.' },
  { id: 'b1-tech-1', level: 'B1', topic: 'Technology', sentence: 'Technology has changed the way people communicate.' },
  { id: 'b1-work-1', level: 'B1', topic: 'Work', sentence: 'I prefer working in a team because we can share ideas.' },
  { id: 'b1-travel-1', level: 'B1', topic: 'Travel', sentence: 'Although the journey was tiring, we enjoyed the experience.' },
];

@Component({
  selector: 'll-dictation', standalone: true, imports: [CommonModule, FormsModule],
  templateUrl: './dictation.component.html', styleUrl: './dictation.component.css',
})
export class DictationComponent {
  level = 'A1'; topic = 'Daily Life'; itemIndex = 0; wordIndex = 0;
  answer = ''; checked = false; completed = false; correctCount = 0; totalChecked = 0;
  readonly levels = ['A1', 'A2', 'B1'];
  get topics(): string[] { return [...new Set(ITEMS.filter(item => item.level === this.level).map(item => item.topic))]; }
  get items(): DictationItem[] { return ITEMS.filter(item => item.level === this.level && item.topic === this.topic); }
  get current(): DictationItem | undefined { return this.items[this.itemIndex]; }
  get words(): string[] { return this.current?.sentence.match(/[A-Za-z0-9']+/g) ?? []; }
  get currentWord(): string { return this.words[this.wordIndex] ?? ''; }
  get progress(): number { return this.words.length ? Math.round(this.wordIndex / this.words.length * 100) : 0; }

  changeSettings(): void {
    if (!this.topics.includes(this.topic)) this.topic = this.topics[0] ?? '';
    this.reset();
  }
  reset(): void { this.itemIndex = 0; this.wordIndex = 0; this.answer = ''; this.checked = false; this.completed = false; this.correctCount = 0; this.totalChecked = 0; }
  playSentence(): void { this.play(this.current?.sentence ?? ''); }
  playCurrentWord(): void { this.play(this.currentWord); }
  private play(text: string): void {
    if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US'; utterance.rate = this.level === 'A1' ? 0.78 : this.level === 'A2' ? 0.88 : 0.96;
    window.speechSynthesis.speak(utterance);
  }
  check(): void {
    if (!this.answer.trim() || this.checked || this.completed) return;
    const expected = this.currentWord.toLowerCase();
    const actual = this.answer.trim().toLowerCase().replace(/[^a-z0-9']/g, '');
    this.checked = true; this.totalChecked++;
    if (actual === expected) this.correctCount++;
  }
  isCorrect(): boolean { return this.answer.trim().toLowerCase().replace(/[^a-z0-9']/g, '') === this.currentWord.toLowerCase(); }
  nextWord(): void {
    if (!this.checked) return;
    if (this.wordIndex + 1 >= this.words.length) { this.completed = true; return; }
    this.wordIndex++; this.answer = ''; this.checked = false;
  }
  nextSentence(): void {
    if (this.itemIndex + 1 >= this.items.length) { this.reset(); return; }
    this.itemIndex++; this.wordIndex = 0; this.answer = ''; this.checked = false; this.completed = false;
  }
  get accuracy(): number { return this.totalChecked ? Math.round(this.correctCount / this.totalChecked * 100) : 0; }
}
