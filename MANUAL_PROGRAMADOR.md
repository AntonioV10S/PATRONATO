# MANUAL DE PROGRAMADOR

**Sistema de Gestión del Patronato del GAD Municipal del Cantón Junín**

> Documentación técnica exhaustiva del proyecto: arquitectura, instalación, configuración, base de datos, módulos, API, seguridad criptográfica (LOPDP) y guía de pruebas.

---

## TABLA DE CONTENIDOS

1. [Descripción general](#1-descripción-general)
2. [Arquitectura del sistema](#2-arquitectura-del-sistema)
3. [Stack tecnológico](#3-stack-tecnológico)
4. [Estructura del proyecto](#4-estructura-del-proyecto)
5. [Requisitos previos](#5-requisitos-previos)
6. [Configuración de variables de entorno](#6-configuración-de-variables-de-entorno)
7. [Instalación y ejecución](#7-instalación-y-ejecución)
8. [Base de datos](#8-base-de-datos)
9. [Esquema criptográfico (LOPDP)](#9-esquema-criptográfico-lopdp)
10. [Autenticación y autorización](#10-autenticación-y-autorización)
11. [Módulos funcionales](#11-módulos-funcionales)
12. [API — Endpoints completos](#12-api--endpoints-completos)
13. [Modelos y asociaciones](#13-modelos-y-asociaciones)
14. [Frontend — Rutas, componentes y servicios](#14-frontend--rutas-componentes-y-servicios)
15. [Generación de PDF](#15-generación-de-pdf)
16. [Scripts y utilidades](#16-scripts-y-utilidades)
17. [Migraciones SQL](#17-migraciones-sql)
18. [Guía de pruebas](#18-guía-de-pruebas)
19. [Solución de problemas comunes](#19-solución-de-problemas-comunes)
20. [Despliegue en producción](#20-despliegue-en-producción)
21. [Notas de seguridad y buenas prácticas](#21-notas-de-seguridad-y-buenas-prácticas)

---

## 1. Descripción general

El sistema gestiona la operación del **Patronato del GAD Municipal del Cantón Junín** (Ecuador): registro de pacientes, citas médicas, historias clínicas de Medicina General y Rehabilitación Física, farmacia e inventario, recaudación, reportes y el cumplimiento de la **Ley Orgánica de Protección de Datos Personales (LOPDP)**.

Sus características distintivas:

- **Cifrado criptográfico real de datos personales y clínicos** (no ofuscación): cédula, teléfono, correo, valor de recaudación y el contenido completo de las historias clínicas.
- **Firma digital ECDSA** sobre cada historia clínica con llave privada del médico y **verificación forense** de integridad (hash SHA-256 + firma).
- **Separación de funciones por rol** (RBAC por nombre de rol): Administrador, Secretaría, Medicina General, Rehabilitación Física, Farmacia.
- **LOPDP**: consentimiento informado, incidentes de seguridad, solicitudes de derechos ARCO+ (Acceso, Rectificación, Cancelación, Oposición).

**Estructura de repositorio (raíz):**

```
TESIS FINAL REAL/
├── PATRONATOBACKEND/      # API (Node.js + Express + Sequelize + PostgreSQL)
├── webjuninFrontend/      # SPA (Angular 17 + PrimeNG)
└── MANUAL_PROGRAMADOR.md  # Este documento
```

---

## 2. Arquitectura del sistema

```
┌─────────────────────────────┐          ┌──────────────────────────────┐
│   FRONTEND (Angular 17)      │          │   BACKEND (Node.js + Express) │
│   webjuninFrontend           │  HTTPS   │   PATRONATOBACKEND            │
│   - PrimeNG / PrimeFlex      │ ───────► │   - Controladores             │
│   - Guards de rol            │  JWT     │   - Middlewares (auth, rol)   │
│   - Servicios (HttpClient)   │  Bearer  │   - Sequelize (ORM)           │
│   - Interceptor de token     │          │   - CryptoService (ECDH/ECDSA)│
└─────────────────────────────┘          └──────────────┬───────────────┘
                                                        │
                                                     PostgreSQL
                                                     patronato-db
```

- **Comunicación:** JSON sobre HTTP(S). Todos los endpoints exigen `Authorization: Bearer <JWT>` excepto `POST /api/cuentas/login`.
- **Frontend:** SPA standalone de Angular 17. El layout usa módulo clásico; las páginas son componentes standalone.
- **Backend:** API REST en Node.js ESM (`"type": "module"`), Express 5, Sequelize 6 sobre PostgreSQL.
- **Criptografía:** llaves ECC (curva `prime256v1`) institucionales en disco (`keys/`) + llaves por médico en BD (`llaves_ecc`).

---

## 3. Stack tecnológico

### Backend (`PATRONATOBACKEND`)

| Tecnología | Versión | Uso |
|---|---|---|
| Node.js | ≥ 18 (ESM) | Runtime |
| Express | ^5.1.0 | Framework HTTP |
| Sequelize | ^6.37.5 | ORM |
| `@sequelize/postgres` | 7.0.0-alpha.46 | Dialecto PostgreSQL |
| `pg` / `pg-hstore` | ^8.13.1 / ^2.3.4 | Driver PostgreSQL |
| `jsonwebtoken` | ^9.0.3 | JWT (HS256 / ES256) |
| `bcrypt` | ^6.0.0 | Hash de contraseñas |
| `pdfkit` | ^0.19.1 | Generación de PDF |
| `multer` | ^2.0.0 | Subida de archivos |
| `helmet` | ^8.1.0 | Cabeceras de seguridad |
| `express-rate-limit` | ^8.3.2 | Límite de peticiones |
| `dotenv` | ^16.4.5 | Variables de entorno |
| `nodemon` | ^3.1.14 (dev) | Recarga automática |

### Frontend (`webjuninFrontend`)

| Tecnología | Versión |
|---|---|
| Angular (core/common/...) | ^17.3.0 |
| Angular CLI | ^17.3.8 |
| PrimeNG | ^17.18.15 |
| PrimeFlex | ^3.3.1 |
| PrimeIcons | ^7.0.0 |
| TypeScript | ~5.4.2 |
| RxJS | ~7.8.0 |
| Zone.js | ~0.14.3 |
| Karma + Jasmine | (testing) |

### Base de datos
- **PostgreSQL** (instancia local por defecto en puerto **5433**, BD `patronato-db`).

---

## 4. Estructura del proyecto

### Backend `PATRONATOBACKEND/`

```
PATRONATOBACKEND/
├── app.js                     # Punto de entrada: middlewares, CORS, rate-limit, uploads, puerto
├── .env                       # Variables de entorno (NO versionar)
├── package.json               # Dependencias y scripts (dev, test)
├── config/                    # (vacía — la config se maneja por .env)
├── Controllers/               # 33 controladores REST
│   ├── CitaController.js
│   ├── CuentaController.js    # login, cuentas, llaves ECC
│   ├── HistoriaClinicaController.js      # Historia MG (capa criptográfica)
│   ├── HistoriaClinicaRFController.js    # Historia RF
│   ├── PacienteController.js  # CRUD pacientes + descifrarPaciente
│   ├── pdfController.js       # PDFController: 14 validadores + 19 generadores PDF
│   ├── RecaudacionController.js
│   ├── TurnoController.js
│   └── ... (resto de CRUDs)
├── Models/                    # 37 modelos Sequelize + index.js (asociaciones)
├── Routes/
│   └── api.js                 # TODOS los endpoints montados bajo /api
├── middleware/
│   ├── auth.js                # verificarToken (JWT)
│   ├── verificarRol.js        # verificarRol(roles[])
│   └── verificarAdmin.js      # verificarAdmin
├── utils/
│   ├── cryptoService.js       # Núcleo criptográfico (ECDH+AES-256-GCM, ECDSA, HMAC)
│   ├── institutionalKeys.js   # Carga llaves PEM institucionales
│   ├── integridadHistoria.js  # Bloques de firma (v1/v2)
│   └── pdfBuilder.js          # Helpers PDF (membrete, tablas)
├── db/
│   └── conexion.js            # Instancia Sequelize
├── scripts/
│   └── generarLlaveInstitucional.js   # Genera par ECC institucional
├── keys/                      # PEM institucionales (NO versionar)
├── assets/                    # Logos y fondos de recetas para PDF
├── uploads/                   # Archivos subidos (multer)
├── demo_ecdh.js               # Demo criptográfica
├── migracion_lopdp.sql        # Migración LOPDP
└── migracion_citas_cifrado.sql# Migración cifrado de cédula en citas
```

### Frontend `webjuninFrontend/`

```
webjuninFrontend/
├── angular.json               # Config del proyecto (primeng-sakai)
├── package.json
├── src/
│   ├── index.html             # Título "GAD Junín", tema saga-green
│   ├── main.ts                # bootstrapApplication (standalone)
│   ├── styles.css
│   ├── environments/
│   │   └── enviroments.ts     # environment.baseUrl
│   └── app/
│       ├── app.routes.ts      # Todas las rutas + guards
│       ├── app.config.ts      # Interceptor de token, router, animaciones
│       ├── app.component.ts
│       ├── components/
│       │   ├── auth/login/    # Login
│       │   └── pages/         # ~40 páginas funcionales
│       ├── interface/         # 14 interfaces TypeScript
│       ├── layout/            # Layout (sidebar, topbar, footer, menú) + services
│       │   ├── service/Patronato/   # 18 servicios HTTP
│       │   └── viewsapp/menu/       # Menú por rol
│       ├── middleware/        # guards + auth.service + auth.interceptor
│       └── shared/            # directivas (auth-img)
```

---

## 5. Requisitos previos

| Herramienta | Versión mínima | Nota |
|---|---|---|
| Node.js | 18.x / 20.x | ESM soportado |
| npm | 9.x | Incluido con Node |
| PostgreSQL | 12+ | Instancia local en puerto 5433 (o la que definas en `.env`) |
| Angular CLI | 17.x | `npm install -g @angular/cli@17` |
| Git | cualquier | Control de versiones |

---

## 6. Configuración de variables de entorno

### 6.1 Backend `.env` (en `PATRONATOBACKEND/`)

El archivo `.env` **no está versionado** (ver `.gitignore`). Debes crearlo copiando el siguiente modelo y rellenando tus valores:

```ini
NODE_ENV=development
PORT=5000
SERVER_IP=0.0.0.0

# Base de datos
DB_NAME=patronato-db
DB_USER=postgres
DB_PASSWORD=TU_CONTRASEÑA
DB_HOST=localhost
DB_PORT=5433

# JWT (firma HS256 si no se usa ECC_PUBLIC_KEY_PATH)
JWT_SECRET=CADENA_LARGA_ALEATORIA

# Clave maestra para cifrado simétrico de campos de contacto (cédula, teléfono, correo, valor recaudación)
DATOS_PERSONALES_SECRET_KEY=CADENA_LARGA_ALEATORIA

# Llaves ECC institucionales (descifran historias clínicas ECDH)
ECC_INSTITUCIONAL_PUBLICA_PATH=./keys/institucional_public.pem
ECC_INSTITUCIONAL_PRIVADA_PATH=./keys/institucional_private.pem
```

Variables **opcionales**:

| Variable | Efecto |
|---|---|
| `CORS_ORIGIN` | Orígenes CORS separados por coma (por defecto `http://localhost:4200`) |
| `ECC_PUBLIC_KEY_PATH` | Si existe, el JWT se firma/verifica con **ES256** (llave pública PEM); si no, se usa **HS256 + JWT_SECRET** |

> ⚠️ `JWT_SECRET` y `DATOS_PERSONALES_SECRET_KEY` son críticos: si cambian tras guardar datos, **no se podrá descifrar lo ya cifrado**.

### 6.2 Frontend `src/environments/enviroments.ts`

```ts
export const environment = {
  baseUrl: 'http://localhost:5000/api'
};
```

En producción, cambia `baseUrl` al dominio real del backend (p. ej. `https://api.patronato.gob.ec/api`).

---

## 7. Instalación y ejecución

### 7.1 Backend

```bash
cd PATRONATOBACKEND
npm install            # instala dependencias
# Crear .env (ver sección 6.1)
# (Opcional) generar llaves institucionales:
node scripts/generarLlaveInstitucional.js
# Ejecutar migraciones SQL (ver sección 17)
npm run dev            # arranca con nodemon (recarga automática)
```

- Servidor en `http://localhost:5000`.
- Log de arranque: `Servidor GAD Junín corriendo en: http://localhost:5000` y `Conexión a la base de datos establecida correctamente.`

### 7.2 Frontend

```bash
cd webjuninFrontend
npm install
ng serve -o            # abre http://localhost:4200
```

### 7.3 Verificación rápida de que todo funciona

1. Backend levantado en `:5000`.
2. Frontend en `:4200`.
3. Crear una cuenta Administrador en BD (el login inicial suele requerir insertar manualmente el primer admin; ver sección 10.4).
4. Iniciar sesión en `http://localhost:4200/login`.
5. Verificar que el menú muestre las secciones del rol.

---

## 8. Base de datos

### 8.1 Conexión (`db/conexion.js`)

Se exporta una única instancia de Sequelize:

```js
new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
  host: DB_HOST,
  port: DB_PORT,          // 5433 por defecto
  dialect: 'postgres',
  logging: false
});
```

Al cargarse, ejecuta `sequelize.authenticate()`. Los modelos **no** se sincronizan automáticamente (sin `sequelize.sync()` en el arranque): el esquema se crea manualmente (SQL) o con las migraciones.

### 8.2 Tablas (resumen por dominio)

| Dominio | Tablas |
|---|---|
| Seguridad/Usuarios | `roles`, `cuentas`, `llaves_ecc`, `auditoria_crypto`, `asignaciones` |
| Pacientes | `pacientes`, `antecedentes_patologicos_personales`, `antecedentes_ginecos_obstreticos`, `familiares`, `antecedente_patologico_familiares`, `habitos`, `examen_fisicos`, `examen_organo_sistemas`, `examenes_complementarios`, `antecedentes_enfermedades` |
| Citas | `turnos`, `citas` |
| Clínico MG | `enfermedades`, `historias_clinicas_mg`, `contenido_cifrado_mg` |
| Clínico RF | `diagnosticos`, `tratamientos`, `historias_clinicas_rf`, `contenido_cifrado_rf` |
| Farmacia | `categoriamedicamentos`, `laboratorios`, `medicamentos`, `inventarios`, `adquisicions`, `detalle_adquisicions`, `entregas`, `detalle_entregas` |
| Financiero | `recaudaciones`, `egresos`, `parametros` |
| LOPDP | `incidentes_seguridad`, `solicitudes_arco` |

### 8.3 Columnas con cifrado (`*_enc` / hash)

| Tabla | Columna | Algoritmo |
|---|---|---|
| `pacientes` | `cedula_enc` | AES-256-GCM simétrico (`cifrarDatos` + `DATOS_PERSONALES_SECRET_KEY`) |
| `pacientes` | `cedula_hash` | HMAC-SHA256 índice ciego (`calcularIndiceCiego`) |
| `pacientes` | `telefono_enc`, `email_enc` | AES-256-GCM simétrico |
| `antecedentes_patologicos_personales` | `alergias_enc`, `traumas_enc` | AES-256-GCM simétrico |
| `recaudaciones` | `valor_enc` | AES-256-GCM simétrico |
| `citas` | `cedula` (criptograma) + `cedula_hash` | AES-256-GCM simétrico + HMAC |
| `historias_clinicas_mg` → `contenido_cifrado_mg` | `payload_clinico_mg` | **ECDH** + AES-256-GCM (llave institucional) |
| `historias_clinicas_rf` → `contenido_cifrado_rf` | `payload_clinico_rf` | **ECDH** + AES-256-GCM |

---

## 9. Esquema criptográfico (LOPDP)

Archivo clave: `PATRONATOBACKEND/utils/cryptoService.js`.

### 9.1 Confidencialidad — cifrado híbrido ECDH + AES-256-GCM

- Curva elíptica `prime256v1` (P-256).
- Se genera un par de llaves **efímero** por operación de cifrado.
- Se deriva un secreto compartido ECDH con la llave pública del destinatario (institucional).
- HKDF-SHA256 deriva una clave AES-256.
- El contenido se cifra con AES-256-GCM (autenticado).
- El paquete resultante es autocontenido: `{ v, alg, pubEfimera, iv, authTag, datos }` y **no incluye la llave privada**.
- Solo quien posee la llave privada institucional puede descifrar.

```js
const contenedor = CryptoService.cifrarConECDH(payload, obtenerLlavePublicaInstitucional());
const texto = CryptoService.descifrarConECDH(contenedor, obtenerLlavePrivadaInstitucional());
```

### 9.2 Integridad / autenticidad — firma ECDSA (SHA-256)

- Cada historia clínica se firma con la **llave privada del médico** (que viaja una sola vez desde el navegador al servidor al crear la historia; no se almacena).
- El **bloque firmado** (v2) cubre los metadatos + el hash del criptograma: `bloqueFirmaMG/RF()` en `utils/integridadHistoria.js`.
- La llave pública activa del médico se guarda en el propio registro (`llave_publica_pem`) para que la verificación siga funcionando si el médico rota su llave.

### 9.3 Índice ciego (búsquedas sobre campos cifrados)

AES-GCM usa IV aleatorio, por lo que el mismo texto nunca produce el mismo criptograma: **no se puede hacer `WHERE cedula_enc = X`**. Por eso existe `calcularIndiceCiego(texto, clave)`:

```js
// Determinista, no reversible
CryptoService.calcularIndiceCiego('1312345678', DATOS_PERSONALES_SECRET_KEY) // -> hex HMAC-SHA256
```

Se usa para buscar por cédula en `pacientes` y `citas` sin exponer el dato.

### 9.4 Funciones públicas de `CryptoService`

| Función | Propósito |
|---|---|
| `generarClavesECC()` | Genera par de llaves ECC (PEM) |
| `firmarHistoriaClinica(datos, llavePrivadaPem)` | Firma ECDSA-SHA256 |
| `verificarFirma(datos, firmaHex, llavePublicaPem)` | Verifica firma |
| `calcularHashSHA256(texto)` | Hash de integridad |
| `cifrarConECDH(textoPlano, llavePublicaPem)` | Cifrado híbrido institucional |
| `descifrarConECDH(paqueteJson, llavePrivadaPem)` | Descifrado con llave institucional |
| `cifrarDatos(textoPlano, claveSecreta)` | Cifrado simétrico de campos sueltos |
| `descifrarDatos(paqueteCifrado, claveSecreta)` | Descifrado simétrico |
| `calcularIndiceCiego(texto, claveSecreta)` | HMAC determinista para búsqueda |
| `benchmark()` | Métrica de rendimiento (100 cifrados) |

### 9.5 Llaves institucionales (`utils/institutionalKeys.js`)

- `obtenerLlavePublicaInstitucional()` / `obtenerLlavePrivadaInstitucional()` leen los PEM desde las rutas del `.env`.
- La **privada nunca** se guarda en BD ni se expone por API; solo existe en el servidor.
- Generación: `node scripts/generarLlaveInstitucional.js` (rechaza sobrescribir la privada).

---

## 10. Autenticación y autorización

### 10.1 Middlewares (backend)

| Archivo | Función | Comportamiento |
|---|---|---|
| `middleware/auth.js` | `verificarToken` | Lee `Authorization: Bearer <token>`. Si existe `ECC_PUBLIC_KEY_PATH` verifica con ES256, si no con HS256 + `JWT_SECRET`. Inyecta el payload en `req.user`. 401 si falta, 403 si inválido/expirado. Previene *algorithm confusion*. |
| `middleware/verificarRol.js` | `verificarRol(rolesPermitidos)` | Factory. Tras `verificarToken`, consulta `RolModel` por `req.user.id_rol` y exige que el nombre coincida **exactamente** con la lista. 403 si no. |
| `middleware/verificarAdmin.js` | `verificarAdmin` | Igual que `verificarRol(['Administrador'])`, buscando el rol por nombre en cada petición. |

> **Importante:** `verificarRol` **no** agrega "Administrador" automáticamente. Por diseño LOPDP el Admin solo accede a lo que esté listado explícitamente en la ruta.

### 10.2 JWT

- Login: `POST /api/cuentas/login` → `{ correo, password }`.
- Respuesta con `code: '201'`, `token`, y datos del usuario con `role.rol`.
- El payload JWT contiene `id_cuenta`, `id_rol`, correo, etc.
- Expiración e algoritmo dependen de la configuración del servidor.

### 10.3 Roles del sistema

| Rol | Alcance |
|---|---|
| `Administrador` | Configuración: cuentas, roles, catálogos, turnos, parámetros, auditoría, LOPDP, reportes |
| `Secretaría` | Pacientes, citas, registro de historia clínica, recaudación, egresos, reportes |
| `Medicina General` | Citas, historias MG, recetas, reportes |
| `Rehabilitación Física` | Citas, historias RF, reportes |
| `Farmacia` | Medicamentos, inventario, adquisiciones, entregas |

### 10.4 Primer acceso (crear el primer Administrador)

No hay script de seed automático. Para el primer usuario, inserta directamente en PostgreSQL:

```sql
-- Hash de una contraseña con bcrypt (o crea el usuario vía un endpoint admin existente)
INSERT INTO cuentas (nombres, correo, password, id_rol, estado)
VALUES ('Administrador', 'admin@patronato.gob.ec', '<hash-bcrypt>', (SELECT id_rol FROM roles WHERE rol='Administrador'), true);
```

> Alternativa de desarrollo: registra temporalmente por código o usa un script local. En producción hazlo una sola vez y con contraseña segura.

---

## 11. Módulos funcionales

### 11.1 Gestión de citas
- Flujo: Secretaría agenda (`agendar-cita`), médico ve su cola del día (`citas-medico-mg` / `citas-medico-rf`), valida turnos disponibles (`validar-hora`, `validar-hora-user`), confirma estado.
- `CitaController.store` busca al paciente por cédula (índice ciego), calcula la edad y actualiza la del paciente.
- **Cifrado:** la cédula se guarda cifrada (criptograma en `cedula`, índice ciego en `cedula_hash`).

### 11.2 Historias clínicas (MG y RF)
- **Creación:** el médico sube su llave privada `.pem` en el navegador; el backend cifra el payload con la llave institucional (ECDH), calcula hash SHA-256 y firma ECDSA.
- **Lectura:** `obtenerHistoria` / `show` descifran con la llave privada institucional y devuelven `datos_sensibles`.
- **RBAC de lectura:** mismo especialista, colega de la misma especialidad, administrador, o médico con **asignación de reemplazo** vigente (`asignaciones`).
- **Verificación forense:** `verificarIntegridad` (hash + firma) y `verificarTodas` (auditoría masiva + comprobación de descifrabilidad).

### 11.3 Pacientes
- CRUD completo con campos cifrados (cédula, teléfono, correo).
- **Consentimiento LOPDP** obligatorio: `consentimiento_datos`, `fecha_consentimiento`, `consentimiento_registrado_por`.
- `descifrarPaciente(pacienteJSON)` es una función exportada y reutilizada en todos los listados para no exponer criptogramas crudos al frontend.

### 11.4 Farmacia
- Catálogo (medicamentos, categorías, laboratorios), inventario, adquisiciones, entregas (recetas) y despacho.
- Las recetas de MG crean automáticamente una `Entrega`.

### 11.5 Recaudación y egresos
- `recaudaciones` guarda el valor cifrado (`valor_enc`) y referencia rol, cuenta y paciente.
- `egresos` registra salidas financieras.

### 11.6 Reportes
- Validadores previos (`/reportes/...`, responden JSON `{ result, code }`) y generadores PDF reales (stream binario).

### 11.7 LOPDP
- `incidentes_seguridad`: registro de vulneraciones.
- `solicitudes_arco`: derechos ARCO+ con estados (Pendiente / Resuelta).
- `avisoPrivacidad`: PDF del aviso de privacidad y consentimiento por paciente.

### 11.8 Historial completo + impresión (médicos)
- `GET /HistorialCompleto/:id_paciente` genera un PDF con TODAS las consultas MG + RF del paciente (descifradas con la llave institucional).
- El frontend lo usa desde `historial-consultas-mg/rf` (diálogo de expediente) y desde `historia-clinica-mg/rf` (botón "Imprimir Historial").

---

## 12. API — Endpoints completos

Todos los endpoints están definidos en `PATRONATOBACKEND/Routes/api.js` y montados bajo `/api`. A menos que se indique, exigen `Authorization: Bearer <JWT>`.

### 12.1 Conjuntos de roles reutilizables

```js
ROLES_CLINICOS   = ['Secretaría', 'Medicina General', 'Rehabilitación Física']
ROLES_REPORTES   = ['Administrador', 'Secretaría', 'Medicina General', 'Rehabilitación Física']
ROLES_FINANCIEROS= ['Administrador', 'Secretaría']
ROLES_RECETA     = ['Administrador', 'Secretaría', 'Medicina General', 'Rehabilitación Física', 'Farmacia']
```

### 12.2 Autenticación y cuentas

| Verbo | Ruta | Acceso |
|---|---|---|
| POST | `/cuentas/login` | Público (rate-limit 10/15min) |
| GET | `/cuentas/validar/:correo` | Admin |
| GET | `/cuentas/rol/:id_rol` | Admin |
| GET | `/cuentas` | Admin |
| GET | `/cuentas/:id` | Admin |
| POST | `/cuentas` | Admin |
| POST | `/cuentas/:id/regenerar-llave` | Admin |
| PUT | `/cuentas/mi-password` | Autenticado (propia cuenta) |
| PUT | `/cuentas/:id` | Admin |
| PUT | `/cuentas/:id/resetear-password` | Admin |
| DELETE | `/cuentas/:id` | Admin |

### 12.3 Roles

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/roles` | Autenticado |
| POST | `/roles` | Admin |
| GET | `/roles/:id` | Autenticado |
| PUT | `/roles/:id` | Admin |
| DELETE | `/roles/:id` | Admin |
| GET | `/roles/especialidad/:especialidad` | Autenticado |
| GET | `/roles/medicos/atencion` | Autenticado |

### 12.4 Pacientes

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/pacientes` | Clínicos |
| POST | `/pacientes` | Secretaría |
| GET | `/pacientes/:id` | Clínicos |
| PUT | `/pacientes/:id` | Secretaría |
| DELETE | `/pacientes/:id` | Secretaría |
| GET | `/pacientes/cedula/:cedula` | Autenticado (utilidad admin) |
| GET | `/pacientes/filtro/fecha/:fecha` | Clínicos |
| GET | `/pacientes/atender/:cedula` | Clínicos |

### 12.5 Citas

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/citas/validar/:especialidad/:fechaActual` | Clínicos |
| GET | `/citas/validar-hora/:fecha/:tipo` | Clínicos |
| GET | `/citas/validar-hora-user/:fecha/:tipo` | Clínicos |
| GET | `/citas/validar-existente/:cedula/:fechaActual` | Clínicos |
| GET | `/citas/buscar-paciente/:ced` | Clínicos |
| PUT | `/citas/actualizar-estado/:cedula` | Clínicos |
| GET | `/citas` | Clínicos |
| POST | `/citas` | Clínicos |
| GET | `/citas/:id` | Clínicos |
| PUT | `/citas/:id` | Clínicos |
| DELETE | `/citas/:id` | Clínicos |

### 12.6 Turnos

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/turnos` | Autenticado |
| POST | `/turnos` | Admin |
| GET | `/turnos/:id` | Autenticado |
| PUT | `/turnos/:id` | Admin |
| DELETE | `/turnos/:id` | Admin |

### 12.7 Historias clínicas MG

| Verbo | Ruta | Acceso |
|---|---|---|
| POST | `/mg/historias` | Medicina General |
| GET | `/mg/historias/verificar-todas` | Admin |
| GET | `/mg/historias/verificar/:id` | Medicina General |
| GET | `/mg/historias/:id` | Medicina General |
| GET | `/mg/pacientes/consultas/:id` | Medicina General, Administrador |
| GET | `/mg/historias/rango/:fechaInicial/:fechaFinal` | Medicina General |
| GET | `/mg/estadisticas/:fechaInicial/:fechaFinal/:especialidad` | Medicina General |

### 12.8 Historias clínicas RF

| Verbo | Ruta | Acceso |
|---|---|---|
| POST | `/rf/historias` | Rehabilitación Física |
| GET | `/rf/historias/verificar-todas` | Admin |
| GET | `/rf/historias/verificar/:id` | Rehabilitación Física |
| GET | `/rf/historias/:id` | Rehabilitación Física |
| GET | `/rf/pacientes/consultas/:id` | Rehabilitación Física, Administrador |
| GET | `/rf/historias/rango/:fechaInicial/:fechaFinal` | Rehabilitación Física |
| GET | `/rf/estadisticas/:fechaInicial/:fechaFinal/:especialidad` | Rehabilitación Física |

### 12.9 Catálogos clínicos y antecedentes

| Verbo | Ruta | Acceso |
|---|---|---|
| GET/POST/PUT/DELETE | `/clinico/diagnostico...` | Lectura autenticada; escritura Admin |
| GET/POST/PUT/DELETE | `/clinico/enfermedad...` | Lectura autenticada; escritura Admin |
| GET/POST/PUT/DELETE | `/clinico/egreso...` | Financieros / Secretaría |
| GET | `/clinico/examenes-complementarios...` | Clínicos |
| POST/PUT/DELETE | `/clinico/examenes-complementarios...` | Clínicos |
| GET | `/clinico/examen-fisico...` | Clínicos |
| POST/PUT/DELETE | `/clinico/examen-fisico...` | Secretaría |
| GET | `/clinico/examen-organo-sistema...` | Clínicos |
| POST/PUT/DELETE | `/clinico/examen-organo-sistema...` | Secretaría |
| POST | `/antecedentes/enfermedad` | Clínicos |
| GET/PUT/DELETE | `/antecedentes/enfermedad/:id` | Clínicos |
| POST | `/antecedentes/patologico-familiar` | Secretaría |
| POST | `/antecedentes/familiar-nuevo` | Secretaría |
| GET | `/antecedentes/familiares-paciente/:id_paciente` | Clínicos |
| GET | `/antecedentes/patologico-familiar/:id` | Clínicos |
| DELETE | `/antecedentes/patologico-familiar/:id_familiar/:id_paciente` | Secretaría |
| GET | `/antecedentes/gineco-obstetrico...` | Clínicos |
| POST/PUT/DELETE | `/antecedentes/gineco-obstetrico...` | Secretaría |
| GET | `/antecedentes/patologico-personal...` | Clínicos |
| POST/PUT/DELETE | `/antecedentes/patologico-personal...` | Secretaría |
| GET | `/pacientes/habito...` | Clínicos |
| POST/PUT/DELETE | `/pacientes/habito...` | Secretaría |
| GET | `/pacientes/familia...` | Clínicos |
| POST/PUT/DELETE | `/pacientes/familia...` | Secretaría |

### 12.10 Farmacia, inventario y entregas

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/farmacia/categorias` | Farmacia |
| GET | `/farmacia/laboratorios` | Farmacia |
| POST | `/farmacia/laboratorios` | Farmacia |
| GET | `/farmacia/medicamentos` | Farmacia + Clínicos |
| POST | `/farmacia/medicamentos` | Farmacia |
| GET | `/farmacia/entregas/entregadas` | Farmacia |
| GET | `/farmacia/entregas/recientes-u10` | Farmacia |
| PUT | `/farmacia/entregas/factura/:id` | Farmacia |
| PUT | `/farmacia/entregas/despachar/:id` | Farmacia |
| GET/POST | `/farmacia/entregas` | Farmacia (POST también MG) |
| GET | `/farmacia/entregas/:id` | Farmacia |
| GET | `/farmacia/detalle-entrega/por-entrega/:id` | Farmacia |
| GET | `/farmacia/detalle-entrega/medicamentos/:id_entrega` | Farmacia |
| POST | `/farmacia/detalle-entrega/sin-registro` | Farmacia, MG |
| PUT | `/farmacia/detalle-entrega/inventario/:id` | Farmacia |
| GET | `/farmacia/detalle-entrega` | Farmacia |
| POST | `/farmacia/detalle-entrega` | Farmacia, MG |
| GET | `/adquisiciones` / `/detalle-adquisicion` | Farmacia |
| POST | `/adquisiciones` / `/detalle-adquisicion` | Farmacia |
| GET | `/inventario` | Farmacia |
| POST | `/inventario` | Farmacia |
| GET | `/inventario/:id` | Farmacia |
| DELETE | `/inventario/:id` | Farmacia |
| PUT | `/actualizarexistencia/:id` | Farmacia |
| PUT | `/subtract-inventory/:id` | Farmacia |
| PUT | `/medicamentodesechado/:id` | Farmacia |

### 12.11 Parámetros, recaudación y tratamientos

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/parametros` | Autenticado |
| POST | `/parametros` | Admin |
| GET | `/parametros/:id` | Autenticado |
| PUT | `/parametros/:id` | Admin |
| DELETE | `/parametros/:id` | Admin |
| PUT | `/parametros/estado/:id` | Admin |
| GET | `/parametros/data/mgv1` `/mgv2` `/rfv1` `/rfv2` | Autenticado |
| GET | `/parametros/data/nombredoc` `/stockmin` `/diasexp` | Autenticado |
| GET | `/recaudaciones` | Financieros |
| POST | `/recaudaciones` | Secretaría, MG, RF |
| GET | `/recaudaciones/:id_recaudacion` | Financieros |
| DELETE | `/recaudaciones/:id_recaudacion` | Secretaría |
| GET | `/tratamientos` | Autenticado |
| POST | `/tratamientos` | RF, Admin |
| GET | `/tratamientos/:id` | Autenticado |
| PUT | `/tratamientos/:id` | Admin |
| DELETE | `/tratamientos/:id` | Admin |

### 12.12 Reportes — validación (JSON)

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/reportes/pacientes/anual/:year` | Reportes |
| GET | `/reportes/pacientes/mensual/:mes/:year` | Reportes |
| GET | `/reportes/morbilidad/:mes/:year` | Reportes |
| GET | `/reportes/morbilidad/rf/:mes/:year` | Reportes |
| GET | `/reportes/diario/mg/:fecha` | Reportes |
| GET | `/reportes/diario/rf/:fecha` | Reportes |
| GET | `/reportes/consolidado/mg/:mes/:year` | Reportes |
| GET | `/reportes/consolidado/rf/:mes/:year` | Reportes |
| GET | `/reportes/lugar/mg/:lugar/:desde/:hasta` | Reportes |
| GET | `/reportes/lugar/rf/:lugar/:desde/:hasta` | Reportes |
| GET | `/reportes/recaudacion/diario/mg/:fecha/:id` | Financieros |
| GET | `/reportes/recaudacion/diario/rf/:fecha/:id` | Financieros |
| GET | `/reportes/recaudacion/mensual/:mes/:year` | Financieros |
| GET | `/reportes/recetapdf/:id_entrega` | Receta |

### 12.13 Reportes — generación PDF

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/ReportePacientesAnual/:year` | Reportes |
| GET | `/ReportePacientesMensual/:mes/:year` | Reportes |
| GET | `/MorbilidadMedicinaGeneral/:mes/:year` | Reportes |
| GET | `/MorbilidadTerapia/:mes/:year` | Reportes |
| GET | `/RegistroDiarioMedicina/:fecha` | Reportes |
| GET | `/RegistroDiarioFisica/:fecha` | Reportes |
| GET | `/ConsolidadoMensualMedicinaGeneral/:mes/:year` | Reportes |
| GET | `/ConsolidadoMensualTerapia/:mes/:year` | Reportes |
| GET | `/LugarAtencionMedicinaGeneral/:lugar/:desde/:hasta` | Reportes |
| GET | `/LugarAtencionRehabilitacionFisica/:lugar/:desde/:hasta` | Reportes |
| GET | `/RecaudacionDiarioMedicinaGeneral/:fecha/:id` | Financieros |
| GET | `/RecaudacionDiarioTerapia/:fecha/:id` | Financieros |
| GET | `/RecaudacionMensual/:mes/:year` | Financieros |
| GET | `/Receta/:color/:nombre/:peso/:talla/:ta/:edad/:fecha/:rp/:pres` | Receta |
| GET | `/recetapdf/:id_entrega` | Receta |
| GET | `/recetafinal/:id_entrega` | Receta |
| GET | `/reportes/aviso-privacidad/:id_paciente` | Receta |
| GET | `/HistorialCompleto/:id_paciente` | MG, RF, Admin |

### 12.14 LOPDP

| Verbo | Ruta | Acceso |
|---|---|---|
| GET | `/incidentes-seguridad` | Admin |
| POST | `/incidentes-seguridad` | Admin |
| PUT | `/incidentes-seguridad/:id` | Admin |
| GET | `/solicitudes-arco` | Secretaría, Admin |
| POST | `/solicitudes-arco` | Secretaría |
| PUT | `/solicitudes-arco/:id` | Secretaría, Admin |

### 12.15 Archivos (definidos en `app.js`)

| Verbo | Ruta | Acceso |
|---|---|---|
| POST | `/api/upload` | Autenticado + Multer (1 archivo, ≤10MB, jpg/png/pdf) |
| GET | `/api/files/:filename` | Autenticado (path saneado con `path.basename`) |

---

## 13. Modelos y asociaciones

### 13.1 Convención de nombres

- **Modelo ↔ Tabla:** el modelo puede apuntar a una tabla con nombre distinto (p. ej. `MedicoModel` → tabla `cuentas`).
- **Alias de asociación** definido con `as:` — imprescindible usarlo en los `include` de Sequelize.

### 13.2 Mapa modelo → tabla SQL

| Modelo | Tabla |
|---|---|
| RolModel | `roles` |
| MedicoModel (alias CuentaModel) | `cuentas` |
| TurnoModel | `turnos` |
| CitaModel | `citas` |
| PacienteModel | `pacientes` |
| AntecedenteGinecoModel | `antecedentes_ginecos_obstreticos` |
| AntecedentePatologicoPersonalModel | `antecedentes_patologicos_personales` |
| FamiliarModel | `familiares` |
| HabitoModel | `habitos` |
| ExamenFisicoModel | `examen_fisicos` |
| ExamenOrganoSistemaModel | `examen_organo_sistemas` |
| ExamenComplementarioModel | `examenes_complementarios` |
| AntecedentePatologicoFamiliarModel | `antecedente_patologico_familiares` |
| DiagnosticoModel | `diagnosticos` |
| TratamientoModel | `tratamientos` |
| HistoriaClinicaMGModel | `historias_clinicas_mg` |
| ContenidoCifradoMGModel | `contenido_cifrado_mg` |
| HistoriaClinicaRFModel | `historias_clinicas_rf` |
| ContenidoCifradoRFModel | `contenido_cifrado_rf` |
| CategoriaMedicamentoModel | `categoriamedicamentos` |
| LaboratorioModel | `laboratorios` |
| MedicamentoModel | `medicamentos` |
| InventarioModel | `inventarios` |
| AdquisicionModel | `adquisicions` |
| DetalleAdquisicionModel | `detalle_adquisicions` |
| EntregaModel | `entregas` |
| DetalleEntregaModel | `detalle_entregas` |
| RecaudacionModel | `recaudaciones` |
| EgresoModel | `egresos` |
| ParametroModel | `parametros` |
| AuditoriaCryptoModel | `auditoria_crypto` |
| LlaveEccModel | `llaves_ecc` |
| AntecedenteEnfermedadModel | `antecedentes_enfermedades` |
| EnfermedadModel | `enfermedades` |
| AsignacionModel | `asignaciones` |
| IncidenteSeguridadModel | `incidentes_seguridad` |
| SolicitudArcoModel | `solicitudes_arco` |

### 13.3 Asociaciones clave (definidas en `Models/index.js`)

```js
// Criptográficas 1:1
HistoriaClinicaMGModel.hasOne(ContenidoCifradoMGModel, { foreignKey: 'id_historia_mg', as: 'contenidoCifrado' });
HistoriaClinicaRFModel.hasOne(ContenidoCifradoRFModel, { foreignKey: 'id_rf', as: 'contenidoCifradoRF' });

// Sistema
RolModel.hasMany(MedicoModel, { foreignKey: 'id_rol', as: 'cuentas' });
RolModel.hasMany(TurnoModel, { foreignKey: 'id_rol', as: 'turnos' });
TurnoModel.hasMany(CitaModel, { foreignKey: 'id_turno', as: 'citas' });
CitaModel.belongsTo(TurnoModel, { foreignKey: 'id_turno', as: 'turno' });

// Paciente -> bloques 1:1
PacienteModel.belongsTo(AntecedentePatologicoPersonalModel, { foreignKey: 'id_patologico', as: 'antecedentes_patologicos_personales' });
PacienteModel.belongsTo(ExamenFisicoModel,    { foreignKey: 'id_e_fisico', as: 'examen_fisicos' });
PacienteModel.belongsTo(ExamenOrganoSistemaModel, { foreignKey: 'id_e_organo_sistema', as: 'examen_organo_sistemas' });
PacienteModel.belongsTo(ExamenComplementarioModel,{ foreignKey: 'id_e_complementario', as: 'examene_complementarios' });
PacienteModel.belongsTo(HabitoModel,          { foreignKey: 'id_habito', as: 'habitos' });

// Paciente <-> Familiar (many-to-many vía tabla puente)
PacienteModel.belongsToMany(FamiliarModel, { through: AntecedentePatologicoFamiliarModel, foreignKey: 'id_paciente', otherKey: 'id_familiar', as: 'familiares' });

// Historias
PacienteModel.hasMany(HistoriaClinicaMGModel, { foreignKey: 'id_paciente', as: 'historias_clinicas_mg' });
HistoriaClinicaMGModel.belongsTo(PacienteModel, { foreignKey: 'id_paciente', as: 'paciente' });
HistoriaClinicaMGModel.belongsTo(EnfermedadModel, { foreignKey: 'id_enfermedad', as: 'enfermedad' });
HistoriaClinicaMGModel.belongsTo(MedicoModel, { foreignKey: 'id_cuenta_auditoria', as: 'medico' });
HistoriaClinicaRFModel.belongsTo(TratamientoModel, { foreignKey: 'id_tratamiento', as: 'tratamientos' });
HistoriaClinicaRFModel.belongsTo(DiagnosticoModel, { foreignKey: 'id_diagnostico', as: 'diagnostico' });
```

---

## 14. Frontend — Rutas, componentes y servicios

### 14.1 Gestión de sesión y token

- **`middleware/auth.service.ts`:** `isLoggedIn()`, `getToken()`, `login(token, usuario)`, `logout()`, `getUsuario()`, `getRol()`.
  - `localStorage`: clave `token` (JWT), clave `usuario` (JSON `UsuarioSesion`).
- **`middleware/auth.interceptor.ts`:** agrega `Authorization: Bearer <token>` a cada petición HTTP. Registrado en `app.config.ts` con `HTTP_INTERCEPTORS`.
- **Login:** `components/auth/login/login.component.ts` hace `POST {baseUrl}/cuentas/login` y, si `code === '201'`, guarda la sesión y navega a `/`.

### 14.2 Guards de ruta

| Guard | Uso |
|---|---|
| `authGuard` | Todo el árbol bajo el layout; redirige a `/login` si no hay sesión |
| `adminGuard` | Rol exacto `Administrador`; redirige a `/` |
| `especialidadGuard(roles[])` | Lista exacta de roles; redirige a `/acceso-denegado` |

### 14.3 Rutas principales (`app.routes.ts`)

| Ruta | Componente | Guard |
|---|---|---|
| `/` | HomeComponent | authGuard |
| `/login` | LoginComponent | pública |
| `/acceso-denegado` | AccesoDenegadoComponent | pública |
| `/cuentas`, `/roles` | CuentasComponent, RolesComponent | adminGuard |
| `/pacientes` | PacientesComponent | Secretaría, MG, RF |
| `/agregar-paciente` | AgregarPacienteComponent | Secretaría |
| `/registro-antecedentes` | RegistroAntecedentesComponent | Secretaría |
| `/registrar-historia-clinica` | RegistrarHistoriaClinicaComponent | Secretaría |
| `/agendar-cita`, `/mostrar-citas` | AgendarCitaComponent, MostrarCitasComponent | Secretaría, MG, RF |
| `/citas` | CitasComponent | Secretaría, MG, RF |
| `/citas-medico-mg` | CitasMedicoMgComponent | MG |
| `/citas-medico-rf` | CitasMedicoRfComponent | RF |
| `/historial-consultas-mg` | HistorialConsultasMgComponent | MG |
| `/historial-consultas-rf` | HistorialConsultasRfComponent | RF |
| `/reportes-medico-mg` / `-rf` | ReportesMedicoMg/RfComponent | MG / RF |
| `/historia-clinica-mg` | HistoriaClinicaMGComponent | MG |
| `/historia-clinica-rf` | HistoriaClinicaRFComponent | RF |
| `/historial-completo` | HistorialCompletoComponent | adminGuard |
| `/horarios`, `/parametros` | HorariosComponent, ParametrosComponent | adminGuard |
| `/incidentes-seguridad` | IncidentesSeguridadComponent | adminGuard |
| `/auditoria-integridad` | AuditoriaIntegridadComponent | adminGuard |
| `/solicitudes-arco` | SolicitudesArcoComponent | Secretaría, Admin |
| `/farmacia/*` | HomeFarmacia, Medicamentos, Inventario, NuevaAdquisicion, Adquisiciones, Entregas | Farmacia |
| `/recaudacion`, `/egresos` | RecaudacionComponent, EgresosComponent | Secretaría |
| `/reportes` | ReportesComponent | adminGuard |
| `/catalogos-clinicos` | CatalogosClinicosComponent | adminGuard |
| `/laboratorio` | LaboratorioComponent | MG, RF |

### 14.4 Servicios HTTP (`layout/service/Patronato/`)

| Servicio | Endpoints principales |
|---|---|
| `CuentaService` | `/cuentas*`, `/roles`, `/upload` |
| `PacienteService` | `/pacientes*` |
| `CitaService` | `/citas*`, `/roles/medicos/atencion` |
| `TurnoService` | `/turnos` |
| `HistoriaClinicaMGService` | `/mg/*`, `/clinico/enfermedad` |
| `HistoriaClinicaRFService` | `/rf/*`, `/tratamientos`, `/clinico/diagnostico` |
| `AntecedentesService` | `/antecedentes/*`, `/pacientes/habito`, `/clinico/examen-*` |
| `CatalogoClinicoService` | `/clinico/enfermedad`, `/clinico/diagnostico` |
| `ExamenComplementarioService` | `/clinico/examenes-complementarios*` |
| `FarmaciaService` | `/farmacia/*`, `/inventario*` |
| `EntregaService` | `/farmacia/entregas*`, `/farmacia/detalle-entrega*` |
| `AdquisicionService` | `/adquisiciones`, `/detalle-adquisicion`, `/upload` |
| `RecaudacionService` | `/recaudaciones` |
| `EgresoService` | `/clinico/egreso` |
| `ParametroService` | `/parametros` |
| `LopdpService` | `/incidentes-seguridad`, `/solicitudes-arco` |
| `ReportesService` | Descarga PDFs como blob + `descargar(blob, nombre)` |
| `RolService` | `/roles` |

**Patrón de respuesta de la API:** `{ result: [...], code: '201' | '202' }`. Los servicios mapean `result` con `map()` y devuelven el array.

### 14.5 Menú por rol (`layout/viewsapp/menu/app.menu.component.ts`)

Coincidencia exacta de rol:

- **Administración** (Administrador): Cuentas, Roles, Catálogos Clínicos, Historial Clínico Completo, Turnos, Parámetros, Incidentes de Seguridad, Auditoría de Integridad, Solicitudes ARCO+.
- **Atención al Paciente** (Secretaría): Pacientes, Agregar Paciente, Registrar Historia Clínica, Agendar Cita, Mostrar Citas.
- **Medicina General**: Citas, Historial de consultas, Pacientes, Generar Reporte.
- **Rehabilitación Física**: Citas, Historial de consultas, Pacientes, Generar Reporte.
- **Farmacia**: Home, Nueva Adquisición, Medicamentos, Inventario, Adquisiciones, Recetas Entregadas.
- **Administración Financiera** (Secretaría): Recaudación, Egresos.
- **Reportes** (Administrador, Secretaría).

### 14.6 Archivos protegidos (imágenes)

`shared/directives/auth-img.directive.ts` descarga la imagen vía `GET {baseUrl}/files/{nombre}` con el interceptor (los `<img>` normales no envían el header Bearer).

---

## 15. Generación de PDF

- Librería: **PDFKit**.
- Helpers: `PATRONATOBACKEND/utils/pdfBuilder.js`.

```js
import { crearDocumentoConMembrete, dibujarTabla, nombreDelMes } from '../utils/pdfBuilder.js';

const doc = crearDocumentoConMembrete({ titulo: 'REPORTE X', orientacion: 'landscape', tamano: 'A4' });
res.setHeader('Content-Type', 'application/pdf');
res.setHeader('Content-Disposition', 'inline; filename=reporte.pdf');
doc.pipe(res);
// ... dibujar ...
doc.end();
```

| Helper | Descripción |
|---|---|
| `crearDocumentoConMembrete({titulo, orientacion, tamano})` | Documento A4 con logos GAD Junín y Patronato |
| `dibujarTabla(doc, {x, y, anchoColumnas, alturaFila, filas})` | Tabla simple; filas = arrays de `{texto, negrita, colspan, align, color}` |
| `dibujarCeldaRotada(doc, {...})` | Celda con texto rotado 270° |
| `dibujarCelda(doc, {...})` | Celda normal |
| `nombreDelMes(n)` | Nombre del mes en español (1-12) |
| `COLOR_VERDE` | `#1e5d10` (color institucional) |

**Flujo en el frontend:** los PDFs exigen Bearer, así que se descargan como **blob** con `ReportesService.abrirReporte(ruta)` y se abren/descargan con `descargar(blob, nombre)`.

---

## 16. Scripts y utilidades

### Backend (`PATRONATOBACKEND/scripts/`)

| Script | Comando | Qué hace |
|---|---|---|
| `generarLlaveInstitucional.js` | `node scripts/generarLlaveInstitucional.js` | Genera par ECC P-256 en `keys/` (rechaza sobrescribir la privada), imprime líneas para `.env` y recuerda registrar la pública en `llaves_ecc` |

### Scripts npm

| Script | Comando | Descripción |
|---|---|---|
| `dev` | `npm run dev` | Arranca con nodemon (recarga automática) |
| `test` | `npm test` | **Placeholder** (no hay suite de tests backend) |

> ⚠️ El archivo `migracion_citas_cifrado.sql` menciona `npm run migrar:citas` para el re-cifrado histórico, pero **ese script no existe** en `package.json`. Si se necesita, debe implementarse.

### Frontend

| Comando | Descripción |
|---|---|
| `npm start` / `ng serve` | Dev server en `:4200` |
| `ng build` | Compilación de producción → `dist/primeng-sakai` |
| `npm test` / `ng test` | Suite Karma/Jasmine (specs de guards/interceptor) |

### Utilidades

- `demo_ecdh.js` — demo autocontenida de cifrado ECDH + firma ECDSA. Ejecutar: `node demo_ecdh.js`.

---

## 17. Migraciones SQL

El esquema se gestiona con SQL manual (no hay migraciones Sequelize automáticas). Ambos archivos son **seguros de re-ejecutar** (`IF NOT EXISTS`).

### 17.1 `migracion_lopdp.sql`

```sql
-- 1. Consentimiento informado del paciente
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS consentimiento_datos BOOLEAN DEFAULT false;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS fecha_consentimiento DATE;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS consentimiento_registrado_por BIGINT;

-- 2. Incidentes de seguridad (LOPDP Art. 45-46)
CREATE TABLE IF NOT EXISTS incidentes_seguridad (...);

-- 3. Solicitudes ARCO+
CREATE TABLE IF NOT EXISTS solicitudes_arco (...);
```

### 17.2 `migracion_citas_cifrado.sql`

```sql
ALTER TABLE citas ADD COLUMN IF NOT EXISTS cedula_hash VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_citas_cedula_hash ON citas(cedula_hash);
CREATE INDEX IF NOT EXISTS idx_citas_fecha ON citas(fecha);
```

> **Nota sobre el histórico de citas:** las citas previas a la migración tienen la cédula en texto plano. El controlador (`descifrarCita`) detecta criptogramas (empiezan por IV hexadecimal de 24 chars) y deja intacto el texto plano. El re-cifrado del histórico requiere un script manual (no implementado).

**Ejecución:** usa `psql` o el cliente de PostgreSQL:

```bash
psql -h localhost -p 5433 -U postgres -d patronato-db -f migracion_lopdp.sql
psql -h localhost -p 5433 -U postgres -d patronato-db -f migracion_citas_cifrado.sql
```

---

## 18. Guía de pruebas

### 18.1 Pruebas de verificación (manuales)

#### Backend

```bash
cd PATRONATOBACKEND
node --check app.js                                   # sintaxis
node --check Controllers/CitaController.js            # etc. para cada controlador
node --check Routes/api.js
node demo_ecdh.js                                     # demo criptográfica
npm run dev                                           # arranque
```

Al arrancar debe aparecer:
```
Conexión a la base de datos establecida correctamente.
Servidor GAD Junín corriendo en: http://localhost:5000
```

#### Frontend

```bash
cd webjuninFrontend
npx tsc --noEmit -p tsconfig.app.json                 # chequeo de tipos
ng build                                              # compilación de producción
ng serve -o                                           # dev server
```

#### End-to-end mínimo

1. Crear el primer Administrador en BD (sección 10.4).
2. `POST /api/cuentas/login` → obtener `token`.
3. `GET /api/citas` con `Authorization: Bearer <token>` → `{ result: [...] }`.
4. En el frontend: iniciar sesión, verificar que el menú carga según el rol, registrar un paciente, agendar una cita, crear una historia clínica, generar un reporte PDF y un historial completo imprimible.

### 18.2 Verificación criptográfica

- **Cédula cifrada:** tras `POST /api/pacientes`, revisar en BD que `cedula_enc` no contenga la cédula en claro y que `cedula_hash` sea un hex de 64 caracteres.
- **Historia íntegra:** `GET /api/mg/historias/verificar/:id` debe responder `match: true`.
- **Auditoría masiva:** `GET /api/mg/historias/verificar-todas` debe reportar todas como "Íntegro".
- **PDF del historial:** `GET /api/HistorialCompleto/:id_paciente` debe devolver un PDF con membrete y las consultas MG + RF descifradas.

### 18.3 Suite de tests del frontend

```bash
ng test
```
Los specs existentes cubren `auth.service`, `auth.guard` y `auth.interceptor`.

> No existe suite de tests automatizados para el backend (solo `demo_ecdh.js`). Se recomienda incorporar pruebas de integración con el ORM y los controladores.

---

## 19. Solución de problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Error de conexión a la DB` al arrancar | PostgreSQL no corre o credenciales incorrectas | Verifica `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD` y que el puerto 5433 esté escuchando |
| `"No se pudo descifrar"` en historias | Llave institucional cambiada o archivos PEM faltantes | Verifica `keys/` y `ECC_INSTITUCIONAL_*` en `.env`; no regenerar la privada sin respaldo |
| Login responde 401/403 | Token inválido o expirado | Re-loguear; revisar `JWT_SECRET` |
| CORS bloqueado | Origen no permitido | Añade el origen a `CORS_ORIGIN` en `.env` |
| "Demasiadas peticiones" | Rate-limit (100/15min o 10/15min login) | Esperar a que venza la ventana |
| Frontend no llega a la API | `environment.baseUrl` apunta a otro host | Ajusta `src/environments/enviroments.ts` |
| No se crean tablas | No hay `sequelize.sync()` | Ejecutar migraciones SQL manualmente |
| Botón de PDF no abre | Ventana emergente bloqueada | El servicio `descargar()` genera un `<a download>` como respaldo |

---

## 20. Despliegue en producción

### Backend

1. `cd PATRONATOBACKEND && npm install --omit=dev`.
2. Configurar `.env` de producción (`NODE_ENV=production`, `PORT=5000` o 80/443, `CORS_ORIGIN=https://tu-dominio`, `SERVER_IP`).
3. Garantizar `keys/institucional_private.pem` con permisos restrictivos (600) y **respaldada**.
4. Ejecutar las migraciones SQL (sección 17).
5. Levantar con un gestor de procesos:

```bash
npm install -g pm2
pm2 start app.js --name patronato-api
pm2 save
```

### Frontend

```bash
cd webjuninFrontend
ng build --configuration production
# Copiar dist/primeng-sakai/ al servidor web (Nginx, Apache, etc.)
```

Ejemplo Nginx (SPA con fallback a `index.html`):

```nginx
server {
    listen 443 ssl;
    server_name app.patronato.gob.ec;
    root /var/www/patronato;        # dist/primeng-sakai
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Checklist de despliegue

- [ ] `.env` con secretos fuertes y no versionado.
- [ ] Llaves ECC institucionales respaldadas (una pérdida = historias ilegibles).
- [ ] Migraciones SQL aplicadas.
- [ ] Primer usuario Administrador creado.
- [ ] `CORS_ORIGIN` con el dominio real.
- [ ] HTTPS activo (SSL).
- [ ] `ng build` de producción desplegado con fallback SPA.
- [ ] Respaldos automatizados de la BD.

---

## 21. Notas de seguridad y buenas prácticas

1. **Nunca versionar** `.env`, `keys/`, `uploads/` (ya excluidos en `.gitignore`).
2. **No cambiar** `JWT_SECRET` ni `DATOS_PERSONALES_SECRET_KEY` una vez haya datos cifrados (haría los criptogramas ilegibles).
3. **La llave privada institucional** es el activo más crítico: solo vive en el servidor, con permisos `600`, y debe respaldarse.
4. **La llave privada del médico** viaja una sola vez al servidor al firmar una historia y **no se almacena**.
5. **RBAC estricto:** el Administrador no accede por defecto a datos clínicos/financieros (LOPDP). No añadir "Administrador" automáticamente en `verificarRol`; listarlo explícitamente por endpoint.
6. **Descifrado solo en servidor:** nunca exponer `*_enc` / `*_hash` al frontend; usar `descifrarPaciente` / `descifrarCita` antes de responder.
7. **Sanear rutas de archivos** con `path.basename` para evitar *path traversal*.
8. **Rate-limit** ya aplicado globalmente y sobre el login (anti fuerza bruta).
9. **Auditoría:** revisar periódicamente `auditoria_crypto` y ejecutar `verificar-todas` para detectar manipulaciones.
10. Al implementar **re-cifrado del histórico de citas**, hacerlo con la app detenida y con respaldo previo.

---

*Documento generado para el equipo de desarrollo del Sistema del Patronato del GAD Municipal del Cantón Junín.*
