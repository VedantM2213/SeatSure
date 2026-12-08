import pg from "pg";

const { Pool } = pg;

// Keep DATE columns as plain text like "2027-02-10" (avoids time zone shifts)
pg.types.setTypeParser(1082, (value) => value);

// In production we get one DATABASE_URL; locally we use the separate DB_ settings
const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      }
);

export default pool;