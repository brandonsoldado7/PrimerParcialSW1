import { Injectable } from '@angular/core';
import * as go from 'gojs';

/**
 * DiagramSetupService
 * ─────────────────────────────────────────────────────────────
 * Responsabilidad única: construir y configurar el go.Diagram.
 * Registra todos los nodeTemplateMap / linkTemplateMap y ajusta
 * herramientas (grid, snap, rubber-band selection, etc.).
 *
 * NO contiene lógica de usuario (drag-drop, linking, export…).
 * Esas responsabilidades viven en DiagramActionsService.
 */
@Injectable({ providedIn: 'root' })
export class DiagramSetupService {

  buildDiagram(container: HTMLDivElement): go.Diagram {
    const $ = go.GraphObject.make;
    const MINOR = 20;

    const diagram = $(go.Diagram, container, {
      'undoManager.isEnabled': true,
      'draggingTool.dragsLink': false,
      'draggingTool.isGridSnapEnabled': true,
      'draggingTool.gridSnapCellSize': new go.Size(MINOR, MINOR),
      'resizingTool.isGridSnapEnabled': true,
      'resizingTool.cellSize': new go.Size(MINOR, MINOR),
      grid: $(go.Panel, 'Grid',
        $(go.Shape, 'LineH', { stroke: 'rgba(0,0,0,0)', interval: 1 }),
        $(go.Shape, 'LineV', { stroke: 'rgba(0,0,0,0)', interval: 1 }),
      ),
      'grid.gridCellSize': new go.Size(MINOR, MINOR),
      'linkingTool.isEnabled': false,
      'linkingTool.portGravity': 20,
      'relinkingTool.isEnabled': true,
      'toolManager.hoverDelay': 100,
      padding: new go.Margin(20),
    });

    // ── Snap de rotación a 90° ────────────────────────────────
    const rotTool = diagram.toolManager.rotatingTool;
    const _origRotate = rotTool.rotate.bind(rotTool);
    rotTool.rotate = (newAngle: number) => _origRotate(Math.round(newAngle / 90) * 90);

    // ── Rubber-band selection ────────────────────────────────
    diagram.toolManager.dragSelectingTool.isEnabled = true;
    diagram.toolManager.dragSelectingTool.delay = 0;
    diagram.toolManager.dragSelectingTool.box =
      $(go.Part,
        { layerName: 'Tool', selectable: false },
        $(go.Shape, {
          name: 'SHAPE',
          fill: 'rgba(49, 115, 235, 0.08)',
          stroke: '#3173EB',
          strokeWidth: 1.5,
          strokeDashArray: [5, 3],
        })
      );

    // ── Registrar todos los templates ────────────────────────
    this._registerNodeTemplates(diagram);
    this._registerLinkTemplates(diagram);

    // ── Modelo inicial vacío ─────────────────────────────────
    diagram.model = new go.GraphLinksModel({ linkKeyProperty: 'key' });
    diagram.isModified = false;

    return diagram;
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers privados
  // ─────────────────────────────────────────────────────────────

  private _nodeStyle() {
    return {
      locationSpot: go.Spot.Center,
      selectionAdorned: true,
      resizable: false,
      movable: true,
      fromLinkable: false,
      toLinkable: false,
      cursor: 'pointer',
    };
  }

  private _portStyle(spot: go.Spot) {
    const $ = go.GraphObject.make;
    return $(go.Shape, 'Circle', {
      width: 8, height: 8,
      fill: 'transparent', stroke: 'transparent',
      alignment: spot, alignmentFocus: spot,
      portId: spot.toString(),
      fromLinkable: false,
      toLinkable: false,
      cursor: 'crosshair',
      fromSpot: spot, toSpot: spot,
    },
    new go.Binding('fromLinkable'),
    new go.Binding('toLinkable'));
  }

  private _withPorts(...shapes: go.GraphObject[]) {
    const $ = go.GraphObject.make;
    return $(go.Panel, 'Spot',
      ...shapes,
      this._portStyle(go.Spot.Top),
      this._portStyle(go.Spot.Bottom),
      this._portStyle(go.Spot.Left),
      this._portStyle(go.Spot.Right),
    );
  }

  private _locBinding() {
    return new go.Binding('location', 'loc', go.Point.parse).makeTwoWay(go.Point.stringify);
  }

  private _textBinding() {
    return new go.Binding('text').makeTwoWay();
  }

  // ─────────────────────────────────────────────────────────────
  // Node templates
  // ─────────────────────────────────────────────────────────────

  private _registerNodeTemplates(diagram: go.Diagram): void {
    const $ = go.GraphObject.make;
    const ns = this._nodeStyle();
    const loc = () => this._locBinding();
    const txt = () => this._textBinding();
    const wp  = (...s: go.GraphObject[]) => this._withPorts(...s);

    // ─── ACTIVITY ──────────────────────────────────────────
    diagram.nodeTemplateMap.add('activity',
      $(go.Node, 'Spot', {
          shadowVisible: true, shadowColor: '#A0A0A0',
          shadowOffset: new go.Point(2.5, 2.5),
          locationSpot: go.Spot.Center,
          resizable: true, resizeObjectName: 'SHAPE'
        },
        loc(),
        wp(
          $(go.Panel, 'Auto',
            $(go.Shape, 'RoundedRectangle', {
              name: 'SHAPE',
              fill: $(go.Brush, "Linear", { 0: "#FDF5CD", 1: "#FBE89F" }),
              stroke: '#2D4A6E', strokeWidth: 1.2,
              minSize: new go.Size(140, 85), parameter1: 7
            },
            // ← AGREGADO: binding de size
            new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
            $(go.TextBlock, {
              font: 'bold 12px "Segoe UI", Arial, sans-serif',
              stroke: '#1A2A3A', editable: true,
              isMultiline: false, textAlign: 'center',
              verticalAlignment: go.Spot.Top, alignment: go.Spot.Top,
              wrap: go.TextBlock.None, overflow: go.TextBlock.OverflowEllipsis,
              margin: new go.Margin(8, 14, 8, 14),
            }, txt())
          )
        )
      )
    );

    // ─── ACTION ────────────────────────────────────────────
    diagram.nodeTemplateMap.add('action',
      $(go.Node, 'Spot', {
          shadowVisible: true, shadowColor: '#A0A0A0',
          shadowOffset: new go.Point(2.5, 2.5),
          locationSpot: go.Spot.Center,
          resizable: true, resizeObjectName: 'SHAPE'
        },
        loc(),
        wp(
          $(go.Panel, 'Auto',
            $(go.Shape, 'RoundedRectangle', {
              name: 'SHAPE',
              fill: $(go.Brush, "Linear", { 0: "#FDEBD0", 1: "#FDDCB5" }),
              stroke: '#2D4A6E', strokeWidth: 1.2,
              minSize: new go.Size(80, 40), parameter1: 7
            },
            // ← AGREGADO: binding de size
            new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
            $(go.TextBlock, {
              font: 'bold 12px "Segoe UI", Arial, sans-serif',
              stroke: '#1A2A3A', editable: true,
              isMultiline: true, textAlign: 'center',
              verticalAlignment: go.Spot.Center, alignment: go.Spot.Center,
              wrap: go.TextBlock.WrapFit, margin: new go.Margin(4, 4, 4, 4),
            },
            txt(),
            new go.Binding("maxSize", "", (data: any, obj: go.GraphObject) => {
              const shape = (obj as any).part.findObject("SHAPE");
              if (!shape) return new go.Size(160, NaN);
              return new go.Size(shape.width - 10, NaN);
            }).ofObject())
          )
        )
      )
    );

    // ─── PARTITION ─────────────────────────────────────────
    diagram.nodeTemplateMap.add('partition',
      $(go.Node, 'Spot', {
          ...ns,
          resizable: true, resizeObjectName: 'BODY',
          rotatable: true, rotateObjectName: 'MAIN',
          rotationSpot: go.Spot.Center,
          background: null, locationSpot: go.Spot.TopLeft,
          layerName: 'Background',
          fromLinkable: false, toLinkable: false,
          dragComputation: (part: go.Part, pt: go.Point) => {
            const SNAP = 20;
            return new go.Point(
              Math.round(pt.x / SNAP) * SNAP,
              Math.round(pt.y / SNAP) * SNAP
            );
          }
        },
        loc(),
        new go.Binding("angle").makeTwoWay(),
        $(go.Panel, 'Auto', { name: 'MAIN' },
          $(go.Shape, 'Rectangle', {
            fill: 'transparent', stroke: '#2d4a6e', strokeWidth: 1.2
          }),
          $(go.Panel, 'Vertical',
            $(go.Panel, 'Auto', {
              isActionable: true,
              doubleClick: (e: go.InputEvent, panel: go.GraphObject) => {
                const node = panel.part as go.Node;
                const textBlock = node.findObject('HEADER_TEXT');
                if (textBlock) e.diagram.commandHandler.editTextBlock(textBlock as go.TextBlock);
              }
            },
            $(go.Shape, 'Rectangle', {
              fill: 'rgba(0,0,0,0)', stroke: '#2d4a6e', strokeWidth: 1.2, height: 30
            },
            new go.Binding("width", "width", (w: number) => w).ofObject("BODY")),
            $(go.TextBlock, {
              name: 'HEADER_TEXT',
              font: 'bold 12px "Segoe UI", Arial, sans-serif',
              stroke: '#102A43', editable: true, isActionable: true,
              cursor: 'text', margin: new go.Margin(2, 4, 0, 4)
            }, txt())),
            $(go.Shape, 'Rectangle', {
              name: 'BODY', width: 240, height: 290,
              fill: 'transparent', stroke: '#2d4a6e', strokeWidth: 1.2,
              minSize: new go.Size(80, 50)
            },
            new go.Binding("desiredSize", "size", go.Size.parse).makeTwoWay(go.Size.stringify))
          )
        )
      )
    );

    // ─── SEND ──────────────────────────────────────────────
    diagram.nodeTemplateMap.add('send',
      $(go.Node, 'Spot', ns, loc(), {
          isShadowed: true, shadowBlur: 3,
          shadowOffset: new go.Point(2, 2), shadowColor: "#555",
          resizable: true, resizeObjectName: "SHAPE"
        },
        wp(
          $(go.Shape, {
            name: "SHAPE",
            geometry: go.Geometry.parse('M0 0 L100 0 L120 25 L100 50 L0 50 Z', true),
            geometryStretch: go.GraphObject.Fill,
            desiredSize: new go.Size(80, 40), minSize: new go.Size(60, 28),
            fill: '#ffaaaa', stroke: '#666', strokeWidth: 1.5
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
          $(go.TextBlock, {
            font: 'bold 12px Segoe UI, sans-serif', stroke: '#333',
            editable: true, textAlign: 'center',
            margin: new go.Margin(5, 15, 5, 5),
            wrap: go.TextBlock.None, isMultiline: false,
            stretch: go.GraphObject.Horizontal
          }, txt())
        )
      )
    );

    // ─── RECEIVE ───────────────────────────────────────────
    diagram.nodeTemplateMap.add('receive',
      $(go.Node, 'Spot', ns, loc(), {
          isShadowed: true, shadowBlur: 3,
          shadowOffset: new go.Point(2, 2), shadowColor: "#555",
          resizable: true, resizeObjectName: "SHAPE"
        },
        wp(
          $(go.Shape, {
            name: "SHAPE",
            geometry: go.Geometry.parse('M0 0 L120 0 L120 50 L0 50 L20 25 Z', true),
            desiredSize: new go.Size(80, 40), minSize: new go.Size(60, 28),
            fill: '#ffaaaa', stroke: '#666', strokeWidth: 1.5
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
          $(go.TextBlock, {
            font: 'bold 12px Segoe UI, sans-serif', stroke: '#333',
            editable: true, textAlign: 'center',
            margin: new go.Margin(5, 5, 5, 15),
            wrap: go.TextBlock.None, isMultiline: false,
            stretch: go.GraphObject.Horizontal
          }, txt())
        )
      )
    );

    // ─── INITIAL ───────────────────────────────────────────
    diagram.nodeTemplateMap.add('initial',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Circle', {
            name: 'SHAPE', width: 28, height: 28,
            minSize: new go.Size(28, 28), fill: '#443d3d', stroke: null
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify))
        )
      )
    );

    // ─── FINAL ─────────────────────────────────────────────
    diagram.nodeTemplateMap.add('final',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Circle', {
            name: 'SHAPE', width: 28, height: 28,
            minSize: new go.Size(28, 28),
            fill: '#B7E08A', stroke: '#443d3d', strokeWidth: 1.8
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
          $(go.Shape, 'Circle', { name: 'INNER', fill: '#443d3d', stroke: null },
            new go.Binding('width', '', (data: any, obj: go.GraphObject) => {
              const shape = (obj as any).part?.findObject('SHAPE') as go.Shape;
              return shape ? shape.width * 0.57 : 11;
            }).ofObject('SHAPE'),
            new go.Binding('height', '', (data: any, obj: go.GraphObject) => {
              const shape = (obj as any).part?.findObject('SHAPE') as go.Shape;
              return shape ? shape.height * 0.57 : 11;
            }).ofObject('SHAPE'))
        )
      )
    );

    // ─── FLOATING LABEL ────────────────────────────────────
    diagram.nodeTemplateMap.add('floatingLabel',
      $(go.Node, 'Auto', {
          ...ns, background: null, selectionAdorned: false, movable: true
        },
        loc(),
        $(go.TextBlock, {
          font: '11px Segoe UI', stroke: '#333', editable: true,
          textAlign: 'center', minSize: new go.Size(40, 14),
        }, txt())
      )
    );

    // ─── DECISION ──────────────────────────────────────────
    diagram.nodeTemplateMap.add('decision',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Diamond', {
            name: 'SHAPE', width: 67, height: 67,
            minSize: new go.Size(20, 20),
            fill: $(go.Brush, "Linear", { 0: "#DFF5C9", 1: "#B7E08A" }),
            stroke: '#5A7D3B', strokeWidth: 1.2
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify))
        )
      )
    );

    // ─── MERGE ─────────────────────────────────────────────
    diagram.nodeTemplateMap.add('merge',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Diamond', {
            name: 'SHAPE', width: 64, height: 64,
            minSize: new go.Size(20, 20),
            fill: $(go.Brush, "Linear", { 0: "#DFF5C9", 1: "#B7E08A" }),
            stroke: '#5A7D3B', strokeWidth: 1.2
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify))
        )
      )
    );

    // ─── FLOW-FINAL ────────────────────────────────────────
    diagram.nodeTemplateMap.add('flow-final',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Circle', {
            name: 'SHAPE', width: 28, height: 28,
            minSize: new go.Size(28, 28),
            fill: "#B7E08A", stroke: '#443d3d', strokeWidth: 1.8
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
          $(go.Shape, 'XLine', { name: 'INNER', stroke: '#443d3d', strokeWidth: 2, fill: 'transparent' },
            new go.Binding('width', '', (d: any, obj: go.GraphObject) => {
              const s = (obj as any).part?.findObject('SHAPE') as go.Shape;
              return s ? s.width * 0.65 : 18;
            }).ofObject('SHAPE'),
            new go.Binding('height', '', (d: any, obj: go.GraphObject) => {
              const s = (obj as any).part?.findObject('SHAPE') as go.Shape;
              return s ? s.height * 0.65 : 18;
            }).ofObject('SHAPE'))
        )
      )
    );

    // ─── SYNCH ─────────────────────────────────────────────
    diagram.nodeTemplateMap.add('synch',
      $(go.Node, 'Spot', ns, loc(), { resizable: true, resizeObjectName: 'SHAPE' },
        wp(
          $(go.Shape, 'Circle', {
            name: 'SHAPE', width: 28, height: 28,
            minSize: new go.Size(28, 28),
            fill: "#B7E08A", stroke: '#443d3d', strokeWidth: 1.8
          },
          // ← AGREGADO: binding de size
          new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
          $(go.Shape, {
            name: 'INNER',
            geometry: go.Geometry.parse('M 8 0 L 8 16 M 0 8 L 16 8 M 2 2 L 14 14 M 14 2 L 2 14', false),
            stroke: '#443d3d', strokeWidth: 1.8, fill: 'transparent'
          },
          new go.Binding('width', '', (d: any, obj: go.GraphObject) => {
            const s = (obj as any).part?.findObject('SHAPE') as go.Shape;
            return s ? s.width * 0.70 : 15;
          }).ofObject('SHAPE'),
          new go.Binding('height', '', (d: any, obj: go.GraphObject) => {
            const s = (obj as any).part?.findObject('SHAPE') as go.Shape;
            return s ? s.height * 0.70 : 15;
          }).ofObject('SHAPE'))
        )
      )
    );

    // ─── FORK-H ────────────────────────────────────────────
    diagram.nodeTemplateMap.add('fork-h',
      $(go.Node, 'Spot', ns, loc(), {
          resizable: true, resizeObjectName: 'SHAPE',
          resizeAdornmentTemplate: $(go.Adornment, 'Spot',
            $(go.Placeholder),
            $(go.Shape, 'Rectangle', { alignment: go.Spot.Left,  cursor: 'w-resize', desiredSize: new go.Size(6, 6), fill: '#4090FF', stroke: '#4090FF' }),
            $(go.Shape, 'Rectangle', { alignment: go.Spot.Right, cursor: 'e-resize', desiredSize: new go.Size(6, 6), fill: '#4090FF', stroke: '#4090FF' })
          )
        },
        wp(
          $(go.Shape, 'Rectangle', {
            name: 'SHAPE', width: 80, height: 7,
            minSize: new go.Size(20, 7), maxSize: new go.Size(Infinity, 7),
            fill: '#443d3d', stroke: null
          },
          // ← AGREGADO: binding de size (solo ancho; alto fijo a 7)
          new go.Binding('desiredSize', 'size', (sz: string) => {
            const s = go.Size.parse(sz);
            return new go.Size(s.width, 7);
          }).makeTwoWay(go.Size.stringify))
        )
      )
    );

    // ─── FORK-V ────────────────────────────────────────────
    diagram.nodeTemplateMap.add('fork-v',
      $(go.Node, 'Spot', ns, loc(), {
          resizable: true, resizeObjectName: 'SHAPE',
          resizeAdornmentTemplate: $(go.Adornment, 'Spot',
            $(go.Placeholder),
            $(go.Shape, 'Rectangle', { alignment: go.Spot.Top,    cursor: 'n-resize', desiredSize: new go.Size(6, 6), fill: '#4090FF', stroke: '#4090FF' }),
            $(go.Shape, 'Rectangle', { alignment: go.Spot.Bottom, cursor: 's-resize', desiredSize: new go.Size(6, 6), fill: '#4090FF', stroke: '#4090FF' })
          )
        },
        wp(
          $(go.Shape, 'Rectangle', {
            name: 'SHAPE', width: 7, height: 80,
            minSize: new go.Size(7, 20), maxSize: new go.Size(7, Infinity),
            fill: '#443d3d', stroke: null
          },
          // ← AGREGADO: binding de size (solo alto; ancho fijo a 7)
          new go.Binding('desiredSize', 'size', (sz: string) => {
            const s = go.Size.parse(sz);
            return new go.Size(7, s.height);
          }).makeTwoWay(go.Size.stringify))
        )
      )
    );

    // ─── NOTE ──────────────────────────────────────────────
    diagram.nodeTemplateMap.add('note',
      $(go.Node, 'Spot', { ...ns, resizable: true, resizeObjectName: 'SHAPE' }, loc(),
        wp(
          $(go.Panel, 'Auto',
            $(go.Shape, {
              name: 'SHAPE',
              geometry: go.Geometry.parse('M0 0 L80 0 L100 20 L100 80 L0 80 Z M80 0 L80 20 L100 20', true),
              geometryStretch: go.GraphObject.Fill,
              desiredSize: new go.Size(160, 120), minSize: new go.Size(80, 60),
              fill: '#ffffff', stroke: '#a0a8b0', strokeWidth: 1.0,
            },
            new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
            $(go.TextBlock, {
              margin: new go.Margin(12, 16, 12, 12),
              font: 'italic 11px "Segoe UI", Arial, sans-serif',
              stroke: '#374151', editable: true, textAlign: 'left',
              verticalAlignment: go.Spot.Top, alignment: go.Spot.TopLeft,
              wrap: go.TextBlock.WrapFit, isMultiline: true,
              overflow: go.TextBlock.OverflowClip,
            },
            txt(),
            new go.Binding('maxSize', 'size', (sz: string) => {
              const s = go.Size.parse(sz);
              return new go.Size(s.width - 24, s.height - 24);
            }))
          )
        )
      )
    );

    // ─── CONSTRAINT ────────────────────────────────────────
    diagram.nodeTemplateMap.add('constraint',
      $(go.Node, 'Auto', { ...ns, resizable: true, resizeObjectName: 'SHAPE' }, loc(),
        $(go.Shape, {
          name: 'SHAPE',
          geometry: go.Geometry.parse('M0 0 L80 0 L100 20 L100 80 L0 80 Z M80 0 L80 20 L100 20', true),
          geometryStretch: go.GraphObject.Fill,
          desiredSize: new go.Size(160, 80), minSize: new go.Size(80, 60),
          fill: '#ecedf8', stroke: '#7a86c8', strokeWidth: 1.2,
        },
        new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
        $(go.Panel, 'Vertical', {
          alignment: go.Spot.TopLeft, alignmentFocus: go.Spot.TopLeft,
          margin: new go.Margin(8, 10, 8, 10), stretch: go.GraphObject.Fill,
        },
        $(go.TextBlock, {
          name: 'HEADER',
          font: 'italic 11px "Segoe UI", Arial, sans-serif',
          stroke: '#4a4a8a', editable: false, textAlign: 'left',
          alignment: go.Spot.Left, isMultiline: false,
          wrap: go.TextBlock.None, cursor: 'pointer', isActionable: true,
          doubleClick: (e: go.InputEvent, tb: go.GraphObject) => {
            const node = tb.part as go.Node;
            const current = node.data['stereotypeIndex'] ?? 0;
            const options = ['«Invariant»', '«Post-condition»', '«Pre-condition»', '«Process»'];
            const next = (current + 1) % options.length;
            e.diagram.model.setDataProperty(node.data, 'stereotypeIndex', next);
            e.diagram.model.setDataProperty(node.data, 'stereotype', options[next]);
          }
        }, new go.Binding('text', 'stereotype').makeTwoWay()),
        $(go.TextBlock, {
          name: 'BODY',
          font: '11px "Segoe UI", Arial, sans-serif',
          stroke: '#1a2a3a', editable: true, textAlign: 'left',
          alignment: go.Spot.Left, isMultiline: true,
          wrap: go.TextBlock.None, overflow: go.TextBlock.OverflowClip,
        }, new go.Binding('text', 'bodyText').makeTwoWay()))
      )
    );

    // ─── TEXT ──────────────────────────────────────────────
    diagram.nodeTemplateMap.add('text',
      $(go.Node, 'Auto', { ...ns, resizable: true, resizeObjectName: 'SHAPE' }, loc(),
        $(go.Shape, 'Rectangle', {
          name: 'SHAPE', fill: 'transparent', stroke: 'transparent',
          minSize: new go.Size(20, 14),
        },
        new go.Binding('desiredSize', 'size', go.Size.parse).makeTwoWay(go.Size.stringify)),
        $(go.TextBlock, {
          name: 'TB',
          font: 'normal 13px Georgia, serif', stroke: '#1a2a3a',
          editable: true, margin: 0, isMultiline: true,
          wrap: go.TextBlock.WrapFit, textAlign: 'left',
          verticalAlignment: go.Spot.Top, overflow: go.TextBlock.OverflowClip,
          stretch: go.GraphObject.Fill,
        },
        txt(),
        new go.Binding('maxSize', 'size', (sz: string) => {
          if (!sz) return new go.Size(NaN, NaN);
          const s = go.Size.parse(sz);
          return new go.Size(isNaN(s.width) ? NaN : s.width, isNaN(s.height) ? NaN : s.height);
        }),
        new go.Binding('font', 'fontSize', (fs: number) => `bold ${fs ?? 14}px Georgia, serif`))
      )
    );

    // ─── OBJECT-NODE ───────────────────────────────────────
    diagram.nodeTemplateMap.add('object-node',
      $(go.Node, 'Spot', {
          locationSpot: go.Spot.Center, selectionAdorned: true,
          resizable: false, movable: true, deletable: true,
          fromLinkable: false, toLinkable: false, cursor: 'pointer',
        },
        loc(),
        wp(
          $(go.Shape, 'Rectangle', {
            name: 'SHAPE', width: 12, height: 12,
            fill: '#a8d4f5', stroke: '#2d6ca8', strokeWidth: 1.2,
          })
        )
      )
    );

    // ─── INT-NODE ──────────────────────────────────────────
    diagram.nodeTemplateMap.add('int-node',
      $(go.Node, 'Auto', {
          locationSpot: go.Spot.Center, selectionAdorned: false,
          resizable: false, movable: true, deletable: true,
          fromLinkable: true, toLinkable: true,
          fromSpot: go.Spot.Center, toSpot: go.Spot.Center, cursor: 'pointer',
        },
        loc(),
        $(go.Shape, 'Circle', {
          name: 'SHAPE', width: 1, height: 1,
          fill: 'transparent', stroke: 'transparent', strokeWidth: 0,
          portId: '', fromSpot: go.Spot.Center, toSpot: go.Spot.Center,
          fromLinkable: true, toLinkable: true,
        })
      )
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Link templates
  // ─────────────────────────────────────────────────────────────

  private _registerLinkTemplates(diagram: go.Diagram): void {
    const $ = go.GraphObject.make;

    const linkStyle = (overrides = {}) => ({
      routing: go.Link.AvoidsNodes, curve: go.Link.JumpOver,
      corner: 5, reshapable: true, resegmentable: true,
      relinkableFrom: true, relinkableTo: true,
      ...overrides,
    });

    const linkLabel = (color = '#374151') =>
      $(go.TextBlock, {
        font: '11px Segoe UI', stroke: color, editable: true,
        segmentOffset: new go.Point(0, -12),
        background: 'rgba(255,255,255,0.8)',
      }, new go.Binding('text').makeTwoWay());

    const standardArrow = (color = '#2d4a6e') => [
      $(go.Shape, { stroke: color, strokeWidth: 1.5 }),
      $(go.Shape, { toArrow: 'Standard', fill: color, stroke: null, scale: 1.1 }),
    ];

    // Default link template
    diagram.linkTemplate =
      $(go.Link, linkStyle(),
        ...standardArrow(), linkLabel()
      );

    // CTRL-FLOW
    diagram.linkTemplateMap.add('ctrl-flow',
      $(go.Link, { ...linkStyle(), selectable: true },
        $(go.Shape, { stroke: '#28292a', strokeWidth: 1.6 }),
        $(go.Shape, { toArrow: 'OpenTriangle', stroke: '#28292a', strokeWidth: 0.8, fill: null, scale: 1.9 }),
        linkLabel('#28292a')
      )
    );

    // OBJ-FLOW
    diagram.linkTemplateMap.add('obj-flow',
      $(go.Link, { ...linkStyle(), selectable: true },
        $(go.Shape, { stroke: '#28292a', strokeWidth: 1.6 }),
        $(go.Shape, { toArrow: 'OpenTriangle', stroke: '#28292a', strokeWidth: 0.8, fill: null, scale: 1.9 }),
        linkLabel('#28292a')
      )
    );

    // LABEL-LINK
    diagram.linkTemplateMap.add('label-link',
      $(go.Link, {
          selectable: false, isTreeLink: false,
          routing: go.Link.Normal, isLayoutPositioned: false,
        },
        $(go.Shape, {
          name: 'LINK_LINE', stroke: 'transparent',
          strokeWidth: 1, strokeDashArray: [4, 3],
        })
      )
    );

    const intBase = {
      routing: go.Link.Normal, curve: go.Link.None, corner: 0,
      reshapable: false, resegmentable: false,
      relinkableFrom: true, relinkableTo: true,
      fromEndSegmentLength: 0, toEndSegmentLength: 0, selectable: true,
    };

    // INT-FLOW
    diagram.linkTemplateMap.add('int-flow',
      $(go.Link, { ...intBase, fromShortLength: 0, toShortLength: -1 },
        $(go.Shape, { stroke: '#28292a', strokeWidth: 1.6 }),
        linkLabel('#28292a')
      )
    );

    // INT-FLOW-MID
    diagram.linkTemplateMap.add('int-flow-mid',
      $(go.Link, { ...intBase, fromShortLength: 0, toShortLength: 0 },
        $(go.Shape, { stroke: '#28292a', strokeWidth: 1.6 }),
        linkLabel('#28292a')
      )
    );

    // INT-FLOW-END
    diagram.linkTemplateMap.add('int-flow-end',
      $(go.Link, { ...intBase, fromShortLength: -1, toShortLength: 0 },
        $(go.Shape, { stroke: '#28292a', strokeWidth: 1.6 }),
        $(go.Shape, { toArrow: 'OpenTriangle', stroke: '#28292a', strokeWidth: 0.8, fill: null, scale: 1.9 }),
        linkLabel('#28292a')
      )
    );
  }
}