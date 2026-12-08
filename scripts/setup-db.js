const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const {pool, options, name} = require('../db');
const places = ['Cuby','Etykieciarki','Gawroński','ISL lean-lift','Kompresory','Lantech','Melex','Mosca','Owijarki do palet cone','Owijarki do palet Optimum','Owijarki do palet strapex','Przekładnie przenośników układnicy','Przekładnie SEW','Przekładnie WN1','Przenośniki schaefer','Przewijarki kablowe','Ranpak','Shuttle cuby','Strapack','Sztaplarki/Desztaplarki','T-car','Układnica'];
(async () => {
 let conn;
 try {
  conn = await mysql.createConnection(options);
  try { await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); } catch (err) { if (err.code !== 'ER_DBACCESS_DENIED_ERROR' && err.code !== 'ER_ACCESS_DENIED_ERROR') throw err; console.log('Brak uprawnienia CREATE DATABASE; próba użycia istniejącej bazy.'); }
  await conn.query(`USE \`${name}\``);
  const sql = fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8');
  for (const statement of sql.split(';').map(x => x.trim()).filter(Boolean)) await conn.query(statement);
  for (const place of places) await conn.execute('INSERT IGNORE INTO usage_places (name) VALUES (?)', [place]);
  console.log('Baza i tabele gotowe. Lista miejsc użycia zawiera wartości ze zrzutu ekranu.');
 } catch (e) {console.error('Błąd przygotowania bazy:', e.message); process.exitCode = 1;}
 finally {if (conn) await conn.end(); await pool.end();}
})();
