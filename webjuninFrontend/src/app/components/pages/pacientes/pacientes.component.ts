import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ToolbarModule } from 'primeng/toolbar';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { InputSwitchModule } from 'primeng/inputswitch';
import { CheckboxModule } from 'primeng/checkbox';
import { TabViewModule } from 'primeng/tabview';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageService, ConfirmationService } from 'primeng/api';

import { Paciente } from '../../../interface/Paciente.interface';
import { PacienteService } from '../../../layout/service/Patronato/paciente.service';
import { LopdpService } from '../../../layout/service/Patronato/lopdp.service';
import { Router } from '@angular/router';
import { AuthService } from '../../../middleware/auth.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/enviroments';
import { cedulaValida, esDatoIlegible, normalizarSexo } from '../../../shared/utils/paciente';
import { fechaLocalISO } from '../../../shared/utils/fecha';

@Component({
  selector: 'app-pacientes',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    ToolbarModule,
    ButtonModule,
    RippleModule,
    DialogModule,
    DropdownModule,
    InputTextModule,
    InputSwitchModule,
    CheckboxModule,
    TabViewModule,
    TagModule,
    TooltipModule,
    ToastModule,
    ConfirmDialogModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './pacientes.component.html'
})
export class PacientesComponent implements OnInit {

  pacientes: Paciente[] = [];

  pacienteDialog: boolean = false;
  paciente: Paciente = {};
  submitted: boolean = false;
  editando: boolean = false;
  guardando: boolean = false;

  textoBusqueda: string = '';

  // Los pacientes bloqueados por ARCO+ (Cancelación/Oposición) no se usan en
  // la operación diaria: se ocultan por defecto, pero se pueden consultar.
  mostrarBloqueados: boolean = false;

  get pacientesVisibles(): Paciente[] {
    return this.mostrarBloqueados ? this.pacientes : this.pacientes.filter(p => !p.bloqueado_datos);
  }

  get totalBloqueados(): number {
    return this.pacientes.filter(p => p.bloqueado_datos).length;
  }
  cargando: boolean = false;
  cedulaIlegible: boolean = false;
  hoy: string = fechaLocalISO();

  // Utilidades expuestas a la plantilla
  readonly normalizarSexo = normalizarSexo;
  readonly esDatoIlegible = esDatoIlegible;
  readonly cedulaValida = cedulaValida;

  // Consentimiento LOPDP: archivo del formulario firmado, seleccionado en el
  // diálogo pero aún no subido (se sube recién al guardar, igual que en
  // Nueva Adquisición).
  archivoConsentimiento: File | null = null;
  nombreArchivoConsentimiento: string = '';

  rowsPerPageOptions: number[] = [10, 20, 50];

  sexoOptions = [
    { label: 'Hombre', value: 'Hombre' },
    { label: 'Mujer', value: 'Mujer' }
  ];

  estadoCivilOptions = [
    { label: 'Soltero/a', value: 'Soltero/a' },
    { label: 'Casado/a', value: 'Casado/a' },
    { label: 'Divorciado/a', value: 'Divorciado/a' },
    { label: 'Viudo/a', value: 'Viudo/a' },
    { label: 'Unión libre', value: 'Unión libre' }
  ];

  // Categorías oficiales usadas por el INEC/Censo Ecuador para autoidentificación étnica.
  razaOptions = [
    { label: 'Mestizo/a', value: 'Mestizo' },
    { label: 'Indígena', value: 'Indígena' },
    { label: 'Afroecuatoriano/a', value: 'Afroecuatoriano' },
    { label: 'Montubio/a', value: 'Montubio' },
    { label: 'Blanco/a', value: 'Blanco' },
    { label: 'Mulato/a', value: 'Mulato' },
    { label: 'Negro/a', value: 'Negro' },
    { label: 'Otro', value: 'Otro' }
  ];

