import {
  Component, ElementRef, ViewChild,
  AfterViewInit, OnDestroy, ChangeDetectorRef
} from '@angular/core';
import { CommonModule }    from '@angular/common';
import { ActivatedRoute }  from '@angular/router';
import { Subscription }    from 'rxjs';
import * as go             from 'gojs';

import { NavbarProjectEditorComponent }  from '../../componentes/navbar/navbar-project-editor/navbar-project-editor.component';
import { SidebarProjectEditorComponent } from '../../componentes/sidebar/sidebar-project-editor/sidebar-project-editor.component';

import { DiagramSetupService }   from './diagram-setup.service';
import { DiagramActionsService } from './diagram-actions.service';
import { DiagramaService }       from '../../core/services/diagrama.service';
import { CollabService, ActiveUser, CursorPayload } from '../../core/services/collab.service';
import { CollabLinkService }     from '../../core/services/collab-link.service';

const GUEST_COLORS = [
  '#F97316','#8B5CF6','#22C55E','#EF4444','#3B82F6',
  '#EC4899','#14B8A6','#F59E0B','#6366F1','#10B981',
  '#F43F5E','#0EA5E9','#A855F7','#84CC16','#FF6B6B',
  '#06B6D4','#D97706','#7C3AED','#059669','#DC2626',
];

const GUEST_NOMBRES = [
  'Juan', 'María', 'Carlos', 'Ana', 'Luis', 'Sofía',
  'Diego', 'Lucía', 'Miguel', 'Valeria', 'José', 'Camila',
  'Andrés', 'Fernanda', 'Javier', 'Paula', 'Daniel', 'Isabella'
];

const GUEST_APELLIDOS = [
  'García', 'Rodríguez', 'Martínez', 'López', 'Gómez',
  'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Flores',
  'Rivera', 'Gutiérrez', 'Mendoza', 'Castillo'
];

function getOrCreateGuestId(): string {
  let id = sessionStorage.getItem('guest_id');
  if (!id) {
    id = 'guest_' + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem('guest_id', id);
  }
  return id;
}

function getOrCreateGuestNombre(): string {
  let nombre = sessionStorage.getItem('guest_nombre');

  if (!nombre) {
    const n = GUEST_NOMBRES[Math.floor(Math.random() * GUEST_NOMBRES.length)];
    const a = GUEST_APELLIDOS[Math.floor(Math.random() * GUEST_APELLIDOS.length)];
    nombre = `${n} ${a}`;

    sessionStorage.setItem('guest_nombre', nombre);
  }

  return nombre;
}

function colorForGuest(guestId: string): string {
  let hash = 0;
  for (let i = 0; i < guestId.length; i++) {
    hash = guestId.charCodeAt(i) + ((hash << 5) - hash);
  }
  return GUEST_COLORS[Math.abs(hash) % GUEST_COLORS.length];
}

@Component({
  selector: 'app-project-editor',
  standalone: true,
  imports: [
    CommonModule,
    NavbarProjectEditorComponent,
    SidebarProjectEditorComponent,
  ],
  templateUrl: './project-editor.component.html',
  styleUrls:  ['./project-editor.component.css'],
})
export class ProjectEditorComponent implements AfterViewInit, OnDestroy {

  @ViewChild('diagramDiv') diagramDiv!: ElementRef<HTMLDivElement>;

  canUndo       = false;
  canRedo       = false;
  hasChanges    = false;
  projectName   = 'Activity Diagram';
  diagramJson   = '';
  diagramBase64 = '';
  diagram!: go.Diagram;
  diagramaId    = '';
  isReadOnly    = false;
  collabLink    = '';
  linkActive    = false;
  linkReadOnly  = true;

  ownerUser: ActiveUser | null = null;

  // ── Cursores remotos ──────────────────────────────────────
  remoteCursors = new Map<string, CursorPayload>();

  get remoteCursorList(): CursorPayload[] {
    return Array.from(this.remoteCursors.values())
      .filter(c => c.usuarioId !== this.ownerUser?.usuarioId);
  }

  get isGuest(): boolean {
    return !!this._token;
  }

  private subs: Subscription[] = [];
  private _token = '';
  private _mode  = '';

  // ── Collab ────────────────────────────────────────────────
  private _isApplyingRemote     = false;
  private _lastSentAt           = 0;
  private _lastCursorSentAt     = 0;
  private readonly _THROTTLE_MS        = 50;
  private readonly _CURSOR_THROTTLE_MS = 33;
  private _boundBeforeUnload!: () => void;

  constructor(
    private cdr:             ChangeDetectorRef,
    private setupService:    DiagramSetupService,
    private actionsService:  DiagramActionsService,
    private diagramaService: DiagramaService,
    private collabService:   CollabService,
    private collabLinkSvc:   CollabLinkService,
    private route:           ActivatedRoute,
  ) {}

