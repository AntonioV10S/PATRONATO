export interface Turno {
  id_turno?: number;
  id_rol?: number;
  hora?: string;
  amount?: number;
  estado?: boolean;
  rol?: { id_rol?: number; rol?: string };
}

export interface Cita {
  id_cita?: number;
  id_turno?: number;
  nombres?: string;
  cedula?: string;
  fecha?: string;
  // '1' = atendida, '0' = pendiente (ya no significa "paciente registrado").
  estado?: number | string;
  // Calculado por el backend: la cédula ya existe en Pacientes.
  paciente_registrado?: boolean;
  abono?: boolean;
  // Cobro: exonerada (no se cobra) y tarifa elegida al agendar.
  exonerada?: boolean;
  tarifa?: string;
  id_recaudacion?: number | null;
  turno?: Turno;
}
