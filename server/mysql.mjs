import { existsSync } from 'node:fs';
import { backup, DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';

const definitions = [
  ['accounts', ['id', 'phone', 'password', 'role', 'profile', 'joined', 'google_sub', 'email'], `
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT, phone VARCHAR(80) NOT NULL UNIQUE, password VARCHAR(180) NOT NULL,
    role VARCHAR(10) NOT NULL, profile TEXT NOT NULL, joined VARCHAR(32) NOT NULL,
    google_sub VARCHAR(255) COLLATE utf8mb4_bin UNIQUE, email VARCHAR(254)`],
  ['sessions', ['token', 'owner', 'expires'], `
    token CHAR(64) PRIMARY KEY, owner INT UNSIGNED NOT NULL, expires BIGINT NOT NULL,
    INDEX (expires), FOREIGN KEY (owner) REFERENCES accounts(id)`],
  ['listings', ['id', 'owner', 'status', 'image', 'image_type', 'details', 'created'], `
    id VARCHAR(24) PRIMARY KEY, owner INT UNSIGNED NOT NULL, status VARCHAR(12) NOT NULL,
    image MEDIUMBLOB NOT NULL, image_type VARCHAR(32) NOT NULL, details TEXT NOT NULL, created VARCHAR(32) NOT NULL,
    INDEX (status, created), FOREIGN KEY (owner) REFERENCES accounts(id)`],
  ['orders', ['id', 'listing', 'seller', 'buyer', 'status', 'details', 'created', 'delivered'], `
    id VARCHAR(12) PRIMARY KEY, listing VARCHAR(24) NOT NULL,
    seller INT UNSIGNED NOT NULL, buyer INT UNSIGNED NOT NULL, status VARCHAR(12) NOT NULL,
    details TEXT NOT NULL, created VARCHAR(32) NOT NULL, delivered VARCHAR(32),
    INDEX (seller, created), FOREIGN KEY (listing) REFERENCES listings(id),
    FOREIGN KEY (seller) REFERENCES accounts(id), FOREIGN KEY (buyer) REFERENCES accounts(id)`],
  ['catalog_orders', ['id', 'listing', 'buyer', 'status', 'details', 'created'], `
    id VARCHAR(12) PRIMARY KEY, listing VARCHAR(64) NOT NULL,
    buyer INT UNSIGNED NOT NULL, status VARCHAR(12) NOT NULL,
    details TEXT NOT NULL, created VARCHAR(32) NOT NULL,
    INDEX (buyer, created), FOREIGN KEY (buyer) REFERENCES accounts(id)`],
];

async function migrate(pool, file) {
  if (!file || !existsSync(file)) throw new Error('SQLite migration source is missing');
  const connection = await pool.getConnection();
  const key = 'karigar-sqlite-v1';
  let source;
  try {
    source = new DatabaseSync(file, { readOnly: true });
    await connection.query('CREATE TABLE IF NOT EXISTS app_migrations (id VARCHAR(64) PRIMARY KEY) ENGINE=InnoDB');
    const [[lock]] = await connection.execute('SELECT GET_LOCK(?, 30) AS acquired', [key]);
    if (lock.acquired !== 1) throw new Error('Could not lock the MySQL migration');
    const [completed] = await connection.execute('SELECT id FROM app_migrations WHERE id=?', [key]);
    if (completed.length) return;
    const snapshot = `${file}.pre-mysql-${Date.now()}.sqlite`;
    await backup(source, snapshot);
    console.log('SQLite backup complete:', snapshot);
    source.exec('BEGIN');
    await connection.beginTransaction();
    const counts = {};
    for (const [table, columns] of definitions) {
      const [existing] = await connection.query(`SELECT 1 FROM ${table} LIMIT 1`);
      if (existing.length) throw new Error('The MySQL migration requires an empty target');
      const statement = `INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`;
      counts[table] = 0;
      for (const row of source.prepare(`SELECT * FROM ${table}`).iterate()) {
        await connection.execute(statement, columns.map((column) => {
          const value = row[column];
          return value instanceof Uint8Array ? Buffer.from(value) : value ?? null;
        }));
        counts[table]++;
      }
    }
    await connection.execute('INSERT INTO app_migrations (id) VALUES (?)', [key]);
    await connection.commit();
    console.log('SQLite data migrated to MySQL:', JSON.stringify(counts));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    source?.close();
    // Destroying the dedicated connection also releases its advisory lock.
    connection.destroy();
  }
}

export function mysqlStorage(env) {
  const url = new URL(env.KARIGAR_MYSQL_URL);
  if (url.protocol !== 'mysql:' || !url.hostname || url.pathname.length < 2) throw new Error('Invalid MySQL connection URL');
  const pool = mysql.createPool({
    host: url.hostname, port: Number(url.port || 3306), database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    charset: 'utf8mb4', connectionLimit: 8, queueLimit: 40, connectTimeout: 10_000,
    ...(env.KARIGAR_MYSQL_TLS === '1' ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  let ready;
  async function bootstrap() {
    for (const [table, , definition] of definitions) {
      await pool.query(`CREATE TABLE IF NOT EXISTS ${table} (${definition}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    }
    if (env.KARIGAR_SQLITE_MIGRATE === '1') await migrate(pool, env.KARIGAR_DATABASE);
  }
  async function execute(sql, params) {
    ready ||= bootstrap().catch((error) => { ready = undefined; throw error; });
    await ready;
    const [result] = await pool.execute(sql, params);
    return result;
  }
  return {
    dialect: 'mysql',
    prepare(sql) {
      return {
        get: async (...params) => (await execute(sql, params))[0],
        all: (...params) => execute(sql, params),
        run: async (...params) => {
          try {
            return { changes: (await execute(sql, params)).affectedRows };
          } catch (error) {
            if (error.code === 'ER_DUP_ENTRY' && /^INSERT INTO (?:listings|orders) VALUES /i.test(sql)) return { changes: 0 };
            throw error;
          }
        },
      };
    },
  };
}
