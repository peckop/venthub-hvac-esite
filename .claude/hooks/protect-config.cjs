#!/usr/bin/env node
/**
 * PreToolUse hook — KALİTE AĞI (config-protection + içerik taraması).
 *
 * Bu bir KALİTE AĞI'dır, jail DEĞİL: Claude Bash ile aşabilir; gerçek sınır
 * kullanıcının commit incelemesidir. Amaç: kazara/dalgınlıkla kural ihlalini
 * yazım anında yüzeye çıkarmak.
 *
 * İKİ KATMAN:
 *  A) Lint/TS zorlayan config dosyalarını ajan-düzenlemesine kapatır (kuralı zayıflatma karşıtı):
 *     eslint.config.cjs · tsconfig*.json · .lintstagedrc.json.
 *  B) Kod dosyalarına yazılan içerikte VentHub'ın YASAK kalıplarını bloklar
 *     (twin/CONTEXT.md kaynaklı): any kestirmeleri, @ts-ignore ailesi, eslint-disable,
 *     raw_user_meta_data (auth), PCFSoftShadowMap (3D).
 *
 * KALDIRILDI (ECC GateGuard dersi + güvenlik bulgusu):
 *  - guard'ın KENDİNİ koruması (self-lock) → ters tepti, false-positive üretti.
 *  - ON/OFF toggle (guard.state) → fail-open idi.
 *  - .claude/settings.json kilidi → self-lock'un parçasıydı.
 *  Hook'u/ayarı düzeltmek artık serbest; sınır = kullanıcının commit incelemesi.
 *
 * stdin: { tool_name, tool_input: { file_path, content?, new_string?, edits? }, ... }
 * Çıkış: exit 2 = blokla (stderr Claude'a döner) · exit 0 = izin ver.
 * Not: yalnızca Claude'u bloklar — kullanıcı her dosyayı elle düzenleyebilir.
 */
const fs = require('fs');
const path = require('path');

function readStdin() {
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
}

// §9.7 (fleet-mechanism-standard): bozuk/boş stdin → fail-OPEN ama SESSİZ DEĞİL.
// exit 2 vermek, sebebi bu dosyayla ilgisi olmayan BÜTÜN yazımları durdurur (kendi kendine
// kesinti); sessiz fail-open ise kapının "çalışmış gibi görünüp hiçbir şey ölçmediği" hâldir.
let input = {};
const hamGirdi = readStdin();
if (!String(hamGirdi).trim()) {
  process.stderr.write('[guard] stdin okunamadi (bos), karisilmadi\n');
  process.exit(0);
}
try { input = JSON.parse(hamGirdi); } catch {
  process.stderr.write('[guard] stdin okunamadi (bozuk JSON), karisilmadi\n');
  process.exit(0);
}

const ti = (input && input.tool_input) || {};
const filePath = ti.file_path || '';
if (!filePath) process.exit(0);

const base = path.basename(filePath).toLowerCase();
const rel = filePath.replace(/\\/g, '/').toLowerCase();

/* ---- KATMAN A: lint/TS zorlayan config dosyaları (kuralı zayıflatma karşıtı) ---- */
const protectedExact = new Set(['eslint.config.cjs', '.lintstagedrc.json']);
const isTsconfig = /(^|\/)tsconfig(\.[\w.-]+)?\.json$/.test(rel);

/*
 * DAR İSTİSNA (OPS-682 / ALT-261, 2026-12-10, Recep onayı OPS penceresinde): yeni site aynı
 * depoda `apps/site` altında yazılır; kök ayırma için şu iki yol AÇIKTIR, başka hiçbiri değil:
 *  (1) Depo kökünden göreli `apps/site/**` altındaki ayar dosyaları (yeni uygulamanın kendi
 *      tsconfig / eslint / lint-staged ayarı; denetimi `.github/workflows/yeni-site.yml`).
 *  (2) Depo KÖKÜNDEKİ `tsconfig.json`'a yalnız `exclude` dizisine `"apps"` eklemek ve kökteki
 *      `eslint.config.cjs`'e yalnız bir `ignores` dizisine `"apps/**"` eklemek. Önerilen yeni
 *      içerik diskteki hâlle karşılaştırılır; başka her fark (bir harf bile) BLOKLU kalır.
 * Depo kökü = dosyanın klasöründen yukarı yürünerek bulunan ilk `.git` girdisi (worktree'de
 * dosya, ana ağaçta klasör); o depo kancanın kendi deposuyla aynı git ortak dizinini paylaşmalı
 * (ana ağaç ya da worktree'leri; başka depolar dışarıda). Kök bulunamazsa, disk okunamazsa ya da yük çözülemezse istisna
 * UYGULANMAZ ve eski blok kararı verilir (istisna yolu fail-closed).
 * Ölçen test: `src/__tests__/conformance/kanca-protect-config.test.ts` (iki yönlü kollar).
 */
