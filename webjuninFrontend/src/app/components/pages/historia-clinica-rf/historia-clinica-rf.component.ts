import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CuentaService } from '../../../layout/service/Patronato/cuenta.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { FieldsetModule } from 'primeng/fieldset';
import { ToolbarModule } from 'primeng/toolbar';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { InputSwitchModule } from 'primeng/inputswitch';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';

import { Paciente } from '../../../interface/Paciente.interface';
import { Diagnostico, FormularioConsultaRF, HistoriaClinicaRF, NuevaHistoriaClinicaRF, Tratamiento } from '../../../interface/HistoriaClinicaRF.interface';
import { FirmaClinicaService } from '../../../layout/service/Patronato/firma-clinica.service';
import { PacienteService } from '../../../layout/service/Patronato/paciente.service';
import { HistoriaClinicaRFService } from '../../../layout/service/Patronato/historia-clinica-rf.service';
import { ReportesService } from '../../../layout/service/Patronato/reportes.service';
import { ExamenComplementarioService } from '../../../layout/service/Patronato/examen-complementario.service';
import { ExamenComplementario } from '../../../interface/ExamenComplementario.interface';

@Component({
  selector: 'app-historia-clinica-rf',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    FieldsetModule,
    ToolbarModule,
    ButtonModule,
    RippleModule,
    DialogModule,
    DropdownModule,
    InputTextModule,
    InputTextareaModule,
    InputSwitchModule,
    CheckboxModule,
    TagModule,
    ToastModule,
    TooltipModule
  ],
  providers: [MessageService],
  templateUrl: './historia-clinica-rf.component.html'
})
export class HistoriaClinicaRFComponent implements OnInit {

  busquedaCedula: string = '';
  buscandoPaciente: boolean = false;
  pacienteActivo: Paciente | null = null;

  consultas: HistoriaClinicaRF[] = [];
  cargandoConsultas: boolean = false;

  diagnosticos: Diagnostico[] = [];

  nuevaConsultaDialog: boolean = false;
  guardando: boolean = false;
  submitted: boolean = false;
  formNueva: Partial<FormularioConsultaRF> = {};
  llavePrivadaTexto: string = '';
  nombreArchivoLlave: string = '';

  // Exámenes de laboratorio del paciente, mostrados como contexto en el modal
  examenComplementario: ExamenComplementario | null = null;
  cargandoExamen: boolean = false;

  // Resumen de antecedentes del paciente (solo lectura, para contexto del terapeuta)
  antecedentesDialog: boolean = false;
  cargandoAntecedentes: boolean = false;
  detallePaciente: Paciente | null = null;

  // Checkboxes de tratamiento: true/false en el formulario, se traducen al
  // texto exacto que el backend espera al momento de enviar (ver armarTratamiento()).
  tratamiento = {
    estimulacion_temprana: false,
    magnetoterapia: false,
    electroestimulacion: false,
    ultrasonido: false,
    cqcoh: false,
    masaje: false,
    ejercicios_pasivos_resistidos: false,
    laser: false,
    otros: ''
  };

  detalleDialog: boolean = false;
  detalle: HistoriaClinicaRF | null = null;
  cargandoDetalle: boolean = false;

  // Diálogo posterior al guardado: ofrece imprimir la receta (plan
  // terapéutico) recién escrita, igual que en el sistema original.
  recetaGeneradaDialog: boolean = false;
  datosParaImprimir: { nombre: string; edad: string; fecha: string; receta: string; peso: string; talla: string; ta: string } | null = null;
  pesoReceta: string = '';
  tallaReceta: string = '';
  taReceta: string = '';

