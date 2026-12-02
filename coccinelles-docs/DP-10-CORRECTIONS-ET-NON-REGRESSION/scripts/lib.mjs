// Bibliothèque commune des tests DP-07 (environnement isolé dp10-*)
import fs from 'fs';
import { execFileSync } from 'child_process';

export const API = 'http://localhost:3101';
export const MP  = 'http://localhost:18025';
export const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
export const MDP = fs.readFileSync(DIR + 'mdp.txt', 'utf8').trim(); // Mot de passe fictif (jamais écrit dans les documents)

const FICHIER_RES = DIR + 'resultats.json';
const FICHIER_ETAT = DIR + 'etat.json';
export const etat = fs.existsSync(FICHIER_ETAT) ? JSON.parse(fs.readFileSync(FICHIER_ETAT, 'utf8')) : {};
export const sauverEtat = () => fs.writeFileSync(FICHIER_ETAT, JSON.stringify(etat, null, 2));

// Masque tout ce qui ressemble à un secret avant d'écrire un extrait
export const masquer = (v) => {
  let s = typeof v === 'string' ? v : JSON.stringify(v);
  s = s.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT masqué>')
       .replace(/\b[a-f0-9]{64}\b/g, '<empreinte/clé masquée>')
       .replace(/sig=[a-f0-9]+/g, 'sig=<masquée>')
       .replace(/\$2[aby]\$\d+\$[./\w]{53}/g, '<hash masqué>')
       .split(MDP).join('<mot de passe fictif>');
  return s.length > 600 ? s.slice(0, 600) + '…' : s;
};

// Requête HTTP vers l'API de test
export const req = async (methode, chemin, { token, body, form, headers = {} } = {}) => {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let corps;
  if (form) corps = form;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; corps = JSON.stringify(body); }
  const r = await fetch(API + chemin, { method: methode, headers: h, body: corps });
  const texte = await r.text();
  let json = null; try { json = JSON.parse(texte); } catch { /* pas du JSON */ }
  return { status: r.status, json, texte, headers: Object.fromEntries(r.headers) };
};

// Enregistre un résultat de test
export const noter = (r) => {
  const tous = fs.existsSync(FICHIER_RES) ? JSON.parse(fs.readFileSync(FICHIER_RES, 'utf8')) : [];
  const ligne = { date: new Date().toISOString(), ...r, extrait: r.extrait !== undefined ? masquer(r.extrait) : undefined };
  const i = tous.findIndex(x => x.id === r.id && x.sous === r.sous);
  if (i >= 0) tous[i] = ligne; else tous.push(ligne);
  fs.writeFileSync(FICHIER_RES, JSON.stringify(tous, null, 2));
  console.log(`${r.statut.padEnd(5)} ${r.id}${r.sous ? '/' + r.sous : ''} — ${r.obtenu}`);
};

// Vérifie une condition et note OK / KO
export const verif = (id, sous, { commande, attendu, ok, obtenu, http, extrait }) =>
  noter({ id, sous, commande, attendu, obtenu, http, extrait, statut: ok ? 'OK' : 'KO' });

// SQL dans la base JETABLE dp10_test (conteneur dp10-mysql)
export const sql = (requete) => {
  try {
    return { ok: true, sortie: execFileSync('docker', ['exec', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '--default-character-set=utf8mb4', '-uroot', 'dp10_test', '-N', '-B', '-e', requete], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() };
  } catch (e) { return { ok: false, sortie: String(e.stderr || e.message).replace(/mysql: \[Warning\].*\n?/g, '').trim() }; }
};

// Commande Node exécutée DANS le conteneur de l'API de test (secrets restent dedans)
export const nodeApi = (code) => execFileSync('docker', ['exec', 'dp10-api', 'node', '-e', code], { encoding: 'utf8' }).trim();

// Mailpit : dernier code à 6 chiffres reçu par une adresse
const pause = (ms) => new Promise(r => setTimeout(r, ms));
export { pause };
export const dernierMail = async (adresse, apres = 0) => {
  for (let i = 0; i < 30; i++) {
    const l = await (await fetch(`${MP}/api/v1/messages?limit=200`)).json();
    const m = (l.messages || []).filter(x => x.To.some(t => t.Address === adresse) && new Date(x.Created).getTime() >= apres)
      .sort((a, b) => new Date(b.Created) - new Date(a.Created))[0];
    if (m) return await (await fetch(`${MP}/api/v1/message/${m.ID}`)).json();
    await pause(300);
  }
  return null;
};
export const codeRecu = async (adresse, apres) => {
  const m = await dernierMail(adresse, apres);
  return m ? (m.Text.match(/\b(\d{6})\b/) || [])[1] : null;
};

// Connexion complète (mot de passe + code 2FA lu dans Mailpit)
export const connecter = async (email, { confiance = false } = {}) => {
  const t0 = Date.now() - 1000;
  const l = await req('POST', '/api/auth/login', { body: { email, password: MDP } });
  if (l.status !== 200 || !l.json?.data?.jeton_2fa) return { etape: l };
  const code = await codeRecu(email, t0);
  const v = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code, faire_confiance: confiance } });
  return { etape: l, verif: v, session: v.json?.data };
};

// Petits PDF fictifs distincts (en-tête %PDF valide)
export const pdf = (n, taille = 0) => new Blob([`%PDF-1.4\n% document fictif de test n°${n} ${Date.now()}\n` + 'x'.repeat(taille) + '\n%%EOF\n'], { type: 'application/pdf' });