function depoKokuBul(dosya) {
  let dizin = path.dirname(dosya);
  for (let i = 0; i < 64; i += 1) {
    if (fs.existsSync(path.join(dizin, '.git'))) return dizin;
    const ust = path.dirname(dizin);
    if (ust === dizin) return null;
    dizin = ust;
  }
  return null;
}

/**
 * Deponun git ORTAK dizini (ana ağaçta `.git` klasörü; worktree'de `.git` dosyasındaki
 * `gitdir:` + `commondir`). Kancanın kendi deposuyla karşılaştırmak için: istisna yalnız
 * BU deponun (ana ağaç ya da herhangi bir worktree'si) dosyalarına uygulanır, başka depoya
 * değil (OPS denetimi madde 4). Kök "kancanın konumu"na sabitlenmedi, çünkü kanca oturumun
 * kendi kopyasından koşar ve başka worktree'deki düzenlemeyi hep bloklardı.
 */
function ortakDizin(kok) {
  const g = path.join(kok, '.git');
  let st;
  try { st = fs.statSync(g); } catch { return null; }
  let gitDizini = g;
  if (!st.isDirectory()) {
    let ic;
    try { ic = fs.readFileSync(g, 'utf8'); } catch { return null; }
    const m = /^gitdir:\s*(.+?)\s*$/m.exec(ic);
    if (!m) return null;
    gitDizini = path.resolve(kok, m[1]);
  }
  let ortak = gitDizini;
  try {
    const c = fs.readFileSync(path.join(gitDizini, 'commondir'), 'utf8').trim();
    if (c) ortak = path.resolve(gitDizini, c);
  } catch { /* commondir yok: ana ağaç */ }
  try { ortak = fs.realpathSync.native(ortak); } catch { return null; }
  return process.platform === 'win32' ? ortak.toLowerCase() : ortak;
}

function ayniDepoMu(kok) {
  const kancaKoku = depoKokuBul(path.resolve(__dirname, 'x'));
  if (!kancaKoku) return false;
  const a = ortakDizin(kancaKoku);
  const b = ortakDizin(kok);
  return Boolean(a && b && a === b);
}

/** Araç yükünü diskteki içeriğe uygular; uygulanamazsa null (Edit'in kendisi de düşerdi). */
function onerilenIcerik(mevcut) {
  if (typeof ti.content === 'string' && ti.old_string === undefined && ti.edits === undefined) {
    return ti.content;
  }
  const duzenlemeler = Array.isArray(ti.edits)
    ? ti.edits
    : [{ old_string: ti.old_string, new_string: ti.new_string, replace_all: ti.replace_all }];
  // Satır sonu yalnız karşılaştırma için LF'ye indirilir (Windows çalışma kopyası CRLF;
  // karar JSON/belirteç düzeyinde olduğundan satır sonundan etkilenmez — denetçi B2).
  const lf = (s) => (typeof s === 'string' ? s.replace(/\r\n/g, '\n') : s);
  let metin = lf(mevcut);
  for (const d of duzenlemeler) {
    if (!d || typeof d.old_string !== 'string' || typeof d.new_string !== 'string' || d.old_string === '') {
      return null;
    }
    const eski = lf(d.old_string);
    const yeni = lf(d.new_string);
    const ilk = metin.indexOf(eski);
    if (ilk === -1) return null;
    if (d.replace_all === true) {
      metin = metin.split(eski).join(yeni);
    } else {
      if (metin.indexOf(eski, ilk + 1) !== -1) return null; // belirsiz eşleşme
      metin = metin.slice(0, ilk) + yeni + metin.slice(ilk + eski.length);
    }
  }
  return metin;
}

/** Kök tsconfig: exclude dışında her şey aynı, exclude = eski dizi + tek "apps". */
function tsconfigYalnizAppsEkler(eski, yeni) {
  let a;
  let b;
  try { a = JSON.parse(eski); b = JSON.parse(yeni); } catch { return false; }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (!Array.isArray(a.exclude) || !Array.isArray(b.exclude)) return false;
  if (a.exclude.includes('apps')) return false;
  if (b.exclude.filter((x) => x === 'apps').length !== 1) return false;
  if (JSON.stringify(b.exclude.filter((x) => x !== 'apps')) !== JSON.stringify(a.exclude)) return false;
  const exclude_siz = (o) => JSON.stringify(Object.assign({}, o, { exclude: null }));
  return exclude_siz(a) === exclude_siz(b);
}

