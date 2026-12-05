import { Router } from 'express';
import { verificarToken } from '../middleware/auth.js';
import { verificarAdmin } from '../middleware/verificarAdmin.js';
import { verificarRol } from '../middleware/verificarRol.js';

// --- IMPORTACIÓN DE CONTROLADORES ---
import { AdquisicionController } from '../Controllers/AdquisicionController.js';
import { AntecedenteEnfermedadController } from '../Controllers/AntecedenteEnfermedadController.js';
import { AntecedentePatologicoFamiliarController } from '../Controllers/AntecedentePatologicoFamiliarController.js';
import { AntecedentesGinecosObstreticoController } from '../Controllers/AntecedentesGinecosObstreticoController.js';
import { AntecedentesPatologicosPersonalesController } from '../Controllers/AntecedentesPatologicosPersonalesController.js';
import { CategoriamedicamentosController } from '../Controllers/CategoriamedicamentosController.js';
import { CitaController } from '../Controllers/CitaController.js';
import { CuentaController } from '../Controllers/CuentaController.js';
import { DetalleAdquisicionController } from '../Controllers/DetalleAdquisicionController.js';
import { DetalleEntregasController } from '../Controllers/DetalleEntregasController.js';
import { InventarioController } from '../Controllers/InventarioController.js';
import { DiagnosticoController } from '../Controllers/DiagnosticoController.js';
import { EgresoController } from '../Controllers/EgresoController.js';
import { EnfermedadController } from '../Controllers/EnfermedadController.js';
import { EntregasController } from '../Controllers/EntregasController.js';
import { ExamenesComplementarioController } from '../Controllers/ExamenesComplementarioController.js';
import { ExamenFisicoController } from '../Controllers/ExamenFisicoController.js';
import { ExamenOrganoSistemaController } from '../Controllers/ExamenOrganoSistemaController.js';
import { FamiliaController } from '../Controllers/FamiliaController.js';
import { HabitoController } from '../Controllers/HabitoController.js';
import { HistoriaClinicaMGController } from '../Controllers/HistoriaClinicaController.js';
import { HistoriaClinicaRFController } from '../Controllers/HistoriaClinicaRFController.js';
import { LaboratoriosController } from '../Controllers/LaboratoriosController.js';
import { MedicamentosController } from '../Controllers/MedicamentosController.js';
import { PacienteController } from '../Controllers/PacienteController.js';
import { ParametrosController } from '../Controllers/ParametrosController.js';
import { RecaudacionController } from '../Controllers/RecaudacionController.js';
import { RoleController } from '../Controllers/RoleController.js';
import { TratamientoController } from '../Controllers/TratamientoController.js';
import { TurnoController } from '../Controllers/TurnoController.js';
import { PDFController } from '../Controllers/pdfController.js';
import { IncidenteSeguridadController } from '../Controllers/IncidenteSeguridadController.js';
import { SolicitudArcoController } from '../Controllers/SolicitudArcoController.js';
import { AuditoriaIntegridadController } from '../Controllers/AuditoriaIntegridadController.js';

export const ApiRouter = Router();

// Conjuntos de roles reutilizables para el control de acceso.
// Los datos clínicos SOLO los leen los roles operativos de atención:
// jamás Farmacia ni (por diseño LOPDP) Administrador, salvo en auditoría.
const ROLES_CLINICOS = ['Secretaría', 'Medicina General', 'Rehabilitación Física'];
const ROLES_REPORTES = ['Secretaría', 'Medicina General', 'Rehabilitación Física'];
const ROLES_FINANCIEROS = ['Secretaría'];
// Recetas y aviso de privacidad contienen datos del paciente: sin Administrador.
const ROLES_RECETA = ['Secretaría', 'Medicina General', 'Rehabilitación Física', 'Farmacia'];

// MÓDULO: ADQUISICIONES Y LOGÍSTICA
// Datos logísticos de farmacia: lectura solo Farmacia.
ApiRouter.get('/adquisiciones', verificarToken, verificarRol(['Farmacia']), AdquisicionController.index);
ApiRouter.post('/adquisiciones', verificarToken, verificarRol(['Farmacia']), AdquisicionController.store);

ApiRouter.get('/detalle-adquisicion', verificarToken, verificarRol(['Farmacia']), DetalleAdquisicionController.index);
ApiRouter.post('/detalle-adquisicion', verificarToken, verificarRol(['Farmacia']), DetalleAdquisicionController.store);

