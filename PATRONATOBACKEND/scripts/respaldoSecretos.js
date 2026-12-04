// =============================================================================
// RESPALDO CIFRADO DE SECRETOS (llaves ECC institucionales + secretos del .env)
//
// Sin la llave privada institucional NO se puede descifrar ninguna historia
// clínica, y sin DATOS_PERSONALES_SECRET_KEY no se pueden leer cédulas,
// teléfonos, correos ni cobros. Si el disco del servidor falla, se pierde todo.
// Este script empaqueta esos secretos en UN archivo cifrado con una frase de
// respaldo (scrypt + AES-256-GCM), apto para guardar fuera del servidor
// (USB en caja fuerte, gestor de contraseñas, etc.).
//
// Uso (desde la carpeta PATRONATOBACKEND):
//   node scripts/respaldoSecretos.js crear [archivoSalida]
//   node scripts/respaldoSecretos.js restaurar <archivoRespaldo> <carpetaDestino>
//
// La frase se pide por consola (o en la variable RESPALDO_FRASE). Debe tener
// al menos 12 caracteres y guardarse SEPARADA del archivo de respaldo.
// =============================================================================
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import readline from 'readline';
import dotenv from 'dotenv';

dotenv.config();

const SECRETOS_ENV = ['JWT_SECRET', 'DATOS_PERSONALES_SECRET_KEY', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_HOST', 'DB_PORT'];
const PARAMETROS_SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function pedirFrase(mensaje) {
  if (process.env.RESPALDO_FRASE) return Promise.resolve(process.env.RESPALDO_FRASE);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(mensaje, (r) => { rl.close(); resolve(r); }));
}

function derivarClave(frase, sal) {
  return crypto.scryptSync(frase, sal, 32, PARAMETROS_SCRYPT);
}

function leerPem(variable) {
  const ruta = process.env[variable];
  if (!ruta || !fs.existsSync(path.resolve(ruta))) {
    throw new Error(`No se encontró el archivo indicado en ${variable} (${ruta || 'sin configurar'}).`);
  }
  return fs.readFileSync(path.resolve(ruta), 'utf8');
}

async function crear(archivoSalida) {
  const contenido = {
    creado: new Date().toISOString(),
    env: Object.fromEntries(SECRETOS_ENV.map((k) => [k, process.env[k] ?? null])),
    llaves: {
      institucional_publica: leerPem('ECC_INSTITUCIONAL_PUBLICA_PATH'),
      institucional_privada: leerPem('ECC_INSTITUCIONAL_PRIVADA_PATH'),
    },
  };

  const frase = await pedirFrase('Frase de respaldo (mínimo 12 caracteres): ');
  if (!frase || frase.length < 12) throw new Error('La frase debe tener al menos 12 caracteres.');
  const confirmacion = process.env.RESPALDO_FRASE ? frase : await pedirFrase('Repita la frase: ');
  if (confirmacion !== frase) throw new Error('Las frases no coinciden.');

  const sal = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', derivarClave(frase, sal), iv);
  const datos = Buffer.concat([cipher.update(JSON.stringify(contenido), 'utf8'), cipher.final()]);

  const paquete = {
    formato: 'respaldo-secretos-patronato-v1',
    kdf: 'scrypt',
    sal: sal.toString('hex'),
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
    datos: datos.toString('base64'),
  };

  const salida = archivoSalida || `respaldo-secretos-${new Date().toISOString().slice(0, 10)}.enc`;
  if (fs.existsSync(salida)) throw new Error(`El archivo ${salida} ya existe; elija otro nombre.`);
  fs.writeFileSync(salida, JSON.stringify(paquete), { mode: 0o600 });
  console.log(`\nRespaldo cifrado creado: ${path.resolve(salida)}`);
  console.log('Guárdelo FUERA del servidor y guarde la frase en un lugar distinto.');
}

async function restaurar(archivo, destino) {
  if (!archivo || !destino) throw new Error('Uso: restaurar <archivoRespaldo> <carpetaDestino>');
  const paquete = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  if (paquete.formato !== 'respaldo-secretos-patronato-v1') throw new Error('El archivo no es un respaldo válido.');

  const frase = await pedirFrase('Frase de respaldo: ');
  let contenido;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', derivarClave(frase, Buffer.from(paquete.sal, 'hex')), Buffer.from(paquete.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(paquete.authTag, 'hex'));
    contenido = JSON.parse(Buffer.concat([decipher.update(Buffer.from(paquete.datos, 'base64')), decipher.final()]).toString('utf8'));
  } catch (e) {
    throw new Error('Frase incorrecta o archivo de respaldo dañado.');
  }

  // Nunca se sobrescribe nada: se restaura en una carpeta NUEVA para que el
  // administrador revise y copie manualmente lo que necesite.
  if (fs.existsSync(destino)) throw new Error(`La carpeta ${destino} ya existe; indique una carpeta nueva.`);
  fs.mkdirSync(path.join(destino, 'keys'), { recursive: true });
  fs.writeFileSync(path.join(destino, 'keys', 'institucional_public.pem'), contenido.llaves.institucional_publica);
  fs.writeFileSync(path.join(destino, 'keys', 'institucional_private.pem'), contenido.llaves.institucional_privada, { mode: 0o600 });
  const lineasEnv = Object.entries(contenido.env).map(([k, v]) => `${k}=${v ?? ''}`);
  lineasEnv.push('ECC_INSTITUCIONAL_PUBLICA_PATH=./keys/institucional_public.pem');
  lineasEnv.push('ECC_INSTITUCIONAL_PRIVADA_PATH=./keys/institucional_private.pem');
  fs.writeFileSync(path.join(destino, '.env.restaurado'), lineasEnv.join('\n') + '\n', { mode: 0o600 });
  console.log(`\nRespaldo del ${contenido.creado} restaurado en ${path.resolve(destino)}`);
}

const [accion, ...args] = process.argv.slice(2);
try {
  if (accion === 'crear') await crear(args[0]);
  else if (accion === 'restaurar') await restaurar(args[0], args[1]);
  else {
    console.log('Uso:\n  node scripts/respaldoSecretos.js crear [archivoSalida]\n  node scripts/respaldoSecretos.js restaurar <archivoRespaldo> <carpetaDestino>');
    process.exit(1);
  }
} catch (error) {
  console.error('Error:', error.message);
  process.exit(1);
}
