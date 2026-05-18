const { initDB, getDB, save } = require('./database');

async function generate() {
  await initDB();
  const db = getDB();

  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function genCode() {
    let code = 'WEXIS-';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function insertKeys(count, plan) {
    let added = 0;
    for (let i = 0; i < count; i++) {
      const code = genCode();
      try { db.run("INSERT INTO keys (code, plan) VALUES (?, ?)", [code, plan]); added++; } catch {}
    }
    return added;
  }

  console.log('Generating 500 keys...\n');
  const k30 = insertKeys(200, '30');
  const k90 = insertKeys(200, '90');
  const kLt = insertKeys(100, 'lifetime');
  save();

  console.log(`  30 дней:   ${k30} ключей`);
  console.log(`  90 дней:   ${k90} ключей`);
  console.log(`  Навсегда:  ${kLt} ключей`);
  console.log(`\n  Всего: ${k30 + k90 + kLt}`);

  // Show samples
  const samples = db.exec("SELECT code, plan FROM keys LIMIT 15");
  if (samples.length) {
    console.log('\n  Примеры:');
    samples[0].values.forEach(v => console.log(`    ${v[0]}  (${v[1]})`));
  }
}

generate().catch(console.error);