  lugarAtencionOptions = [
    { label: 'Patronato', value: 'Patronato' },
    { label: 'Clínica Móvil', value: 'Clinica movil' },
    { label: 'Domicilio', value: 'Domicilio' }
  ];
  grupoAtencionOptions = [
    { label: 'Adultos mayores', value: 'Adultos mayores' },
    { label: 'Niñas, niños y adolescentes', value: 'niñas,niños y adolescentes' },
    { label: 'Mujeres embarazadas', value: 'Mujeres embarazadas' },
    { label: 'Discapacidad', value: 'Discapacidad' },
    { label: 'Privados de libertad', value: 'Privados de libertad' },
    { label: 'Enfermedades catastróficas', value: 'Enfermedades catastroficas' },
    { label: 'Ninguno', value: 'Ninguno' }
  ];

  constructor(
    private pacienteService: PacienteService,
    private historiaService: HistoriaClinicaRFService,
    private examenService: ExamenComplementarioService,
    private reportesService: ReportesService,
    private firmaService: FirmaClinicaService,
    private route: ActivatedRoute,
    private router: Router,
    private cuentaService: CuentaService,
    private messageService: MessageService
  ) {
    this.historiaService.getDiagnosticos().subscribe({
      next: (data) => (this.diagnosticos = data.map(d => ({ ...d, labelConCie: d.codigo_cie ? `${d.codigo_cie} - ${d.diagnostico}` : d.diagnostico }))),
      error: () => this.mostrarError('No se pudieron cargar los diagnósticos disponibles.')
    });
  }

  // true si el profesional todavía no creó su firma digital (Mi cuenta).
  firmaPendiente: boolean = false;

  irAMiCuenta(): void {
    this.router.navigate(['/mi-cuenta']);
  }

  ngOnInit(): void {
    this.cuentaService.getMiCuenta().subscribe({
      next: (c) => (this.firmaPendiente = c?.firma?.estado === 'pendiente'),
      error: () => (this.firmaPendiente = false)
    });
    const cedulaUrl = this.route.snapshot.queryParamMap.get('cedula');
    if (cedulaUrl) {
      this.busquedaCedula = cedulaUrl;
      this.buscarPaciente();
    }
  }

  buscarPaciente(): void {
    if (!this.busquedaCedula || this.busquedaCedula.trim().length === 0) return;

    this.buscandoPaciente = true;
    this.pacienteService.buscarPorCedula(this.busquedaCedula.trim()).subscribe({
      next: (resultado) => {
        this.buscandoPaciente = false;
        this.pacienteActivo = resultado;
        if (!resultado) {
          this.consultas = [];
          this.messageService.add({ severity: 'info', summary: 'Sin resultados', detail: 'No existe un paciente con esa cédula.' });
        } else {
          this.cargarConsultas();
        }
      },
      error: () => {
        this.buscandoPaciente = false;
        this.mostrarError('Error al buscar el paciente.');
      }
    });
  }

  cargarConsultas(): void {
    if (!this.pacienteActivo?.id_paciente) return;
    this.cargandoConsultas = true;
    this.historiaService.getConsultasPorPaciente(this.pacienteActivo.id_paciente).subscribe({
      next: (data) => {
        this.cargandoConsultas = false;
        this.consultas = data;
      },
      error: () => {
        this.cargandoConsultas = false;
        this.mostrarError('No se pudo cargar el historial del paciente.');
      }
    });
  }

  verAntecedentes(): void {
    if (!this.pacienteActivo?.id_paciente) return;
    this.antecedentesDialog = true;
    this.cargandoAntecedentes = true;
    this.pacienteService.getPacientePorId(this.pacienteActivo.id_paciente).subscribe({
      next: (data) => {
        this.cargandoAntecedentes = false;
        this.detallePaciente = data;
      },
      error: () => {
        this.cargandoAntecedentes = false;
        this.mostrarError('No se pudieron cargar los antecedentes del paciente.');
      }
    });
  }

