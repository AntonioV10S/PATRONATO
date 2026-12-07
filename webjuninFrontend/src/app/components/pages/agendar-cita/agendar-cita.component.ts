import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { InputTextModule } from 'primeng/inputtext';
import { DropdownModule } from 'primeng/dropdown';
import { CheckboxModule } from 'primeng/checkbox';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of, catchError } from 'rxjs';
import { environment } from '../../../../environments/enviroments';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';

import { Turno } from '../../../interface/Cita.interface';
import { Rol } from '../../../interface/Cuenta.interface';
import { CitaService } from '../../../layout/service/Patronato/cita.service';
import { fechaLocalISO } from '../../../shared/utils/fecha';

@Component({
  selector: 'app-agendar-cita',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, RippleModule, InputTextModule, DropdownModule, CheckboxModule, ToastModule],
  providers: [MessageService],
  templateUrl: './agendar-cita.component.html'
})
export class AgendarCitaComponent implements OnInit {

  nombres: string = '';
  cedula: string = '';
  especialidadSeleccionada: string = '';
  fecha: string = '';
  /** No se permiten citas en fechas pasadas. */
  hoyISO: string = fechaLocalISO();
  idTurnoSeleccionado: number | null = null;

  especialidades: Rol[] = [];
  turnosDisponibles: Turno[] = [];

  // Cobro (paso 3)
  pacienteRegistrado: boolean = false;
  pacienteGad: boolean = false;
  tarifa: 'normal' | 'reducida' = 'normal';
  exonerar: boolean = false;
  abono: boolean = false;
  observaciones: string = '';
  private tarifas: Record<string, string> = {};

  get exonerado(): boolean { return this.pacienteGad || this.exonerar; }

  // Opciones con el valor vigente de Parámetros según la especialidad elegida.
  get opcionesTarifa() {
    const esRF = this.especialidadSeleccionada === 'Rehabilitación Física';
    const v1 = this.tarifas[esRF ? 'RFV1' : 'MGV1'];
    const v2 = this.tarifas[esRF ? 'RFV2' : 'MGV2'];
    return [
      { label: `Normal${v1 ? ' — $' + v1 : ''}`, value: 'normal' },
      { label: `Reducida${v2 ? ' — $' + v2 : ''}`, value: 'reducida' }
    ];
  }

  /** Valor de la tarifa elegida, para que Secretaría sepa cuánto cobrar. */
  get valorACobrar(): string | null {
    const esRF = this.especialidadSeleccionada === 'Rehabilitación Física';
    const codigo = (esRF ? 'RFV' : 'MGV') + (this.tarifa === 'reducida' ? '2' : '1');
    const v = parseFloat(String(this.tarifas[codigo] ?? ''));
    return Number.isNaN(v) ? null : v.toFixed(2);
  }

  buscandoPaciente: boolean = false;
  cargandoTurnos: boolean = false;
  guardando: boolean = false;

  constructor(private citaService: CitaService, private messageService: MessageService, private http: HttpClient) {}

  ngOnInit(): void {
    const leer = (ruta: string) => this.http.get<any>(`${environment.baseUrl}/parametros/data/${ruta}`).pipe(catchError(() => of(null)));
    forkJoin({ MGV1: leer('mgv1'), MGV2: leer('mgv2'), RFV1: leer('rfv1'), RFV2: leer('rfv2') }).subscribe((r: any) => {
      for (const k of Object.keys(r)) if (r[k]?.result?.valor) this.tarifas[k] = r[k].result.valor;
    });
    this.citaService.getEspecialidades().subscribe({ next: (data) => (this.especialidades = data) , error: (err) => console.error('Error al cargar datos de catálogo:', err) });
  }

  consultarPaciente(): void {
    if (!this.cedula || this.cedula.trim().length === 0) return;
    this.buscandoPaciente = true;
    this.citaService.buscarPacientePorCedula(this.cedula.trim()).subscribe({
      next: (paciente) => {
        this.buscandoPaciente = false;
        this.pacienteRegistrado = !!paciente;
        this.pacienteGad = !!paciente?.gad;
        if (paciente) {
          this.nombres = `${paciente.nombres || ''} ${paciente.apellidos || ''}`.trim();
          this.messageService.add({ severity: 'success', summary: 'Paciente encontrado', detail: this.nombres });
        } else {
          this.messageService.add({ severity: 'info', summary: 'Paciente nuevo', detail: 'No está registrado; ingrese el nombre manualmente.' });
        }
      },
      error: () => {
        this.buscandoPaciente = false;
        this.mostrarError('Error al consultar la cédula.');
      }
    });
  }

  cargarTurnos(): void {
    if (!this.fecha || !this.especialidadSeleccionada) return;
    this.cargandoTurnos = true;
    this.idTurnoSeleccionado = null;
    this.citaService.getTurnosDisponibles(this.fecha, this.especialidadSeleccionada).subscribe({
      next: (data) => {
        this.cargandoTurnos = false;
        this.turnosDisponibles = data;
        if (data.length === 0) {
          this.messageService.add({ severity: 'info', summary: 'Sin horarios', detail: 'No hay horarios disponibles para esa fecha y especialidad.' });
        }
      },
      error: () => {
        this.cargandoTurnos = false;
        this.mostrarError('No se pudieron cargar los horarios disponibles.');
      }
    });
  }

  agendarCita(): void {
    if (!this.nombres || !this.cedula || !this.fecha || !this.idTurnoSeleccionado) {
      this.mostrarError('Complete nombres, cédula, fecha y hora de la cita.');
      return;
    }
    this.guardando = true;
    this.citaService.crearCita({
      nombres: this.nombres, cedula: this.cedula, fecha: this.fecha, id_turno: this.idTurnoSeleccionado,
      abono: this.abono ? 'DOADBA' : '',
      tarifa: this.tarifa, exonerar: this.exonerar, observaciones: this.observaciones
    }).subscribe({
      next: (res: any) => {
        this.guardando = false;
        this.messageService.add({ severity: 'success', summary: 'Éxito', detail: 'Cita agendada correctamente.' });
        // El servidor genera el cobro en Recaudación (o lo exonera si es del GAD).
        if (res?.aviso) {
          this.messageService.add({ severity: 'warn', summary: 'Cobro', detail: res.aviso, life: 9000 });
        } else if (res?.exonerado) {
          this.messageService.add({ severity: 'info', summary: 'Cobro', detail: 'Paciente del GAD: cita exonerada de pago.' });
        } else if (res?.cobro) {
          this.messageService.add({ severity: 'info', summary: 'Pago registrado', detail: `Se registró el pago de $${res.cobro} en Recaudación.` });
        } else if (res?.pendientePago) {
          this.messageService.add({ severity: 'info', summary: 'Pago pendiente', detail: 'La cita quedó pendiente de pago. Cuando el paciente pague, regístrelo en «Mostrar Citas» (botón del dólar).', life: 8000 });
        }
        this.reiniciar();
      },
      error: (err) => {
        this.guardando = false;
        this.mostrarError(err?.error?.mensaje || err?.error?.message || 'No se pudo agendar la cita.');
      }
    });
  }

  private reiniciar(): void {
    this.nombres = '';
    this.cedula = '';
    this.especialidadSeleccionada = '';
    this.fecha = '';
    this.idTurnoSeleccionado = null;
    this.turnosDisponibles = [];
    this.pacienteRegistrado = false;
    this.pacienteGad = false;
    this.tarifa = 'normal';
    this.exonerar = false;
    this.abono = false;
    this.observaciones = '';
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
