import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

type PracticeMode = 'word' | 'phrase' | 'sentence';
interface DictationItem { id: string; level: string; topic: string; sentence: string; translation: string; phrases: string[]; }
const ITEMS: DictationItem[] = [
 {id:'a1-daily-1',level:'A1',topic:'Daily Life',sentence:'I usually wake up at seven in the morning.',translation:'Tôi thường thức dậy lúc bảy giờ sáng.',phrases:['I usually','wake up','at seven','in the morning']},
 {id:'a1-daily-2',level:'A1',topic:'Daily Life',sentence:'I have breakfast before I go to work.',translation:'Tôi ăn sáng trước khi đi làm.',phrases:['I have breakfast','before I go','to work']},
 {id:'a1-hobby-1',level:'A1',topic:'Hobbies',sentence:'I like playing football with my friends.',translation:'Tôi thích chơi bóng đá với bạn bè.',phrases:['I like','playing football','with my friends']},
 {id:'a1-food-1',level:'A1',topic:'Food',sentence:'Can I have a glass of water, please?',translation:'Làm ơn cho tôi một cốc nước được không?',phrases:['Can I have','a glass of water','please']},
 {id:'a2-work-1',level:'A2',topic:'Work',sentence:'I am responsible for building user interfaces.',translation:'Tôi chịu trách nhiệm xây dựng giao diện người dùng.',phrases:['I am responsible for','building','user interfaces']},
 {id:'a2-travel-1',level:'A2',topic:'Travel',sentence:'We are going to visit the museum this weekend.',translation:'Chúng tôi sẽ tham quan bảo tàng vào cuối tuần này.',phrases:['We are going to','visit the museum','this weekend']},
 {id:'a2-hobby-1',level:'A2',topic:'Hobbies',sentence:'I often go jogging because it helps me relax.',translation:'Tôi thường đi chạy bộ vì nó giúp tôi thư giãn.',phrases:['I often go jogging','because','it helps me relax']},
 {id:'a2-work-2',level:'A2',topic:'Work',sentence:'I usually check my emails before starting work.',translation:'Tôi thường kiểm tra email trước khi bắt đầu công việc.',phrases:['I usually check my emails','before starting work']},
 {id:'b1-tech-1',level:'B1',topic:'Technology',sentence:'Technology has changed the way people communicate.',translation:'Công nghệ đã thay đổi cách mọi người giao tiếp.',phrases:['Technology has changed','the way','people communicate']},
 {id:'b1-work-1',level:'B1',topic:'Work',sentence:'I prefer working in a team because we can share ideas.',translation:'Tôi thích làm việc theo nhóm hơn vì chúng tôi có thể chia sẻ ý tưởng.',phrases:['I prefer working in a team','because','we can share ideas']},
 {id:'b1-travel-1',level:'B1',topic:'Travel',sentence:'Although the journey was tiring, we enjoyed the experience.',translation:'Mặc dù chuyến đi khá mệt, chúng tôi vẫn tận hưởng trải nghiệm đó.',phrases:['Although the journey was tiring','we enjoyed','the experience']},
 {id:'b1-tech-2',level:'B1',topic:'Technology',sentence:'Learning a new skill takes time and regular practice.',translation:'Học một kỹ năng mới cần thời gian và sự luyện tập thường xuyên.',phrases:['Learning a new skill','takes time','and regular practice']},
 {id:'b2-work-1',level:'B2',topic:'Work',sentence:'Clear communication helps teams solve problems more efficiently.',translation:'Giao tiếp rõ ràng giúp các nhóm giải quyết vấn đề hiệu quả hơn.',phrases:['Clear communication','helps teams','solve problems','more efficiently']},
 {id:'b2-tech-1',level:'B2',topic:'Technology',sentence:'Artificial intelligence is reshaping the way businesses operate.',translation:'Trí tuệ nhân tạo đang định hình lại cách doanh nghiệp vận hành.',phrases:['Artificial intelligence','is reshaping','the way businesses operate']},
 {id:'c1-work-1',level:'C1',topic:'Work',sentence:'Prioritizing tasks effectively requires a realistic understanding of available resources.',translation:'Ưu tiên công việc hiệu quả đòi hỏi sự hiểu biết thực tế về các nguồn lực hiện có.',phrases:['Prioritizing tasks effectively','requires a realistic understanding','of available resources']},
 {id:'c1-tech-1',level:'C1',topic:'Technology',sentence:'Despite rapid innovation, accessibility remains a significant challenge for many users.',translation:'Mặc dù đổi mới diễn ra nhanh chóng, khả năng tiếp cận vẫn là thách thức đáng kể đối với nhiều người dùng.',phrases:['Despite rapid innovation','accessibility remains','a significant challenge','for many users']},
];