  // ─────────────────────────────────────────────────────────
  // Ciclo de vida
  // ─────────────────────────────────────────────────────────

  ngAfterViewInit(): void {
    this.diagram = this.setupService.buildDiagram(this.diagramDiv.nativeElement);

    this._token = this.route.snapshot.queryParamMap.get('token') ?? '';
    this._mode  = this.route.snapshot.queryParamMap.get('mode')  ?? '';

    const idFromUrl = this.route.snapshot.paramMap.get('id')
                   ?? this.route.snapshot.queryParamMap.get('diagramaId');

    this.isReadOnly          = !!this._token && this._mode !== 'write';
    this.diagram.isReadOnly  = this.isReadOnly;
    this.diagram.allowSelect = true;

    this.actionsService.init(this.diagram, {
      onStateChange: () => this.syncUIState(),
      onJsonChange:  (json) => { this.diagramJson = json; },
    });

    let diagramaListo = false;

    // ── Transacciones completas ────────────────────────────
    this.diagram.addModelChangedListener((e) => {
      if (!e.isTransactionFinished) return;
      if (!diagramaListo || !this.diagramaId || this.isReadOnly) return;
      if (this._isApplyingRemote) return;
      const txName = (e.object as any)?.name ?? '';
      if (txName === 'remote-update') return;
      this._sendThrottled();
    });

    // ── Movimiento en tiempo real durante drag ─────────────
    const dragTool      = this.diagram.toolManager.draggingTool;
    const origMouseMove = dragTool.doMouseMove.bind(dragTool);
    dragTool.doMouseMove = () => {
      origMouseMove();
      if (!diagramaListo || !this.diagramaId || this._isApplyingRemote) return;
      if (!this.isReadOnly) this._sendThrottled();
      this._sendCursorFromDiagram();
    };

    // ── Cursor al seleccionar ──────────────────────────────
    this.diagram.addDiagramListener('ChangedSelection', () => {
      if (!diagramaListo || !this.diagramaId || !this.ownerUser) return;
      this._sendCursorFromDiagram();

      // Al deseleccionar todo, limpiar cursor propio
      if (this.diagram.selection.count === 0) {
        this._clearCursor();
      }
    });

    // ── Carga del diagrama ─────────────────────────────────
    const activo = this.diagramaService.getDiagrama();
    if (activo?.json) {
      try {
        this.diagram.model      = go.Model.fromJson(activo.json);
        this.diagram.isModified = false;
        this.projectName        = activo.nombre ?? 'Activity Diagram';
        this.diagramaId         = activo.id     ?? '';
      } catch (e) { console.warn('JSON inválido:', e); }
    } else if (idFromUrl) {
      this.diagramaId = idFromUrl;
    }

    diagramaListo = true;

    this.diagramJson = this.diagram.model.toJson();
    this._buildCurrentUser();

    if (!this._token && this.diagramaId) {
      this._loadLinkState();
    }

    this._initCollab();

    // ── Desconectar al cerrar la pestaña ───────────────────
    this._boundBeforeUnload = () => {
      this._clearCursor();
      this.collabService.disconnect();
    };
    window.addEventListener('beforeunload', this._boundBeforeUnload);

    this.cdr.detectChanges();
  }

  ngOnDestroy(): void {
    window.removeEventListener('beforeunload', this._boundBeforeUnload);
    this._clearCursor();
    this.collabService.disconnect();
    this.subs.forEach(s => s.unsubscribe());
    if (this.diagram) this.diagram.div = null as any;
  }

  // ─────────────────────────────────────────────────────────
  // Throttle de envío
  // ─────────────────────────────────────────────────────────

  private _sendThrottled(): void {
    const now = Date.now();
    if (now - this._lastSentAt < this._THROTTLE_MS) return;
    this._lastSentAt = now;
    this.collabService.sendDiagramUpdate(
      this.diagramaId,
      this.diagram.model.toJson()
    );
  }

  // ─────────────────────────────────────────────────────────
  // Cursor
  // ─────────────────────────────────────────────────────────

  private _sendCursorFromDiagram(): void {
    const now = Date.now();
    if (now - this._lastCursorSentAt < this._CURSOR_THROTTLE_MS) return;
    this._lastCursorSentAt = now;
    if (!this.ownerUser) return;

    const sel = this.diagram.selection.first();
    const pt  = this.diagram.lastInput.documentPoint;

    this.collabService.sendCursor(this.diagramaId, {
      usuarioId:   this.ownerUser.usuarioId,
      nombre:      this.ownerUser.nombre,
      avatarColor: this.ownerUser.avatarColor,
      x:           pt.x,
      y:           pt.y,
      nodeKey:     sel ? (sel.data?.key ?? null) : null,
    });
  }

