export interface IncidenteSeguridad {
  id_incidente?: number;
  fecha_incidente?: string;
  tipo?: string;
  descripcion?: string;
  datos_afectados?: string;
  accion_tomada?: string;
  notificado_autoridad?: boolean;
  fecha_notificacion?: string;
  notificado_titulares?: boolean;
  estado?: string;
  cuenta?: { nombres?: string };
}

export interface SolicitudArco {
  id_solicitud?: number;
  id_paciente?: number;
  tipo_solicitud?: string;
  descripcion?: string;
  fecha_solicitud?: string;
  estado?: string;
  resolucion?: string;
  fecha_resolucion?: string;
  paciente?: { nombres?: string; apellidos?: string };
  cuenta?: { nombres?: string };
}

// Trazabilidad LOPDP de un expediente (vista del Administrador): metadatos
// e integridad de cada registro y accesos auditados, SIN contenido clínico.
export interface TrazabilidadPaciente {
  paciente: { id_paciente: number; nombres: string; apellidos: string; bloqueado_datos?: boolean; consentimiento_datos?: boolean; fecha_consentimiento?: string | null };
  registros: {
    especialidad: 'Medicina General' | 'Rehabilitación Física';
    id: number;
    fecha: string;
    medico: string;
    lugar_atencion: string;
    estado_integridad: 'Íntegro' | 'Alterado' | 'No descifrable' | 'Sin contenido';
    detalle_integridad: string;
  }[];
  accesos: { fecha_hora: string; operacion: string; resultado: boolean; usuario: string; ip_origen: string | null }[];
}