/** JS metnini belirteçlere böler: boşluk atılır, yorum ve dize belirteç olarak KALIR. */
function belirtecler(metin) {
  const out = [];
  let i = 0;
  while (i < metin.length) {
    const c = metin[i];
    if (/\s/.test(c)) { i += 1; continue; }
    if (c === '/' && metin[i + 1] === '/') {
      const son = metin.indexOf('\n', i);
      const j = son === -1 ? metin.length : son;
      out.push(metin.slice(i, j)); i = j; continue;
    }
    if (c === '/' && metin[i + 1] === '*') {
      const son = metin.indexOf('*/', i + 2);
      if (son === -1) return null;
      out.push(metin.slice(i, son + 2)); i = son + 2; continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < metin.length && metin[j] !== c) j += metin[j] === '\\' ? 2 : 1;
      if (j >= metin.length) return null;
      out.push(metin.slice(i, j + 1)); i = j + 1; continue;
    }
    if (/[\w$]/.test(c)) {
      let j = i + 1;
      while (j < metin.length && /[\w$]/.test(metin[j])) j += 1;
      out.push(metin.slice(i, j)); i = j; continue;
    }
    out.push(c); i += 1;
  }
  return out;
}

/** Kök eslint.config.cjs: tek fark bir `ignores: [...]` dizisine eklenen "apps/**" dizesi. */
function eslintYalnizAppsIgnoreEkler(eski, yeni) {
  const a = belirtecler(eski);
  const b = belirtecler(yeni);
  if (!a || !b || b.length <= a.length || b.length > a.length + 2) return false;
  let k = 0;
  while (k < a.length && a[k] === b[k]) k += 1;
  let s = 0;
  while (s < a.length - k && a[a.length - 1 - s] === b[b.length - 1 - s]) s += 1;
  if (k + s !== a.length) return false; // eskiden silinen ya da değişen belirteç var
  const eklenen = b.slice(k, b.length - s);
  const lit = (t) => t === '"apps/**"' || t === "'apps/**'";
  const bicimOk = (eklenen.length === 1 && lit(eklenen[0]))
    || (eklenen.length === 2 && lit(eklenen[0]) && eklenen[1] === ',')
    || (eklenen.length === 2 && eklenen[0] === ',' && lit(eklenen[1]));
  if (!bicimOk) return false;
  // Konum: eklenenden geriye yürü, kapanmamış ilk '[' bul; önü `{ ignores :` olmalı ve dizi
  // kapandıktan sonra nesne bitmeli (yalnız TEK ANAHTARLI global ignores nesnesi; `files` ya da
  // `rules` taşıyan bloktaki ignores dizisi kabul edilmez — denetçi B1).
  const ignoresAdi = (t) => t === 'ignores' || t === '"ignores"' || t === "'ignores'";
  let derinlik = 0;
  for (let i = k - 1; i >= 0; i -= 1) {
    if (b[i] === ']') derinlik += 1;
    else if (b[i] === '[') {
      if (derinlik !== 0) { derinlik -= 1; continue; }
      if (!(b[i - 1] === ':' && ignoresAdi(b[i - 2]) && b[i - 3] === '{')) return false;
      let d = 0;
      for (let j = i; j < b.length; j += 1) {
        if (b[j] === '[') d += 1;
        else if (b[j] === ']') {
          d -= 1;
          if (d === 0) return b[j + 1] === '}' || (b[j + 1] === ',' && b[j + 2] === '}');
        }
      }
      return false;
    }
  }
  return false;
}

/** Var olan en yakın atayı gerçek yoluna çözer (junction/symlink ile apps/site'a takma — B5). */
function gercekYol(p) {
  let ata = path.resolve(p);
  const kalan = [];
  for (let i = 0; i < 64; i += 1) {
    try { return path.join(fs.realpathSync.native(ata), ...kalan.reverse()); } catch { /* yok */ }
    const ust = path.dirname(ata);
    if (ust === ata) return path.resolve(p);
    kalan.push(path.basename(ata));
    ata = ust;
  }
  return path.resolve(p);
}

function darIstisnaMi() {
  const mutlak = gercekYol(filePath);
  const kok = depoKokuBul(mutlak);
  if (!kok || !ayniDepoMu(kok)) return false;
  const gorece = path.relative(kok, mutlak).replace(/\\/g, '/');
  if (gorece.startsWith('../') || path.isAbsolute(gorece)) return false;
  if (gorece.toLowerCase().startsWith('apps/site/')) return true; // (1)
  if (gorece !== 'tsconfig.json' && gorece !== 'eslint.config.cjs') return false;
  let mevcut;
  try { mevcut = fs.readFileSync(mutlak, 'utf8').replace(/\r\n/g, '\n'); } catch { return false; }
  const yeni = onerilenIcerik(mevcut);
  if (yeni === null) return false;
  return gorece === 'tsconfig.json'
    ? tsconfigYalnizAppsEkler(mevcut, yeni)
    : eslintYalnizAppsIgnoreEkler(mevcut, yeni);
}

