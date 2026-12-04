export interface Rol {
  id_rol?: number;
  rol?: string;
  estado?: boolean;
  atencion?: boolean;
  atiende_medico?: boolean;
}

export interface Cuenta {
  id_cuenta?: number;
  id_rol?: number;
  nombres?: string;
  correo?: string;
  password?: string;
  imagen?: string;
  estado?: boolean;
  role?: Rol;
  // Estado de la firma digital (nunca incluye la llave).
  firma?: EstadoFirma;
}

export interface EstadoFirma {
  requiere_firma: boolean;
  estado: 'activa' | 'pendiente' | 'no_aplica';
  desde?: string;
  huella?: string;
}

export interface MiCuenta {
  id_cuenta: number;
  nombres: string;
  correo: string;
  rol: string | null;
  firma: EstadoFirma;
  fecha_servidor: string;
}
