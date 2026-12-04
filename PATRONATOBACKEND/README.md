# Backend — Sistema del Patronato del GAD Municipal de Junín

API REST (Node.js + Express + Sequelize + PostgreSQL) para la gestión de
pacientes, citas, historias clínicas de Medicina General y Rehabilitación
Física, farmacia, recaudación y cumplimiento de la LOPDP.

## Puesta en marcha

```bash
npm install
cp .env.example .env              # completar los valores (ver comentarios del archivo)
node scripts/generarLlaveInstitucional.js   # solo la primera vez
npm start                         # o: npm run dev (nodemon)
```

## Seguridad de las historias clínicas

| Capa | Mecanismo |
|------|-----------|
| Confidencialidad | ECDH P-256 efímero + HKDF-SHA256 + AES-256-GCM contra la llave pública institucional |
| Autenticidad / no repudio | Firma ECDSA P-256/SHA-256 **generada en el navegador del médico** (WebCrypto) |
| Integridad | SHA-256 del criptograma + checksum ASCII + cadena de hashes entre registros |
| Inmutabilidad | Trigger de base de datos (`inmutabilidad.sql`) |
| Trazabilidad | `auditoria_crypto`: quién, cuándo, desde qué IP |

### Firma en el navegador

La llave privada del médico **nunca se envía al servidor**:

1. El frontend pide `GET /api/clinico/contexto-firma` (llave pública institucional y fecha oficial).
2. En el navegador (`webjuninFrontend/src/app/shared/crypto/firma-clinica.ts`) cifra el
   contenido clínico, calcula su SHA-256 y firma el bloque de metadatos con la llave `.pem` del médico.
3. `POST /api/mg/historias` o `/api/rf/historias` recibe solo `contenido_cifrado` + `firma_ecdsa`.
4. El servidor comprueba que el criptograma lo abre la llave institucional y que la firma
   corresponde a la llave pública **activa** del médico; si no, rechaza (400) sin guardar nada.

## Pruebas automáticas

```bash
npm test
```

Cubre cifrado, firma, cadena de hashes, fechas y una prueba de integración que ejecuta el
módulo **real** de firma del frontend contra el código **real** del servidor
(requiere `webjuninFrontend/node_modules`). Frontend: `npx ng test --watch=false --browsers=ChromeHeadless`.

## Respaldo de secretos (obligatorio antes de producción)

Sin la llave privada institucional no se puede leer ninguna historia clínica, y sin
`DATOS_PERSONALES_SECRET_KEY` no se pueden leer cédulas, teléfonos ni cobros.

```bash
npm run respaldo:crear                                   # crea respaldo-secretos-AAAA-MM-DD.enc
node scripts/respaldoSecretos.js restaurar <archivo.enc> <carpetaNueva>
```

El archivo va cifrado con una frase (scrypt + AES-256-GCM). Guárdelo **fuera del servidor**
y la frase en un lugar distinto.

## Scripts útiles

| Comando | Uso |
|---------|-----|
| `npm run demo` | Demostración en vivo de ECDH + ECDSA (sustentación) |
| `node scripts/jobComprobacionIntegridad.js` | Comprobación masiva de integridad (programable) |
| `node scripts/generarLlaveInstitucional.js` | Genera el par de llaves institucional |

## Migraciones SQL

Los archivos `migracion_*.sql` e `inmutabilidad.sql` se aplican manualmente con `psql`
(ver `MANUAL_PROGRAMADOR.md`, sección 17). `migracion_estado_citas.sql` es una limpieza
de datos opcional: revise el `SELECT` antes de ejecutar el `UPDATE`.

`migracion_inmutabilidad_contenido.sql` (después de `inmutabilidad.sql`) extiende la
inmutabilidad a las tablas del **contenido cifrado** (`contenido_cifrado_mg` / `_rf`):
bloquea su DELETE y cualquier cambio del criptograma; solo permite completar una réplica
ASCII vacía (`--backfill-checksum`).

## Configuración inicial obligatoria (Administración)

- **Parámetros → tarifas** `MGV1`, `MGV2`, `RFV1`, `RFV2`: el cobro automático al agendar
  una cita usa la tarifa normal (V1) de la especialidad; sin ella la cita se agenda pero
  avisa que no se generó el cobro.
- **Parámetros → firmas de reportes**: registros con `cargo` = `Médico General`,
  `Médico Rehabilitación Física` y `Secretario/a` (nombre y profesión que salen al pie).
- **Turnos**: horario por especialidad (en Rehabilitación Física, `amount` = pacientes por turno).
- Cada profesional de salud crea su **firma digital** en *Mi cuenta* antes de atender.
