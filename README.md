# Sistema web para la gestión inmutable de historias clínicas mediante cifrado asimétrico — GAD Junín

Trabajo de Integración Curricular — ESPAM MFL.
Autores: Vega Sahona Marco Antonio y Rosero Zambrano Jeremy Guillermo.

Sistema del Patronato del GAD Municipal del Cantón Junín: pacientes, citas, consultas de
Medicina General y Rehabilitación Física, farmacia, recaudación y cumplimiento de la LOPDP.
Cada consulta se guarda protegida (cifrada), firmada por el profesional y no puede modificarse.

## Contenido

| Carpeta | Qué es |
|---|---|
| `PATRONATOBACKEND/` | Servidor (Node.js + Express + Sequelize) |
| `webjuninFrontend/` | Aplicación web (Angular 17 + PrimeNG) |
| `base_de_datos/` | Base de datos PostgreSQL en SQL (estado inicial: 5 cuentas y 10 pacientes de demostración) |
| `MANUAL_PROGRAMADOR.md` | Manual técnico |

## Requisitos

- Node.js 18 o superior
- PostgreSQL 14 o superior

## Instalación

### 1. Base de datos

```bash
createdb -U postgres patronato-db
psql -U postgres -d patronato-db -f base_de_datos/patronato-db_desde_cero.sql
```

### 2. Servidor

```bash
cd PATRONATOBACKEND
npm install
cp .env.example .env        # completar los valores (ver los comentarios del archivo)
node scripts/generarLlaveInstitucional.js    # solo en una instalación nueva
npm start                   # queda en http://localhost:5000
```

### 3. Aplicación web

```bash
cd webjuninFrontend
npm install
npm start                   # queda en http://localhost:4200
```

Para producción: `npm run build` y publicar la carpeta `dist/` con HTTPS
(la firma en el navegador necesita una conexión segura).

## Importante sobre las claves

Por seguridad, este repositorio **no incluye** el archivo `.env`, la carpeta `keys/`
(llave institucional) ni `uploads/` (documentos de pacientes).

- Los datos de demostración de `base_de_datos/` (cédulas, teléfonos y consultas) están cifrados
  con las claves de la instalación original: solo se pueden leer con ese mismo `.env` y esa misma
  carpeta `keys/`, que el equipo entrega aparte y en persona al GAD.
- En una instalación nueva con claves nuevas, las cuentas sí funcionan, pero los datos cifrados de
  los pacientes de demostración aparecerán como «no se puede leer». En ese caso se registran pacientes nuevos.
- Las contraseñas de las cuentas de demostración se entregan aparte y **deben cambiarse** desde «Mi cuenta».

## Pruebas

```bash
cd PATRONATOBACKEND && npm test     # 28 pruebas
cd webjuninFrontend && npx ng test --watch=false   # 20 pruebas
```
