// Imported before anything of src/ that opens the database: the library then works on the
// browser tests' own database, and on none at all when there is not one. Never the .env's.
process.env.DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://none@127.0.0.1:1/no_database_given_test";
