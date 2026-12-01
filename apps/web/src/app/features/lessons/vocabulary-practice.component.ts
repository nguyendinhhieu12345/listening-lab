import { CommonModule } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { TranscriptSegment } from './lessons-api.service';

@Component({
  selector: 'll-vocabulary-practice',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './vocabulary-practice.component.html',
  styleUrls: ['./vocabulary-practice.component.css'],
})
export class VocabularyPracticeComponent {
  @Input() segments: TranscriptSegment[] = [];
  readonly savedVocabulary = signal<string[]>([]);
  readonly vocabularyLevelFilter = signal<'A2+' | 'all'>('A2+');
  readonly flashcardIndex = signal(0);
  readonly flashcardRevealed = signal(false);

  private readonly vocabularyMeanings: Record<string, string> = {
    appointment: 'cuộc hẹn', arrange: 'sắp xếp', available: 'có sẵn; rảnh', borrow: 'mượn',
    business: 'việc kinh doanh; doanh nghiệp', careful: 'cẩn thận', choose: 'lựa chọn',
    comfortable: 'thoải mái', customer: 'khách hàng', decide: 'quyết định', different: 'khác nhau',
    enough: 'đủ', experience: 'kinh nghiệm; trải nghiệm', explain: 'giải thích', future: 'tương lai',
    healthy: 'khỏe mạnh; lành mạnh', important: 'quan trọng', invite: 'mời', message: 'tin nhắn; thông điệp',
    minute: 'phút', necessary: 'cần thiết', offer: 'đề nghị; lời mời', order: 'đặt hàng; thứ tự',
    possible: 'có thể; khả thi', prepare: 'chuẩn bị', problem: 'vấn đề', promise: 'hứa; lời hứa',
    remember: 'nhớ', restaurant: 'nhà hàng', service: 'dịch vụ', special: 'đặc biệt',
    suggest: 'gợi ý; đề xuất', travel: 'du lịch; đi lại', usually: 'thường xuyên',
    weather: 'thời tiết', achieve: 'đạt được', although: 'mặc dù', audience: 'khán giả',
    behavior: 'hành vi', benefit: 'lợi ích', challenge: 'thử thách', compare: 'so sánh',
    consider: 'cân nhắc', conversation: 'cuộc trò chuyện', culture: 'văn hóa', develop: 'phát triển',
    environment: 'môi trường', improve: 'cải thiện', include: 'bao gồm', increase: 'tăng lên',
    opportunity: 'cơ hội', opinion: 'ý kiến', organize: 'tổ chức; sắp xếp', purpose: 'mục đích',
    relationship: 'mối quan hệ', similar: 'tương tự', solution: 'giải pháp', support: 'hỗ trợ',
    technology: 'công nghệ', understand: 'hiểu', accurate: 'chính xác', alternative: 'phương án thay thế',
    approach: 'cách tiếp cận', assume: 'cho rằng; giả định', circumstance: 'hoàn cảnh',
    consequence: 'hậu quả', effective: 'hiệu quả', essential: 'thiết yếu', evaluate: 'đánh giá',
    evidence: 'bằng chứng', factor: 'yếu tố', indicate: 'chỉ ra', individual: 'cá nhân',
    issue: 'vấn đề', maintain: 'duy trì', occur: 'xảy ra', particularly: 'đặc biệt là',
    participate: 'tham gia', require: 'yêu cầu; đòi hỏi', specific: 'cụ thể',
    strategy: 'chiến lược', therefore: 'vì vậy'
  };

  vocabularyLevel(word: string): string {
    const a2 = new Set(['appointment','arrange','available','borrow','business','careful','choose','comfortable','customer','decide','different','enough','experience','explain','future','healthy','important','invite','message','minute','necessary','offer','order','possible','prepare','problem','promise','remember','restaurant','service','special','suggest','travel','usually','weather']);
    const b1 = new Set(['achieve','although','audience','behavior','benefit','challenge','compare','consider','conversation','culture','develop','environment','improve','include','increase','opportunity','opinion','organize','probably','purpose','relationship','similar','solution','support','technology','understand']);
    const b2 = new Set(['accurate','alternative','approach','assume','circumstance','consequence','effective','essential','evaluate','evidence','factor','indicate','individual','issue','maintain','occur','particularly','participate','require','specific','strategy','therefore']);
    if (b2.has(word)) return 'B2';
    if (b1.has(word)) return 'B1';
    if (a2.has(word)) return 'A2';
    return 'Unclassified';
  }

  vocabularyMeaning(word: string): string {
    return this.vocabularyMeanings[word.toLowerCase()] ?? 'Chưa có nghĩa trong từ điển tích hợp';
  }

  vocabularyExample(word: string): string {
    return this.segments.find(item => item.text.toLowerCase().split(/\\W+/).includes(word.toLowerCase()))?.text ?? '';
  }

  vocabularyEntries(): Array<{ word: string; level: string; count: number }> {
    const counts = new Map<string, number>();
    for (const segment of this.segments) {
      for (const match of segment.text.toLowerCase().matchAll(/[a-z']{3,}/g)) counts.set(match[0], (counts.get(match[0]) ?? 0) + 1);
    }
    const rank: Record<string, number> = { B2: 0, B1: 1, A2: 2, Unclassified: 3 };
    return [...counts.entries()].map(([word, count]) => ({ word, count, level: this.vocabularyLevel(word) }))
      .filter(item => this.vocabularyLevelFilter() === 'all' || item.level !== 'Unclassified')
      .sort((x, y) => rank[x.level] - rank[y.level] || y.count - x.count).slice(0, 80);
  }

  toggleVocabulary(word: string): void {
    this.savedVocabulary.update(words => words.includes(word) ? words.filter(item => item !== word) : [...words, word]);
  }
  toggleFlashcard(): void { this.flashcardRevealed.update(value => !value); }
  moveFlashcard(direction: number): void {
    const count = this.vocabularyEntries().length;
    if (!count) return;
    this.flashcardIndex.update(value => (value + direction + count) % count);
    this.flashcardRevealed.set(false);
  }
  resetFlashcards(): void { this.flashcardIndex.set(0); this.flashcardRevealed.set(false); }
  selectFlashcard(index: number): void { this.flashcardIndex.set(index); this.flashcardRevealed.set(false); }
}
