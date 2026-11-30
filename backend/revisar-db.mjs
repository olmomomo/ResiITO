import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});

try {
  const resultado = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
  );

  console.log('TABLAS EN RAILWAY:');
  console.table(resultado.rows);
} catch (error) {
  console.error('ERROR:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