  private _clearCursor(): void {
    if (!this.ownerUser || !this.diagramaId) return;
    this.collabService.sendCursor(this.diagramaId, {
      usuarioId:   this.ownerUser.usuarioId,
      nombre:      this.ownerUser.nombre,
      avatarColor: this.ownerUser.avatarColor,
      x: -1, y: -1, nodeKey: null,
    });
  }

  // ─────────────────────────────────────────────────────────
  // Posición pantalla del cursor
  // ─────────────────────────────────────────────────────────

  getCursorScreenX(cursor: CursorPayload): number {
    if (!this.diagram) return 0;
    return this.diagram.transformDocToView(new go.Point(cursor.x, cursor.y)).x;
  }

  getCursorScreenY(cursor: CursorPayload): number {
    if (!this.diagram) return 0;
    return this.diagram.transformDocToView(new go.Point(cursor.x, cursor.y)).y - 28;
  }

  // ─────────────────────────────────────────────────────────
  // Usuario actual
  // ─────────────────────────────────────────────────────────

  private _buildCurrentUser(): void {
    const stored = localStorage.getItem('user');
    if (stored) {
      try {
        const u = JSON.parse(stored);
        this.ownerUser = {
          usuarioId:     u.id              ?? 'me',
          nombre:        `${u.nombre ?? ''} ${u.apellido_p ?? ''}`.trim(),
          avatarInitial: u.avatar_initial  ?? (u.nombre?.[0]?.toUpperCase() ?? 'U'),
          avatarColor:   u.avatar_color    ?? '#1e3a5f',
        };
        return;
      } catch {
        console.warn('[ProjectEditor] localStorage "user" inválido');
      }
    }

    const guestId     = getOrCreateGuestId();
    const guestNombre = getOrCreateGuestNombre();
    const guestColor  = colorForGuest(guestId);

    this.ownerUser = {
      usuarioId:     guestId,
      nombre:        guestNombre,
      avatarInitial: guestNombre[0].toUpperCase(),
      avatarColor:   guestColor,
    };
  }

  // ─────────────────────────────────────────────────────────
  // Colaboración WS
  // ─────────────────────────────────────────────────────────

  private _initCollab(): void {
    if (!this.diagramaId || !this.ownerUser) return;

    const user = this.ownerUser;

    this.collabService.connect(this.diagramaId, {
      usuarioId:     user.usuarioId,
      nombre:        user.nombre,
      avatarInitial: user.avatarInitial,
      avatarColor:   user.avatarColor,
    });

    this.subs.push(
      this.collabService.diagramUpdate$.subscribe(p => {
        this._applyRemoteJson(p.json);

        if (this._token && this.projectName === 'Activity Diagram') {
          this.diagramaService.buscarPorId(this.diagramaId).subscribe({
            next: (d) => {
              if (d?.nombre) {
                this.projectName = d.nombre;
                this.cdr.detectChanges();
              }
            },
            error: () => {}
          });
        }
      }),

      // ── Cursores remotos ──────────────────────────────
      this.collabService.cursor$.subscribe(c => {
        if (c.usuarioId === this.ownerUser?.usuarioId) return;
        if (c.nodeKey === null && c.x === -1) {
          this.remoteCursors.delete(c.usuarioId);
        } else {
          this.remoteCursors.set(c.usuarioId, c);
        }
        this.cdr.detectChanges();
      })
    );
  }

