#!/usr/bin/env node
/**
 * ANA AĞAÇ TAZELİĞİ — pencerelerin yüklediği ayarların DEPODAKİ hâlle aynı olup olmadığını ölçer
 * ve güvenliyse ana ağacı ileri sarar (REC-345, karar 44).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * NİÇİN VAR (ölçüldü 2026-09-17)
 * ══════════════════════════════════════════════════════════════════════════════
 * Claude Code kancaları, CLAUDE.md'yi, `.claude/settings.json`'u ve `.mcp.json`'u ANA ağaçtan
 * (`CLAUDE_PROJECT_DIR`) yükler; şeritler ise worktree'de çalışır ve PR'ları uzakta merge eder.
 * Ana ağacı kimse çekmediği için 09-17'de ana ağaç origin/master'dan **50 commit gerideydi**:
 * graphify kancası (#1217), verify-on-stop onarımı (#1247), pano özeti (#1251) ve WrongStack
 * kurulumu (#1248) merge EDİLMİŞ ama HİÇBİR pencerede ETKİN DEĞİLDİ. Hiçbir kapı görmedi,
 * çünkü kapılar worktree'yi ölçüyordu.
 *
 * Engel de ölçüldü: ana ağaçta Recep'in kendi izin satırları `settings.json`'da commit'siz
 * duruyordu. `pull` kirli dosyaya dokunamaz; biri elle çözmedikçe ağaç sonsuza dek geride kalır.
 * Kalıcı yer `.claude/settings.local.json` (git-ignored) — oraya taşındı.
 *
 * ⭐AĞ YOK. `refs/remotes/origin/*` bütün worktree'lerde ORTAKTIR; herhangi bir şeridin `fetch`i
 * ana ağacın gördüğü origin/master'ı da tazeler. Oturum açılışı ağ beklemez.
 *
 * ⭐İLERİ SARMA YALNIZ GÜVENLİYSE (üç şart, biri eksikse DOKUNULMAZ ve sebebi yazılır):
 *   1. ana ağaç `master` dalında,
 *   2. İZLENEN dosyalarda değişiklik yok (izlenmeyen dosyalar engel değil — `.wrongstack/`,
 *      başka şeridin ekran görüntüleri; merge onlara dokunmaz),
 *   3. ana ağaçta origin/master'da olmayan commit yok (yalnız `--ff-only`).
 * Stash, reset, checkout YAPILMAZ: kirli ağaç birinin yarım işidir.
 *
 * Yöneten cetvel: docs/standards/fleet-mechanism-standard.md §20.2.
 */
const { execFileSync } = require('child_process')
const path = require('path')

/** Ana ağacın ölçüm sonucunu etkileyen yollar: bunlara dokunan merge ana ağacı ileri sardırır. */
const AYAR_YOLLARI = [/^\.claude\//, /^\.mcp\.json$/, /^CLAUDE\.md$/, /^tools\//, /^\.githooks\//]

/**
 * ⚠ZAMAN AŞIMI CÖMERT (60 sn): 15 sn ile INV-ANA-AGAC-TAZE-1 kolları paralel test koşumunda
 * (aynı anda vitest + docker yüklüyken) zaman zaman düşüyordu — kapı KIRILGAN olmuş oluyordu ve
 * kırılgan kapı, kırmızısına bakılmayan kapıdır. Aynı kollar tek başına 9/9 geçiyordu; fark
 * yükten geliyordu (2026-09-18 ölçüldü).
 */
function git(agac, args, zamanAsimi = 60000) {
  return execFileSync('git', ['-C', agac, ...args], {
    encoding: 'utf8',
    timeout: zamanAsimi,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  }).trim()
}

/** `git worktree list --porcelain` ilk kaydı = ana ağaç (git bunu sözleşme olarak ilk basar). */
function anaAgacYolu(herhangiAgac) {
  const satir = git(herhangiAgac, ['worktree', 'list', '--porcelain']).split('\n')[0] || ''
  if (!satir.startsWith('worktree ')) throw new Error('worktree listesi okunamadi')
  return path.resolve(satir.slice('worktree '.length).trim())
}

/**
 * @returns {{agac:string, dal:string, geride:number, ileride:number, kirli:string[]}}
 * Ölçemezse FIRLATIR — çağıran "ölçemedim" diye yazar, "geride değil" diye DEĞİL.
 */
function olc(agac, uzak = 'origin/master') {
  const dal = git(agac, ['rev-parse', '--abbrev-ref', 'HEAD'])
  const [ileride, geride] = git(agac, ['rev-list', '--left-right', '--count', `HEAD...${uzak}`])
    .split(/\s+/)
    .map(Number)
  const kirli = git(agac, ['status', '--porcelain', '--untracked-files=no'])
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!Number.isFinite(geride) || !Number.isFinite(ileride)) throw new Error('sayim okunamadi')
  return { agac, dal, geride, ileride, kirli }
}