  nivelInstruccionOptions = [
    { label: 'Ninguno', value: 'Ninguno' },
    { label: 'Centro de alfabetización', value: 'Centro de alfabetización' },
    { label: 'Educación básica', value: 'Educación básica' },
    { label: 'Educación media / Bachillerato', value: 'Educación media / Bachillerato' },
    { label: 'Superior', value: 'Superior' },
    { label: 'Postgrado', value: 'Postgrado' }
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
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private router: Router,
    private authService: AuthService,
    private http: HttpClient,
    private lopdpService: LopdpService
  ) {}

  // Pacientes con una solicitud de corrección (Rectificación) APROBADA por el
  // Administrador: solo a ellos se les pueden cambiar los datos.
  pacientesConCorreccionAprobada = new Set<number>();
  avisoCorreccionVisible: boolean = false;

  puedeCorregir(datos: Paciente): boolean {
    // El id llega como texto (BIGINT) o número según el origen: se compara como número.
    return !!datos.id_paciente && this.pacientesConCorreccionAprobada.has(Number(datos.id_paciente));
  }

  private cargarCorreccionesAprobadas(): void {
    if (!this.puedeEditar) return;
    this.lopdpService.getSolicitudesArco().subscribe({
      next: (lista) => {
        this.pacientesConCorreccionAprobada = new Set(
          lista.filter(s => s.tipo_solicitud === 'Rectificación' && s.estado === 'Aprobada' && s.id_paciente)
               .map(s => Number(s.id_paciente))
        );
      },
      error: () => (this.pacientesConCorreccionAprobada = new Set())
    });
  }

  irASolicitudes(): void {
    this.avisoCorreccionVisible = false;
    this.router.navigate(['/solicitudes-arco']);
  }

  // Según el rol del usuario logueado, "Consultas" lleva a la historia
  // Solo Secretaría crea, edita o elimina pacientes (LOPDP: separación de
  // funciones). El resto de roles con acceso a esta pantalla (Admin,
  // médicos) solo pueden ver los datos, nunca modificarlos.
  get puedeEditar(): boolean {
    return this.authService.getRol() === 'Secretaría';
  }

  soloLectura: boolean = false;

  get rutaConsultas(): string | null {
    const rol = this.authService.getRol();
    if (rol === 'Medicina General') return '/historia-clinica-mg';
    if (rol === 'Rehabilitación Física') return '/historia-clinica-rf';
    return null;
  }

  // Texto legible del grupo prioritario (el valor guardado viene del sistema original).
  etiquetaGrupo(valor: string): string {
    return this.grupoAtencionOptions.find(o => o.value === valor)?.label || valor;
  }

  irAAntecedentes(datos: Paciente): void {
    if (!datos.cedula || esDatoIlegible(datos.cedula)) {
      this.mostrarError('La cédula de este paciente no se puede leer. Edítelo y vuelva a ingresarla primero.');
      return;
    }
    this.router.navigate(['/registro-antecedentes'], { queryParams: { cedula: datos.cedula } });
  }

  // La edad se guarda como "35" (años), "0.5" (meses) o "0.012" (días),
  // formato heredado del sistema original. Aquí se muestra legible.
  textoEdad(edad?: string): string {
    if (edad === undefined || edad === null || edad === '') return '—';
    const e = String(edad);
    if (e.startsWith('0.0')) return `${Number(e.slice(3))} días`;
    if (e.startsWith('0.')) return `${Number(e.slice(2))} meses`;
    return `${e} años`;
  }

  irAConsultas(datos: Paciente): void {
    if (!this.rutaConsultas || !datos.cedula) return;
    this.router.navigate([this.rutaConsultas], { queryParams: { cedula: datos.cedula } });
  }

