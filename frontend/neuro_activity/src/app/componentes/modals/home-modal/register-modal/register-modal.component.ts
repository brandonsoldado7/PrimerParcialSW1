import { AuthService } from '../../../../core/services/auth.service';
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';

@Component({
  selector: 'app-register-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './register-modal.component.html',
  styleUrls: ['./register-modal.component.css']
})
export class RegisterModalComponent {

  @Input() show = false;
  @Output() closed = new EventEmitter<void>();
  @Output() switchToLogin = new EventEmitter<void>();

  loading = false;
  errorMsg = '';

  form!: FormGroup;

  constructor(private fb: FormBuilder, private authService: AuthService) {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      apellido_p: ['', Validators.required],
      apellido_m: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required],
      confirmPassword: ['', Validators.required],
      rol: ['funcionario', Validators.required]
    });
  }

  passwordsMatch(): boolean {
    return this.form.value.password === this.form.value.confirmPassword;
  }

  register() {
    this.form.markAllAsTouched(); // 🔥 muestra errores

    if (this.form.invalid) {
      this.errorMsg = 'Completa todos los campos correctamente';
      return;
    }

    if (!this.passwordsMatch()) {
      this.errorMsg = 'Las contraseñas no coinciden';
      return;
    }

    this.loading = true;
    this.errorMsg = '';

    const f = this.form.value;

    const rolMap: any = {
      administrador: 'A',
      funcionario: 'F'
    };

    const usuario = {
      nombre: f.nombre!,
      apellido_p: f.apellido_p!,
      apellido_m: f.apellido_m!,
      email: f.email!,
      password_hash: f.password!,
      rol: rolMap[f.rol!]
    };

    this.authService.register(usuario).subscribe({
      next: () => {
        this.loading = false;
        this.form.reset({ rol: 'funcionario' });
        this.closed.emit();
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err.error?.message || 'Error al registrar';
      }
    });
  }
}