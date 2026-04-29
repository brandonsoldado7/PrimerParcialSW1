import { Component, Input, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CollabAvatarsComponent } from '../../collab-avatars/collab-avatars.component';
import { ActiveUser } from '../../../core/services/collab.service';

@Component({
  selector: 'app-navbar-project-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, CollabAvatarsComponent],
  templateUrl: './navbar-project-editor.component.html',
  styleUrls: ['./navbar-project-editor.component.css']
})
export class NavbarProjectEditorComponent {

  // ───────────────────────── INPUTS ─────────────────────────
  @Input() projectName: string = 'Project 1';
  @Input() viewMode: '2D' | '3D' = '2D';

  @Input() canUndo = false;
  @Input() canRedo = false;
  @Input() hasChanges = false;
@Input() isGuest = false;   // ← NUEVO: true si accedió por link
  @Input() isReadOnly = false;

  @Input() diagramaId = '';
  @Input() ownerUser: ActiveUser | null = null;

  @Input() collabLink = '';
  @Input() linkActive = false;
  @Input() linkReadOnly: boolean = true;

  @Input() set diagramJson(val: string) {
    this.jsonContent = val;
  }

  // ───────────────────────── OUTPUTS ─────────────────────────
  @Output() clear = new EventEmitter<void>();
  @Output() undoEvent = new EventEmitter<void>();
  @Output() redoEvent = new EventEmitter<void>();
  @Output() saveEvent = new EventEmitter<void>();
  @Output() exportEvent = new EventEmitter<void>();
  @Output() applyJsonEvent = new EventEmitter<string>();
  @Output() viewModeChange = new EventEmitter<'2D' | '3D'>();

  @Output() toggleLinkEvent =
    new EventEmitter<{ active?: boolean; readOnly?: boolean }>();

  @Output() requestLinkEvent = new EventEmitter<void>();

  private router = inject(Router);

  // ───────────────────────── STATE ─────────────────────────
  showJsonModal = false;
  showCollabModal = false;

  jsonContent = '';
  jsonError = '';
  copied = false;

  // ───────────────────────── JSON ─────────────────────────
  get isJsonValid(): boolean {
    try {
      JSON.parse(this.jsonContent);
      return true;
    } catch {
      return false;
    }
  }

  openJsonModal(): void {
    this.jsonError = '';
    this.showJsonModal = true;
  }

  closeJsonModal(): void {
    this.showJsonModal = false;
    this.jsonError = '';
  }

  applyJson(): void {
    try {
      JSON.parse(this.jsonContent);
      this.applyJsonEvent.emit(this.jsonContent);
      this.closeJsonModal();
    } catch (e: any) {
      this.jsonError = e.message ?? 'JSON inválido';
    }
  }

  // ───────────────────────── MODAL COLAB ─────────────────────────
  openCollabModal(): void {
    this.copied = false;
    this.requestLinkEvent.emit();
    this.showCollabModal = true;
  }

  closeCollabModal(): void {
    this.showCollabModal = false;
  }

  // ───────────────────────── TOGGLES ─────────────────────────

  // activar/desactivar link
  toggleLink(): void {
    this.toggleLinkEvent.emit({
      active: !this.linkActive
    });
  }

  // cambiar permisos del link
  toggleReadOnly(): void {
    this.toggleLinkEvent.emit({
      readOnly: !this.linkReadOnly
    });
  }

  // ───────────────────────── LINK ─────────────────────────
  copyLink(): void {
    if (!this.collabLink) return;

    navigator.clipboard.writeText(this.collabLink).then(() => {
      this.copied = true;
      setTimeout(() => this.copied = false, 2000);
    });
  }

  // ───────────────────────── NAV ─────────────────────────
  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  setViewMode(mode: '2D' | '3D'): void {
    this.viewModeChange.emit(mode);
  }

  clearDiagram(): void {
    this.clear.emit();
  }

  undo(): void {
    this.undoEvent.emit();
  }

  redo(): void {
    this.redoEvent.emit();
  }

  save(): void {
    this.saveEvent.emit();
  }

  exportImage(): void {
    this.exportEvent.emit();
  }
}