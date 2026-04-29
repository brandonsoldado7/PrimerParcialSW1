import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
export interface CollabLinkResponse {
  link:     string;
  token:    string;
  active:   boolean;
  readOnly: boolean;
}

/**
 * Servicio Angular que habla con el backend para:
 *  - Obtener/crear el link colaborativo de un diagrama
 *  - Activar / desactivar ese link
 */
@Injectable({ providedIn: 'root' })
export class CollabLinkService {

  private base = `${environment.apiUrl}/diagramas`;

  constructor(private http: HttpClient) {}

  /** Obtiene el link actual (o lo crea si no existe) */
  getOrCreate(diagramaId: string): Observable<CollabLinkResponse> {
    return this.http.get<CollabLinkResponse>(`${this.base}/${diagramaId}/collab-link`);
  }

  /** Activa (true) o desactiva (false) el link */
  toggle(diagramaId: string, changes: { active?: boolean; readOnly?: boolean }): Observable<CollabLinkResponse> {
  return this.http.patch<CollabLinkResponse>(
    `${this.base}/${diagramaId}/collab-link`,
    changes
  );
}
  
}