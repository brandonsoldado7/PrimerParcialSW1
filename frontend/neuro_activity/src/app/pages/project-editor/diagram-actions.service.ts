import { Injectable } from '@angular/core';
import * as go from 'gojs';
import jsPDF from 'jspdf';

export interface DiagramActionsCallbacks {
  onStateChange: () => void;
  onJsonChange:  (json: string) => void;
}

/**
 * DiagramActionsService
 * ─────────────────────────────────────────────────────────────
 * Responsabilidad única: manejar todas las interacciones de usuario
 * sobre el diagrama ya construido.
 *
 * Incluye:
 *  - Listeners del diagrama (Modified, SelectionMoved, etc.)
 *  - Drag-and-drop de nodos desde la sidebar
 *  - Herramienta de linking (ctrl-flow, obj-flow, int-flow)
 *  - Movimiento sincronizado de object-nodes e int-nodes
 *  - Export (PNG / JPG / PDF)
 *  - applyJson / clearDiagram
 */
@Injectable({ providedIn: 'root' })
export class DiagramActionsService {

  private diagram!: go.Diagram;
  private callbacks!: DiagramActionsCallbacks;

  private readonly LINK_TYPES = new Set(['ctrl-flow', 'obj-flow', 'int-flow']);

  // ─────────────────────────────────────────────────────────────
  // Inicialización
  // ─────────────────────────────────────────────────────────────

  init(diagram: go.Diagram, callbacks: DiagramActionsCallbacks): void {
    this.diagram   = diagram;
    this.callbacks = callbacks;

    this._patchDraggingTool();
    this._registerListeners();
    this._setupDropZone();
  }

  // ─────────────────────────────────────────────────────────────
  // API pública
  // ─────────────────────────────────────────────────────────────

  applyJson(json: string): void {
    if (!this.diagram) return;
    try {
      this.diagram.model = go.Model.fromJson(json);
      this.diagram.isModified = true;
      this.callbacks.onStateChange();
    } catch (e) {
      console.error('JSON inválido:', e);
    }
  }

  clearDiagram(): void {
    if (!this.diagram) return;
    this.diagram.startTransaction('clear');
    (this.diagram.model as go.GraphLinksModel).nodeDataArray = [];
    (this.diagram.model as go.GraphLinksModel).linkDataArray = [];
    this.diagram.commitTransaction('clear');
    this.diagram.isModified = true;
    this.callbacks.onStateChange();
  }