  private _applyRemoteJson(json: string): void {
    if (!this.diagram) return;
    if (this._isApplyingRemote) return;

    const currentJson = this.diagram.model.toJson();
    if (json === currentJson) return;

    try {
      const incoming = JSON.parse(json) as {
        nodeDataArray: any[];
        linkDataArray: any[];
      };

      const model = this.diagram.model as go.GraphLinksModel;

      this._isApplyingRemote = true;
      this.diagram.startTransaction('remote-update');

      // ── Nodos ────────────────────────────────────────────
      const incomingNodeMap = new Map<any, any>();
      for (const nd of incoming.nodeDataArray) {
        incomingNodeMap.set(nd.key, nd);
      }

      for (const nd of [...model.nodeDataArray]) {
        const remote = incomingNodeMap.get(nd['key']);
        if (!remote) {
          model.removeNodeData(nd);
          continue;
        }
        for (const prop of Object.keys(remote)) {
          if (nd[prop] !== remote[prop]) {
            model.setDataProperty(nd, prop, remote[prop]);
          }
        }
        incomingNodeMap.delete(nd['key']);
      }
      for (const [, nd] of incomingNodeMap) {
        model.addNodeData(nd);
      }

      // ── Links ────────────────────────────────────────────
      const incomingLinkMap = new Map<any, any>();
      for (const ld of incoming.linkDataArray) {
        incomingLinkMap.set(ld.key, ld);
      }

      for (const ld of [...model.linkDataArray]) {
        const remote = incomingLinkMap.get(ld['key']);
        if (!remote) {
          model.removeLinkData(ld);
          continue;
        }
        for (const prop of Object.keys(remote)) {
          if (ld[prop] !== remote[prop]) {
            model.setDataProperty(ld, prop, remote[prop]);
          }
        }
        incomingLinkMap.delete(ld['key']);
      }
      for (const [, ld] of incomingLinkMap) {
        model.addLinkData(ld);
      }

      this.diagram.commitTransaction('remote-update');
      this.diagram.isModified = false;
      this.diagramJson = json;
      this.cdr.detectChanges();

    } catch (e) {
      console.warn('[Collab] Error aplicando JSON remoto:', e);
    } finally {
      this._isApplyingRemote = false;
    }
  }

  // ─────────────────────────────────────────────────────────
  // Link colaborativo
  // ─────────────────────────────────────────────────────────

  onRequestLink(): void {
    if (!this.diagramaId || this.collabLink) return;
    this.collabLinkSvc.getOrCreate(this.diagramaId).subscribe({
      next: (res) => {
        this.collabLink   = res.link;
        this.linkActive   = res.active;
        this.linkReadOnly = res.readOnly;
        this.cdr.detectChanges();
      },
      error: (e) => console.error('Error obteniendo link:', e),
    });
  }

  onToggleLink(changes: { active?: boolean; readOnly?: boolean }): void {
    if (!this.diagramaId) return;
    this.collabLinkSvc.toggle(this.diagramaId, changes).subscribe({
      next: (res) => {
        this.collabLink   = res.link;
        this.linkActive   = res.active;
        this.linkReadOnly = res.readOnly;
        this.cdr.detectChanges();
      },
    });
  }

  private _loadLinkState(): void {
    this.collabLinkSvc.getOrCreate(this.diagramaId).subscribe({
      next: (res) => {
        this.collabLink   = res.link;
        this.linkActive   = res.active;
        this.linkReadOnly = res.readOnly;
        this.cdr.detectChanges();
      },
    });
  }

  // ─────────────────────────────────────────────────────────
  // Sync UI
  // ─────────────────────────────────────────────────────────

  private syncUIState(): void {
    if (!this.diagram) return;
    this.canUndo    = this.diagram.commandHandler.canUndo();
    this.canRedo    = this.diagram.commandHandler.canRedo();
    this.hasChanges = this.diagram.isModified;
    this.cdr.detectChanges();
  }

  // ─────────────────────────────────────────────────────────
  // Acciones públicas
  // ─────────────────────────────────────────────────────────

  applyJson(json: string): void {
    if (this.isReadOnly) return;
    this.actionsService.applyJson(json);
    this.diagramJson = json;
    this.syncUIState();
  }

  save(): void {
    if (this.isReadOnly || !this.diagram) return;
    const activo = this.diagramaService.getDiagrama();
    if (!activo?.id) return;

    const json = this.diagram.model.toJson();

    this.diagramaService.actualizar(activo.id, json).subscribe({
      next: () => {
        this.diagram.isModified = false;
        this.syncUIState();
      },
      error: (e) => console.error('Error al guardar:', e),
    });
  }

  activateLinkingTool(cat: string): void {
    if (this.isReadOnly) return;
    this.actionsService.activateLinkingTool(cat);
  }

  onRequestSnapshot(): void {
    if (!this.diagram) return;
    const dataUrl = this.diagram.makeImageData({ scale: 1, background: '#ffffff' }) as string;
    this.diagramBase64 = dataUrl.split(',')[1] ?? dataUrl;
    this.cdr.detectChanges();
  }

  zoomIn()         { this.diagram?.commandHandler.increaseZoom(); }
  zoomOut()        { this.diagram?.commandHandler.decreaseZoom(); }
  zoomFit()        { this.diagram?.commandHandler.zoomToFit(); }
  undo()           { if (!this.isReadOnly) this.diagram?.commandHandler.undo(); }
  redo()           { if (!this.isReadOnly) this.diagram?.commandHandler.redo(); }
  deleteSelected() { if (!this.isReadOnly) this.diagram?.commandHandler.deleteSelection(); }
  clearDiagram()   { if (!this.isReadOnly) this.actionsService.clearDiagram(); }
  exportImage()    { this.actionsService.exportImage(); }
}