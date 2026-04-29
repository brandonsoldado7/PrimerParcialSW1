import { Injectable, OnDestroy } from '@angular/core';
import { Subject, BehaviorSubject } from 'rxjs';
import { Client, IMessage, IFrame } from '@stomp/stompjs';
import { environment } from '../../environments/environment';

export interface ActiveUser {
  usuarioId:     string;
  nombre:        string;
  avatarInitial: string;
  avatarColor:   string;
}

export interface DiagramPayload {
  diagramaId: string;
  json:       string;
  version:    number;
}

export interface PresencePayload {
  users: ActiveUser[];
}

export interface CursorPayload {
  usuarioId:   string;
  nombre:      string;
  avatarColor: string;
  x:           number;
  y:           number;
  nodeKey:     number | null;
}

@Injectable({ providedIn: 'root' })
export class CollabService implements OnDestroy {

  readonly diagramUpdate$ = new Subject<DiagramPayload>();
  readonly presence$      = new BehaviorSubject<ActiveUser[]>([]);
  readonly connected$     = new BehaviorSubject<boolean>(false);
  readonly cursor$        = new Subject<CursorPayload>();

  private client!: Client;
  private diagramaId  = '';
  private usuarioId   = '';
  private heartbeatId?: ReturnType<typeof setInterval>;
  private lastVersion = -1;

  connect(diagramaId: string, user: {
    usuarioId:     string;
    nombre:        string;
    avatarInitial: string;
    avatarColor:   string;
  }): void {

    this.diagramaId = diagramaId;
    this.usuarioId  = user.usuarioId;

    const wsUrl = environment.apiUrl
      .replace('http://', 'ws://')
      .replace('https://', 'wss://') + '/ws';

    this.client = new Client({
      brokerURL:      wsUrl,
      reconnectDelay: 5000,

      onConnect: (_frame: IFrame) => {
        this.connected$.next(true);

        this.client.subscribe(
          `/topic/diagram.${diagramaId}`,
          (msg: IMessage) => {
            const payload: DiagramPayload = JSON.parse(msg.body);
            if (payload.version > this.lastVersion) {
              this.lastVersion = payload.version;
              this.diagramUpdate$.next(payload);
            }
          }
        );

        this.client.subscribe(
          `/topic/presence.${diagramaId}`,
          (msg: IMessage) => {
            const payload: PresencePayload = JSON.parse(msg.body);
            this.presence$.next(payload.users);
          }
        );

        // ── Cursores remotos ──────────────────────────────
        this.client.subscribe(
          `/topic/cursor.${diagramaId}`,
          (msg: IMessage) => {
            const payload: CursorPayload = JSON.parse(msg.body);
            this.cursor$.next(payload);
          }
        );

        this.client.publish({
          destination: `/app/diagram.${diagramaId}.join`,
          body: JSON.stringify({
            diagramaId,
            usuarioId:     user.usuarioId,
            nombre:        user.nombre,
            avatarInitial: user.avatarInitial,
            avatarColor:   user.avatarColor,
          }),
        });

        this.heartbeatId = setInterval(() => this._sendHeartbeat(), 15_000);
      },

      onDisconnect: () => {
        this.connected$.next(false);
        this._clearHeartbeat();
      },

      onStompError: (frame) => {
        console.error('[CollabService] STOMP error', frame);
      },
    });

    this.client.activate();
  }

  sendDiagramUpdate(diagramaId: string, json: string): void {
    if (!this.client?.active) return;
    try {
      this.client.publish({
        destination: `/app/diagram.${diagramaId}.update`,
        body: JSON.stringify({ diagramaId, json }),
      });
    } catch (e) {}
  }

  sendCursor(diagramaId: string, payload: {
    usuarioId:   string;
    nombre:      string;
    avatarColor: string;
    x:           number;
    y:           number;
    nodeKey:     number | null;
  }): void {
    if (!this.client?.active) return;
    try {
      this.client.publish({
        destination: `/app/diagram.${diagramaId}.cursor`,
        body: JSON.stringify({ diagramaId, ...payload }),
      });
    } catch (e) {}
  }

  disconnect(): void {
    if (!this.client?.active) return;
    this.client.publish({
      destination: `/app/diagram.${this.diagramaId}.leave`,
      body: JSON.stringify({ diagramaId: this.diagramaId, usuarioId: this.usuarioId }),
    });
    this._clearHeartbeat();
    this.client.deactivate();
    this.connected$.next(false);
    this.presence$.next([]);
  }

  ngOnDestroy(): void { this.disconnect(); }

  private _sendHeartbeat(): void {
    if (!this.client?.active) return;
    this.client.publish({
      destination: `/app/diagram.${this.diagramaId}.heartbeat`,
      body: JSON.stringify({ diagramaId: this.diagramaId, usuarioId: this.usuarioId }),
    });
  }

  private _clearHeartbeat(): void {
    if (this.heartbeatId) {
      clearInterval(this.heartbeatId);
      this.heartbeatId = undefined;
    }
  }
}