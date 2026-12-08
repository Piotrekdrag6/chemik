require('dotenv').config();
const mysql = require('mysql2/promise');
const name = process.env.DB_NAME || 'panel_produkty';
if (!/^[a-zA-Z0-9_]{1,64}$/.test(name)) throw new Error('DB_NAME może zawierać tylko litery ASCII, cyfry i podkreślenia (maks. 64 znaki).');
const options = {host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '', charset: 'utf8mb4'};
const pool = mysql.createPool({...options, database: name, waitForConnections: true, connectionLimit: 10, timezone: 'Z', decimalNumbers: true});
module.exports = {pool, options, name};
