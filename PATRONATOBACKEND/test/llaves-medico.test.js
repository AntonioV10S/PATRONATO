// Registro de la llave de firma por el propio profesional (utils/firmaMedico.js).
// La llave se genera con WebCrypto, igual que en el navegador del médico.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  huellaLlave, mensajePruebaPosesion, resumenFirma, rolRequiereFirma, validarLlavePublica, verificarPruebaPosesion,
} from '../utils/firmaMedico.js';
import { CryptoService } from '../utils/cryptoService.js';

const subtle = globalThis.crypto.subtle;

async function llaveDelNavegador() {
  const par = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await subtle.exportKey('spki', par.publicKey));
  const pem = `-----BEGIN PUBLIC KEY-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----\n`;
  const firmar = async (texto) => Buffer.from(
    await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, par.privateKey, new TextEncoder().encode(texto)),
  ).toString('hex');
  return { pem, firmar };
}

test('solo los roles de atención requieren llave de firma', () => {
  assert.equal(rolRequiereFirma({ rol: 'Medicina General', atencion: true, atiende_medico: false }), true);
  assert.equal(rolRequiereFirma({ rol: 'Administrador', atencion: false, atiende_medico: false }), false);
  assert.equal(rolRequiereFirma({ rol: 'Secretaría', atencion: false, atiende_medico: false }), false);
});

test('la llave pública generada en el navegador es aceptada y tiene huella legible', async () => {
  const { pem } = await llaveDelNavegador();
  assert.equal(validarLlavePublica(pem).error, undefined);
  assert.match(huellaLlave(pem), /^[0-9A-F]{4}(:[0-9A-F]{4}){3}$/);
});

test('se rechazan llaves que no son ECDSA P-256', () => {
  const { publicKey } = CryptoService.generarClavesECC(); // P-256: válida
  assert.equal(validarLlavePublica(publicKey).error, undefined);
  assert.ok(validarLlavePublica('texto cualquiera').error);
});

test('la prueba de posesión solo vale para esa cuenta, esa fecha y esa llave', async () => {
  const medico = await llaveDelNavegador();
  const otro = await llaveDelNavegador();
  const { llave } = validarLlavePublica(medico.pem);
  const firma = await medico.firmar(mensajePruebaPosesion(7, '2026-10-02'));

  assert.equal(verificarPruebaPosesion(llave, 7, '2026-10-02', firma), true);
  assert.equal(verificarPruebaPosesion(llave, 8, '2026-10-02', firma), false, 'otra cuenta');
  assert.equal(verificarPruebaPosesion(llave, 7, '2026-10-03', firma), false, 'otra fecha');
  const firmaAjena = await otro.firmar(mensajePruebaPosesion(7, '2026-10-02'));
  assert.equal(verificarPruebaPosesion(llave, 7, '2026-10-02', firmaAjena), false, 'otra llave');
});

test('el resumen de firma nunca expone la llave', async () => {
  const { pem } = await llaveDelNavegador();
  const rol = { atencion: true };
  assert.deepEqual(resumenFirma(rol, null), { requiere_firma: true, estado: 'pendiente' });
  const activa = resumenFirma(rol, { llave_publica_pem: pem, fecha_creacion: '2026-10-02' });
  assert.equal(activa.estado, 'activa');
  assert.ok(!JSON.stringify(activa).includes('BEGIN'));
  assert.deepEqual(resumenFirma({ atencion: false }, null), { requiere_firma: false, estado: 'no_aplica' });
});
