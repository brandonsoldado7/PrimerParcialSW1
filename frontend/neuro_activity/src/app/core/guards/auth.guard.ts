import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {

  constructor(private auth: AuthService, private router: Router) {}

  canActivate(): boolean {
    const user = this.auth.getUser();

    // ❌ No logueado
    if (!user) {
      this.router.navigate(['/']);
      return false;
    }

    // ❌ Rol no permitido
    if (user.rol !== 'A' && user.rol !== 'F') {
      alert('Acceso no permitido'); // 👈 debería mostrarse
      this.router.navigate(['/']);
      return false;
    }

    // ✅ OK
    return true;
  }
}