import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { PanelModule } from 'primeng/panel';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService, ConfirmationService } from 'primeng/api';

import { Cita } from '../../../interface/Cita.interface';
import { CitaService } from '../../../layout/service/Patronato/cita.service';
import { fechaLocalISO } from '../../../shared/utils/fecha';
import { AuthService } from '../../../middleware/auth.service';

@Component({
  selector: 'app-mostrar-citas',
  standalone: true,
  imports: [
    CommonModule, FormsModule, ButtonModule, RippleModule, InputTextModule,
    TableModule, PanelModule, TagModule, ToastModule, ConfirmDialogModule, TooltipModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './mostrar-citas.component.html'
})
export class MostrarCitasComponent implements OnInit {

  todasLasCitas: Cita[] = [];

  citasMG: Cita[] = [];
  citasRF: Cita[] = [];
  citasTL: Cita[] = [];

  fechaFiltroMG: string = fechaLocalISO();
  fechaFiltroRF: string = fechaLocalISO();
  fechaFiltroTL: string = fechaLocalISO();

  cedulaBusquedaMG: string = '';
  cedulaBusquedaRF: string = '';
  cedulaBusquedaTL: string = '';

  cargando: boolean = false;

  // La sección de Terapia de Lenguaje solo se muestra si hay citas de esa
  // especialidad; hoy no existe ese rol y aparecía siempre vacía.
  get hayTerapiaLenguaje(): boolean {
    return this.todasLasCitas.some(c => c.turno?.rol?.rol === 'Terapia de Lenguaje');
  }

  constructor(
    private citaService: CitaService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private authService: AuthService
  ) {}

  get esSecretaria(): boolean {
    return this.authService.getRol() === 'Secretaría';
  }

  /** Texto de la columna Pago: cuánto se cobró o cuánto falta cobrar. */
  monto(c: Cita): string {
    return c.valor_cobro != null ? '$' + Number(c.valor_cobro).toFixed(2) : '';
  }

  etiquetaPago(c: Cita): string {
    if (c.exonerada) return 'Exonerada';
    const m = this.monto(c);
    return c.abono ? ('Pagó ' + m).trim() : (m ? 'Cobrar ' + m : 'Pendiente');
  }

  confirmarPago(datos: Cita): void {
    const m = this.monto(datos);
    this.confirmationService.confirm({
      message: `Cobre ${m || 'la tarifa'} a «${datos.nombres}» (tarifa ${datos.tarifa === 'reducida' ? 'reducida' : 'normal'}). ¿Confirma que ya pagó? El valor se sumará en Recaudación.`,
      header: 'Registrar pago',
      icon: 'pi pi-dollar',
      acceptLabel: 'Sí, pagó',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (!datos.id_cita) return;
        this.citaService.registrarPago(datos.id_cita).subscribe({
          next: (res) => {
            this.messageService.add({ severity: 'success', summary: 'Pago registrado', detail: res?.result || 'El pago se registró en Recaudación.' });
            this.cargarCitas();
          },
          error: (err) => this.mostrarError(err?.error?.mensaje || 'No se pudo registrar el pago.')
        });
      }
    });
  }

  ngOnInit(): void {
    this.cargarCitas();
  }

  cargarCitas(): void {
    this.cargando = true;
    this.citaService.getCitas().subscribe({
      next: (data) => {
        this.cargando = false;
        this.todasLasCitas = data;
        this.aplicarFiltros();
      },
      error: () => {
        this.cargando = false;
        this.mostrarError('No se pudieron cargar las citas.');
      }
    });
  }

  private filtrarPor(especialidad: string, fecha: string, cedula: string): Cita[] {
    return this.todasLasCitas.filter(c => {
      const coincideEspecialidad = c.turno?.rol?.rol === especialidad;
      const coincideFecha = !fecha || c.fecha === fecha;
      const coincideCedula = !cedula || (c.cedula || '').includes(cedula.trim());
      return coincideEspecialidad && coincideFecha && coincideCedula;
    });
  }

  aplicarFiltros(): void {
    this.citasMG = this.filtrarPor('Medicina General', this.fechaFiltroMG, this.cedulaBusquedaMG);
    this.citasRF = this.filtrarPor('Rehabilitación Física', this.fechaFiltroRF, this.cedulaBusquedaRF);
    this.citasTL = this.filtrarPor('Terapia de Lenguaje', this.fechaFiltroTL, this.cedulaBusquedaTL);
  }

  buscarMG(): void { this.aplicarFiltros(); }
  buscarRF(): void { this.aplicarFiltros(); }
  buscarTL(): void { this.aplicarFiltros(); }

  marcarAtendida(datos: Cita): void {
    if (!datos.id_cita) return;
    this.citaService.marcarAtendida(datos.id_cita).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Éxito', detail: 'Cita marcada como atendida.' });
        this.cargarCitas();
      },
      error: (err) => this.mostrarError(err?.error?.mensaje || 'No se pudo actualizar el estado de la cita.')
    });
  }

  confirmarEliminar(datos: Cita): void {
    this.confirmationService.confirm({
      message: `¿Quitar la cita de "${datos.nombres}"? Solo se recomienda si el paciente avisó que no vendrá.`,
      header: 'Quitar cita',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, eliminar',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (!datos.id_cita) return;
        this.citaService.eliminarCita(datos.id_cita).subscribe({
          next: () => {
            this.messageService.add({ severity: 'success', summary: 'Éxito', detail: 'Cita quitada.' });
            this.cargarCitas();
          },
          error: (err) => this.mostrarError(err?.error?.mensaje || 'No se pudo quitar la cita.')
        });
      }
    });
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
