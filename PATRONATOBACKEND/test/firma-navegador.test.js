// Prueba de integración del protocolo de firma EN EL NAVEGADOR.
// Ejecuta el módulo REAL del frontend (shared/crypto/firma-clinica.ts, usando
// WebCrypto, que Node también implementa) y valida su salida con el código
// REAL del servidor. Si alguien cambia un lado sin el otro, esta prueba falla.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

import { CryptoService } from '../utils/cryptoService.js';
import {
  bloqueFirmaMG, bloqueFirmaRF, comprobarFirmaCliente, validarContenidoCifrado, verificarFirmaRegistro,
} from '../utils/integridadHistoria.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_FRONT = path.resolve(__dirname, '../../webjuninFrontend');
const RUTA_TS = path.join(RAIZ_FRONT, 'src/app/shared/crypto/firma-clinica.ts');

let nav; // módulo del navegador ya transpilado
const institucion = CryptoService.generarClavesECC();
const medico = CryptoService.generarClavesECC();
const otroMedico = CryptoService.generarClavesECC();

before(async () => {
  const requireFront = createRequire(path.join(RAIZ_FRONT, 'package.json'));
  const ts = requireFront('typescript');
  const js = ts.transpileModule(fs.readFileSync(RUTA_TS, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const destino = path.join(os.tmpdir(), `firma-clinica-${process.pid}.mjs`);
  fs.writeFileSync(destino, js);
  nav = await import(pathToFileURL(destino).href);
});

async function consultaFirmadaMG(llavePrivadaPem, metadatos = {}) {
  const contenido = await nav.cifrarParaInstitucion(
    JSON.stringify({ motivo: 'Dolor de cabeza', diagnostico: 'Cefalea tensional', plan_terapeutico: 'Paracetamol', fecha_atencion: new Date().toISOString() }),
    institucion.publicKey,
  );
  const meta = {
    id_paciente: 12, id_enfermedad: 3, id_medico: 7, fecha: '2026-10-02',
    tipo_atencion: 'Primera', condicion_diagnostico: 'Presuntivo', lugar_atencion: 'Patronato',
    certificado: false, edad: '35', hash_integridad: await nav.sha256Hex(contenido), ...metadatos,
  };
  const llave = await nav.importarLlavePrivada(llavePrivadaPem);
  const firma = await nav.firmarBloque(nav.bloqueFirmaMG(meta), llave);
  return { contenido, meta, firma };
}

test('el criptograma del navegador lo descifra la llave institucional del servidor', async () => {
  const { contenido } = await consultaFirmadaMG(medico.privateKey);
  const r = validarContenidoCifrado(contenido, institucion.privateKey, ['motivo', 'diagnostico']);
  assert.equal(r.error, undefined);
  assert.equal(r.datos.diagnostico, 'Cefalea tensional');
});

test('el hash SHA-256 del navegador coincide con el del servidor', async () => {
  const { contenido, meta } = await consultaFirmadaMG(medico.privateKey);
  assert.equal(meta.hash_integridad, CryptoService.calcularHashSHA256(contenido));
});

test('la firma del navegador se acepta y queda verificable como un registro leído de la BD', async () => {
  const { meta, firma } = await consultaFirmadaMG(medico.privateKey);
  // El servidor reconstruye el bloque con los valores que guarda (números como texto, etc.).
  const bloqueServidor = bloqueFirmaMG({ ...meta, id_paciente: '12', id_enfermedad: '3', id_medico: '7' });
  const r = comprobarFirmaCliente(bloqueServidor, firma, { llave_publica_pem: medico.publicKey });
  assert.equal(r.error, undefined);
  assert.ok(verificarFirmaRegistro(bloqueServidor, r.firma, medico.publicKey), 'la firma DER guardada debe verificarse');
});

test('se rechaza una firma hecha con la llave de OTRO médico', async () => {
  const { meta, firma } = await consultaFirmadaMG(otroMedico.privateKey);
  const r = comprobarFirmaCliente(bloqueFirmaMG(meta), firma, { llave_publica_pem: medico.publicKey });
  assert.match(r.error, /no corresponde/);
});

test('se rechaza si el servidor recibe metadatos distintos a los firmados', async () => {
  const { meta, firma } = await consultaFirmadaMG(medico.privateKey);
  const alterado = bloqueFirmaMG({ ...meta, id_paciente: 99 });
  assert.match(comprobarFirmaCliente(alterado, firma, { llave_publica_pem: medico.publicKey }).error, /no corresponde/);
});

test('se rechaza un criptograma cifrado para otra institución', async () => {
  const otraInstitucion = CryptoService.generarClavesECC();
  const contenido = await nav.cifrarParaInstitucion(JSON.stringify({ motivo: 'x', diagnostico: 'y' }), otraInstitucion.publicKey);
  assert.ok(validarContenidoCifrado(contenido, institucion.privateKey, ['motivo']).error);
});

test('se rechaza un criptograma sin el campo clínico obligatorio', async () => {
  const contenido = await nav.cifrarParaInstitucion(JSON.stringify({ motivo: '' }), institucion.publicKey);
  assert.match(validarContenidoCifrado(contenido, institucion.privateKey, ['motivo']).error, /motivo/);
});

test('la firma RF del navegador también es compatible con el servidor', async () => {
  const contenido = await nav.cifrarParaInstitucion(JSON.stringify({ motivo_consulta: 'Lumbalgia' }), institucion.publicKey);
  const meta = {
    id_paciente: 5, id_tratamiento: 8, id_diagnostico: 2, id_medico: 4, fecha: '2026-10-02',
    lugar_atencion: 'Patronato', certificado: true, edad: '60', hash_integridad: await nav.sha256Hex(contenido),
  };
  const firma = await nav.firmarBloque(nav.bloqueFirmaRF(meta), await nav.importarLlavePrivada(medico.privateKey));
  assert.equal(comprobarFirmaCliente(bloqueFirmaRF(meta), firma, { llave_publica_pem: medico.publicKey }).error, undefined);
});

test('un archivo que no es llave privada da un error claro', async () => {
  await assert.rejects(nav.importarLlavePrivada('esto no es una llave'), /llave privada ECC válida/);
});
