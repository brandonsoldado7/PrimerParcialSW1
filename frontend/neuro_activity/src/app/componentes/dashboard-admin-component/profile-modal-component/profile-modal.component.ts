import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService, Usuario } from '../../../core/services/auth.service';

@Component({
  selector: 'app-profile-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './profile-modal.component.html',
  styleUrls: ['./profile-modal.component.css']
})
export class ProfileModalComponent {
  @Input() visible = false;

  private authService = inject(AuthService);

  get user(): Usuario | null {
    return this.authService.getUser();
  }

  get initials(): string {
    const u = this.user;
    if (!u) return '?';
    if (u.avatar_initial) return u.avatar_initial;
    return `${u.nombre?.charAt(0) ?? ''}${u.apellido_p?.charAt(0) ?? ''}`.toUpperCase();
  }

  get rolLabel(): string {
    const rol = this.user?.rol;
    if (rol === 'A') return 'Administrador';
    if (rol === 'F') return 'Funcionario';
    return rol ?? '—';
  }

  get rolBadgeClass(): string {
    const rol = this.user?.rol;
    if (rol === 'A') return 'badge badge-admin';
    if (rol === 'F') return 'badge badge-func';
    return 'badge';
  }

  get createdAt(): string {
    const d = this.user?.created_at;
    if (!d) return '—';
    return new Date(d).toLocaleDateString('es-MX', {
      year: 'numeric', month: 'long', day: 'numeric'
    });
  }
}