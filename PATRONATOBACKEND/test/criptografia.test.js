// Pruebas de la capa criptográfica (utils/cryptoService.js) y de la
// normalización del bloque de firma (utils/integridadHistoria.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CryptoService } from '../utils/cryptoService.js';
import { bloqueFirmaMG, firmaP1363ADer, verificarFirmaRegistro } from '../utils/integridadHistoria.js';
import { fechaLocalISO, horaLocal } from '../utils/fecha.js';

test('ECDH + AES-256-GCM: solo la llave privada destinataria descifra', () => {
  const inst = CryptoService.generarClavesECC();
  const otra = CryptoService.generarClavesECC();
  const paquete = CryptoService.cifrarConECDH('dato clínico', inst.publicKey);
  assert.equal(CryptoService.descifrarConECDH(paquete, inst.privateKey), 'dato clínico');
  assert.throws(() => CryptoService.descifrarConECDH(paquete, otra.privateKey));
});

test('ECDH: un solo byte alterado en el criptograma se detecta (authTag GCM)', () => {
  const inst = CryptoService.generarClavesECC();
  const p = JSON.parse(CryptoService.cifrarConECDH('dato clínico', inst.publicKey));
  p.datos = (p.datos[0] === 'a' ? 'b' : 'a') + p.datos.slice(1);
  assert.throws(() => CryptoService.descifrarConECDH(JSON.stringify(p), inst.privateKey));
});

test('cada cifrado usa IV y llave efímera distintos (mismo texto, distinto criptograma)', () => {
  const inst = CryptoService.generarClavesECC();
  assert.notEqual(CryptoService.cifrarConECDH('x', inst.publicKey), CryptoService.cifrarConECDH('x', inst.publicKey));
});

test('cifrado simétrico de datos personales: ida y vuelta, y clave incorrecta falla', () => {
  const c = CryptoService.cifrarDatos('1312345678', 'clave-A');
  assert.equal(CryptoService.descifrarDatos(c, 'clave-A'), '1312345678');
  assert.throws(() => CryptoService.descifrarDatos(c, 'clave-B'));
});

test('índice ciego: determinista, normalizado y dependiente de la clave', () => {
  const a = CryptoService.calcularIndiceCiego(' 1312345678 ', 'k');
  assert.equal(a, CryptoService.calcularIndiceCiego('1312345678', 'k'));
  assert.notEqual(a, CryptoService.calcularIndiceCiego('1312345678', 'otra'));
});

test('firma ECDSA: el orden de las claves del objeto no altera la verificación', () => {
  const m = CryptoService.generarClavesECC();
  const firma = CryptoService.firmarHistoriaClinica({ b: 1, a: { d: 2, c: 3 } }, m.privateKey);
  assert.ok(CryptoService.verificarFirma({ a: { c: 3, d: 2 }, b: 1 }, firma, m.publicKey));
  assert.ok(!CryptoService.verificarFirma({ a: { c: 3, d: 2 }, b: 2 }, firma, m.publicKey));
});

test('bloque de firma: valores del formulario y valores leídos de la BD producen la misma firma', () => {
  const m = CryptoService.generarClavesECC();
  const delFormulario = bloqueFirmaMG({ id_paciente: 1, id_enfermedad: 2, id_medico: 3, fecha: '2026-10-01', tipo_atencion: 'Primera', lugar_atencion: undefined, certificado: 'true', edad: 35, hash_integridad: 'h' });
  const deLaBD = bloqueFirmaMG({ id_paciente: '1', id_enfermedad: '2', id_medico: '3', fecha: '2026-10-01', tipo_atencion: 'Primera', lugar_atencion: null, certificado: true, edad: '35', hash_integridad: 'h' });
  const firma = CryptoService.firmarHistoriaClinica(delFormulario, m.privateKey);
  assert.ok(verificarFirmaRegistro(deLaBD, firma, m.publicKey));
});

test('conversión de firma WebCrypto (P1363) a DER', () => {
  assert.throws(() => firmaP1363ADer('abcd'), /64 bytes/);
  // r y s con el bit alto encendido requieren un 0x00 de relleno en DER
  const der = firmaP1363ADer('ff'.repeat(64));
  assert.equal(der.slice(0, 4), '3046'); // SEQUENCE de 70 bytes
});

test('fecha local de Ecuador: 01:30 UTC sigue siendo el día anterior', () => {
  const instante = new Date('2026-10-02T01:30:00Z');
  assert.equal(fechaLocalISO(instante), '2026-10-01');
  assert.deepEqual(horaLocal(instante), { horas: 20, minutos: 30 });
});
