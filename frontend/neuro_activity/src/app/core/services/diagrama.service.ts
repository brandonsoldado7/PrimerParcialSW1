import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Diagrama {
  id?: string;
  usuarioId: string;
  nombre: string;
  json: string;
  created_at?: Date;
  updated_at?: Date;
}

@Injectable({ providedIn: 'root' })
export class DiagramaService {

  private apiUrl = `${environment.apiUrl}/diagramas`;
  private STORAGE_KEY = 'diagrama_activo';

  constructor(private http: HttpClient) {}

  // ── localStorage ──────────────────────────────────────

  saveDiagrama(diagrama: Diagrama): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(diagrama));
  }

  getDiagrama(): Diagrama | null {
    const data = localStorage.getItem(this.STORAGE_KEY);
    return data ? JSON.parse(data) : null;
  }

  clearDiagrama(): void {
    localStorage.removeItem(this.STORAGE_KEY);
  }

  hasDiagrama(): boolean {
    return !!this.getDiagrama();
  }

  // ── HTTP (guarda en localStorage automáticamente) ──────

  crear(diagrama: Diagrama): Observable<Diagrama> {
    return this.http.post<Diagrama>(this.apiUrl, diagrama).pipe(
      tap(creado => this.saveDiagrama(creado))
    );
  }

  buscarPorId(diagramaId: string): Observable<Diagrama> {
    return this.http.post<Diagrama>(`${this.apiUrl}/buscar`, { diagramaId }).pipe(
      tap(d => this.saveDiagrama(d))
    );
  }

  porUsuario(usuarioId: string): Observable<Diagrama[]> {
    // lista → no sobreescribe el activo
    return this.http.get<Diagrama[]>(`${this.apiUrl}/usuario/${usuarioId}`);
  }

  actualizar(diagramaId: string, json: string): Observable<Diagrama> {
    return this.http.put<Diagrama>(this.apiUrl, { diagramaId, json }).pipe(
      tap(actualizado => this.saveDiagrama(actualizado))
    );
  }

    eliminar(diagramaId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${diagramaId}`).pipe(
        tap(() => {
        if (this.getDiagrama()?.id === diagramaId) {
            this.clearDiagrama();
        }
        })
    );
    }
}