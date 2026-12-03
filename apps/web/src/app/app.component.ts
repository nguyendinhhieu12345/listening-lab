import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'll-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav class="app-nav">
      <a class="brand" routerLink="/">Listening Lab</a>
      <div class="nav-links">
        <a routerLink="/" [routerLinkActiveOptions]="{ exact: true }" routerLinkActive="active">Listening</a>
        <a routerLink="/speaking" routerLinkActive="active">AI Speaking</a>
        <a routerLink="/dictation" routerLinkActive="active">Dictation</a>
      </div>
    </nav>
    <router-outlet />
  `,
  styles: [`
    .app-nav{height:64px;padding:0 max(24px,calc((100vw - 1120px)/2));display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e8edf4;background:#fff;position:sticky;top:0;z-index:20}
    .brand{font-weight:800;letter-spacing:-.03em;color:#172033;text-decoration:none;font-size:18px}
    .nav-links{display:flex;gap:8px}.nav-links a{padding:9px 12px;border-radius:9px;color:#64748b;text-decoration:none;font-size:13px;font-weight:650}
    .nav-links a.active,.nav-links a:hover{background:#eef2ff;color:#315bd6}
    @media(max-width:520px){.app-nav{padding:0 12px}.brand{font-size:15px}.nav-links{gap:0}.nav-links a{padding:8px;font-size:11px}}
  `],
})
export class AppComponent {}
