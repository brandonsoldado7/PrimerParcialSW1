import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

// ─────────────────────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────────────────────

export interface DiagramaResult {
  class?: string;
  nodeDataArray?: any[];
  linkDataArray?: any[];
  [key: string]: any;
}

export interface AnalisisCuellosResult {
  titulo_proceso: string;
  fecha_analisis: string;
  resumen_ejecutivo: string;
  nivel_riesgo_global: 'critico' | 'alto' | 'medio' | 'bajo';
  metricas: {
    total_cuellos_detectados: number;
    cuellos_criticos: number;
    cuellos_altos: number;
    cuellos_medios: number;
    cuellos_bajos: number;
    actores_involucrados: string[];
    total_nodos: number;
    nodos_criticos: number;
  };
  cuellos_de_botella: CuelloBottella[];
  recomendaciones_generales: Recomendacion[];
  conclusion: string;
}

export interface CuelloBottella {
  id: number;
  nodo_afectado: string;
  actor_responsable: string | null;
  tipo: string;
  tipo_label: string;
  impacto: 'critico' | 'alto' | 'medio' | 'bajo';
  descripcion_problema: string;
  consecuencia: string;
  politica_negocio_sugerida: {
    titulo: string;
    descripcion: string;
    acciones_concretas: string[];
    beneficio_esperado: string;
    prioridad_implementacion: string;
  };
}

export interface Recomendacion {
  id: number;
  categoria: string;
  titulo: string;
  descripcion: string;
  impacto_estimado: string;
}

// ─────────────────────────────────────────────────────────────
// Servicio
// ─────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class IAService {

  private apiUrl = `${environment.apiUrl}/api/ia`;

  constructor(private http: HttpClient) {}

  // POST /api/ia/generar
  generarDiagrama(prompt: string): Observable<DiagramaResult> {
    return this.http.post<DiagramaResult>(`${this.apiUrl}/generar`, { prompt });
  }

  // POST /api/ia/modificar
  modificarDiagrama(prompt: string, jsonActual: object): Observable<DiagramaResult> {
    return this.http.post<DiagramaResult>(`${this.apiUrl}/modificar`, {
      prompt,
      jsonActual
    });
  }

  // POST /api/ia/analizar-cuellos
  analizarCuellos(base64Image: string): Observable<AnalisisCuellosResult> {
    return this.http.post<AnalisisCuellosResult>(
      `${this.apiUrl}/analizar-cuellos`,
      { base64Image }
    );
  }
}