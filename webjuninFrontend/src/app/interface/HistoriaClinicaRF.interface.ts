export interface Diagnostico {
  id_diagnostico?: number;
  diagnostico?: string;
  codigo_cie?: string;
}

export interface Tratamiento {
  id_tratamiento?: number;
  estimulacion_temprana?: string | null;
  magnetoterapia?: string | null;
  electroestimulacion?: string | null;
  ultrasonido?: string | null;
  C_Q_C_O_H?: string | null;
  masaje?: string | null;
  ejercicios_pasivos_resistidos?: string | null;
  laser?: string | null;
  otros?: string | null;
}

export interface HistoriaClinicaRF {
  id_rf?: number;
  id_paciente?: number;
  id_tratamiento?: number;
  id_diagnostico?: number;
  id_cuenta_auditoria?: number;
  lugar_atencion?: string;
  certificado?: boolean;
  fecha?: string;
  edad?: string;
  firma_ecdsa?: string;
  hash_integridad?: string;
  paciente?: any;
  medico?: { nombres?: string };
  diagnostico?: Diagnostico;
  tratamientos?: Tratamiento;
  datos_sensibles?: {
    motivo_consulta?: string;
    anamnesis?: string;
    receta?: string;
    fecha_atencion?: string;
  };
}

// Lo que se envía al backend: contenido ya cifrado y firmado en el navegador.
export interface NuevaHistoriaClinicaRF {
  id_paciente: number;
  id_tratamiento: number;
  id_diagnostico: number;
  lugar_atencion: string;
  certificado: boolean;
  edad: string;
  grupo_atencion: string;
  fecha: string;
  contenido_cifrado: string;
  firma_ecdsa: string;
}

// Campos del formulario de nueva consulta (antes de cifrar y firmar).
export interface FormularioConsultaRF {
  id_paciente: number;
  id_diagnostico: number;
  lugar_atencion: string;
  certificado: boolean;
  motivo_consulta: string;
  anamnesis: string;
  receta: string;
  edad: string;
  grupo_atencion: string;
}
