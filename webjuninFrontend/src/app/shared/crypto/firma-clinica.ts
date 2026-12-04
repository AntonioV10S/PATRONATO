// =============================================================================
// FIRMA Y CIFRADO DE CONSULTAS EN EL NAVEGADOR (WebCrypto)
//
// La llave privada del médico se lee del archivo .pem que él mismo carga y se
// usa SOLO aquí, en su navegador: nunca se envía al servidor. Esto es lo que
// sostiene el NO REPUDIO de la firma: el servidor jamás tuvo la llave, así que
// no pudo haber firmado en nombre del médico.
//
// Protocolo (idéntico al de utils/cryptoService.js del backend):
//   1. Contenido clínico -> ECDH P-256 efímero contra la llave pública
//      institucional -> HKDF-SHA256 -> AES-256-GCM.  (confidencialidad)
//   2. hash_integridad = SHA-256 del criptograma (texto JSON exacto enviado).
//   3. Bloque de firma v2 (metadatos + hash), serializado con claves ordenadas.
//   4. Firma ECDSA P-256 / SHA-256 del bloque con la llave privada del médico.
//
// Este archivo no depende de Angular a propósito: el backend lo ejecuta en sus
// pruebas automáticas (test/firma-navegador.test.js) contra el código real del
// servidor, para garantizar que ambos lados producen exactamente lo mismo.
// =============================================================================

const subtle = globalThis.crypto.subtle;
const INFO_HKDF = 'historia-clinica-gad-junin';
const ALGORITMO_PAQUETE = 'ECDH-P256+HKDF-SHA256+AES-256-GCM';

const utf8 = (texto: string): Uint8Array => new TextEncoder().encode(texto);

function aHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function pemADer(pem: string, etiqueta: string): ArrayBuffer {
  const patron = new RegExp(`-----BEGIN ${etiqueta}-----([\\s\\S]*?)-----END ${etiqueta}-----`);
  const coincidencia = pem.match(patron);
  if (!coincidencia) {
    throw new Error(`El archivo no contiene una llave "${etiqueta}" en formato PEM.`);
  }
  const binario = atob(coincidencia[1].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes.buffer;
}

function derAPem(der: ArrayBuffer, etiqueta: string): string {
  const bytes = new Uint8Array(der);
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  const base64 = btoa(binario).match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN ${etiqueta}-----\n${base64}\n-----END ${etiqueta}-----\n`;
}

/** SHA-256 en hexadecimal de un texto UTF-8. */
export async function sha256Hex(texto: string): Promise<string> {
  return aHex(await subtle.digest('SHA-256', utf8(texto)));
}

/**
 * Cifra el contenido clínico para que SOLO la institución (dueña de la llave
 * privada institucional) pueda leerlo. Devuelve el paquete JSON con el mismo
 * formato que CryptoService.cifrarConECDH del backend.
 */
export async function cifrarParaInstitucion(textoPlano: string, llavePublicaInstitucionalPem: string): Promise<string> {
  const llaveInstitucional = await subtle.importKey(
    'spki', pemADer(llavePublicaInstitucionalPem, 'PUBLIC KEY'),
    { name: 'ECDH', namedCurve: 'P-256' }, false, []
  );
  const efimero = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const secreto = await subtle.deriveBits({ name: 'ECDH', public: llaveInstitucional }, efimero.privateKey, 256);

  const materialHkdf = await subtle.importKey('raw', secreto, 'HKDF', false, ['deriveKey']);
  const claveAes = await subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(INFO_HKDF) },
    materialHkdf, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
  );

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, claveAes, utf8(textoPlano)));
  // WebCrypto devuelve criptograma || authTag (16 bytes al final).
  const datos = cifrado.slice(0, cifrado.length - 16);
  const authTag = cifrado.slice(cifrado.length - 16);

  const pubEfimera = derAPem(await subtle.exportKey('spki', efimero.publicKey), 'PUBLIC KEY');

  return JSON.stringify({
    v: 1,
    alg: ALGORITMO_PAQUETE,
    pubEfimera,
    iv: aHex(iv),
    authTag: aHex(authTag),
    datos: aHex(datos),
  });
}

// --- Bloque de firma v2: MISMA normalización que utils/integridadHistoria.js ---
const texto = (v: unknown): string | null => (v === undefined || v === null ? null : String(v));
const booleano = (v: unknown): boolean | null =>
  v === undefined || v === null ? null : v === true || v === 'true' || v === 1 || v === '1';

export interface MetadatosMG {
  id_paciente: number | string; id_enfermedad: number | string; id_medico: number | string;
  fecha: string; tipo_atencion: string; condicion_diagnostico: string; lugar_atencion: string;
  certificado: boolean; edad: string; hash_integridad: string;
}

export interface MetadatosRF {
  id_paciente: number | string; id_tratamiento: number | string; id_diagnostico: number | string;
  id_medico: number | string; fecha: string; lugar_atencion: string; certificado: boolean;
  edad: string; hash_integridad: string;
}

export function bloqueFirmaMG(f: MetadatosMG): Record<string, unknown> {
  return {
    v: 2, tipo: 'mg',
    id_paciente: String(f.id_paciente), id_enfermedad: String(f.id_enfermedad), id_medico: String(f.id_medico),
    fecha: f.fecha,
    tipo_atencion: texto(f.tipo_atencion), condicion_diagnostico: texto(f.condicion_diagnostico),
    lugar_atencion: texto(f.lugar_atencion), certificado: booleano(f.certificado), edad: texto(f.edad),
    hash_integridad: f.hash_integridad,
  };
}

export function bloqueFirmaRF(f: MetadatosRF): Record<string, unknown> {
  return {
    v: 2, tipo: 'rf',
    id_paciente: String(f.id_paciente), id_tratamiento: String(f.id_tratamiento),
    id_diagnostico: String(f.id_diagnostico), id_medico: String(f.id_medico),
    fecha: f.fecha,
    lugar_atencion: texto(f.lugar_atencion), certificado: booleano(f.certificado), edad: texto(f.edad),
    hash_integridad: f.hash_integridad,
  };
}

/** JSON con las claves ordenadas recursivamente (igual que #ordenarObjeto del backend). */
export function serializarCanonico(valor: unknown): string {
  const ordenar = (v: any): any => {
    if (Array.isArray(v)) return v.map(ordenar);
    if (v && typeof v === 'object') {
      return Object.keys(v).sort().reduce((acc: any, k) => { acc[k] = ordenar(v[k]); return acc; }, {});
    }
    return v;
  };
  return JSON.stringify(ordenar(valor));
}

/** Importa la llave privada del médico (PKCS#8 PEM) solo para firmar. */
export async function importarLlavePrivada(pem: string): Promise<CryptoKey> {
  try {
    return await subtle.importKey(
      'pkcs8', pemADer(pem, 'PRIVATE KEY'),
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
    );
  } catch {
    throw new Error('El archivo cargado no es una llave privada ECC válida (.pem).');
  }
}

/**
 * Genera el par de llaves de firma del profesional EN SU NAVEGADOR.
 * La privada se entrega como PEM para que él la descargue y custodie; nadie
 * más (ni el servidor ni el Administrador) recibe una copia.
 */
export async function generarParLlavesFirma(): Promise<{ privadaPem: string; publicaPem: string; privada: CryptoKey }> {
  const par = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return {
    privadaPem: derAPem(await subtle.exportKey('pkcs8', par.privateKey), 'PRIVATE KEY'),
    publicaPem: derAPem(await subtle.exportKey('spki', par.publicKey), 'PUBLIC KEY'),
    privada: par.privateKey,
  };
}

/** Firma un texto con ECDSA P-256/SHA-256 (r||s en hex). Usado para la prueba de posesión. */
export async function firmarTexto(textoPlano: string, llavePrivada: CryptoKey): Promise<string> {
  return aHex(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llavePrivada, utf8(textoPlano)));
}

/** Mismo mensaje que utils/firmaMedico.js#mensajePruebaPosesion del backend. */
export function mensajePruebaPosesion(idCuenta: number | string, fecha: string): string {
  return `registro-llave-firma|${idCuenta}|${fecha}`;
}

/** Firma ECDSA P-256/SHA-256 del bloque canónico. Devuelve la firma (r||s) en hex. */
export async function firmarBloque(bloque: Record<string, unknown>, llavePrivada: CryptoKey): Promise<string> {
  const firma = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llavePrivada, utf8(serializarCanonico(bloque)));
  return aHex(firma);
}
