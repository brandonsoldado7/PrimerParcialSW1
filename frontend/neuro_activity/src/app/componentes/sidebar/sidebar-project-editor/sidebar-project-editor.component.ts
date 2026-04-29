import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SmartFunctionsModalComponent, SmartFunctionMode } from '../../dashboard-admin-component/smart-functions-modal/smart-functions-modal.component';

export interface ShapeItem {
  type: string;
  label: string;
  hasSubmenu?: boolean;
}

export interface NavSection {
  id: string;
  label: string;
  icon: string;
  items: ShapeItem[];
}

@Component({
  selector: 'app-sidebar-project-editor',
  standalone: true,
  imports: [CommonModule, SmartFunctionsModalComponent],
  templateUrl: './sidebar-project-editor.component.html',
  styleUrls: ['./sidebar-project-editor.component.css']
})
export class SidebarProjectEditorComponent {

  @Output() activateLink    = new EventEmitter<string>();
  @Output() deactivateLink  = new EventEmitter<void>();

  @Input() diagramJson  = '';
  @Input() diagramBase64 = '';

  @Output() applyJsonFromIA = new EventEmitter<string>();
  @Output() requestSnapshot = new EventEmitter<void>();

  smartMode: SmartFunctionMode = null;
  showSmartModal = false;

  activeSection: string | null = 'activity';
  activeItem: string | null = null;

  readonly LINK_TYPES = new Set(['ctrl-flow', 'obj-flow', 'int-flow']);

  sections: NavSection[] = [
    {
      id: 'activity', label: 'Activity', icon: 'activity',
      items: [
        { type: 'activity', label: 'Activity' },
        { type: 'action', label: 'Action' },
        { type: 'partition', label: 'Partition' },
        { type: 'send', label: 'Send' },
        { type: 'receive', label: 'Receive' },
      ]
    },
    {
      id: 'control', label: 'Control Nodes', icon: 'control',
      items: [
        { type: 'initial', label: 'Initial' },
        { type: 'decision', label: 'Decision' },
        { type: 'merge', label: 'Merge' },
        { type: 'synch', label: 'Synch' },
        { type: 'fork-h', label: 'Fork/Join' },
        { type: 'fork-v', label: 'Fork/Join' },
        { type: 'flow-final', label: 'Flow Final' },
        { type: 'final', label: 'Final' },
      ]
    },
    {
      id: 'relationships', label: 'Relationships', icon: 'relationships',
      items: [
        { type: 'ctrl-flow', label: 'Control Flow' },
        { type: 'obj-flow', label: 'Object Flow' },
        { type: 'int-flow', label: 'Interrupt Flow' },
      ]
    },
    {
      id: 'common', label: 'Common', icon: 'common',
      items: [
        { type: 'note', label: 'Note' },
        { type: 'constraint', label: 'Constraint' },
        { type: 'text', label: 'Text Element' },
      ]
    },
  ];

  get activeNav(): NavSection | undefined {
    return this.sections.find(s => s.id === this.activeSection);
  }

  setActive(id: string): void {
    this.activeSection = this.activeSection === id ? null : id;
    this._clearActiveItem();
  }

  // ── DRAG ─────────────────────────────────
  onDragStart(event: DragEvent, type: string): void {
    if (this.LINK_TYPES.has(type)) return;
    this.activeItem = type;
    event.dataTransfer?.setData('shape-type', type);
  }

  onDragEnd(type: string): void {
    if (this.activeItem === type) this.activeItem = null;
  }

  // 🔥 FIX IMPORTANTE AQUÍ
  onItemClick(item: ShapeItem): void {

    // ── RELATIONSHIPS ──
    if (this.LINK_TYPES.has(item.type)) {

      // Toggle
      if (this.activeItem === item.type) {
        this._clearActiveItem();
        return;
      }

      this.activeItem = item.type;
      this.activateLink.emit(item.type);

      // 🔥 AUTO RESET VISUAL
      setTimeout(() => {
        this._clearActiveItem();
      }, 300);

      return;
    }

    // ── SHAPES NORMALES ──
    this.activeItem = this.activeItem === item.type ? null : item.type;
  }

  private _clearActiveItem(): void {
    if (this.activeItem && this.LINK_TYPES.has(this.activeItem)) {
      this.deactivateLink.emit();
    }
    this.activeItem = null;
  }

  // ── SMART ───────────────────────────────
  openSmartModal(mode: SmartFunctionMode): void {
    this.smartMode = mode;

    if (mode === 'optimizar') {
      this.requestSnapshot.emit();
    }

    this.showSmartModal = true;
  }

  closeSmartModal(): void {
    this.showSmartModal = false;
    this.smartMode = null;
  }

  onApplyJson(json: string): void {
    this.applyJsonFromIA.emit(json);
  }
}