const korunan = protectedExact.has(base) || isTsconfig;
// İstisna yolunda beklenmeyen hata (ör. aşırı iç içe JSON) eski blok kararına düşer (B6).
const istisna = korunan && (() => { try { return darIstisnaMi(); } catch { return false; } })();
if (istisna) {
  // Katman A geçildi; içerik yine katman B'ye düşer (apps/site/eslint.config.cjs de taranır).
  process.stderr.write(`[guard] "${path.basename(filePath)}" dar istisnadan geçti (OPS-682: apps/site ayrımı).\n`);
}

if (korunan && !istisna) {
  process.stderr.write(
    `[guard] "${path.basename(filePath)}" düzenlemesi BLOKLANDI.\n` +
    `Bu dosya VentHub kalite kurallarını zorluyor (DI, no-arbitrary-Tailwind, no-console, strict TS).\n` +
    `Kuralı sağlamak için CONFIG'i değil KODU düzelt. Gerçek config değişikliği gerekiyorsa ` +
    `kullanıcıdan elle yapmasını iste.\n`
  );
  process.exit(2);
}

/* ---- KATMAN B: kod içeriği taraması ---- */
const isCodeFile = /\.(ts|tsx|js|jsx|cjs|mjs)$/i.test(rel);
const isUnderClaude = rel.includes('/.claude/') || rel.startsWith('.claude/');
if (!isCodeFile || isUnderClaude) process.exit(0); // sadece kod dosyaları, .claude/ hariç

// Yazılan içeriği topla (Write/Edit/MultiEdit)
let incoming = '';
if (typeof ti.content === 'string') incoming += ti.content + '\n';
if (typeof ti.new_string === 'string') incoming += ti.new_string + '\n';
if (Array.isArray(ti.edits)) {
  for (const e of ti.edits) if (e && typeof e.new_string === 'string') incoming += e.new_string + '\n';
}
if (!incoming.trim()) process.exit(0);

// VentHub YASAK kalıpları (twin kaynaklı). Her biri: ad · regex · neden.
const FORBIDDEN = [
  { name: 'as any',            re: /\bas\s+any\b/,              why: 'strict TS deler; any KESİNLİKLE yasak' },
  { name: 'as unknown as',     re: /\bas\s+unknown\s+as\b/,     why: 'tip güvenliğini deler (any dökümünün eşdeğeri)' },
  { name: ': any',             re: /:\s*any\b/,                 why: 'any tip ataması yasak' },
  { name: '| any / & any',     re: /[|&]\s*any\b/,              why: 'union/intersection içinde any yasak' },
  { name: 'any[]',             re: /\bany\[\]/,                 why: 'any dizisi yasak' },
  { name: '<… any …>',         re: /<[^>]*\bany\b[^>]*>/,       why: 'generic içinde any yasak' },
  { name: '@ts-ignore',        re: /@ts-ignore/,                why: 'tip hatasını susturma yasak — kodu düzelt' },
  { name: '@ts-expect-error',  re: /@ts-expect-error/,          why: 'tip hatasını susturma yasak — kodu düzelt' },
  { name: '@ts-nocheck',       re: /@ts-nocheck/,               why: 'dosya tip kontrolünü kapatma yasak' },
  { name: 'eslint-disable',    re: /eslint-disable/,            why: 'lint kuralını (DI/token/no-console) inline kapatma yasak' },
  { name: 'raw_user_meta_data',re: /\braw_user_meta_data\b/,    why: 'kullanıcı düzenleyebilir; yetki için app_metadata kullan' },
  { name: 'PCFSoftShadowMap',  re: /\bPCFSoftShadowMap\b/,      why: '3D performans; gölge yalnızca \'percentage\' olmalı' },
];

const hits = FORBIDDEN.filter((p) => p.re.test(incoming));
if (hits.length > 0) {
  process.stderr.write(
    `[guard] "${path.basename(filePath)}" yazımı BLOKLANDI — yasak kalıp(lar):\n` +
    hits.map((h) => `  • ${h.name} — ${h.why}`).join('\n') + '\n' +
    `Kestirme yok. Kuralı sağlayan gerçek çözümü yaz. Gerçekten gerekliyse kullanıcıdan onay/elle düzenleme iste.\n`
  );
  process.exit(2);
}
process.exit(0);
