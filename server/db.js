import pg from "pg"

const {Pool} = pg;

// Keep DATE columns as plain text like "2027-02-10" (avoids time zone shifts)
pg.types.setTypeParser(1082, (value) => value); 

const pool = new Pool ({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});

export default pool;
