import {
  Component, Input, OnInit, OnDestroy, OnChanges, SimpleChanges
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { CollabService, ActiveUser } from '../../core/services/collab.service';

/** 20 colores fijos estilo Figma — se asignan por orden de llegada */
const GUEST_COLORS = [
  '#F97316', // 1  naranja
  '#8B5CF6', // 2  violeta
  '#22C55E', // 3  verde
  '#EF4444', // 4  rojo
  '#3B82F6', // 5  azul
  '#EC4899', // 6  rosa
  '#14B8A6', // 7  teal
  '#F59E0B', // 8  ámbar
  '#6366F1', // 9  indigo
  '#10B981', // 10 esmeralda
  '#F43F5E', // 11 rosa-rojo
  '#0EA5E9', // 12 celeste
  '#A855F7', // 13 púrpura
  '#84CC16', // 14 lima
  '#FF6B6B', // 15 coral
  '#06B6D4', // 16 cyan
  '#D97706', // 17 naranja oscuro
  '#7C3AED', // 18 violeta oscuro
  '#059669', // 19 verde oscuro
  '#DC2626', // 20 rojo oscuro
];

@Component({
  selector: 'app-collab-avatars',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="avatars-container" *ngIf="allUsers.length > 0">

      <!-- Punto WS: verde si conectado, gris si no -->
      <span
        class="ws-dot"
        [class.connected]="isConnected"
        title="{{ isConnected ? 'Conectado' : 'Sin conexión' }}"
      ></span>

      <!-- Avatares apilados (máx. MAX_VISIBLE) -->
      <div
        *ngFor="let user of visibleUsers; trackBy: trackById; let i = index"
        class="avatar"
        [class.owner]="user.usuarioId === ownerId"
        [style.background]="user.avatarColor"
        [style.z-index]="20 - i"
        [title]="user.nombre + (user.usuarioId === ownerId ? ' (tú)' : '')"
      >
        {{ user.avatarInitial }}
      </div>

      <!-- +N overflow -->
      <div class="avatar avatar-overflow" *ngIf="overflowCount > 0" [style.z-index]="0">
        +{{ overflowCount }}
      </div>

    </div>
  `,
  styles: [`
    .avatars-container {
      display: flex;
      align-items: center;
      flex-direction: row-reverse;
      gap: 0;
    }

    .ws-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #d1d5db;
      margin-left: 8px;
      flex-shrink: 0;
      transition: background 0.3s;
      order: 99;
    }
    .ws-dot.connected { background: #22c55e; box-shadow: 0 0 4px #22c55e; }

    .avatar {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: #fff;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1.5px rgba(0,0,0,0.12);
      cursor: default;
      user-select: none;
      transition: transform 0.15s, box-shadow 0.15s;
      margin-left: -6px;
      position: relative;
    }
    .avatar:first-child { margin-left: 0; }
    .avatar:hover {
      transform: translateY(-2px) scale(1.1);
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      z-index: 99 !important;
    }

    .avatar.owner {
      border-color: #6366f1;
      box-shadow: 0 0 0 2px #6366f1, 0 0 0 3.5px #fff;
    }

    .avatar-overflow {
      background: #374151;
      font-size: 10px;
      letter-spacing: -0.5px;
    }
  `]
})
export class CollabAvatarsComponent implements OnInit, OnChanges, OnDestroy {

  @Input() diagramaId = '';
  @Input() owner: ActiveUser | null = null;

  /**
   * Lista del WS. Cuando llega del backend, reemplaza todo.
   * Si el backend no incluye al dueño (porque aún no llegó el join),
   * lo inyectamos localmente hasta que llegue la primera actualización.
   */
  private wsUsers: ActiveUser[] = [];
  private wsReceived = false;   // ¿ya llegó al menos 1 update del backend?

  isConnected = false;
  ownerId     = '';

  readonly MAX_VISIBLE = 6;
  private subs: Subscription[] = [];

  constructor(private collabService: CollabService) {}

  // ─────────────────────────────────────────────────────────────
  // Lista final que se muestra
  // ─────────────────────────────────────────────────────────────
  get allUsers(): ActiveUser[] {
    // Si el WS ya mandó datos, usamos esa lista como fuente de verdad.
    // El backend DEBE incluir a todos los usuarios activos (dueño + guests).
    if (this.wsReceived && this.wsUsers.length > 0) {
      return this._coloredList(this.wsUsers);
    }

    // Antes de que llegue el primer update del WS, mostramos solo al dueño
    // para que el navbar no aparezca vacío.
    if (this.owner) {
      return [this.owner];
    }

    return [];
  }

  get visibleUsers(): ActiveUser[] {
    return this.allUsers.slice(0, this.MAX_VISIBLE);
  }

  get overflowCount(): number {
    return Math.max(0, this.allUsers.length - this.MAX_VISIBLE);
  }

  // ─────────────────────────────────────────────────────────────
  // Ciclo de vida
  // ─────────────────────────────────────────────────────────────
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['owner'] && this.owner) {
      this.ownerId = this.owner.usuarioId;
    }
  }

  ngOnInit(): void {
    this.subs.push(
      this.collabService.presence$.subscribe(users => {
        console.log('[CollabAvatars] presence update:', users); // ← útil para debug
        this.wsUsers    = users;
        this.wsReceived = users.length > 0;
      }),
      this.collabService.connected$.subscribe(c => {
        this.isConnected = c;
        // Si se desconecta, limpiar lista WS para no mostrar fantasmas
        if (!c) {
          this.wsUsers    = [];
          this.wsReceived = false;
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  trackById(_: number, u: ActiveUser): string {
    return u.usuarioId;
  }

  // ─────────────────────────────────────────────────────────────
  // Asignar colores: dueño conserva su color de BD,
  // guests reciben colores de la paleta por orden de llegada
  // ─────────────────────────────────────────────────────────────
private _coloredList(users: ActiveUser[]): ActiveUser[] {
  return users.map(u => {
    if (u.usuarioId === this.ownerId) return u;

    // Hash determinista igual en todos los clientes
    let hash = 0;
    for (let i = 0; i < u.usuarioId.length; i++) {
      hash = u.usuarioId.charCodeAt(i) + ((hash << 5) - hash);
    }
    const color = GUEST_COLORS[Math.abs(hash) % GUEST_COLORS.length];
    return { ...u, avatarColor: color };
  });
}
}