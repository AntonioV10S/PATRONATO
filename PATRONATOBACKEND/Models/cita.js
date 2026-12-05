import { DataTypes } from "sequelize";
import { sequelize } from "../db/conexion.js";

export const CitaModel = sequelize.define(
  "Cita",
  {
    id_cita: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    id_turno: { type: DataTypes.BIGINT, allowNull: false },
    nombres: { type: DataTypes.STRING(191), allowNull: false },
    cedula: { type: DataTypes.STRING(191), allowNull: false },
    cedula_hash: { type: DataTypes.STRING(64) },
    fecha: { type: DataTypes.DATEONLY, allowNull: false },
    estado: { type: DataTypes.STRING(191), allowNull: false },
    abono: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    // Cobro: se registra en Recaudación solo cuando el paciente paga.
    tarifa: { type: DataTypes.STRING(20), defaultValue: 'normal' },
    exonerada: { type: DataTypes.BOOLEAN, defaultValue: false },
    observaciones_cobro: { type: DataTypes.STRING(191) },
    id_recaudacion: { type: DataTypes.BIGINT },
  },
  {
    schema: "public",
    tableName: "citas",
    timestamps: false,
  },
);