@Component({selector:'ll-dictation',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./dictation.component.html',styleUrl:'./dictation.component.css'})
export class DictationComponent {
 level='A1'; topic='Daily Life'; mode:PracticeMode='word'; itemIndex=0; unitIndex=0;
 answer=''; checked=false; completed=false; correctCount=0; totalChecked=0; showTranslation=false; showHint=false;
 readonly levels=['A1','A2','B1','B2','C1'];
 get topics():string[]{return [...new Set(ITEMS.filter(x=>x.level===this.level).map(x=>x.topic))];}
 get items():DictationItem[]{return ITEMS.filter(x=>x.level===this.level&&x.topic===this.topic);}
 get current():DictationItem|undefined{return this.items[this.itemIndex];}
 get words():string[]{return this.current?.sentence.match(/[A-Za-z0-9']+|[^\sA-Za-z0-9']/g)??[];}
 get units():string[]{if(!this.current)return[];if(this.mode==='sentence')return[this.current.sentence];if(this.mode==='phrase')return this.current.phrases;return this.words.filter(x=>/[A-Za-z0-9']/.test(x));}
 get currentUnit():string{return this.units[this.unitIndex]??'';}
 unitLabel(index:number):string{return index<this.unitIndex?this.units[index]??'':index===this.unitIndex?'Current '+this.mode:'•••';}
 get progress():number{return this.completed?100:this.units.length?Math.round(this.unitIndex/this.units.length*100):0;}
 get accuracy():number{return this.totalChecked?Math.round(this.correctCount/this.totalChecked*100):0;}
 changeSettings(){if(!this.topics.includes(this.topic))this.topic=this.topics[0]??'';this.reset();}
 setMode(mode:PracticeMode){this.mode=mode;this.reset();}
 reset(){this.itemIndex=0;this.unitIndex=0;this.answer='';this.checked=false;this.completed=false;this.correctCount=0;this.totalChecked=0;this.showTranslation=false;this.showHint=false;}
 playCurrent(){this.play(this.currentUnit);}
 playSentence(){this.play(this.current?.sentence??'');}
 replaySlow(){this.play(this.currentUnit,Math.max(.58,this.rate-.18));}
 private get rate(){return this.level==='A1'?.78:this.level==='A2'?.88:.96;}
 private play(text:string,rate=this.rate){if(!text||typeof window==='undefined'||!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=rate;window.speechSynthesis.speak(u);}
 check(){if(!this.answer.trim()||this.checked||this.completed)return;const norm=(v:string)=>v.toLowerCase().replace(/[^a-z0-9']/g,'').trim();this.checked=true;this.totalChecked++;if(norm(this.answer)===norm(this.currentUnit)){this.correctCount++;if(this.mode==='sentence'||this.unitIndex+1===this.units.length)this.showTranslation=true;}}
 isCorrect(){const norm=(v:string)=>v.toLowerCase().replace(/[^a-z0-9']/g,'').trim();return norm(this.answer)===norm(this.currentUnit);}
 revealTranslation(){this.showTranslation=true;}
 nextUnit(){if(!this.checked)return;if(this.unitIndex+1>=this.units.length){this.completed=true;this.showTranslation=true;return;}this.unitIndex++;this.answer='';this.checked=false;this.showHint=false;}
 nextSentence(){if(this.itemIndex+1>=this.items.length){this.reset();return;}this.itemIndex++;this.unitIndex=0;this.answer='';this.checked=false;this.completed=false;this.showTranslation=false;this.showHint=false;}
}
