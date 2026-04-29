import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

// 🔹 INTERFAZ ACTUALIZADA (incluye avatar del backend)
export interface Usuario {
  id?: string;
  nombre: string;
  apellido_p: string;
  apellido_m: string;
  email: string;
  password_hash?: string;
  rol?: string;
  created_at?: Date;

  // 🔥 CAMPOS NUEVOS DEL BACKEND
  avatar_color?: string | null;
  avatar_initial?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private apiUrl = `${environment.apiUrl}/auth`;

  constructor(private http: HttpClient) {}

  // ✅ REGISTRO
  register(usuario: Usuario): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.apiUrl}/register`, usuario);
  }

  // ✅ LOGIN
  login(email: string, password: string): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.apiUrl}/login`, {
      email: email,
      password_hash: password
    });
  }

  // ✅ GUARDAR USUARIO EN LOCALSTORAGE
  saveUser(user: Usuario) {
    localStorage.setItem('user', JSON.stringify(user));
  }

  // ✅ OBTENER USUARIO
  getUser(): Usuario | null {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
  }

  // ✅ LOGOUT
  logout() {
    localStorage.removeItem('user');
  }

  // ✅ VERIFICAR SESIÓN
  isLoggedIn(): boolean {
    return !!this.getUser();
  }
}