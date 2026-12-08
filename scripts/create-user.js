const readline = require('readline');
const {pool} = require('../db');
const {hashPassword} = require('../auth');
function prompt(question) {const rl = readline.createInterface({input: process.stdin, output: process.stdout}); return new Promise(resolve => rl.question(question, value => {rl.close(); resolve(value.trim());}));}
async function hidden(question) {
 if (!process.stdin.isTTY) throw new Error('Uruchom polecenie w interaktywnym terminalu, aby bezpiecznie podać hasło.');
 process.stdout.write(question); process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
 return new Promise((resolve,reject) => {
  let result=''; const onData = c => {for(const ch of c){if(ch==='\u0003'){cleanup(); reject(new Error('Przerwano.')); return;} if(ch==='\r'||ch==='\n'){cleanup();process.stdout.write('\n');resolve(result);return;} if(ch==='\u007f'||ch==='\b')result=result.slice(0,-1);else if(ch>=' ')result+=ch;}};
  function cleanup(){process.stdin.removeListener('data',onData);process.stdin.setRawMode(false);process.stdin.pause()}
  process.stdin.on('data',onData);
 });
}
(async()=>{try{
 const email=(await prompt('Adres e-mail: ')).toLowerCase();
 const displayName=await prompt('Imię i nazwisko: ');
 const role=(await prompt('Rola (admin/editor/viewer): ')).toLowerCase();
 if(!/^[^\s@]{1,180}@[^\s@]{1,70}\.[^\s@]{2,}$/.test(email)||email.length>254||!displayName||displayName.length>150||!['admin','editor','viewer'].includes(role)) throw new Error('Nieprawidłowe dane użytkownika.');
 const pass=await hidden('Hasło (min. 12 znaków, nie jest wyświetlane): '); const confirm=await hidden('Powtórz hasło: ');
 if(pass.length<12||pass.length>256||pass!==confirm) throw new Error('Hasła są różne lub nie spełniają wymagań długości 12–256 znaków.');
 await pool.execute('INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)',[email,displayName,await hashPassword(pass),role]);
 console.log('Użytkownik utworzony.');
}catch(e){console.error('Nie udało się utworzyć użytkownika:',e.code==='ER_DUP_ENTRY'?'Taki adres e-mail już istnieje.':e.message);process.exitCode=1;}finally{await pool.end();}})();
