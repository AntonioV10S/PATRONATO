// Pruebas de la cadena forense de hashes (utils/hashChain.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirHashRegistro, verificarCadena, autoverificarRegistro } from '../utils/hashChain.js';

// Construye una cadena MG válida de n eslabones, igual que lo hace crearHistoria.
function cadenaValida(n) {
  const registros = [];
  let anterior = null;
  for (let i = 1; i <= n; i++) {
    const r = {
      id_historia_mg: i, id_paciente: 100 + i, id_cuenta_auditoria: 7,
      fecha: `2026-10-0${i}`, hash_integridad: `hash-${i}`, hash_anterior: anterior,
    };
    r.hash_registro = construirHashRegistro('mg', { ...r, id_medico: r.id_cuenta_auditoria });
    anterior = r.hash_registro;
    registros.push(r);
  }
  return registros;
}

test('una cadena íntegra se verifica como continua', () => {
  const r = verificarCadena(cadenaValida(5), 'mg');
  assert.equal(r.continua, true);
  assert.equal(r.desviaciones.length, 0);
});

test('modificar el paciente de un registro rompe ese eslabón', () => {
  const c = cadenaValida(5);
  c[2].id_paciente = 999;
  const r = verificarCadena(c, 'mg');
  assert.equal(r.continua, false);
  assert.equal(r.porId.get('3'), false);
  assert.equal(autoverificarRegistro('mg', c[2]), false);
});

test('borrar un registro intermedio rompe la continuidad', () => {
  const c = cadenaValida(5);
  c.splice(2, 1);
  assert.equal(verificarCadena(c, 'mg').continua, false);
});

test('recalcular el hash de un registro alterado no basta: el siguiente eslabón lo delata', () => {
  const c = cadenaValida(4);
  c[1].hash_integridad = 'contenido-falsificado';
  c[1].hash_registro = construirHashRegistro('mg', { ...c[1], id_medico: c[1].id_cuenta_auditoria });
  const r = verificarCadena(c, 'mg');
  assert.equal(r.porId.get('2'), true);
  assert.equal(r.porId.get('3'), false);
  assert.equal(r.continua, false);
});

test('registros anteriores a la cadena (legacy) no la rompen', () => {
  const c = cadenaValida(3);
  c.unshift({ id_historia_mg: 0, fecha: '2026-09-01', hash_registro: null, hash_anterior: null });
  const r = verificarCadena(c, 'mg');
  assert.equal(r.continua, true);
  assert.equal(r.porId.get('0'), null);
});