/**
 * Neden ileri sarılamayacağını söyler; sarılabilirse null.
 *
 * Kirli ağaç (izlenen dosyada kaydedilmemiş değişiklik) tek başına ENGEL DEĞİLDİR (Ops 2026-09-28):
 * `merge --ff-only` gelen commit'in dokunduğu kirli dosyada kendisi reddeder, dokunmadığını korur.
 * 09-28 #1468'de eski kural (kirli → hiç deneme) başka şeridin ilgisiz bir dosyası yüzünden ana
 * ağacı geride bıraktı. Stash/reset yine YOK; git reddederse `ileriSar` ENGELLİ + sebep döner.
 */
function engel(o, beklenenDal = 'master') {
  if (o.dal !== beklenenDal) return `ana agac '${o.dal}' dalinda (beklenen ${beklenenDal})`
  if (o.ileride > 0) return `ana agacta origin'de olmayan ${o.ileride} commit var`
  return null
}

/**
 * Güvenliyse `merge --ff-only`. Hiçbir koşulda stash/reset/checkout yapmaz.
 * @returns {{durum:'guncel'|'ilerlendi'|'engelli'|'olcemedi', geride?:number, sebep?:string}}
 */
function ileriSar(agac, uzak = 'origin/master') {
  let o
  try {
    o = olc(agac, uzak)
  } catch (e) {
    return { durum: 'olcemedi', sebep: String((e && e.message) || e).slice(0, 160) }
  }
  if (o.geride === 0) return { durum: 'guncel', geride: 0 }
  const neden = engel(o)
  if (neden) return { durum: 'engelli', geride: o.geride, sebep: neden }
  try {
    git(agac, ['merge', '--ff-only', uzak], 60000)
  } catch (e) {
    const kirliNot = o.kirli.length ? ` (kirli: ${o.kirli.slice(0, 3).join(', ')} — gelen commit bu dosyaya dokunuyor olabilir)` : ''
    return { durum: 'engelli', geride: o.geride, sebep: 'ff-only reddetti' + kirliNot + ': ' + String((e && e.message) || e).slice(0, 160) }
  }
  return { durum: 'ilerlendi', geride: o.geride }
}

/**
 * PENCERE ÇALIŞMA KOPYASI (ARC-264, OPS 7 Kasım): kancalar ve kurallar pencerenin KENDİ çalışma kopyasından koşar;
 * kopyalar master'ın 2-121 commit gerisindeydi ve #2324'teki yeni COMPACT YAKIN metni pencerelere hiç ulaşmadı.
 * `ileriSar` yalnız ana ağaç (master dalı) içindir; bu işlev pencerenin kopyasını şu sırayla günceller (OPS kararı):
 *   (a) ağaç temiz ve dal ff edilebiliyorsa (origin'de olmayan commit yok) → `merge --ff-only origin/master`;
 *   (b) ağaç temiz, dalın kendi commit'leri var ama dalın PR'ı BİRLEŞMİŞ (gh: --state merged dolu) ya da `git cherry`
 *       boş (commit'lerin hepsi master'da) → eski dala DOKUNULMAZ, origin/master'dan yeni dal: `switch -c <rol>/pencere-<tarih>`;
 *   (c) ağaç temiz, birleşmemiş kendi commit'i var, dal PENCERE DALI (`<rol>/pencere-<tarih>`), AÇIK PR'ı yok (gh ölçtü)
 *       ve süren bir birleştirme yok → origin/master dala birleştirilir; çakışırsa `merge --abort` ve uyarı (ARC-341);
 *   (d) aksi hâlde (kirli izlenen dosya, ayrık HEAD, iş/PR dalında birleşmemiş commit) → DOKUNULMAZ, tek satır uyarı.
 * İş/PR dalına merge YOK: açık PR dalına master birleştirmek PR farkını değiştirir. Stash/reset/checkout YOK. Ağ yok
 * (origin/master bütün worktree'lerde ortak ref); gh cevapsızsa yalnız `git cherry`e bakılır. Vana: VENTHUB_PENCERE_FF=0.
 * `prBirlesmis` testte yerine konur: (dal) → true | false | null (ölçülemedi).
 * @returns {{durum:'guncel'|'ilerlendi'|'birlesti'|'yeni-dal'|'engelli'|'olcemedi'|'kapali', geride?:number, sebep?:string, dal?:string, yeniDal?:string}}
 */
