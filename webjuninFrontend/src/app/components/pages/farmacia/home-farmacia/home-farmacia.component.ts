import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { PanelModule } from 'primeng/panel';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { TooltipModule } from 'primeng/tooltip';
import { Router } from '@angular/router';

import { Entrega } from '../../../../interface/Entrega.interface';
import { Inventario } from '../../../../interface/Farmacia.interface';
import { EntregaService } from '../../../../layout/service/Patronato/entrega.service';
import { FarmaciaService } from '../../../../layout/service/Patronato/farmacia.service';
import { ReportesService } from '../../../../layout/service/Patronato/reportes.service';
import { ParametroService } from '../../../../layout/service/Patronato/parametro.service';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-home-farmacia',
  standalone: true,
  imports: [CommonModule, ButtonModule, RippleModule, PanelModule, ToastModule, TooltipModule],
  providers: [MessageService],
  templateUrl: './home-farmacia.component.html'
})
export class HomeFarmaciaComponent implements OnInit {

  recetasPorEntregar: Entrega[] = [];
  medicamentosEntregados: Entrega[] = [];
  medicamentosPorAcabarse: Inventario[] = [];
  medicamentosPorExpirar: (Inventario & { diasRestantes: number })[] = [];
  stockMinimo: number = 10;
  diasVencimiento: number = 30;

  constructor(
    private entregaService: EntregaService,
    private farmaciaService: FarmaciaService,
    private reportesService: ReportesService,
    private parametroService: ParametroService,
    private messageService: MessageService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.entregaService.getPendientes().subscribe({ next: (data) => (this.recetasPorEntregar = data) , error: (err) => console.error('Error al cargar datos de catálogo:', err) });
    this.entregaService.getEntregadas().subscribe({ next: (data) => (this.medicamentosEntregados = data.slice(0, 10)) , error: (err) => console.error('Error al cargar datos de catálogo:', err) });

    // Umbrales de alerta tomados de Parámetros (Administrador); 10 / 30 por defecto.
    forkJoin({ data: this.farmaciaService.getInventario(), umbral: this.parametroService.getUmbralesFarmacia() }).subscribe({
      next: ({ data, umbral }) => {
        this.stockMinimo = umbral.stockMinimo;
        this.diasVencimiento = umbral.diasVencimiento;
        this.medicamentosPorAcabarse = data.filter(i => (i.existencias || 0) <= umbral.stockMinimo);
        this.medicamentosPorExpirar = data
          .map(i => ({ ...i, diasRestantes: this.diasParaVencer(i.fechaexp) }))
          .filter(i => i.diasRestantes <= umbral.diasVencimiento);
      },
      error: (err) => console.error('Error al cargar el inventario:', err)
    });
  }

  private diasParaVencer(fechaexp?: string): number {
    if (!fechaexp) return 9999;
    // Ambas fechas a medianoche LOCAL: new Date('AAAA-MM-DD') se interpreta en
    // UTC y en Ecuador restaba un día al vencimiento.
    const [a, m, d] = fechaexp.slice(0, 10).split('-').map(Number);
    const exp = new Date(a, m - 1, d);
    const ahora = new Date();
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    return Math.round((exp.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  }

  // Como en el sistema original: desde el inicio se abre directamente el
  // despacho de la receta en la pantalla de Entregas.
  entregar(entrega: Entrega): void {
    this.router.navigate(['/farmacia/entregas'], { queryParams: { entrega: entrega.id_entrega } });
  }

  imprimirReceta(entrega: Entrega): void {
    if (!entrega.id_entrega) return;
    this.reportesService.abrirReporte(`/recetafinal/${entrega.id_entrega}`).subscribe({
      next: (blob) => this.reportesService.descargar(blob, 'Receta.pdf'),
      error: () => this.mostrarError('No se pudo generar la receta.')
    });
  }

  desechar(datos: Inventario): void {
    if (!datos.id_inventario) return;
    this.farmaciaService.marcarDesechado(datos.id_inventario).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Éxito', detail: 'Lote marcado como desechado.' });
        this.medicamentosPorExpirar = this.medicamentosPorExpirar.filter(m => m.id_inventario !== datos.id_inventario);
      },
      error: () => this.mostrarError('No se pudo marcar el lote como desechado.')
    });
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
