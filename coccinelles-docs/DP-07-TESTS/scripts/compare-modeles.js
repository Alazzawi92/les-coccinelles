// Script temporaire (lecture seule), copié dans /tmp du conteneur de test : modèles Sequelize ↔ colonnes réelles
const m = require('/app/src/models');
(async () => {
  const [cols] = await m.sequelize.query("SELECT TABLE_NAME t, COLUMN_NAME c, DATA_TYPE d, COLUMN_TYPE ct, IS_NULLABLE n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()");
  const base = {}; cols.forEach(r => { (base[r.t] ||= {})[r.c] = r; });
  const modeles = Object.values(m.sequelize.models); const out = []; let nb = 0;
  const map = { STRING: 'varchar', TEXT: ['text', 'longtext'], INTEGER: 'int', DATEONLY: 'date', DATE: 'datetime', BOOLEAN: 'tinyint', ENUM: 'enum', JSON: 'json', TIME: 'time', DECIMAL: 'decimal', TINYINT: 'tinyint', SMALLINT: 'smallint', CHAR: 'char' };
  for (const mod of modeles) {
    const t = mod.getTableName(); const tb = base[t] || {}; const attrs = mod.getAttributes();
    for (const [nom, a] of Object.entries(attrs)) {
      nb++; const col = tb[a.field || nom];
      if (!col) { out.push(`${t}.${nom} absent`); continue; }
      if (a.primaryKey) continue;
      if ((a.allowNull !== false) !== (col.n === 'YES') && !['created_at', 'updated_at'].includes(nom)) out.push(`${t}.${nom} NULL différent`);
      if (![].concat(map[a.type.key] || a.type.key).includes(col.d)) out.push(`${t}.${nom} type différent`);
      if (a.type.key === 'ENUM' && a.type.values.join(',') !== col.ct.replace(/^enum\(|\)$/g, '').replace(/'/g, '')) out.push(`${t}.${nom} ENUM différent`);
      if (['STRING', 'CHAR'].includes(a.type.key) && a.type._length && a.type._length !== Number((col.ct.match(/\((\d+)\)/) || [])[1])) out.push(`${t}.${nom} longueur différente`);
    }
    for (const c of Object.keys(tb)) if (!Object.values(attrs).some(a => a.field === c)) out.push(`${t}.${c} sans attribut`);
  }
  console.log('modeles', modeles.length, '| attributs', nb, '| tables sans modele :', Object.keys(base).filter(t => !modeles.some(x => x.getTableName() === t)).join(',') || 'aucune');
  console.log(out.length ? out.join('\n') : 'AUCUN ECART');
  await m.sequelize.close();
})().catch(e => { console.error(e.message); process.exit(1); });
