import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { RippleModule } from 'primeng/ripple';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { forkJoin } from 'rxjs';

import { HistoriaClinicaMG } from '../../../interface/HistoriaClinica.interface';
import { HistoriaClinicaRF } from '../../../interface/HistoriaClinicaRF.interface';
import { Paciente } from '../../../interface/Paciente.interface';
import { HistoriaClinicaMGService } from '../../../layout/service/Patronato/historia-clinica-mg.service';
import { HistoriaClinicaRFService } from '../../../layout/service/Patronato/historia-clinica-rf.service';
import { PacienteService } from '../../../layout/service/Patronato/paciente.service';
import { ReportesService } from '../../../layout/service/Patronato/reportes.service';
import { fechaLocalISO } from '../../../shared/utils/fecha';

// Consulta unificada de ambas especialidades para el expediente del paciente.
interface ConsultaHistorial {
  fecha: string;
  especialidad: 'Medicina General' | 'Rehabilitación Física';
  diagnostico: string;
  motivo: string;
  color: string;
}

@Component({
  selector: 'app-historial-consultas-mg',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, DialogModule, RippleModule, InputTextModule, TableModule, TagModule, ToastModule],
  providers: [MessageService],
  templateUrl: './historial-consultas-mg.component.html'
})
export class HistorialConsultasMgComponent implements OnInit {

  fechaInicial: string = '';
  fechaFinal: string = '';
  busquedaApellido: string = '';

  consultas: HistoriaClinicaMG[] = [];
  consultasFiltradas: HistoriaClinicaMG[] = [];
  cargando: boolean = false;

  detalleDialog: boolean = false;
  detalle: HistoriaClinicaMG | null = null;
  cargandoDetalle: boolean = false;
  pacienteCompleto: Paciente | null = null;
  idPacienteImprimible: number | null = null;

  historialCompleto: ConsultaHistorial[] = [];
  cargandoHistorial: boolean = false;
  imprimiendoHistorial: boolean = false;

  constructor(
    private historiaService: HistoriaClinicaMGService,
    private historiaRFService: HistoriaClinicaRFService,
    private pacienteService: PacienteService,
    private reportesService: ReportesService,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    // Rango amplio por defecto (últimos ~5 años hasta hoy), así la
    // búsqueda por apellido funciona de inmediato sin obligar a elegir
    // fechas primero. El usuario puede acotar el rango cuando quiera.
    const hoy = new Date();
    this.fechaFinal = fechaLocalISO(hoy);
    const inicio = new Date(hoy);
    inicio.setFullYear(inicio.getFullYear() - 5);
    this.fechaInicial = fechaLocalISO(inicio);
    this.filtrar();
  }

  filtrar(): void {
    if (!this.fechaInicial || !this.fechaFinal) {
      this.mostrarError('Seleccione la fecha inicial y final.');
      return;
    }
    this.cargando = true;
    this.historiaService.filtrarPorFecha(this.fechaInicial, this.fechaFinal).subscribe({
      next: (data) => {
        this.cargando = false;
        this.consultas = data;
        this.aplicarBusqueda();
      },
      error: () => {
        this.cargando = false;
        this.mostrarError('No se pudieron cargar las consultas para ese rango de fechas.');
      }
    });
  }

  aplicarBusqueda(): void {
    const termino = this.busquedaApellido.trim().toLowerCase();
    this.consultasFiltradas = !termino
      ? this.consultas
      : this.consultas.filter(c => {
          const p = c.paciente || {};
          return (p.apellidos || '').toLowerCase().includes(termino) ||
                 (p.nombres || '').toLowerCase().includes(termino) ||
                 (p.cedula || '').includes(termino) ||
                 (c.medico?.nombres || '').toLowerCase().includes(termino);
        });
  }

  verDatosConsulta(fila: HistoriaClinicaMG): void {
    if (!fila.id_historia_mg) return;
    this.cargandoDetalle = true;
    this.detalleDialog = true;
    this.detalle = null;
    this.pacienteCompleto = null;
    this.historialCompleto = [];
    this.idPacienteImprimible = fila.id_paciente ?? null;

    this.historiaService.verDetalle(fila.id_historia_mg).subscribe({
      next: (data) => {
        this.cargandoDetalle = false;
        this.detalle = data;
      },
      error: (err) => {
        this.cargandoDetalle = false;
        this.detalleDialog = false;
        this.mostrarError(err?.error?.message || 'No se pudo descifrar el registro.');
      }
    });

    // Expediente COMPLETO: todas las consultas de Medicina General y de
    // Rehabilitación Física de este paciente, sin importar quién las registró.
    if (fila.id_paciente) {
      this.pacienteService.getPacientePorId(fila.id_paciente).subscribe({
        next: (data) => (this.pacienteCompleto = data),
        error: () => { /* si falla, el modal igual muestra la consulta */ }
      });
      this.cargarHistorialCompleto(fila.id_paciente);
    }
  }

  cargarHistorialCompleto(idPaciente: number): void {
    this.cargandoHistorial = true;
    forkJoin({
      mg: this.historiaService.getConsultasPorPaciente(idPaciente),
      rf: this.historiaRFService.getConsultasPorPaciente(idPaciente)
    }).subscribe({
      next: ({ mg, rf }) => {
        this.cargandoHistorial = false;
        const eventosMG: ConsultaHistorial[] = (mg || []).map((h) => ({
          fecha: h.fecha || '',
          especialidad: 'Medicina General' as const,
          diagnostico: h.enfermedad?.enfermedad || h.tipo_atencion || 'Consulta de Medicina General',
          motivo: h.datos_sensibles?.motivo || '—',
          color: '#2196F3'
        }));
        const eventosRF: ConsultaHistorial[] = (rf || []).map((h) => ({
          fecha: h.fecha || '',
          especialidad: 'Rehabilitación Física' as const,
          diagnostico: h.diagnostico?.diagnostico || 'Consulta de Rehabilitación Física',
          motivo: h.datos_sensibles?.motivo_consulta || '—',
          color: '#FF9800'
        }));
        this.historialCompleto = [...eventosMG, ...eventosRF].sort((a, b) =>
          (b.fecha || '').localeCompare(a.fecha || '')
        );
      },
      error: () => {
        this.cargandoHistorial = false;
        this.historialCompleto = [];
      }
    });
  }

  // Descarga el PDF del historial clínico completo (MG + RF) del paciente.
  imprimirHistorial(idPaciente: number): void {
    this.imprimiendoHistorial = true;
    this.reportesService.abrirReporte(`/HistorialCompleto/${idPaciente}`).subscribe({
      next: (blob) => {
        this.imprimiendoHistorial = false;
        this.reportesService.descargar(blob, `HistorialCompleto_${idPaciente}.pdf`);
      },
      error: () => {
        this.imprimiendoHistorial = false;
        this.mostrarError('No se pudo generar el PDF del historial.');
      }
    });
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}