  imprimirAvisoPrivacidad(datos: Paciente): void {
    if (!datos.id_paciente) return;
    this.http.get(`${environment.baseUrl}/reportes/aviso-privacidad/${datos.id_paciente}`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => this.mostrarError('No se pudo generar el aviso de privacidad.')
    });
  }

  verDatos(datos: Paciente): void {
    this.prepararFormulario(datos, true);
  }

  // Copia el paciente al formulario normalizando datos heredados: sexo en el
  // formato actual y campos cifrados ilegibles vacíos (si no, al guardar se
  // cifraba el texto "[No se pudo descifrar]" como si fuera la cédula real).
  private prepararFormulario(datos: Paciente, soloLectura: boolean): void {
    this.paciente = { ...datos, sexo: normalizarSexo(datos.sexo) };
    this.cedulaIlegible = esDatoIlegible(datos.cedula);
    if (this.cedulaIlegible) this.paciente.cedula = '';
    if (esDatoIlegible(datos.telefono)) this.paciente.telefono = '';
    if (esDatoIlegible(datos.email)) this.paciente.email = '';
    this.submitted = false;
    this.editando = true;
    this.soloLectura = soloLectura;
    this.archivoConsentimiento = null;
    this.nombreArchivoConsentimiento = '';
    this.pacienteDialog = true;
  }

  ngOnInit(): void {
    this.cargarPacientes();
  }

  cargarPacientes(): void {
    this.cargando = true;
    this.cargarCorreccionesAprobadas();
    this.pacienteService.getPacientes().subscribe({
      next: (data) => {
        this.cargando = false;
        this.pacientes = data;
      },
      error: () => {
        this.cargando = false;
        this.mostrarError('No se pudieron cargar los pacientes.');
      }
    });
  }

  openNew(): void {
    this.paciente = { gad: false };
    this.cedulaIlegible = false;
    this.submitted = false;
    this.editando = false;
    this.soloLectura = false;
    this.archivoConsentimiento = null;
    this.nombreArchivoConsentimiento = '';
    this.pacienteDialog = true;
  }

  editarPaciente(datos: Paciente): void {
    this.conAprobacion(datos, () => this.prepararFormulario(datos, false));
  }

  // Botón «Editar» dentro de la ficha abierta en modo lectura.
  pasarAEdicion(): void {
    this.conAprobacion(this.paciente, () => (this.soloLectura = false));
  }

  // Si la pantalla se abrió ANTES de que el Administrador aprobara, la lista
  // guardada estaría desactualizada: antes de mostrar el aviso se vuelve a
  // consultar al servidor, y si ya hay aprobación se continúa.
  private conAprobacion(datos: Paciente, continuar: () => void): void {
    if (this.puedeCorregir(datos)) {
      continuar();
      return;
    }
    this.lopdpService.getSolicitudesArco().subscribe({
      next: (lista) => {
        this.pacientesConCorreccionAprobada = new Set(
          lista.filter(s => s.tipo_solicitud === 'Rectificación' && s.estado === 'Aprobada' && s.id_paciente)
               .map(s => Number(s.id_paciente))
        );
        if (this.puedeCorregir(datos)) continuar();
        else this.avisoCorreccionVisible = true;
      },
      error: () => (this.avisoCorreccionVisible = true)
    });
  }

  hideDialog(): void {
    this.pacienteDialog = false;
    this.submitted = false;
    this.archivoConsentimiento = null;
    this.nombreArchivoConsentimiento = '';
  }

  onArchivoConsentimientoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.archivoConsentimiento = input.files[0];
      this.nombreArchivoConsentimiento = this.archivoConsentimiento.name;
    }
  }

  verConsentimiento(nombreArchivo?: string | null): void {
    if (!nombreArchivo) return;
    this.http.get(`${environment.baseUrl}/files/${nombreArchivo}`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => this.mostrarError('No se pudo abrir el documento.')
    });
  }

  // Calcula la edad en años cumplidos a partir de la fecha de nacimiento.
  // Se llama cada vez que el usuario cambia el campo de fecha en el formulario.
  calcularEdad(): void {
    if (!this.paciente.fecha_nacimiento) return;
    const [anio, mes, dia] = this.paciente.fecha_nacimiento.split('-').map(Number);
    if (!anio || !mes || !dia) return;
    const nacimiento = new Date(anio, mes - 1, dia);

    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const noHaCumplidoAunEsteAnio =
      hoy.getMonth() < nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());
    if (noHaCumplidoAunEsteAnio) edad--;

    if (edad >= 1) {
      this.paciente.edad = String(edad);
      return;
    }
    // Menores de un año: mismo formato que usa el backend al agendar citas.
    let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + hoy.getMonth() - nacimiento.getMonth();
    if (hoy.getDate() < nacimiento.getDate()) meses--;
    if (meses >= 1) {
      this.paciente.edad = `0.${meses}`;
    } else {
      const dias = Math.max(0, Math.floor((hoy.getTime() - nacimiento.getTime()) / 86400000));
      this.paciente.edad = `0.0${dias}`;
    }
  }

  guardarPaciente(): void {
    this.submitted = true;

    if (!this.paciente.nombres || !this.paciente.apellidos ||
        !this.paciente.sexo || !this.paciente.fecha_nacimiento) {
      this.mostrarError('Complete nombres, apellidos, sexo y fecha de nacimiento (pestaña Datos personales).');
      return;
    }

    if (!cedulaValida(this.paciente.cedula)) {
      this.mostrarError('La cédula debe tener 10 dígitos.');
      return;
    }

    if (!this.paciente.consentimiento_datos) {
      this.mostrarError('Debe registrar el consentimiento informado del paciente (pestaña Consentimiento LOPDP).');
      return;
    }

    this.guardando = true;

    const continuarGuardado = (): void => {
      const peticion = this.editando
        ? this.pacienteService.actualizarPaciente(this.paciente)
        : this.pacienteService.crearPaciente(this.paciente);

      peticion.subscribe({
        next: () => {
          this.guardando = false;
          this.pacienteDialog = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Éxito',
            detail: this.editando ? 'Paciente actualizado correctamente.' : 'Paciente registrado correctamente.'
          });
          this.cargarPacientes();
        },
        error: (err) => {
          this.guardando = false;
          this.mostrarError(err?.error?.message || 'No se pudo guardar el paciente.');
        }
      });
    };

    // Si se eligió un nuevo archivo de consentimiento firmado, se sube
    // primero (mismo patrón que Nueva Adquisición) y solo después se
    // crea/actualiza el paciente con la referencia al archivo ya subido.
    // Si no se eligió ninguno, se conserva el que el paciente ya tenía
    // (this.paciente.consentimiento_documento no se toca).
    if (this.archivoConsentimiento) {
      this.pacienteService.subirConsentimiento(this.archivoConsentimiento).subscribe({
        next: (res: any) => {
          this.paciente.consentimiento_documento = res.fileId || res.filename || null;
          continuarGuardado();
        },
        error: () => {
          this.guardando = false;
          this.mostrarError('No se pudo subir el documento de consentimiento.');
        }
      });
    } else {
      continuarGuardado();
    }
  }

  confirmarEliminar(datos: Paciente): void {
    this.confirmationService.confirm({
      message: `¿Eliminar al paciente "${datos.nombres} ${datos.apellidos}"? Solo es posible si fue registrado por error y no tiene citas, consultas ni cobros. Si el paciente pidió dejar de usar sus datos, use Solicitudes ARCO+.`,
      header: 'Confirmar eliminación',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, eliminar',
      rejectLabel: 'Cancelar',
      accept: () => this.eliminarPaciente(datos)
    });
  }

  private eliminarPaciente(datos: Paciente): void {
    if (!datos.id_paciente) return;
    this.pacienteService.eliminarPaciente(datos.id_paciente).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Éxito', detail: 'Paciente eliminado.' });
        this.cargarPacientes();
      },
      error: (err) => this.messageService.add({
        severity: err?.status === 409 ? 'warn' : 'error',
        summary: err?.status === 409 ? 'No se puede eliminar' : 'Error',
        detail: err?.error?.message || 'No se pudo eliminar el paciente.',
        life: 10000
      })
    });
  }

  private mostrarError(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