  abrirNuevaConsulta(): void {
    if (!this.pacienteActivo) return;
    if (this.firmaPendiente) {
      this.messageService.add({ severity: 'warn', summary: 'Firma digital pendiente', detail: 'Cree su firma digital en Mi cuenta para poder registrar consultas.', life: 7000 });
      return;
    }
    this.formNueva = {
      id_paciente: this.pacienteActivo.id_paciente,
      edad: this.pacienteActivo.edad,
      certificado: false,
      grupo_atencion: this.pacienteActivo.grupo_a_prioritaria || 'Ninguno'
    };
    this.tratamiento = {
      estimulacion_temprana: false, magnetoterapia: false, electroestimulacion: false,
      ultrasonido: false, cqcoh: false, masaje: false,
      ejercicios_pasivos_resistidos: false, laser: false, otros: ''
    };
    this.llavePrivadaTexto = '';
    this.nombreArchivoLlave = '';
    this.pesoReceta = '';
    this.tallaReceta = '';
    this.taReceta = '';
    this.submitted = false;
    this.nuevaConsultaDialog = true;

    // Se cargan los exámenes de laboratorio del paciente (si tiene) para que
    // el terapeuta tenga ese contexto disponible mientras escribe la consulta.
    this.examenComplementario = null;
    if (this.pacienteActivo.id_paciente) {
      this.cargandoExamen = true;
      this.examenService.getPorPaciente(this.pacienteActivo.id_paciente).subscribe({
        next: (data) => {
          this.cargandoExamen = false;
          this.examenComplementario = data;
        },
        error: () => (this.cargandoExamen = false)
      });
    }
  }

