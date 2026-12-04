import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/enviroments';
import {
  bloqueFirmaMG, bloqueFirmaRF, cifrarParaInstitucion, firmarBloque, importarLlavePrivada, sha256Hex
} from '../../../shared/crypto/firma-clinica';

interface ContextoFirma {
  fecha: string;
  id_cuenta: number | string;
  llave_publica_institucional: string;
}

/** Resultado listo para enviar al backend: nunca contiene la llave privada. */
export interface ConsultaFirmada {
  fecha: string;
  contenido_cifrado: string;
  firma_ecdsa: string;
}

// Orquesta la firma EN EL NAVEGADOR: pide al servidor la llave pública
// institucional y la fecha oficial, cifra el contenido clínico, calcula su
// hash y firma el bloque de metadatos con la llave privada del médico.
@Injectable({ providedIn: 'root' })
export class FirmaClinicaService {

  constructor(private http: HttpClient) {}

  private contexto(): Promise<ContextoFirma> {
    return firstValueFrom(this.http.get<ContextoFirma>(`${environment.baseUrl}/clinico/contexto-firma`));
  }

  private verificarSoporte(): void {
    if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
      throw new Error('La firma digital requiere una conexión segura (HTTPS). Contacte al administrador del sistema.');
    }
  }

  async firmarConsultaMG(
    datosClinicos: { motivo: string; antecedentes_enfermedad?: string; diagnostico: string; plan_terapeutico: string },
    meta: { id_paciente: number; id_enfermedad: number; tipo_atencion: string; condicion_diagnostico: string; lugar_atencion: string; certificado: boolean; edad: string },
    llavePrivadaPem: string
  ): Promise<ConsultaFirmada> {
    this.verificarSoporte();
    const llave = await importarLlavePrivada(llavePrivadaPem);
    const ctx = await this.contexto();
    const contenido_cifrado = await cifrarParaInstitucion(
      JSON.stringify({ ...datosClinicos, fecha_atencion: new Date().toISOString() }),
      ctx.llave_publica_institucional
    );
    const bloque = bloqueFirmaMG({
      ...meta,
      id_medico: ctx.id_cuenta,
      fecha: ctx.fecha,
      hash_integridad: await sha256Hex(contenido_cifrado)
    });
    return { fecha: ctx.fecha, contenido_cifrado, firma_ecdsa: await firmarBloque(bloque, llave) };
  }

  async firmarConsultaRF(
    datosClinicos: { motivo_consulta: string; anamnesis: string; receta: string },
    meta: { id_paciente: number; id_tratamiento: number; id_diagnostico: number; lugar_atencion: string; certificado: boolean; edad: string },
    llavePrivadaPem: string
  ): Promise<ConsultaFirmada> {
    this.verificarSoporte();
    const llave = await importarLlavePrivada(llavePrivadaPem);
    const ctx = await this.contexto();
    const contenido_cifrado = await cifrarParaInstitucion(
      JSON.stringify({ ...datosClinicos, fecha_atencion: new Date().toISOString() }),
      ctx.llave_publica_institucional
    );
    const bloque = bloqueFirmaRF({
      ...meta,
      id_medico: ctx.id_cuenta,
      fecha: ctx.fecha,
      hash_integridad: await sha256Hex(contenido_cifrado)
    });
    return { fecha: ctx.fecha, contenido_cifrado, firma_ecdsa: await firmarBloque(bloque, llave) };
  }
}