// MÓDULO: HISTORIALES ANTECEDENTES DEL PACIENTE
ApiRouter.post('/antecedentes/enfermedad', verificarToken, verificarRol(ROLES_CLINICOS), AntecedenteEnfermedadController.store);
ApiRouter.get('/antecedentes/enfermedad/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedenteEnfermedadController.show);
ApiRouter.put('/antecedentes/enfermedad/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedenteEnfermedadController.update);
ApiRouter.delete('/antecedentes/enfermedad/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedenteEnfermedadController.destroy);

ApiRouter.post('/antecedentes/patologico-familiar', verificarToken, verificarRol(['Secretaría']), AntecedentePatologicoFamiliarController.store);
ApiRouter.post('/antecedentes/familiar-nuevo', verificarToken, verificarRol(['Secretaría']), AntecedentePatologicoFamiliarController.crearYVincular);
// Antecedentes familiares y patológicos son datos clínicos: su lectura queda
// limitada a roles clínicos (Secretaría registra y los médicos los consultan).
ApiRouter.get('/antecedentes/familiares-paciente/:id_paciente', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentePatologicoFamiliarController.listarPorPaciente);
ApiRouter.get('/antecedentes/patologico-familiar/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentePatologicoFamiliarController.show);
ApiRouter.delete('/antecedentes/patologico-familiar/:id_familiar/:id_paciente', verificarToken, verificarRol(['Secretaría']), AntecedentePatologicoFamiliarController.eliminar);

ApiRouter.get('/antecedentes/gineco-obstetrico', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentesGinecosObstreticoController.index);
ApiRouter.post('/antecedentes/gineco-obstetrico', verificarToken, verificarRol(['Secretaría']), AntecedentesGinecosObstreticoController.store);
ApiRouter.get('/antecedentes/gineco-obstetrico/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentesGinecosObstreticoController.show);
ApiRouter.put('/antecedentes/gineco-obstetrico/:id', verificarToken, verificarRol(['Secretaría']), AntecedentesGinecosObstreticoController.update);
ApiRouter.delete('/antecedentes/gineco-obstetrico/:id', verificarToken, verificarRol(['Secretaría']), AntecedentesGinecosObstreticoController.destroy);

ApiRouter.get('/antecedentes/patologico-personal', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentesPatologicosPersonalesController.index);
ApiRouter.post('/antecedentes/patologico-personal', verificarToken, verificarRol(['Secretaría']), AntecedentesPatologicosPersonalesController.store);
ApiRouter.get('/antecedentes/patologico-personal/:id', verificarToken, verificarRol(ROLES_CLINICOS), AntecedentesPatologicosPersonalesController.show);
ApiRouter.put('/antecedentes/patologico-personal/:id', verificarToken, verificarRol(['Secretaría']), AntecedentesPatologicosPersonalesController.update);
ApiRouter.delete('/antecedentes/patologico-personal/:id', verificarToken, verificarRol(['Secretaría']), AntecedentesPatologicosPersonalesController.destroy);

ApiRouter.get('/pacientes/habito', verificarToken, verificarRol(ROLES_CLINICOS), HabitoController.index);
ApiRouter.post('/pacientes/habito', verificarToken, verificarRol(['Secretaría']), HabitoController.store);
ApiRouter.get('/pacientes/habito/:id', verificarToken, verificarRol(ROLES_CLINICOS), HabitoController.show);
ApiRouter.put('/pacientes/habito/:id', verificarToken, verificarRol(['Secretaría']), HabitoController.update);
ApiRouter.delete('/pacientes/habito/:id', verificarToken, verificarRol(['Secretaría']), HabitoController.destroy);

// CRUD heredado de familiares (el frontend usa /antecedentes/familiar-nuevo y
// /antecedentes/patologico-familiar/:id/:id_paciente). Se restringe igual que
// el resto de datos clínicos por precaución.
ApiRouter.get('/pacientes/familia', verificarToken, verificarRol(ROLES_CLINICOS), FamiliaController.index);
ApiRouter.post('/pacientes/familia', verificarToken, verificarRol(['Secretaría']), FamiliaController.store);
ApiRouter.get('/pacientes/familia/:id_familiar', verificarToken, verificarRol(ROLES_CLINICOS), FamiliaController.show);
ApiRouter.put('/pacientes/familia/:id_familiar', verificarToken, verificarRol(['Secretaría']), FamiliaController.update);
ApiRouter.delete('/pacientes/familia/:id_familiar', verificarToken, verificarRol(['Secretaría']), FamiliaController.destroy);

// MÓDULO: FARMACIA VADEMÉCUM
// El catálogo de medicamentos se lee también desde las historias clínicas de
// MG (receta en la consulta), por eso se incluye a los roles clínicos.
ApiRouter.get('/farmacia/categorias', verificarToken, verificarRol(['Farmacia']), CategoriamedicamentosController.index);
ApiRouter.get('/farmacia/laboratorios', verificarToken, verificarRol(['Farmacia']), LaboratoriosController.index);
ApiRouter.post('/farmacia/laboratorios', verificarToken, verificarRol(['Farmacia']), LaboratoriosController.store);
ApiRouter.get('/farmacia/medicamentos', verificarToken, verificarRol(['Farmacia', ...ROLES_CLINICOS]), MedicamentosController.index);
ApiRouter.post('/farmacia/medicamentos', verificarToken, verificarRol(['Farmacia']), MedicamentosController.store);

// Entregas de Medicación e Inventario: registros vinculados a pacientes y
// stock; su lectura es operativa de Farmacia únicamente.
ApiRouter.get('/farmacia/entregas/entregadas', verificarToken, verificarRol(['Farmacia']), EntregasController.entregadas);
ApiRouter.get('/farmacia/entregas/recientes-u10', verificarToken, verificarRol(['Farmacia']), EntregasController.entregadasu10);
ApiRouter.put('/farmacia/entregas/factura/:id', verificarToken, verificarRol(['Farmacia']), EntregasController.actualizardatosfactura);
ApiRouter.put('/farmacia/entregas/despachar/:id', verificarToken, verificarRol(['Farmacia']), EntregasController.actualizarentregado);
ApiRouter.get('/farmacia/entregas', verificarToken, verificarRol(['Farmacia']), EntregasController.index);
ApiRouter.post('/farmacia/entregas', verificarToken, verificarRol(['Farmacia', 'Medicina General']), EntregasController.store);
ApiRouter.get('/farmacia/entregas/:id', verificarToken, verificarRol(['Farmacia']), EntregasController.show);

ApiRouter.get('/farmacia/detalle-entrega/por-entrega/:id', verificarToken, verificarRol(['Farmacia']), DetalleEntregasController.datosporidentrega);
ApiRouter.get('/farmacia/detalle-entrega/medicamentos/:id_entrega', verificarToken, verificarRol(['Farmacia']), DetalleEntregasController.medicamentosporidentrega);
ApiRouter.post('/farmacia/detalle-entrega/sin-registro', verificarToken, verificarRol(['Farmacia', 'Medicina General']), DetalleEntregasController.medicinasinrg);
ApiRouter.put('/farmacia/detalle-entrega/inventario/:id', verificarToken, verificarRol(['Farmacia']), DetalleEntregasController.actualizaridinventario);

// Inventario (existía en el PHP original, faltaba migrar por completo)
ApiRouter.get('/inventario', verificarToken, verificarRol(['Farmacia']), InventarioController.index);
ApiRouter.post('/inventario', verificarToken, verificarRol(['Farmacia']), InventarioController.store);
ApiRouter.get('/inventario/:id', verificarToken, verificarRol(['Farmacia']), InventarioController.show);
ApiRouter.delete('/inventario/:id', verificarToken, verificarRol(['Farmacia']), InventarioController.destroy);
ApiRouter.put('/actualizarexistencia/:id', verificarToken, verificarRol(['Farmacia']), InventarioController.updateExistencia);
ApiRouter.put('/subtract-inventory/:id', verificarToken, verificarRol(['Farmacia']), InventarioController.subtractInventory);
ApiRouter.put('/medicamentodesechado/:id', verificarToken, verificarRol(['Farmacia']), InventarioController.medicamentodesechado);
ApiRouter.get('/farmacia/detalle-entrega', verificarToken, verificarRol(['Farmacia']), DetalleEntregasController.index);
ApiRouter.post('/farmacia/detalle-entrega', verificarToken, verificarRol(['Farmacia', 'Medicina General']), DetalleEntregasController.store);

// MÓDULO: GESTIÓN DE CITAS MÉDICAS
ApiRouter.get('/citas/validar/:especialidad/:fechaActual', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.validarMGandRF);
ApiRouter.get('/citas/validar-hora/:fecha/:tipo', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.validarHora);
ApiRouter.get('/citas/validar-hora-user/:fecha/:tipo', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.validarHoraUser);
ApiRouter.get('/citas/validar-existente/:cedula/:fechaActual', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.ValidarCita);
ApiRouter.get('/citas/buscar-paciente/:ced', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.buscedu);
// Marcar atendida: solo el profesional (además, guardar la consulta la marca
// sola). Secretaría ya no puede dar por atendida una cita.
ApiRouter.put('/citas/:id/atendida', verificarToken, verificarRol(['Medicina General', 'Rehabilitación Física']), CitaController.marcarAtendida);
// Registrar el pago de una cita: recién ahí se suma en Recaudación.
ApiRouter.put('/citas/:id/pago', verificarToken, verificarRol(['Secretaría']), CitaController.registrarPago);
ApiRouter.get('/citas', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.index);
ApiRouter.post('/citas', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.store);
ApiRouter.get('/citas/:id', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.show);
ApiRouter.put('/citas/:id', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.update);
ApiRouter.delete('/citas/:id', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), CitaController.destroy);


// MÓDULO: CUENTAS, MÉDICOS Y ACCESOS (PRODUCCIÓN TOTAL - PROTECCIÓN ECC)
// La lectura de cuentas (correos y datos de personal) es PII: solo Admin.
// La única excepción es /cuentas/mi-password, donde cada usuario cambia su
// propia contraseña (el backend solo toca la cuenta del propio token).
ApiRouter.post('/cuentas/login', CuentaController.iniciarSesion);
ApiRouter.get('/cuentas/validar/:correo', verificarToken, verificarAdmin, CuentaController.validarUsuario);
ApiRouter.get('/cuentas/rol/:id_rol', verificarToken, verificarAdmin, CuentaController.obtenerCuentasPorRol);
ApiRouter.get('/cuentas/mi-cuenta', verificarToken, CuentaController.miCuenta);
ApiRouter.post('/cuentas/mi-llave', verificarToken, CuentaController.registrarMiLlave);
ApiRouter.get('/cuentas', verificarToken, verificarAdmin, CuentaController.index);
ApiRouter.get('/cuentas/:id', verificarToken, verificarAdmin, CuentaController.showId);
ApiRouter.post('/cuentas', verificarToken, verificarAdmin, CuentaController.store);
// El Administrador solo puede REVOCAR una llave de firma; nunca generarla
// ni verla. Cada profesional genera y registra la suya (rutas /mi-...).
ApiRouter.put('/cuentas/:id/revocar-llave', verificarToken, verificarAdmin, CuentaController.revocarLlave);
ApiRouter.put('/cuentas/mi-password', verificarToken, CuentaController.cambiarMiPassword);
ApiRouter.put('/cuentas/:id', verificarToken, verificarAdmin, CuentaController.update);
ApiRouter.put('/cuentas/:id/resetear-password', verificarToken, verificarAdmin, CuentaController.resetearPassword);
ApiRouter.delete('/cuentas/:id', verificarToken, verificarAdmin, CuentaController.delete);


ApiRouter.get('/roles', verificarToken, RoleController.listarRoles);
ApiRouter.post('/roles', verificarToken, verificarAdmin, RoleController.crearRol);
ApiRouter.get('/roles/:id', verificarToken, RoleController.obtenerRolPorId);
ApiRouter.put('/roles/:id', verificarToken, verificarAdmin, RoleController.actualizarRol);
ApiRouter.delete('/roles/:id', verificarToken, verificarAdmin, RoleController.eliminarRol);
ApiRouter.get('/roles/especialidad/:especialidad', verificarToken, RoleController.idRol);
ApiRouter.get('/roles/medicos/atencion', verificarToken, RoleController.rolesMedicos);


// MÓDULO CLINICO: EXPEDIENTE, DIAGNÓSTICOS Y EXPLORACIÓN
// La lectura de catálogos (diagnóstico, enfermedad) está abierta a todo
// usuario autenticado porque los formularios de historias la usan en
// dropdowns. Su mantenimiento (crear/editar/eliminar) es solo Admin
// (pantalla Catálogos Clínicos).
ApiRouter.get('/clinico/diagnostico', verificarToken, DiagnosticoController.obtenerTodos);
ApiRouter.post('/clinico/diagnostico', verificarToken, verificarAdmin, DiagnosticoController.crear);
ApiRouter.get('/clinico/diagnostico/:id_diagnostico', verificarToken, DiagnosticoController.obtenerPorId);
ApiRouter.put('/clinico/diagnostico/:id_diagnostico', verificarToken, verificarAdmin, DiagnosticoController.actualizar);
ApiRouter.delete('/clinico/diagnostico/:id_diagnostico', verificarToken, verificarAdmin, DiagnosticoController.eliminar);

ApiRouter.get('/clinico/egreso', verificarToken, verificarRol(ROLES_FINANCIEROS), EgresoController.obtenerTodos);
ApiRouter.post('/clinico/egreso', verificarToken, verificarRol(['Secretaría']), EgresoController.crear);
ApiRouter.get('/clinico/egreso/:id', verificarToken, verificarRol(ROLES_FINANCIEROS), EgresoController.obtenerPorId);
ApiRouter.put('/clinico/egreso/:id', verificarToken, verificarRol(['Secretaría']), EgresoController.actualizar);
ApiRouter.delete('/clinico/egreso/:id', verificarToken, verificarRol(['Secretaría']), EgresoController.eliminar);

ApiRouter.get('/clinico/enfermedad', verificarToken, EnfermedadController.obtenerTodos);
ApiRouter.post('/clinico/enfermedad', verificarToken, verificarAdmin, EnfermedadController.crear);
ApiRouter.get('/clinico/enfermedad/:id_enfermedad', verificarToken, EnfermedadController.obtenerPorId);
ApiRouter.put('/clinico/enfermedad/:id_enfermedad', verificarToken, verificarAdmin, EnfermedadController.actualizar);
ApiRouter.delete('/clinico/enfermedad/:id_enfermedad', verificarToken, verificarAdmin, EnfermedadController.eliminar);

ApiRouter.get('/clinico/examenes-complementarios', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.index);
ApiRouter.get('/clinico/examenes-complementarios/paciente/:id_paciente', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.porPaciente);
ApiRouter.post('/clinico/examenes-complementarios', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.store);
ApiRouter.get('/clinico/examenes-complementarios/:id', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.show);
ApiRouter.put('/clinico/examenes-complementarios/:id', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.update);
ApiRouter.delete('/clinico/examenes-complementarios/:id', verificarToken, verificarRol(ROLES_CLINICOS), ExamenesComplementarioController.destroy);

ApiRouter.get('/clinico/examen-fisico', verificarToken, verificarRol(ROLES_CLINICOS), ExamenFisicoController.index);
ApiRouter.post('/clinico/examen-fisico', verificarToken, verificarRol(['Secretaría']), ExamenFisicoController.store);
ApiRouter.get('/clinico/examen-fisico/:id', verificarToken, verificarRol(ROLES_CLINICOS), ExamenFisicoController.show);
ApiRouter.put('/clinico/examen-fisico/:id', verificarToken, verificarRol(['Secretaría']), ExamenFisicoController.update);
ApiRouter.delete('/clinico/examen-fisico/:id', verificarToken, verificarRol(['Secretaría']), ExamenFisicoController.destroy);

ApiRouter.get('/clinico/examen-organo-sistema', verificarToken, verificarRol(ROLES_CLINICOS), ExamenOrganoSistemaController.index);
ApiRouter.post('/clinico/examen-organo-sistema', verificarToken, verificarRol(['Secretaría']), ExamenOrganoSistemaController.store);
ApiRouter.get('/clinico/examen-organo-sistema/:id', verificarToken, verificarRol(ROLES_CLINICOS), ExamenOrganoSistemaController.show);
ApiRouter.put('/clinico/examen-organo-sistema/:id', verificarToken, verificarRol(['Secretaría']), ExamenOrganoSistemaController.update);
ApiRouter.delete('/clinico/examen-organo-sistema/:id', verificarToken, verificarRol(['Secretaría']), ExamenOrganoSistemaController.destroy);


// CORE CLÍNICO: CAPA CRIPTOGRÁFICA


// Firma en el navegador: llave pública institucional + fecha oficial de
// atención que el cliente necesita para cifrar y firmar la consulta.
ApiRouter.get('/clinico/contexto-firma', verificarToken, verificarRol(['Medicina General', 'Rehabilitación Física']), HistoriaClinicaMGController.contextoFirma);

// --- MEDICINA GENERAL ---
ApiRouter.post('/mg/historias', verificarToken, verificarRol(['Medicina General']), HistoriaClinicaMGController.crearHistoria);
ApiRouter.get('/mg/historias/verificar-todas', verificarToken, verificarAdmin, HistoriaClinicaMGController.verificarTodas);
ApiRouter.get('/mg/historias/verificar/:id', verificarToken, verificarRol(['Medicina General', 'Administrador']), HistoriaClinicaMGController.verificarIntegridad);
// Nota: NO se incluye 'Administrador' en ninguna ruta que devuelva contenido
// clínico (descifrado o diagnósticos). El Admin audita vía /verificar y
// /auditoria/paciente/:id, que solo exponen metadatos e integridad.
ApiRouter.get('/mg/historias/:id', verificarToken, verificarRol(['Medicina General']), HistoriaClinicaMGController.obtenerHistoria);
ApiRouter.get('/mg/pacientes/consultas/:id', verificarToken, verificarRol(['Medicina General']), HistoriaClinicaMGController.ConsultasPacientesMG);
ApiRouter.get('/mg/historias/rango/:fechaInicial/:fechaFinal', verificarToken, verificarRol(['Medicina General']), HistoriaClinicaMGController.FiltradoFechaMG);
ApiRouter.get('/mg/estadisticas/:fechaInicial/:fechaFinal/:especialidad', verificarToken, verificarRol(['Medicina General']), HistoriaClinicaMGController.DatosEstadisticosMG);
ApiRouter.post('/rf/historias', verificarToken, verificarRol(['Rehabilitación Física']), HistoriaClinicaRFController.store);
ApiRouter.get('/rf/historias/verificar-todas', verificarToken, verificarAdmin, HistoriaClinicaRFController.verificarTodas);
ApiRouter.get('/rf/historias/verificar/:id', verificarToken, verificarRol(['Rehabilitación Física', 'Administrador']), HistoriaClinicaRFController.verificarIntegridad);
// Nota: NO se incluye 'Administrador' aquí — mismo motivo que /mg/historias/:id.
ApiRouter.get('/rf/historias/:id', verificarToken, verificarRol(['Rehabilitación Física']), HistoriaClinicaRFController.show);
ApiRouter.get('/rf/pacientes/consultas/:id', verificarToken, verificarRol(['Rehabilitación Física']), HistoriaClinicaRFController.ConsultasPacientesRF);
ApiRouter.get('/rf/historias/rango/:fechaInicial/:fechaFinal', verificarToken, verificarRol(['Rehabilitación Física']), HistoriaClinicaRFController.FiltradoFecha);
ApiRouter.get('/rf/estadisticas/:fechaInicial/:fechaFinal/:especialidad', verificarToken, verificarRol(['Rehabilitación Física']), HistoriaClinicaRFController.DatosEstadisticos);


// MÓDULO: ADMINISTRACIÓN DE PACIENTES, PARÁMETROS Y TURNOS
// La lista y el detalle completo de pacientes quedan fuera del alcance del
// Administrador — su función es que el sistema funcione, no acceder a datos
// clínicos de pacientes. La búsqueda por cédula (más abajo) queda abierta
// porque Historial Clínico Completo (función propia de Admin) la usa como
// utilidad interna para ubicar un paciente, sin exponer su expediente completo.
ApiRouter.get('/pacientes', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), PacienteController.listarPacientes);
ApiRouter.post('/pacientes', verificarToken, verificarRol(['Secretaría']), PacienteController.crearPaciente);
ApiRouter.get('/pacientes/:id', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), PacienteController.obtenerPacientePorId);
ApiRouter.put('/pacientes/:id', verificarToken, verificarRol(['Secretaría']), PacienteController.actualizarPaciente);
ApiRouter.delete('/pacientes/:id', verificarToken, verificarRol(['Secretaría']), PacienteController.eliminarPaciente);
ApiRouter.get('/pacientes/cedula/:cedula', verificarToken, PacienteController.buscarPorCedula);
ApiRouter.get('/pacientes/filtro/fecha/:fecha', verificarToken, verificarRol(ROLES_CLINICOS), PacienteController.filtro);
ApiRouter.get('/pacientes/atender/:cedula', verificarToken, verificarRol(ROLES_CLINICOS), PacienteController.Atender);

ApiRouter.get('/parametros', verificarToken, ParametrosController.listarParametros);
ApiRouter.post('/parametros', verificarToken, verificarAdmin, ParametrosController.crearParametro);
ApiRouter.get('/parametros/:id', verificarToken, ParametrosController.obtenerParametroPorId);
ApiRouter.put('/parametros/:id', verificarToken, verificarAdmin, ParametrosController.actualizarParametro);
ApiRouter.delete('/parametros/:id', verificarToken, verificarAdmin, ParametrosController.eliminarParametro);
ApiRouter.put('/parametros/estado/:id', verificarToken, verificarAdmin, ParametrosController.actualizarEstadoParametro);
// Parámetros heredados (Legacy PHP)
ApiRouter.get('/parametros/data/mgv1', verificarToken, ParametrosController.getMGV1Data);
ApiRouter.get('/parametros/data/mgv2', verificarToken, ParametrosController.getMGV2Data);
ApiRouter.get('/parametros/data/rfv1', verificarToken, ParametrosController.getRFV1Data);
ApiRouter.get('/parametros/data/rfv2', verificarToken, ParametrosController.getRFV2Data);
ApiRouter.get('/parametros/data/nombredoc', verificarToken, ParametrosController.getnombredoc);
ApiRouter.get('/parametros/data/stockmin', verificarToken, ParametrosController.getstockmin);
ApiRouter.get('/parametros/data/diasexp', verificarToken, ParametrosController.getsdiasexp);

// La lectura de recaudaciones (dato financiero con datos de paciente
// descifrados) queda limitada a roles financieros. La creación la usan
// Secretaría y los médicos: al agendar una cita se genera automáticamente
// el cobro correspondiente en Recaudación.
ApiRouter.get('/recaudaciones', verificarToken, verificarRol(ROLES_FINANCIEROS), RecaudacionController.listarRecaudaciones);
ApiRouter.post('/recaudaciones', verificarToken, verificarRol(['Secretaría', 'Medicina General', 'Rehabilitación Física']), RecaudacionController.crearRecaudacion);
ApiRouter.get('/recaudaciones/:id_recaudacion', verificarToken, verificarRol(ROLES_FINANCIEROS), RecaudacionController.obtenerRecaudacionPorId);
ApiRouter.delete('/recaudaciones/:id_recaudacion', verificarToken, verificarRol(['Secretaría']), RecaudacionController.eliminarRecaudacion);

// Tratamientos: el médico de Rehabilitación Física crea el tratamiento del
// paciente al guardar la consulta; su mantenimiento global (editar/eliminar)
// es solo Admin.
ApiRouter.get('/tratamientos', verificarToken, TratamientoController.listarTratamientos);
ApiRouter.post('/tratamientos', verificarToken, verificarRol(['Rehabilitación Física', 'Administrador']), TratamientoController.crearTratamiento);
ApiRouter.get('/tratamientos/:id', verificarToken, TratamientoController.obtenerTratamientoPorId);
ApiRouter.put('/tratamientos/:id', verificarToken, verificarAdmin, TratamientoController.actualizarTratamiento);
ApiRouter.delete('/tratamientos/:id', verificarToken, verificarAdmin, TratamientoController.eliminarTratamiento);

// Turnos (horarios): lectura abierta (la usan las pantallas de citas para
// mostrar los horarios disponibles), mantenimiento solo Admin.
ApiRouter.get('/turnos', verificarToken, TurnoController.listarTurnos);
ApiRouter.post('/turnos', verificarToken, verificarAdmin, TurnoController.crearTurno);
ApiRouter.get('/turnos/:id', verificarToken, TurnoController.obtenerTurnoPorId);
ApiRouter.put('/turnos/:id', verificarToken, verificarAdmin, TurnoController.actualizarTurno);
ApiRouter.delete('/turnos/:id', verificarToken, verificarAdmin, TurnoController.eliminarTurno);

// MÓDULO: ANALÍTICA Y REPORTES ESTADÍSTICOS (validación previa, JSON)
ApiRouter.get('/reportes/pacientes/anual/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarReportePacientesAnual);
ApiRouter.get('/reportes/pacientes/mensual/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarReportePacientesMensual);
ApiRouter.get('/reportes/morbilidad/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarMorbilidadMedicinaGeneral);
ApiRouter.get('/reportes/morbilidad/rf/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarMorbilidadTerapia);
ApiRouter.get('/reportes/diario/mg/:fecha', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarRegistroDiarioMedicina);
ApiRouter.get('/reportes/diario/rf/:fecha', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarRegistroDiarioFisica);
ApiRouter.get('/reportes/consolidado/mg/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarConsolidadoMensualMedicinaGeneral);
ApiRouter.get('/reportes/consolidado/rf/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarConsolidadoMensualTerapia);
ApiRouter.get('/reportes/lugar/mg/:lugar/:desde/:hasta', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarLugarMG);
ApiRouter.get('/reportes/lugar/rf/:lugar/:desde/:hasta', verificarToken, verificarRol(ROLES_REPORTES), PDFController.validarLugarRF);
ApiRouter.get('/reportes/recaudacion/diario/mg/:fecha/:id', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.validarRecaudacionDiarioMedicinaGeneral);
ApiRouter.get('/reportes/recaudacion/diario/rf/:fecha/:id', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.validarRecaudacionDiarioTerapia);
ApiRouter.get('/reportes/recaudacion/mensual/:mes/:year', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.validarRecaudacionMensual);
ApiRouter.get('/reportes/recetapdf/:id_entrega', verificarToken, verificarRol(ROLES_RECETA), PDFController.validarReceta);

// MÓDULO: GENERACIÓN REAL DE PDF (streams binarios, abiertos con window.open desde Angular)
ApiRouter.get('/ReportePacientesAnual/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.reportePacientesAnual);
ApiRouter.get('/ReportePacientesMensual/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.reportePacientesMensual);
ApiRouter.get('/MorbilidadMedicinaGeneral/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.morbilidadMedicinaGeneral);
ApiRouter.get('/MorbilidadTerapia/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.morbilidadTerapia);
ApiRouter.get('/RegistroDiarioMedicina/:fecha', verificarToken, verificarRol(ROLES_REPORTES), PDFController.registroDiarioMedicina);
ApiRouter.get('/RegistroDiarioFisica/:fecha', verificarToken, verificarRol(ROLES_REPORTES), PDFController.registroDiarioFisica);
ApiRouter.get('/ConsolidadoMensualMedicinaGeneral/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.consolidadoMensualMedicinaGeneral);
ApiRouter.get('/ConsolidadoMensualTerapia/:mes/:year', verificarToken, verificarRol(ROLES_REPORTES), PDFController.consolidadoMensualTerapia);
ApiRouter.get('/LugarAtencionMedicinaGeneral/:lugar/:desde/:hasta', verificarToken, verificarRol(ROLES_REPORTES), PDFController.lugarAtencionMedicinaGeneral);
ApiRouter.get('/LugarAtencionRehabilitacionFisica/:lugar/:desde/:hasta', verificarToken, verificarRol(ROLES_REPORTES), PDFController.lugarAtencionRehabilitacionFisica);
ApiRouter.get('/RecaudacionDiarioMedicinaGeneral/:fecha/:id', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.recaudacionDiarioMedicinaGeneral);
ApiRouter.get('/RecaudacionDiarioTerapia/:fecha/:id', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.recaudacionDiarioTerapia);
ApiRouter.get('/RecaudacionMensual/:mes/:year', verificarToken, verificarRol(ROLES_FINANCIEROS), PDFController.recaudacionMensual);
// POST: los datos del paciente viajan en el cuerpo, no en la URL (las URL
// quedan registradas en logs del servidor, proxies e historial del navegador).
ApiRouter.post('/Receta', verificarToken, verificarRol(['Rehabilitación Física']), PDFController.receta);
ApiRouter.get('/recetapdf/:id_entrega', verificarToken, verificarRol(ROLES_RECETA), PDFController.recetapdf);
ApiRouter.get('/recetafinal/:id_entrega', verificarToken, verificarRol(ROLES_RECETA), PDFController.recetafinal);
ApiRouter.get('/reportes/aviso-privacidad/:id_paciente', verificarToken, verificarRol(ROLES_RECETA), PDFController.avisoPrivacidad);

// Historial clínico COMPLETO del paciente (MG + RF), PDF descargable con el
// contenido clínico descifrado: solo médicos (LOPDP, ver nota más arriba).
ApiRouter.get('/HistorialCompleto/:id_paciente', verificarToken, verificarRol(['Medicina General', 'Rehabilitación Física']), PDFController.historialCompleto);

// ===== LOPDP: Incidentes de seguridad (solo Administrador) =====
ApiRouter.get('/incidentes-seguridad', verificarToken, verificarAdmin, IncidenteSeguridadController.listar);
ApiRouter.post('/incidentes-seguridad', verificarToken, verificarAdmin, IncidenteSeguridadController.crear);
ApiRouter.put('/incidentes-seguridad/:id', verificarToken, verificarAdmin, IncidenteSeguridadController.actualizar);

// ===== LOPDP: Solicitudes de derechos ARCO+ (Secretaría registra, Administrador también puede ver/resolver) =====
ApiRouter.get('/solicitudes-arco', verificarToken, verificarRol(['Secretaría', 'Administrador']), SolicitudArcoController.listar);
ApiRouter.post('/solicitudes-arco', verificarToken, verificarRol(['Secretaría']), SolicitudArcoController.crear);
ApiRouter.put('/solicitudes-arco/:id', verificarToken, verificarRol(['Secretaría', 'Administrador']), SolicitudArcoController.resolver);

// ===== Auditoría de integridad global (jobs EGSI) — solo Administrador =====
ApiRouter.post('/auditoria/comprobacion-integridad', verificarToken, verificarAdmin, AuditoriaIntegridadController.comprobacionMasiva);
ApiRouter.get('/auditoria/eventos', verificarToken, verificarAdmin, AuditoriaIntegridadController.listarEventos);
// Trazabilidad del expediente de UN paciente: registros (fecha, especialidad,
// médico, integridad) y accesos auditados. Sin contenido clínico.
ApiRouter.get('/auditoria/paciente/:id_paciente', verificarToken, verificarAdmin, AuditoriaIntegridadController.trazabilidadPaciente);
