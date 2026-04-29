import { Component, computed, inject, signal, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';

export type SidebarRoute = 'dashboard' | 'ai' | 'profile';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css']
})
export class SidebarComponent {
  private router = inject(Router);

  @Output() viewChange = new EventEmitter<SidebarRoute | null>();

  private currentUrl = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(e => (e as NavigationEnd).urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  private manualRoute = signal<SidebarRoute | null>(null);

  activeRoute = computed<SidebarRoute>(() => {
    const manual = this.manualRoute();
    if (manual) return manual;

    const url = this.currentUrl();
    if (url.includes('/dashboard')) return 'dashboard';

    return 'dashboard';
  });

  navigate(route: SidebarRoute): void {
    this.manualRoute.set(route);

    if (route === 'profile' || route === 'ai') {
      // No navega, solo cambia la vista interna
      this.viewChange.emit(route);
    } else {
      // dashboard u otras rutas reales
      this.viewChange.emit(null);
      this.router.navigate([`/${route}`]);
    }
  }
}