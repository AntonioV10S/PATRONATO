import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TimelineModule } from 'primeng/timeline';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { TableModule } from 'primeng/table';
import { TabViewModule } from 'primeng/tabview';
import { TooltipModule } from 'primeng/tooltip';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';

import { PacienteService } from '../../../layout/service/Patronato/paciente.service';
import { LopdpService } from '../../../layout/service/Patronato/lopdp.service';
import { TrazabilidadPaciente } from '../../../interface/Lopdp.interface';

type Registro = TrazabilidadPaciente['registros'][number];

// Vista del ADMINISTRADOR: trazabilidad LOPDP del expediente de un paciente.
// Muestra qué registros clínicos existen, quién los firmó, si siguen íntegros
// y quién accedió al expediente — pero NO el diagnóstico ni el contenido
// clínico (el Administrador audita; no atiende pacientes).
@Component({
  selector: 'app-historial-completo',
  standalone: true,
  imports: [
    CommonModule, FormsModule, TimelineModule, ButtonModule, RippleModule, InputTextModule,
    TagModule, TableModule, TabViewModule, TooltipModule, ToastModule
  ],
  providers: [MessageService],
  templateUrl: './historial-completo.component.html'
})
export class HistorialCompletoComponent {

  busquedaCedula: string = '';
  buscando: boolean = false;
  traza: TrazabilidadPaciente | null = null;
  buscado: boolean = false;

  constructor(
    private pacienteService: PacienteService,
    private lopdpService: LopdpService,
    private messageService: MessageService
  ) {}

  get totalAlertas(): number {
    return this.traza?.registros.filter(r => r.estado_integridad !== 'Íntegro').length ?? 0;
  }

  buscarPaciente(): void {
    const cedula = this.busquedaCedula.trim();
    if (!cedula) return;

    this.buscando = true;
    this.traza = null;
    this.pacienteService.buscarPorCedula(cedula).subscribe({
      next: (paciente) => {
        if (!paciente?.id_paciente) {
          this.buscando = false;
          this.buscado = true;
          this.messageService.add({ severity: 'info', summary: 'Sin resultados', detail: 'No existe un paciente con esa cédula.' });
          return;
        }
        this.lopdpService.getTrazabilidadPaciente(paciente.id_paciente).subscribe({
          next: (traza) => {
            this.buscando = false;
            this.buscado = true;
            this.traza = traza;
          },
          error: () => {
            this.buscando = false;
            this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar la trazabilidad del expediente.' });
          }
        });
      },
      error: () => {
        this.buscando = false;
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Error al buscar el paciente.' });
      }
    });
  }

  limpiar(): void {
    this.busquedaCedula = '';
    this.traza = null;
    this.buscado = false;
  }

  esMG(r: Registro): boolean {
    return r.especialidad === 'Medicina General';
  }

  severidadIntegridad(estado: string): 'success' | 'danger' | 'warning' {
    if (estado === 'Íntegro') return 'success';
    if (estado === 'Alterado') return 'danger';
    return 'warning';
  }

  // Nombres legibles para las operaciones registradas en auditoria_crypto.
  nombreOperacion(op: string): string {
    const nombres: Record<string, string> = {
      CONSULTA_EXPEDIENTE: 'Consultó la ficha del paciente',
      ACCESO_HISTORIA_MG: 'Leyó una consulta de Medicina General',
      ACCESO_HISTORIA_RF: 'Leyó una consulta de Rehabilitación Física',
      CREAR_HISTORIA_MG: 'Registró una consulta de Medicina General',
      CREAR_HISTORIA_RF: 'Registró una consulta de Rehabilitación Física',
      VERIFICAR_INTEGRIDAD_MG: 'Verificó integridad (MG)',
      VERIFICAR_INTEGRIDAD_RF: 'Verificó integridad (RF)',
      PDF_HISTORIAL_COMPLETO: 'Descargó el historial completo en PDF',
      AUDITORIA_TRAZABILIDAD: 'Revisó esta trazabilidad',
      ELIMINAR_PACIENTE: 'Eliminó el paciente'
    };
    return nombres[op] || op;
  }
}
