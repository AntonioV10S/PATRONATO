import {
  bloqueFirmaMG, cifrarParaInstitucion, firmarBloque, importarLlavePrivada, serializarCanonico, sha256Hex
} from './firma-clinica';

// Utilidades de prueba: generan llaves P-256 en el navegador y las exportan a
// PEM, en los mismos formatos que entrega el backend (PKCS#8 / SPKI).
function aPem(der: ArrayBuffer, etiqueta: string): string {
  const b64 = btoa(String.fromCharCode(...new Uint8Array(der))).match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN ${etiqueta}-----\n${b64}\n-----END ${etiqueta}-----\n`;
}
const hexABytes = (hex: string) => new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));

describe('firma-clinica (WebCrypto)', () => {
  it('serializa con claves ordenadas, igual que el backend', () => {
    expect(serializarCanonico({ b: 1, a: { d: null, c: 'x' } })).toBe('{"a":{"c":"x","d":null},"b":1}');
  });

  it('normaliza los valores como los devuelve la base de datos', () => {
    const b = bloqueFirmaMG({
      id_paciente: 5, id_enfermedad: 2, id_medico: 9, fecha: '2026-10-01', tipo_atencion: 'Primera',
      condicion_diagnostico: 'Presuntivo', lugar_atencion: 'Patronato', certificado: false, edad: '35', hash_integridad: 'h'
    });
    expect(b['id_paciente']).toBe('5');
    expect(b['certificado']).toBe(false);
  });

  it('la firma se verifica con la llave pública del médico y falla si cambia un dato', async () => {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const pem = aPem(await crypto.subtle.exportKey('pkcs8', par.privateKey), 'PRIVATE KEY');
    const bloque = { v: 2, tipo: 'mg', id_paciente: '1', hash_integridad: 'abc' };

    const firma = hexABytes(await firmarBloque(bloque, await importarLlavePrivada(pem)));
    const verificar = (b: object) => crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, par.publicKey, firma,
      new TextEncoder().encode(serializarCanonico(b)));

    expect(await verificar(bloque)).toBeTrue();
    expect(await verificar({ ...bloque, id_paciente: '2' })).toBeFalse();
  });

  it('el contenido cifrado solo lo abre la llave institucional', async () => {
    const inst = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
    const pemPublica = aPem(await crypto.subtle.exportKey('spki', inst.publicKey), 'PUBLIC KEY');
    const paquete = JSON.parse(await cifrarParaInstitucion('{"motivo":"control"}', pemPublica));

    // Descifrado manual con la llave privada institucional (lo que hace el backend).
    const derEfimera = Uint8Array.from(atob(paquete.pubEfimera.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
    const efimera = await crypto.subtle.importKey('spki', derEfimera, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const secreto = await crypto.subtle.deriveBits({ name: 'ECDH', public: efimera }, inst.privateKey, 256);
    const hkdf = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveKey']);
    const aes = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('historia-clinica-gad-junin') },
      hkdf, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexABytes(paquete.iv) }, aes,
      new Uint8Array([...hexABytes(paquete.datos), ...hexABytes(paquete.authTag)]));

    expect(new TextDecoder().decode(claro)).toBe('{"motivo":"control"}');
  });

  it('calcula SHA-256 en hexadecimal', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('rechaza un archivo que no es llave privada', async () => {
    await expectAsync(importarLlavePrivada('hola')).toBeRejectedWithError(/llave privada ECC válida/);
  });
});
