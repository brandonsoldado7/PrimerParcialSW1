import { Component, Input, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-login-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login-modal.component.html',
  styleUrls: ['./login-modal.component.css']
})
export class LoginModalComponent {

  @Input() show = false;
  @Output() closed = new EventEmitter<void>();
  @Output() switchToRegister = new EventEmitter<void>();

  email = '';
  password = '';
  errorMsg = '';
  loading = false;

  constructor(
    private router: Router,
    private authService: AuthService,
    private cdr: ChangeDetectorRef // 🔥 IMPORTANTE
  ) {}

  onSwitchToRegister(event: Event): void {
    event.preventDefault();
    this.switchToRegister.emit();
  }

  clearError() {
    this.errorMsg = '';
  }

  onLogin(): void {

    if (!this.email || !this.password) {
      this.errorMsg = 'Completa todos los campos';
      return;
    }

    this.loading = true;
    this.errorMsg = '';

    this.authService.login(this.email, this.password).subscribe({

      next: (user) => {

        // 🔥 VALIDAR ROL
        if (user.rol !== 'A' && user.rol !== 'F') {
          this.loading = false;
          this.errorMsg = 'Acceso no permitido';

          this.cdr.detectChanges(); // 🔥 FORZAR ACTUALIZACIÓN

          return; // ❌ NO cerrar modal
        }

        // ✅ guardar usuario
        this.authService.saveUser(user);

        this.loading = false;

        // ✅ cerrar modal
        this.closed.emit();

        // ✅ redirigir
        if (user.rol === 'A') {
          this.router.navigate(['/dashboard']);
        } else {
          this.router.navigate(['/dashboard-funcionario']);
        }
      },

      error: (err) => {
        this.loading = false;

        if (err.status === 401) {
          this.errorMsg = 'Credenciales incorrectas';
        } else if (err.status === 0) {
          this.errorMsg = 'No se pudo conectar al servidor';
        } else {
          this.errorMsg = err.error?.message || 'Error al iniciar sesión';
        }

        this.cdr.detectChanges(); // 🔥 también aquí
      }
    });
  }
}