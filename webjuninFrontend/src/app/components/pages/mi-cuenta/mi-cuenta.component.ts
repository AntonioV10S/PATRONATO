import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { PasswordModule } from 'primeng/password';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { CheckboxModule } from 'primeng/checkbox';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';

import { CuentaService } from '../../../layout/service/Patronato/cuenta.service';
import { MiCuenta } from '../../../interface/Cuenta.interface';
import { firmarTexto, generarParLlavesFirma, mensajePruebaPosesion } from '../../../shared/crypto/firma-clinica';

// "Mi cuenta": cada usuario ve y gestiona SOLO lo suyo — sus datos, su
// contraseña y, si atiende pacientes, su firma digital. La llave privada se
// genera en este navegador, se descarga y nunca se envía a nadie.
@Component({
  selector: 'app-mi-cuenta',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, RippleModule, PasswordModule, TagModule, DialogModule, CheckboxModule, ToastModule],
  providers: [MessageService],
  templateUrl: './mi-cuenta.component.html'
})
export class MiCuentaComponent implements OnInit {

  cuenta: MiCuenta | null = null;
  cargando: boolean = true;

  // Cambio de contraseña
  passwordActual: string = '';
  passwordNueva: string = '';
  passwordConfirmar: string = '';
  guardandoPassword: boolean = false;

  // Asistente de firma digital: 1 = explicación + contraseña, 2 = guardar archivo y activar
  asistenteVisible: boolean = false;
  paso: 1 | 2 = 1;
  passwordFirma: string = '';
  procesando: boolean = false;
  confirmaGuardado: boolean = false;
  private llaveGenerada: { privadaPem: string; publicaPem: string; privada: CryptoKey } | null = null;

  constructor(private cuentaService: CuentaService, private messageService: MessageService) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.cuentaService.getMiCuenta().subscribe({
      next: (c) => { this.cuenta = c; this.cargando = false; },
      error: () => { this.cargando = false; this.error('No se pudo cargar su cuenta.'); }
    });
  }

  get nombreArchivo(): string {
    const nombre = (this.cuenta?.nombres || 'profesional').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-');
    return `firma-digital-${nombre}-${this.cuenta?.fecha_servidor || ''}.pem`;
  }

  cambiarPassword(): void {
    if (!this.passwordActual || this.passwordNueva.length < 8) {
      this.error('Ingrese su contraseña actual y una nueva de al menos 8 caracteres.');
      return;
    }
    if (this.passwordNueva !== this.passwordConfirmar) {
      this.error('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    this.guardandoPassword = true;
    this.cuentaService.cambiarMiPassword(this.passwordActual, this.passwordNueva).subscribe({
      next: (res) => {
        this.guardandoPassword = false;
        if (res?.code === '201') {
          this.passwordActual = this.passwordNueva = this.passwordConfirmar = '';
          this.messageService.add({ severity: 'success', summary: 'Contraseña actualizada', detail: 'Use la nueva contraseña en su próximo ingreso.' });
        } else {
          this.error(res?.mensaje || 'No se pudo cambiar la contraseña.');
        }
      },
      error: (err) => { this.guardandoPassword = false; this.error(err?.error?.mensaje || 'No se pudo cambiar la contraseña.'); }
    });
  }

  abrirAsistente(): void {
    this.paso = 1;
    this.passwordFirma = '';
    this.confirmaGuardado = false;
    this.llaveGenerada = null;
    this.asistenteVisible = true;
  }

  // Paso 1 -> 2: genera el par de llaves en el navegador y descarga la privada.
  async generarYDescargar(): Promise<void> {
    if (!this.passwordFirma) {
      this.error('Ingrese su contraseña para continuar.');
      return;
    }
    if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
      this.error('La firma digital requiere una conexión segura (HTTPS).');
      return;
    }
    this.procesando = true;
    try {
      this.llaveGenerada = await generarParLlavesFirma();
      this.descargarLlave();
      this.paso = 2;
    } catch {
      this.error('Su navegador no pudo generar la llave. Use una versión actual de Chrome, Edge o Firefox.');
    } finally {
      this.procesando = false;
    }
  }

  descargarLlave(): void {
    if (!this.llaveGenerada) return;
    const url = URL.createObjectURL(new Blob([this.llaveGenerada.privadaPem], { type: 'application/x-pem-file' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = this.nombreArchivo;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // Paso 2: registra SOLO la llave pública, con prueba de posesión y contraseña.
  async activarFirma(): Promise<void> {
    if (!this.llaveGenerada || !this.cuenta) return;
    if (!this.confirmaGuardado) {
      this.error('Confirme que guardó el archivo de su llave en un lugar seguro.');
      return;
    }
    this.procesando = true;
    const fecha = this.cuenta.fecha_servidor;
    const prueba = await firmarTexto(mensajePruebaPosesion(this.cuenta.id_cuenta, fecha), this.llaveGenerada.privada);
    this.cuentaService.registrarMiLlave({
      llave_publica_pem: this.llaveGenerada.publicaPem,
      prueba_posesion: prueba,
      fecha,
      password: this.passwordFirma
    }).subscribe({
      next: () => {
        this.procesando = false;
        this.asistenteVisible = false;
        this.llaveGenerada = null;
        this.passwordFirma = '';
        this.messageService.add({ severity: 'success', summary: 'Firma digital activa', detail: 'Ya puede firmar consultas con el archivo que descargó.', life: 8000 });
        this.cargar();
      },
      error: (err) => {
        this.procesando = false;
        this.error(err?.error?.mensaje || 'No se pudo activar la firma.');
        if (err?.status === 400 && /contraseña/i.test(err?.error?.mensaje || '')) this.paso = 1;
      }
    });
  }

  private error(detalle: string): void {
    this.messageService.add({ severity: 'error', summary: 'Error', detail: detalle });
  }
}