const PR_DEPO = 'peckop/venthub-hvac-esite'
const PENCERE_DALI = /^[a-z0-9-]+\/pencere-\d{4}-\d{2}-\d{2}(-\d+)?$/
function prVarGh(dal, durum) {
  try {
    const cikti = execFileSync('gh', ['pr', 'list', '--repo', PR_DEPO, '--head', dal, '--state', durum, '--json', 'number', '--jq', 'length'], {
      encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    }).trim()
    const n = Number(cikti)
    return Number.isFinite(n) ? n > 0 : null
  } catch {
    return null
  }
}

const prBirlesmisGh = (dal) => prVarGh(dal, 'merged')
const prAcikGh = (dal) => prVarGh(dal, 'open')

/** Süren (commit'lenmemiş) birleştirme var mı? Varsa dokunulmaz: `merge --abort` kullanıcının çözümünü silerdi. */
function birlestirmeSuruyor(agac) {
  try {
    git(agac, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'])
    return true
  } catch {
    return false
  }
}

/** origin/master'da karşılığı olmayan ('+') commit sayısı; ölçülemezse null. */
function cherryFarki(agac, uzak) {
  try {
    return git(agac, ['cherry', uzak, 'HEAD']).split('\n').filter((s) => s.startsWith('+')).length
  } catch {
    return null
  }
}

function yeniDalAdi(agac, dal, simdi) {
  const rol = /^[a-z0-9-]+\//.test(dal) ? dal.split('/')[0] : 'pencere'
  const gun = simdi.getFullYear() + '-' + String(simdi.getMonth() + 1).padStart(2, '0') + '-' + String(simdi.getDate()).padStart(2, '0')
  const taban = rol + '/pencere-' + gun
  for (let i = 1; i <= 9; i++) {
    const ad = i === 1 ? taban : taban + '-' + i
    try {
      git(agac, ['rev-parse', '--verify', '--quiet', 'refs/heads/' + ad])
    } catch {
      return ad
    }
  }
  return null
}

/**
 * ARC-351: dosya yalnız satır sonu (CRLF→LF) yüzünden yeniden yazılırsa indeksteki boyut bayatlar; git içeriğe bakmadan
 * "M" der ama diff BOŞTUR. Bu durumda add -u hiçbir şey sahnelemez, yalnız indeks kaydını tazeler. Katalog kopyası
 * 58 böyle dosya yüzünden 268 commit geride kalmıştı. Gerçek ya da sahnelenmiş tek değişiklik varsa dokunulmaz.
 */
function hayaletTazele(agac) {
  try {
    if (git(agac, ['diff', '--name-only']) || git(agac, ['diff', '--cached', '--name-only'])) return false
    git(agac, ['add', '-u'])
    return true
  } catch {
    return false
  }
}

function pencereIleriSar(cwd, uzak = 'origin/master', env = process.env, prBirlesmis = prBirlesmisGh, simdi = new Date(), prAcik = prAcikGh) {
  if (env.VENTHUB_PENCERE_FF === '0') return { durum: 'kapali' }
  let o
  try {
    o = olc(git(cwd, ['rev-parse', '--show-toplevel']), uzak)
  } catch (e) {
    return { durum: 'olcemedi', sebep: String((e && e.message) || e).slice(0, 160) }
  }
  const baz = { geride: o.geride, dal: o.dal }
  if (o.geride === 0) return { durum: 'guncel', ...baz }
  if (o.dal === 'HEAD') return { durum: 'engelli', ...baz, sebep: 'ayrik HEAD (dal yok)' }
  if (o.kirli.length && hayaletTazele(o.agac)) o = olc(o.agac, uzak)
  if (o.kirli.length) {
    return { durum: 'engelli', ...baz, sebep: 'agac temiz degil (' + o.kirli.length + ' izlenen dosya: ' + o.kirli.slice(0, 3).join(', ') + ')' }
  }
  if (o.ileride === 0) {
    try {
      git(o.agac, ['merge', '--ff-only', uzak], 60000)
    } catch (e) {
      return { durum: 'engelli', ...baz, sebep: 'ff-only reddetti: ' + String((e && e.message) || e).slice(0, 120) }
    }
    return { durum: 'ilerlendi', ...baz }
  }
  // (b) kendi commit'leri var: yalnız dalın işi bitmişse (PR birleşmiş ya da commit'ler master'da) yeni dal
  const cherry = cherryFarki(o.agac, uzak)
  const pr = cherry === 0 ? true : prBirlesmis(o.dal)
  if (!(pr === true || cherry === 0) && PENCERE_DALI.test(o.dal)) {
    if (birlestirmeSuruyor(o.agac)) return { durum: 'engelli', ...baz, sebep: 'suren bir birlestirme var (MERGE_HEAD); dokunulmadi' }
    const acik = prAcik(o.dal)
    if (acik !== false) {
      return { durum: 'engelli', ...baz, sebep: "'" + o.dal + "' " + (acik ? 'dalinda acik PR var' : 'icin acik PR olculemedi') + '; birlestirilmedi' }
    }
    try {
      git(o.agac, ['merge', '--no-edit', uzak], 60000)
    } catch (e) {
      try { git(o.agac, ['merge', '--abort']) } catch { /* merge hiç başlamadıysa abort edilecek şey yok */ }
      return { durum: 'engelli', ...baz, sebep: 'birlestirme reddedildi: ' + String((e && (e.stdout || e.stderr || e.message)) || e).trim().slice(0, 120) }
    }
    return { durum: 'birlesti', ...baz }
  }
  if (!(pr === true || cherry === 0)) {
    return { durum: 'engelli', ...baz, sebep: "'" + o.dal + "' dalinda master'da olmayan " + o.ileride + ' commit var' + (pr === null ? ' (PR durumu olculemedi)' : ' ve PR i birlesmemis') }
  }
  const yeni = yeniDalAdi(o.agac, o.dal, simdi)
  if (!yeni) return { durum: 'engelli', ...baz, sebep: 'yeni dal adi uretilemedi' }
  try {
    git(o.agac, ['switch', '-c', yeni, uzak], 60000)
  } catch (e) {
    return { durum: 'engelli', ...baz, sebep: 'yeni dal acilamadi: ' + String((e && e.message) || e).slice(0, 120) }
  }
  return { durum: 'yeni-dal', ...baz, yeniDal: yeni }
}

/** Oturum açılışı için tek satır (pencere kopyası); güncel ya da kapalıysa boş dize. */
function pencereSatiri(s) {
  if (!s || s.durum === 'guncel' || s.durum === 'kapali') return ''
  if (s.durum === 'ilerlendi') {
    return 'PENCERE KOPYASI ' + s.geride + ' commit ileri sarildi (' + s.dal + '): kancalar/kurallar guncel; settings.json degistiyse pencereyi yeniden ac.\n'
  }
  if (s.durum === 'birlesti') {
    return 'PENCERE KOPYASI ' + s.geride + ' commit geride idi, origin/master pencere dalina birlestirildi (' + s.dal + '): kancalar/kurallar guncel; settings.json degistiyse pencereyi yeniden ac.\n'
  }
  if (s.durum === 'yeni-dal') {
    return "PENCERE KOPYASI: '" + s.dal + "' dalinin isi bitmis (PR birlesmis); eski dala dokunulmadi, origin/master'dan yeni dal '" + s.yeniDal + "' acildi (" + s.geride + ' commit geride idi): kancalar/kurallar guncel.\n'
  }
  if (s.durum === 'olcemedi') return '⚠PENCERE KOPYASI tazeligi OLCULEMEDI (' + s.sebep + ') — kancalar bayat olabilir.\n'
  return '⚠PENCERE KOPYASI ' + s.geride + ' commit GERIDE ve guncellenemedi: ' + s.sebep + '. Sahibine sor; kanca/kural metni bayat kalir.\n'
}

/** PR dosya listesi ana ağacın yüklediği bir yola değiyor mu? */
function ayarYolunaDeger(dosyalar) {
  return dosyalar.some((d) => AYAR_YOLLARI.some((r) => r.test(d)))
}

/**
 * Merge ritüelinin birleştirme sonrası ANA AGAC satırı (ARC-272). `ayar`: PR ayar yoluna değdi mi (yalnız ilerlendi ipucunu değiştirir).
 * Engelli (kirli ağaç, ff olmuyor) ve ölçülemedi durumları ⚠ ile UYARIR; ağaca dokunmaz, zorlamaz.
 */
function anaAgacSatiri(s, ayar) {
  const ipucu = ayar ? ' — yeni kancalar sonraki turda, .mcp.json pencere yeniden acilinca etkin' : ''
  const govde = s.durum + (s.geride != null ? ' (geride ' + s.geride + ')' : '') + (s.sebep ? ' — ' + s.sebep : '')
  const uyari = s.durum === 'engelli' || s.durum === 'olcemedi' ? '⚠' : ''
  return uyari + 'ANA AGAC: ' + govde + (s.durum === 'ilerlendi' ? ipucu : '') +
    (uyari ? ' — ana agac ILERLETILEMEDI: dosya kanitli kartlar bayat agactan okunur, sahibine sor ya da temizleyip ana-agac-tazelik --ileri-sar' : '')
}

/** Oturum açılışı için tek satır; güncelse boş dize (sessizlik kuralı). */
function acilisSatiri(herhangiAgac) {
  let o
  try {
    o = olc(anaAgacYolu(herhangiAgac))
  } catch (e) {
    return `⚠ANA AGAC TAZELIGI OLCULEMEDI (${String((e && e.message) || e).slice(0, 120)}) — kanca/ayar bayat olabilir.\n`
  }
  if (o.geride === 0) return ''
  const neden = engel(o)
  return (
    `⚠ANA AGAC ${o.geride} COMMIT GERIDE (${o.agac}) — bu pencerenin kancalari/CLAUDE.md/.mcp.json ` +
    `DEPODAKI HALDEN ESKI.\n` +
    (neden
      ? `  Ileri sarilamaz: ${neden}. Stash/reset YAPMA; sahibini bul, Recep in izinleri ise settings.local.json a tasi.\n`
      : `  Guvenli: \`node scripts/hijyen/ana-agac-tazelik.cjs --ileri-sar\` (yalniz ff-only).\n`)
  )
}

module.exports = { AYAR_YOLLARI, anaAgacYolu, olc, engel, ileriSar, pencereIleriSar, pencereSatiri, ayarYolunaDeger, anaAgacSatiri, acilisSatiri }

if (require.main === module) {
  const argv = process.argv.slice(2)
  let agac
  try {
    agac = anaAgacYolu(process.cwd())
  } catch (e) {
    process.stderr.write('ana-agac-tazelik: OLCEMEDI — ' + e.message + '\n')
    process.exit(2)
  }
  if (argv.includes('--ileri-sar')) {
    const s = ileriSar(agac)
    process.stdout.write(`ana-agac-tazelik: ${s.durum}` + (s.geride != null ? ` (geride ${s.geride})` : '') +
      (s.sebep ? ` — ${s.sebep}` : '') + '\n')
    process.exit(s.durum === 'olcemedi' ? 2 : s.durum === 'engelli' ? 1 : 0)
  }
  try {
    const o = olc(agac)
    process.stdout.write(`ana-agac-tazelik: ${o.agac} dal=${o.dal} geride=${o.geride} ileride=${o.ileride} kirli=${o.kirli.length}\n`)
    process.exit(o.geride > 0 ? 1 : 0)
  } catch (e) {
    process.stderr.write('ana-agac-tazelik: OLCEMEDI — ' + e.message + '\n')
    process.exit(2)
  }
}
