// Builds a fresh, empty test database before the tests run:
// wipes it, creates the tables (schema.sql), then runs every migration in order.
import fs from "node:fs/promises";
import pool from "../db.js";

const databaseName = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).pathname.slice(1)
  : process.env.DB_NAME;

// Safety guard: this file DELETES everything, so it only ever runs on a database named ..._test
if (!databaseName?.endsWith("_test")) {
  console.error(`Refusing to reset "${databaseName}": the test database's name must end in _test.`);
  process.exit(1);
}

const migrationsFolder = new URL("../migrations/", import.meta.url);
const migrationFiles = (await fs.readdir(migrationsFolder)).filter((file) => file.endsWith(".sql")).sort();

await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await pool.query(await fs.readFile(new URL("../schema.sql", import.meta.url), "utf8"));
for (const file of migrationFiles) {
  await pool.query(await fs.readFile(new URL(file, migrationsFolder), "utf8"));
}

console.log(`Test database "${databaseName}" is ready (${migrationFiles.length} migrations).`);
await pool.end();