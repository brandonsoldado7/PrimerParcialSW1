import {
  Component, Input, Output, EventEmitter,
  OnDestroy, ChangeDetectorRef, ElementRef, ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IAService, AnalisisCuellosResult } from '../../../core/services/IA.service';

export type SmartFunctionMode = 'generar' | 'modificar' | 'optimizar' | null;

@Component({
  selector: 'app-smart-functions-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './smart-functions-modal.component.html',
  styleUrls: ['./smart-functions-modal.component.css']
})
export class SmartFunctionsModalComponent implements OnDestroy {

  @Input()  mode: SmartFunctionMode = null;
  @Input()  diagramJson = '';
  @Input()  diagramBase64 = '';       // base64 PNG del canvas GoJS

  @Output() close        = new EventEmitter<void>();
  @Output() applyJson    = new EventEmitter<string>();   // Generar / Modificar
  @Output() requestImage = new EventEmitter<void>();     // Pedir snapshot al padre antes de Optimizar

  // ── UI State ───────────────────────────────────────────────
  promptText    = '';
  isLoading     = false;
  errorMessage  = '';

  // ── Voice ──────────────────────────────────────────────────
  isRecording   = false;
  private recognition: any = null;

  // ── Optimizar result ───────────────────────────────────────
  analisisResult: AnalisisCuellosResult | null = null;
  pdfBlobUrl = '';

  constructor(
    private iaService: IAService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnDestroy(): void {
    this.stopVoice();
    if (this.pdfBlobUrl) URL.revokeObjectURL(this.pdfBlobUrl);
  }

  // ── Voice recognition ─────────────────────────────────────
  toggleVoice(): void {
    if (this.isRecording) { this.stopVoice(); return; }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      this.errorMessage = 'Tu navegador no soporta reconocimiento de voz.';
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.lang = 'es-ES';
    this.recognition.continuous = true;
    this.recognition.interimResults = true;

    this.recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      this.promptText = transcript;
      this.cdr.detectChanges();
    };

    this.recognition.onerror = (event: any) => {
      this.errorMessage = `Error de voz: ${event.error}`;
      this.isRecording = false;
      this.cdr.detectChanges();
    };

    this.recognition.onend = () => {
      this.isRecording = false;
      this.cdr.detectChanges();
    };

    this.recognition.start();
    this.isRecording = true;
  }

  stopVoice(): void {
    if (this.recognition) {
      this.recognition.stop();
      this.recognition = null;
    }
    this.isRecording = false;
  }

