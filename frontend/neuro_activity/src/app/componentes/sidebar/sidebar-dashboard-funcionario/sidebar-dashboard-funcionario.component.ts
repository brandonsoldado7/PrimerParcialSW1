import { Component, computed, inject, signal, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';

export type SidebarRoute = 'dashboard' | 'ai' | 'profile';

@Component({
  selector: 'app-sidebar-dashboard-funcionario',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar-dashboard-funcionario.component.html',
  styleUrls: ['./sidebar-dashboard-funcionario.component.css']
})
export class SidebarDashboardFuncionarioComponent {
  private router = inject(Router);

  @Output() profileToggle = new EventEmitter<boolean>();
  @Output() viewChange = new EventEmitter<SidebarRoute>();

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
    if (url.includes('/dashboard-funcionario')) return 'dashboard';

    return 'dashboard';
  });

  navigate(route: SidebarRoute): void {
    this.manualRoute.set(route);

    if (route === 'profile') {
      this.profileToggle.emit(true);
      this.viewChange.emit('profile');
    } else if (route === 'ai') {
      this.profileToggle.emit(false);
      this.viewChange.emit('ai');
    } else {
      this.profileToggle.emit(false);
      this.viewChange.emit('dashboard');
      this.router.navigate(['/dashboard-funcionario']);
    }
  }
}