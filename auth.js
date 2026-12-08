const crypto = require('crypto');
const {promisify} = require('util');
const scrypt = promisify(crypto.scrypt);
const params = {N: 16384, r: 8, p: 1};
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64, params);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
async function verifyPassword(password, encoded) {
  const parts = String(encoded).split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !/^[0-9a-f]{32}$/.test(parts[1]) || !/^[0-9a-f]{128}$/.test(parts[2])) return false;
  const expected = Buffer.from(parts[2], 'hex');
  const actual = await scrypt(password, Buffer.from(parts[1], 'hex'), 64, params);
  return crypto.timingSafeEqual(actual, expected);
}
module.exports = {hashPassword, verifyPassword};
