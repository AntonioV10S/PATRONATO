import { DataTypes } from 'sequelize';
import { sequelize } from '../db/conexion.js';

export const PacienteModel = sequelize.define('Paciente', {
  id_paciente: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  id_patologico: { type: DataTypes.BIGINT },
  id_e_fisico: { type: DataTypes.BIGINT },
  id_e_organo_sistema: { type: DataTypes.BIGINT },
  id_e_complementario: { type: DataTypes.BIGINT },
  id_habito: { type: DataTypes.BIGINT },
  cedula_enc: { type: DataTypes.TEXT, allowNull: false },
  cedula_hash: { type: DataTypes.STRING(64) }, // índice ciego (HMAC), requiere ALTER TABLE
  nombres: { type: DataTypes.STRING(191), allowNull: false },
  apellidos: { type: DataTypes.STRING(191), allowNull: false },
  edad: { type: DataTypes.STRING(191), allowNull: false },
  sexo: { type: DataTypes.STRING(191), allowNull: false },
  gad: { type: DataTypes.BOOLEAN },
  ocupacion: { type: DataTypes.STRING(191) },
  residencia: { type: DataTypes.STRING(191) },
  procedencia: { type: DataTypes.STRING(191) },
  estado_civil: { type: DataTypes.STRING(191) },
  raza: { type: DataTypes.STRING(191) },
  religion: { type: DataTypes.STRING(191) },
  fecha_nacimiento: { type: DataTypes.DATEONLY, allowNull: false },
  nivel_instruccion: { type: DataTypes.STRING(191) },
  grupo_a_prioritaria: { type: DataTypes.STRING(50) },
  telefono_enc: { type: DataTypes.TEXT },
  email_enc: { type: DataTypes.TEXT },
  fecha_registro: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW }, // requiere ALTER TABLE
  // LOPDP: consentimiento informado para el tratamiento de datos personales y de salud
  consentimiento_datos: { type: DataTypes.BOOLEAN, defaultValue: false },
  fecha_consentimiento: { type: DataTypes.DATEONLY },
  consentimiento_registrado_por: { type: DataTypes.BIGINT }, // id_cuenta de quien lo registró
  // Nombre del archivo (subido vía POST /upload) del consentimiento firmado
  // en físico por el paciente — evidencia documental real, más allá del
  // checkbox administrativo. Opcional: puede registrarse después si el
  // paciente firma en un momento posterior al registro inicial.
  consentimiento_documento: { type: DataTypes.STRING(191) },
  // Número de hoja (folio) del consentimiento firmado archivado en físico.
  // Alternativa a subir la foto: permite ubicar la hoja en el archivo.
  consentimiento_hoja: { type: DataTypes.STRING(20) },
  // LOPDP: BLOQUEO DE DATOS (ejercicio de derechos Cancelación/Oposición).
  // No se elimina el registro clínico: se bloquea su uso operacional, se
  // registra fecha y motivo, y la cadena forense de hashes se conserva intacta.
  bloqueado_datos: { type: DataTypes.BOOLEAN, defaultValue: false },
  fecha_bloqueo: { type: DataTypes.DATEONLY },
  motivo_bloqueo: { type: DataTypes.TEXT }
}, {
  schema: 'public',
  tableName: 'pacientes',
  timestamps: false
});