  async exportImage(): Promise<void> {
    if (!this.diagram) return;

    const imgData = this.diagram.makeImageData({ scale: 1, background: 'white' });
    if (typeof imgData !== 'string') {
      console.error('No se pudo generar la imagen');
      return;
    }

    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: 'diagram',
        types: [
          { description: 'PNG',  accept: { 'image/png': ['.png'] } },
          { description: 'JPEG', accept: { 'image/jpeg': ['.jpg', '.jpeg'] } },
          { description: 'PDF',  accept: { 'application/pdf': ['.pdf'] } },
        ]
      });

      const writable = await handle.createWritable();
      const fileName = handle.name as string;

      if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) {
        await writable.write(await this._convertToJPG(imgData));
      } else if (fileName.endsWith('.pdf')) {
        await writable.write(await this._convertToPDF(imgData));
      } else {
        const res  = await fetch(imgData);
        const blob = await res.blob();
        await writable.write(blob);
      }

      await writable.close();
    } catch (error) {
      console.error('Export cancelado o error:', error);
    }
  }

  activateLinkingTool(linkCategory: string): void {
    if (!this.diagram) return;

    this._setAllNodesLinkable(true);
    (this.diagram.toolManager.linkingTool as any).archetypeLinkData = { category: linkCategory };
    this.diagram.toolManager.linkingTool.isEnabled = true;

    const onLinkDrawn = (e: go.DiagramEvent) => {
      if (linkCategory === 'obj-flow')  this._handleObjFlow(e);
      else if (linkCategory === 'int-flow') this._handleIntFlow(e);
      cleanup();
    };

    const onBackgroundClick = () => cleanup();

    const cleanup = () => {
      this._setAllNodesLinkable(false);
      this.diagram.toolManager.linkingTool.isEnabled = false;
      this.diagram.removeDiagramListener('LinkDrawn', onLinkDrawn);
      this.diagram.removeDiagramListener('BackgroundSingleClicked', onBackgroundClick);
    };

    this.diagram.addDiagramListener('LinkDrawn', onLinkDrawn);
    this.diagram.addDiagramListener('BackgroundSingleClicked', onBackgroundClick);
  }

  // ─────────────────────────────────────────────────────────────
  // Internos: patch dragging tool
  // ─────────────────────────────────────────────────────────────

  private _patchDraggingTool(): void {
    const self = this;
    const dragTool = this.diagram.toolManager.draggingTool;
    const orig = dragTool.doMouseMove.bind(dragTool);

    dragTool.doMouseMove = function () {
      orig();
      if (!this.draggedParts) return;
      const movedNodes = new go.Set<go.Part>();
      this.draggedParts.iteratorKeys.each((part: go.Part) => {
        if (part instanceof go.Node &&
            part.data['category'] !== 'object-node' &&
            part.data['category'] !== 'int-node') {
          movedNodes.add(part);
        }
      });
      if (movedNodes.count > 0) self._updateObjectNodePositions(movedNodes);
    };
  }

  // ─────────────────────────────────────────────────────────────
  // Internos: listeners del diagrama
  // ─────────────────────────────────────────────────────────────

  private _registerListeners(): void {

    // Actualizar JSON y estado en cada modificación
    this.diagram.addDiagramListener('Modified', () => {
      this.callbacks.onStateChange();
      this.callbacks.onJsonChange(this.diagram.model.toJson());
    });

    this.diagram.addModelChangedListener(e => {
      if (e.isTransactionFinished) this.callbacks.onStateChange();
    });

    // Mover object-nodes / int-nodes cuando se mueve su nodo padre
    this.diagram.addDiagramListener('SelectionMoved', (e: go.DiagramEvent) => {
      e.subject.each((part: go.Part) => {
        if (!(part instanceof go.Node)) return;

        if (part.data['category'] === 'object-node' || part.data['category'] === 'int-node') {
          const parentKey = part.data['parentKey'];
          if (parentKey == null) return;
          const parentNode = this.diagram.findNodeForKey(parentKey);
          if (!parentNode) return;
          this.diagram.model.setDataProperty(part.data, 'offsetX', part.location.x - parentNode.location.x);
          this.diagram.model.setDataProperty(part.data, 'offsetY', part.location.y - parentNode.location.y);
          return;
        }

        this._updateObjectNodePositions(e.subject);
      });
    });

    // Al borrar un obj-flow, borrar los object-nodes huérfanos
    this.diagram.addDiagramListener('SelectionDeleting', (e: go.DiagramEvent) => {
      const toDelete: go.ObjectData[] = [];
      e.subject.each((part: go.Part) => {
        if (!(part instanceof go.Link)) return;
        if (part.data['category'] !== 'obj-flow') return;
        [part.fromNode, part.toNode].forEach(node => {
          if (node && node.data['category'] === 'object-node') toDelete.push(node.data);
        });
      });
      toDelete.forEach(data => {
        const node = this.diagram.findNodeForData(data);
        if (node) e.subject.add(node);
      });
    });

    // Mostrar/ocultar línea del label-link según selección
    this.diagram.addDiagramListener('ChangedSelection', () => {
      this.diagram.links.each((link: go.Link) => {
        if (link.data['category'] !== 'label-link') return;
        const isSelected = (link.fromNode?.isSelected ?? false) || (link.toNode?.isSelected ?? false);
        const shape = link.findObject('LINK_LINE') as go.Shape;
        if (shape) shape.stroke = isSelected ? '#888' : 'transparent';
      });
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Internos: drop zone
  // ─────────────────────────────────────────────────────────────

  private _setupDropZone(): void {
    const el = this.diagram.div as HTMLDivElement;

    el.addEventListener('dragover', (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    el.addEventListener('drop', (e: DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer?.getData('shape-type');
      if (!type || !this.diagram) return;
      if (this.LINK_TYPES.has(type)) return;

      const rect   = el.getBoundingClientRect();
      const rawPt  = this.diagram.transformViewToDoc(
        new go.Point(e.clientX - rect.left, e.clientY - rect.top)
      );

      const SNAP = 20;
      const snappedPt = new go.Point(
        Math.round(rawPt.x / SNAP) * SNAP,
        Math.round(rawPt.y / SNAP) * SNAP
      );

      this.diagram.startTransaction('drop node');

      const nodeData: go.ObjectData = {
        category: type,
        text: this._defaultLabel(type),
        loc: go.Point.stringify(snappedPt),
      };

      if (type === 'constraint') {
        nodeData['stereotype']      = '«Invariant»';
        nodeData['stereotypeIndex'] = 0;
        nodeData['bodyText']        = '{constraint}';
      }

      (this.diagram.model as go.GraphLinksModel).addNodeData(nodeData);

      if (['initial', 'final', 'flow-final', 'synch', 'decision', 'merge'].includes(type)) {
        const labelOffsetY = (type === 'decision' || type === 'merge') ? 56 : 36;

        const labelData: go.ObjectData = {
          category: 'floatingLabel',
          text:     type === 'initial'    ? 'Inicio'
                  : type === 'final'      ? 'Final'
                  : type === 'flow-final' ? 'Flow Final'
                  : type === 'synch'      ? 'Synch'
                  : type === 'decision'   ? 'Decision'
                  : 'Merge',
          loc: go.Point.stringify(new go.Point(snappedPt.x, snappedPt.y + labelOffsetY)),
        };
        (this.diagram.model as go.GraphLinksModel).addNodeData(labelData);

        const allNodes = (this.diagram.model as go.GraphLinksModel).nodeDataArray;
        const fromKey  = allNodes[allNodes.length - 2]['key'];
        const toKey    = allNodes[allNodes.length - 1]['key'];

        (this.diagram.model as go.GraphLinksModel).addLinkData({
          category: 'label-link', from: fromKey, to: toKey
        });
      }

      this.diagram.commitTransaction('drop node');

      const newNode = this.diagram.findNodeForData(nodeData);
      if (newNode) this.diagram.select(newNode);
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Internos: linking handlers
  // ─────────────────────────────────────────────────────────────

  private _handleObjFlow(e: go.DiagramEvent): void {
    const link = e.subject as go.Link;
    if (!link) return;

    const fromNode = link.fromNode;
    const toNode   = link.toNode;
    if (!fromNode || !toNode) return;

    this.diagram.startTransaction('insert object nodes');
    const model  = this.diagram.model as go.GraphLinksModel;
    const fromPt = fromNode.location;
    const toPt   = toNode.location;

    const dx  = toPt.x - fromPt.x;
    const dy  = toPt.y - fromPt.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx  = len > 0 ? dx / len : 1;
    const ny  = len > 0 ? dy / len : 0;

    const fromBounds = fromNode.actualBounds;
    const toBounds   = toNode.actualBounds;

    const on1Pt = new go.Point(fromPt.x + nx * (fromBounds.width / 2), fromPt.y + ny * (fromBounds.height / 2));
    const on2Pt = new go.Point(toPt.x  - nx * (toBounds.width  / 2),  toPt.y  - ny * (toBounds.height  / 2));

    const on1Data: go.ObjectData = {
      category: 'object-node', text: '',
      loc: go.Point.stringify(on1Pt),
      parentKey: fromNode.key, offsetX: on1Pt.x - fromPt.x, offsetY: on1Pt.y - fromPt.y,
    };
    const on2Data: go.ObjectData = {
      category: 'object-node', text: '',
      loc: go.Point.stringify(on2Pt),
      parentKey: toNode.key, offsetX: on2Pt.x - toPt.x, offsetY: on2Pt.y - toPt.y,
    };

    model.addNodeData(on1Data);
    model.addNodeData(on2Data);
    model.removeLinkData(link.data);
    model.addLinkData({ category: 'obj-flow', from: on1Data['key'], to: on2Data['key'], text: '' });

    this.diagram.commitTransaction('insert object nodes');
  }

  private _handleIntFlow(e: go.DiagramEvent): void {
    const link = e.subject as go.Link;
    if (!link) return;

    const fromNode = link.fromNode;
    const toNode   = link.toNode;
    if (!fromNode || !toNode) return;

    this.diagram.startTransaction('insertar int-flow nodes');
    const model  = this.diagram.model as go.GraphLinksModel;
    const fromPt = fromNode.location;
    const toPt   = toNode.location;

    const dx  = toPt.x - fromPt.x;
    const dy  = toPt.y - fromPt.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx  = len > 0 ? dx / len : 1;
    const ny  = len > 0 ? dy / len : 0;
    const px  = -ny;
    const py  =  nx;

    const DISTANCIA_EJE  = 20;
    const DISTANCIA_PERP = 15;
    const midX = fromPt.x + dx * 0.5;
    const midY = fromPt.y + dy * 0.5;

    const in1Pt = new go.Point(
      midX + (nx * DISTANCIA_EJE) - (px * DISTANCIA_PERP),
      midY + (ny * DISTANCIA_EJE) - (py * DISTANCIA_PERP)
    );
    const in2Pt = new go.Point(
      midX - (nx * DISTANCIA_EJE) + (px * DISTANCIA_PERP),
      midY - (ny * DISTANCIA_EJE) + (py * DISTANCIA_PERP)
    );

    const in1Data: go.ObjectData = {
      category: 'int-node', text: '',
      loc: go.Point.stringify(in1Pt),
      parentKey: fromNode.key, offsetX: in1Pt.x - fromPt.x, offsetY: in1Pt.y - fromPt.y,
    };
    const in2Data: go.ObjectData = {
      category: 'int-node', text: '',
      loc: go.Point.stringify(in2Pt),
      parentKey: fromNode.key, offsetX: in2Pt.x - fromPt.x, offsetY: in2Pt.y - fromPt.y,
    };

    model.addNodeData(in1Data);
    model.addNodeData(in2Data);

    const in1Key = in1Data['key'];
    const in2Key = in2Data['key'];

    model.removeLinkData(link.data);
    model.addLinkData({ category: 'int-flow',     from: fromNode.key, to: in1Key,     text: '' });
    model.addLinkData({ category: 'int-flow-mid', from: in1Key,       to: in2Key,     text: '' });
    model.addLinkData({ category: 'int-flow-end', from: in2Key,       to: toNode.key, text: '' });

    this.diagram.commitTransaction('insertar int-flow nodes');
  }

  // ─────────────────────────────────────────────────────────────
  // Internos: sincronización de posiciones
  // ─────────────────────────────────────────────────────────────

  private _updateObjectNodePositions(movedParts: go.Set<go.Part>): void {
    if (!this.diagram) return;

    movedParts.each((part: go.Part) => {
      if (!(part instanceof go.Node)) return;
      if (part.data['category'] === 'object-node') return;
      if (part.data['category'] === 'int-node') return;

      const node   = part as go.Node;
      const nodePt = node.location;

      // Mover object-nodes vinculados por parentKey
      (this.diagram.model as go.GraphLinksModel).nodeDataArray.forEach((data: any) => {
        if (data['category'] !== 'object-node') return;
        if (data['parentKey'] !== node.key) return;

        const dx = data['offsetX'] ?? 0;
        const dy = data['offsetY'] ?? 0;

        this.diagram.model.setDataProperty(
          data, 'loc',
          go.Point.stringify(new go.Point(nodePt.x + dx, nodePt.y + dy))
        );
      });

      // Recalcular zigzag cuando este nodo es ORIGEN de int-flow
      node.findLinksOutOf().each((link: go.Link) => {
        if (link.data['category'] !== 'int-flow') return;

        const in1Node = link.toNode;
        if (!in1Node || in1Node.data['category'] !== 'int-node') return;

        in1Node.findLinksOutOf().each((midLink: go.Link) => {
          if (midLink.data['category'] !== 'int-flow-mid') return;

          const in2Node = midLink.toNode;
          if (!in2Node || in2Node.data['category'] !== 'int-node') return;

          let toNode: go.Node | null = null;
          in2Node.findLinksOutOf().each((endLink: go.Link) => {
            if (endLink.data['category'] === 'int-flow-end') toNode = endLink.toNode;
          });
          if (!toNode) return;

          const toPt = (toNode as go.Node).location;
          this._recalcZigzag(nodePt, toPt, in1Node, in2Node, node);
        });
      });

      // Recalcular zigzag cuando este nodo es DESTINO de int-flow-end
      node.findLinksInto().each((link: go.Link) => {
        if (link.data['category'] !== 'int-flow-end') return;

        const in2Node = link.fromNode;
        if (!in2Node || in2Node.data['category'] !== 'int-node') return;

        in2Node.findLinksInto().each((midLink: go.Link) => {
          if (midLink.data['category'] !== 'int-flow-mid') return;

          const in1Node = midLink.fromNode;
          if (!in1Node || in1Node.data['category'] !== 'int-node') return;

          const fromLink = in1Node.findLinksInto().first();
          if (!fromLink) return;
          const fromNode2 = fromLink.fromNode;
          if (!fromNode2) return;

          this._recalcZigzag(fromNode2.location, nodePt, in1Node, in2Node, fromNode2);
        });
      });

      // Refrescar solo las rutas de int-flow-end entrantes
      node.findLinksInto().each((link: go.Link) => {
        if (link.data['category'] === 'int-flow-end') link.invalidateRoute();
      });
    });
  }

  /** Recalcula la posición zigzag de in1Node e in2Node dado fromPt → toPt */
  private _recalcZigzag(
    fromPt:  go.Point,
    toPt:    go.Point,
    in1Node: go.Node,
    in2Node: go.Node,
    offsetRef: go.Node,
  ): void {
    const DISTANCIA_EJE  = 20;
    const DISTANCIA_PERP = 15;

    const dx  = toPt.x - fromPt.x;
    const dy  = toPt.y - fromPt.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx  = len > 0 ? dx / len : 1;
    const ny  = len > 0 ? dy / len : 0;
    const px  = -ny;
    const py  =  nx;

    const midX = fromPt.x + dx * 0.5;
    const midY = fromPt.y + dy * 0.5;

    const in1Pt = new go.Point(
      midX + (nx * DISTANCIA_EJE) - (px * DISTANCIA_PERP),
      midY + (ny * DISTANCIA_EJE) - (py * DISTANCIA_PERP)
    );
    const in2Pt = new go.Point(
      midX - (nx * DISTANCIA_EJE) + (px * DISTANCIA_PERP),
      midY - (ny * DISTANCIA_EJE) + (py * DISTANCIA_PERP)
    );

    const in1Go = this.diagram.findNodeForData(in1Node.data);
    const in2Go = this.diagram.findNodeForData(in2Node.data);

    if (in1Go) in1Go.move(in1Pt);
    if (in2Go) in2Go.move(in2Pt);

    this.diagram.model.setDataProperty(in1Node.data, 'loc', go.Point.stringify(in1Pt));
    this.diagram.model.setDataProperty(in2Node.data, 'loc', go.Point.stringify(in2Pt));

    this.diagram.model.setDataProperty(in1Node.data, 'offsetX', in1Pt.x - offsetRef.location.x);
    this.diagram.model.setDataProperty(in1Node.data, 'offsetY', in1Pt.y - offsetRef.location.y);
    this.diagram.model.setDataProperty(in2Node.data, 'offsetX', in2Pt.x - offsetRef.location.x);
    this.diagram.model.setDataProperty(in2Node.data, 'offsetY', in2Pt.y - offsetRef.location.y);

    offsetRef.findLinksConnected().each((l: go.Link) => l.invalidateRoute());
    if (in1Go) in1Go.findLinksConnected().each((l: go.Link) => l.invalidateRoute());
    if (in2Go) in2Go.findLinksConnected().each((l: go.Link) => l.invalidateRoute());
  }

  // ─────────────────────────────────────────────────────────────
  // Utilidades privadas
  // ─────────────────────────────────────────────────────────────

private _setAllNodesLinkable(linkable: boolean): void {
  if (!this.diagram) return;

  this.diagram.nodes.each(node => {
    // 🔥 VALIDACIÓN CLAVE
    if (!node || !node.data) return;

    // Evitar particiones
    if (node.data.category === 'partition') return;

    node.fromLinkable = linkable;
    node.toLinkable   = linkable;

    // 🔥 Validar ports también
    if (node.ports) {
      node.ports.each(port => {
        if (!port) return;
        (port as any).fromLinkable = linkable;
        (port as any).toLinkable   = linkable;
      });
    }
  });
}

  private _defaultLabel(type: string): string {
    const labels: Record<string, string> = {
      activity: 'Activity', action: 'Action', partition: '', send: 'Action',
      receive: 'Action', initial: '', decision: '[guard]',
      merge: '', synch: '', 'fork-h': '', 'fork-v': '', 'flow-final': '',
      final: '', note: 'Note...', constraint: '', text: 'Text',
      'ctrl-flow': '', 'obj-flow': '', 'int-flow': '',
    };
    return labels[type] ?? type;
  }

  private async _convertToPDF(base64: string): Promise<Blob> {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'px' });
    const img = new Image();
    img.src   = base64;
    await new Promise(resolve => img.onload = resolve);
    pdf.addImage(base64, 'PNG', 0, 0, img.width, img.height);
    return pdf.output('blob');
  }

  private async _convertToJPG(base64: string): Promise<Blob> {
    const img = new Image();
    img.src   = base64;
    await new Promise(resolve => img.onload = resolve);

    const canvas = document.createElement('canvas');
    canvas.width  = img.width;
    canvas.height = img.height;

    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    return new Promise(resolve => canvas.toBlob(blob => resolve(blob!), 'image/jpeg', 0.9));
  }
}