  onArchivoLlave(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const archivo = input.files[0];
      this.nombreArchivoLlave = archivo.name;
      const reader = new FileReader();
      reader.onload = () => (this.llavePrivadaTexto = reader.result as string);
      reader.readAsText(archivo);
    }
  }

  hideNuevaConsulta(): void {
    this.nuevaConsultaDialog = false;
  }

  // Traduce los checkboxes al texto exacto que el backend/los reportes esperan
  // (ver RegistroDiarioFisica: compara con estas cadenas literales).
  private armarTratamiento(): Tratamiento {
    return {
      estimulacion_temprana: this.tratamiento.estimulacion_temprana ? 'Estimulación temprana' : null,
      magnetoterapia: this.tratamiento.magnetoterapia ? 'Magnetoterapia' : null,
      electroestimulacion: this.tratamiento.electroestimulacion ? 'Electroestimulación' : null,
      ultrasonido: this.tratamiento.ultrasonido ? 'Ultrasonido' : null,
      C_Q_C_O_H: this.tratamiento.cqcoh ? 'C.Q.C. O H.' : null,
      masaje: this.tratamiento.masaje ? 'Masaje' : null,
      ejercicios_pasivos_resistidos: this.tratamiento.ejercicios_pasivos_resistidos ? 'Ejercicios pasivos y resistidos' : null,
      laser: this.tratamiento.laser ? 'Láser' : null,
      otros: this.tratamiento.otros?.trim() || null
    };
  }

  guardarConsulta(): void {
    this.submitted = true;

    if (!this.formNueva.id_diagnostico || !this.formNueva.motivo_consulta ||
        !this.formNueva.lugar_atencion || !this.llavePrivadaTexto) {
      this.mostrarError('Complete diagnóstico, motivo de consulta, lugar de atención, y cargue su llave privada.');
      return;
    }

    this.guardando = true;

    // Paso 1: crear el registro de tratamiento con las terapias marcadas (su
    // id forma parte del bloque firmado, por eso va antes de firmar).
    this.historiaService.crearTratamiento(this.armarTratamiento()).subscribe({
      next: (res: any) => this.firmarYGuardar(res.id),
      error: () => {
        this.guardando = false;
        this.mostrarError('No se pudo registrar el tratamiento asociado.');
      }
    });
  }

  // Paso 2: cifrar y firmar EN EL NAVEGADOR (la llave privada nunca sale de
  // este equipo) y enviar solo el criptograma + la firma.
  private async firmarYGuardar(idTratamiento: number): Promise<void> {
    const f = this.formNueva;
    const meta = {
      id_paciente: f.id_paciente!,
      id_tratamiento: idTratamiento,
      id_diagnostico: f.id_diagnostico!,
      lugar_atencion: f.lugar_atencion!,
      certificado: !!f.certificado,
      edad: f.edad || ''
    };

    let firmada;
    try {
      firmada = await this.firmaService.firmarConsultaRF(
        { motivo_consulta: f.motivo_consulta!, anamnesis: f.anamnesis || '', receta: f.receta || '' },
        meta,
        this.llavePrivadaTexto
      );
    } catch (e: any) {
      this.guardando = false;
      this.mostrarError(e?.error?.message || e?.message || 'No se pudo firmar la consulta.');
      return;
    }

    const payload: NuevaHistoriaClinicaRF = { ...meta, grupo_atencion: f.grupo_atencion || 'Ninguno', ...firmada };

    this.historiaService.crearHistoria(payload).subscribe({
      next: () => {
        this.guardando = false;
        this.nuevaConsultaDialog = false;
        this.llavePrivadaTexto = '';
        this.messageService.add({
          severity: 'success',
          summary: 'Consulta registrada',
          detail: 'La consulta quedó guardada, protegida y firmada por usted.'
        });
        this.cargarConsultas();

        // Si se escribió una receta/plan terapéutico, se ofrece imprimirla.
        if (f.receta && f.receta.trim().length > 0) {
          this.datosParaImprimir = {
            nombre: `${this.pacienteActivo?.nombres || ''} ${this.pacienteActivo?.apellidos || ''}`.trim(),
            edad: meta.edad,
            fecha: firmada.fecha,
            receta: f.receta,
            peso: this.pesoReceta,
            talla: this.tallaReceta,
            ta: this.taReceta
          };
          this.recetaGeneradaDialog = true;
        }
      },
      error: (err) => {
        this.guardando = false;
        this.mostrarError(err?.error?.message || 'No se pudo registrar la consulta.');
      }
    });
  }

  imprimirRecetaGenerada(): void {
    if (!this.datosParaImprimir) return;
    // Los datos del paciente van en el cuerpo (POST), no en la URL.
    this.reportesService.abrirReportePost('/Receta', { color: 1, ...this.datosParaImprimir }).subscribe({
      next: (blob) => this.reportesService.descargar(blob, 'Receta.pdf'),
      error: () => this.mostrarError('No se pudo generar el PDF de la receta.')
    });
  }

  // PDF del historial clínico completo (MG + RF) del paciente activo.
  imprimirHistorial(): void {
    if (!this.pacienteActivo?.id_paciente) return;
    const id = this.pacienteActivo.id_paciente;
    this.reportesService.abrirReporte(`/HistorialCompleto/${id}`).subscribe({
      next: (blob) => this.reportesService.descargar(blob, `HistorialCompleto_${id}.pdf`),
      error: () => this.mostrarError('No se pudo generar el PDF del historial.')
    });
  }

  verDetalle(fila: HistoriaClinicaRF): void {
    if (!fila.id_rf) return;
    this.cargandoDetalle = true;
    this.detalleDialog = true;
    this.detalle = null;

    this.historiaService.verDetalle(fila.id_rf).subscribe({
      next: (data) => {
        this.cargandoDetalle = false;
        this.detalle = data;
      },
      error: (err) => {
        this.cargandoDetalle = false;
        this.detalleDialog = false;
        this.mostrarError(err?.error?.message || 'No se pudo descifrar el registro (verifique sus permisos de auditoría).');
      }
    });
  }

  verificarIntegridad(fila: HistoriaClinicaRF): void {
    if (!fila.id_rf) return;
    this.historiaService.verificarIntegridad(fila.id_rf).subscribe({
      next: (res) => {
        this.messageService.add({
          severity: res.match ? 'success' : 'error',
          summary: res.match ? 'Íntegro' : 'Alerta de integridad',
          detail: res.result,
          life: 8000
        });
      },
      error: (err) => {
        this.messageService.add({
          severity: 'error',
          summary: 'Alerta de integridad',
          detail: err?.error?.result || 'Los datos podrían haber sido manipulados.',
          life: 8000
        });
      }
    });
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
