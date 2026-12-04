import { Sequelize } from "sequelize";
import dotenv from "dotenv";
import pg from "pg";

// Las columnas "timestamp without time zone" (auditoría, llaves, ARCO+,
// incidentes) se escriben en UTC desde Sequelize. Por defecto el driver las
// lee como hora local del servidor, y en Ecuador (UTC-5) la hora mostrada
// quedaba adelantada 5 horas. Se leen como UTC para que la hora sea correcta.
pg.types.setTypeParser(1114, (valor) => (valor === null ? null : new Date(valor.replace(' ', 'T') + 'Z')));


dotenv.config();

export const sequelize = new Sequelize(
  process.env.DB_NAME, 
  process.env.DB_USER, 
  process.env.DB_PASSWORD, 
  {
    host: process.env.DB_HOST,
    dialect: 'postgres',
    port: process.env.DB_PORT,
    logging: false, 
  }
);

sequelize.authenticate()
  .then(() => console.log('Conexión a PostgreSQL establecida con éxito.'))
  .catch(err => console.error('No se pudo conectar a la base de datos:', err));