  // ── Actions ───────────────────────────────────────────────
  async ejecutar(): Promise<void> {
    this.errorMessage = '';
    this.isLoading    = true;
    this.stopVoice();

    try {
      if (this.mode === 'generar') {
        const result = await this.iaService.generarDiagrama(this.promptText).toPromise();
        this.applyJson.emit(JSON.stringify(result));
        this.close.emit();

      } else if (this.mode === 'modificar') {
        let jsonObj: object = {};
        try { jsonObj = JSON.parse(this.diagramJson); } catch {}
        const result = await this.iaService.modificarDiagrama(this.promptText, jsonObj).toPromise();
        this.applyJson.emit(JSON.stringify(result));
        this.close.emit();

      } else if (this.mode === 'optimizar') {
        // El padre ya debería haber seteado diagramBase64 antes de abrir este modal
        const result = await this.iaService.analizarCuellos(this.diagramBase64).toPromise();
        this.analisisResult = result!;
        this.generarPDF(result!);
      }
    } catch (err: any) {
      this.errorMessage = err?.error?.message ?? err?.message ?? 'Error al comunicarse con la IA.';
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

  // ── PDF generation (client-side via jsPDF) ─────────────────
  generarPDF(data: AnalisisCuellosResult): void {
    // Usamos jsPDF cargado globalmente o via CDN (el HTML del modal lo importa)
    const { jsPDF } = (window as any).jspdf ?? {};
    if (!jsPDF) {
      this.errorMessage = 'jsPDF no disponible. Asegúrese de importar la librería.';
      return;
    }

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const margin = 14;
    const contentW = pageW - margin * 2;
    let y = 20;

    const riesgoColor: Record<string, [number,number,number]> = {
      critico: [220, 53, 69],
      alto:    [255, 140, 0],
      medio:   [255, 193, 7],
      bajo:    [40, 167, 69],
    };

    const addText = (text: string, size: number, bold = false, color: [number,number,number] = [30,30,30]) => {
      doc.setFontSize(size);
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(text, contentW);
      lines.forEach((line: string) => {
        if (y > 275) { doc.addPage(); y = 20; }
        doc.text(line, margin, y);
        y += size * 0.45;
      });
      y += 2;
    };

    const addDivider = () => {
      if (y > 275) { doc.addPage(); y = 20; }
      doc.setDrawColor(200, 200, 200);
      doc.line(margin, y, pageW - margin, y);
      y += 4;
    };

    const addBadge = (label: string, nivel: string) => {
      const col = riesgoColor[nivel] ?? [100,100,100];
      doc.setFillColor(...col);
      doc.roundedRect(margin, y, 38, 7, 2, 2, 'F');
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text(label.toUpperCase(), margin + 3, y + 5);
      doc.setTextColor(30, 30, 30);
      y += 11;
    };

    // ── Portada ────────────────────────────────────────────
    doc.setFillColor(15, 52, 96);
    doc.rect(0, 0, pageW, 45, 'F');
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text('Análisis de Cuellos de Botella', margin, 18);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(data.titulo_proceso, margin, 28);
    doc.setFontSize(9);
    doc.text(`Fecha: ${data.fecha_analisis}`, margin, 38);
    y = 55;

    // ── Nivel de riesgo global ─────────────────────────────
    addText('Nivel de Riesgo Global', 13, true);
    addBadge(data.nivel_riesgo_global, data.nivel_riesgo_global);

    // ── Resumen ejecutivo ──────────────────────────────────
    addText('Resumen Ejecutivo', 12, true);
    addText(data.resumen_ejecutivo, 9);
    addDivider();

    // ── Métricas ───────────────────────────────────────────
    addText('Métricas del Proceso', 12, true);
    const m = data.metricas;
    addText(`Total nodos: ${m.total_nodos}  |  Nodos críticos: ${m.nodos_criticos}`, 9);
    addText(`Cuellos detectados: ${m.total_cuellos_detectados}  (Críticos: ${m.cuellos_criticos} | Altos: ${m.cuellos_altos} | Medios: ${m.cuellos_medios})`, 9);
    addText(`Actores: ${m.actores_involucrados.join(', ')}`, 9);
    addDivider();

    // ── Cuellos de botella ─────────────────────────────────
    addText('Cuellos de Botella Identificados', 12, true);
    data.cuellos_de_botella.forEach((cb, idx) => {
      if (y > 240) { doc.addPage(); y = 20; }
      addText(`${idx + 1}. ${cb.nodo_afectado}`, 10, true);
      addBadge(cb.impacto, cb.impacto);
      addText(`Tipo: ${cb.tipo_label}`, 9);
      addText(`Actor: ${cb.actor_responsable ?? 'N/A'}`, 9);
      addText('Problema:', 9, true);
      addText(cb.descripcion_problema, 9);
      addText('Consecuencia:', 9, true);
      addText(cb.consecuencia, 9);
      addText(`Política sugerida: ${cb.politica_negocio_sugerida.titulo}`, 9, true);
      addText(cb.politica_negocio_sugerida.descripcion, 9);
      addText('Acciones concretas:', 9, true);
      (cb.politica_negocio_sugerida.acciones_concretas ?? []).forEach(a => addText(`• ${a}`, 8));
      addText(`Beneficio esperado: ${cb.politica_negocio_sugerida.beneficio_esperado}`, 9);
      addText(`Prioridad: ${cb.politica_negocio_sugerida.prioridad_implementacion}`, 9);
      addDivider();
    });

    // ── Recomendaciones generales ──────────────────────────
    addText('Recomendaciones Generales', 12, true);
    data.recomendaciones_generales.forEach((r, idx) => {
      addText(`${idx + 1}. ${r.titulo}`, 10, true);
      addText(`Categoría: ${r.categoria}  |  Impacto estimado: ${r.impacto_estimado}`, 9);
      addText(r.descripcion, 9);
      y += 2;
    });
    addDivider();

    // ── Conclusión ─────────────────────────────────────────
    addText('Conclusión', 12, true);
    addText(data.conclusion, 9);

    // ── Pie de página en cada hoja ─────────────────────────
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(150, 150, 150);
      doc.text(`Página ${p} de ${totalPages}`, pageW / 2, 292, { align: 'center' });
    }

    const blob = doc.output('blob');
    this.pdfBlobUrl = URL.createObjectURL(blob);
    this.cdr.detectChanges();

    // Auto-descarga
    const a = document.createElement('a');
    a.href = this.pdfBlobUrl;
    a.download = `analisis-cuellos-${Date.now()}.pdf`;
    a.click();
  }

  closeModal(): void {
    this.stopVoice();
    this.analisisResult = null;
    if (this.pdfBlobUrl) { URL.revokeObjectURL(this.pdfBlobUrl); this.pdfBlobUrl = ''; }
    this.close.emit();
  }

  get title(): string {
    switch (this.mode) {
      case 'generar':   return 'Generar Diagrama con IA';
      case 'modificar': return 'Modificar Diagrama con IA';
      case 'optimizar': return 'Optimizar – Análisis de Cuellos de Botella';
      default:          return '';
    }
  }

  get showPrompt(): boolean {
    return this.mode === 'generar' || this.mode === 'modificar';
  }

  get btnLabel(): string {
    if (this.mode === 'optimizar') return 'Analizar y Generar PDF';
    return 'Ejecutar';
  }
}