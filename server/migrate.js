import fs from "node:fs/promises";
import pool from "./db.js";

const MIGRATIONS_FOLDER = new URL("./migrations/", import.meta.url);

async function migrate() {
  // 1. A table that remembers which migrations have already run
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      run_at TIMESTAMP DEFAULT NOW()
    )
  `);

  const doneResult = await pool.query("SELECT name FROM schema_migrations");
  const done = new Set(doneResult.rows.map((row) => row.name));

  // 2. Every .sql file in the migrations folder, in name order
  const files = (await fs.readdir(MIGRATIONS_FOLDER))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  // 3. Run the ones that haven't run yet, each inside a transaction
  for (const file of files) {
    if (done.has(file)) {
      console.log(`✓ ${file} (already done)`);
      continue;
    }

    const sql = await fs.readFile(new URL(file, MIGRATIONS_FOLDER), "utf8");
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`→ ${file} applied`);
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`✗ ${file} failed: ${err.message}`);
      process.exitCode = 1;
      break;
    } finally {
      client.release();
    }
  }

  await pool.end();
}

migrate();