export interface Enfermedad {
  id_enfermedad?: number;
  enfermedad?: string;
  tipo_enfermedad?: string;
  codigo_cie?: string;
}

export interface HistoriaClinicaMG {
  id_historia_mg?: number;
  id_paciente?: number;
  id_enfermedad?: number;
  id_cuenta_auditoria?: number;
  fecha?: string;
  tipo_atencion?: string;
  condicion_diagnostico?: string;
  lugar_atencion?: string;
  certificado?: boolean;
  edad?: string;
  firma_ecdsa?: string;
  hash_integridad?: string;
  paciente?: any;
  medico?: { nombres?: string };
  enfermedad?: Enfermedad;
  // Solo presente al pedir el detalle (obtenerHistoria) — es el contenido
  // descifrado en tiempo real con la llave privada institucional.
  datos_sensibles?: {
    motivo?: string;
    antecedentes_enfermedad?: string;
    diagnostico?: string;
    plan_terapeutico?: string;
    fecha_atencion?: string;
  };
}

// Datos que se envían al crear una consulta. El contenido clínico ya va
// cifrado y firmado desde el navegador: la llave privada del médico NUNCA
// se envía (ver shared/crypto/firma-clinica.ts).
export interface NuevaHistoriaClinicaMG {
  id_paciente: number;
  id_enfermedad: number;
  lugar_atencion: string;
  certificado: boolean;
  edad: string;
  tipo_atencion: string;
  condicion_diagnostico: string;
  grupo_atencion: string;
  fecha: string;
  contenido_cifrado: string;
  firma_ecdsa: string;
  receta?: {
    peso: string;
    talla: string;
    ta: string;
    items: { id_medicamento: number | null; medicinasinrg?: string; cantidad: number; indicaciones: string }[];
  };
}

// Campos del formulario de nueva consulta (antes de cifrar y firmar).
export interface FormularioConsultaMG {
  id_paciente: number;
  id_enfermedad: number;
  motivo: string;
  enfermedad_actual: string;
  diagnostico: string;
  plan_terapeutico: string;
  lugar_atencion: string;
  certificado: boolean;
  edad: string;
  tipo_atencion: string;
  condicion_diagnostico: string;
  grupo_atencion: string;
}
