#!/usr/bin/env node
'use strict'
/**
 * CANLI YAZIM KAPISI — ARC-178 B (18 Ekim 2026). PreToolUse, Bash.
 *
 * ── NİÇİN VAR ──
 *
 * `scripts/db/product-data/*.mjs` betikleri `--apply` ile canlı veritabanına yazar, `--rollback` ile geri alır.
 * Canlı yazımın kararı Recep'indir; sözü OPS penceresinde söyler ve yalnız OPS koşar (filo-ortak kuralı).
 * settings.json'daki deny satırları (`node --env-file=.env scripts/db/product-data/*--apply*`) YOL BİÇİMİNE bağlıdır:
 * mutlak yol, `cd klasör && node betik.mjs --apply` ya da `--env-file` olmadan çağrı satırı yakalamaz (18 Ekim ölçümü,
 * ARC-178 A geçici mutlak yol satırlarıyla kapattı). Bu kapı yolu çözer, biçime bakmaz.
 *
 * ── KARAR ──
 *
 * Komutta bir ÇALIŞTIRICI parçası (node, pnpm, npx, tsx, bun, deno, bash, sh, env, xargs, eval ...) varsa ve o parçada
 * `--apply` ya da `--rollback` bayrağı geçiyorsa, parça product-data betiğine işaret ediyorsa → OPS penceresi değilse DENY.
 * "İşaret etmek" üç yoldan biridir:
 *   (1) parçadaki bir .mjs/.cjs/.js/.ts argümanı, cd zinciri izlenerek ve realpath ile çözülünce `scripts/db/product-data/`
 *       altına düşer (göreli, mutlak, `..`, bağlantı fark etmez);
 *   (2) oturumun çalışma dizini (cwd) ya da komuttaki `cd` hedefi product-data klasörünün içindedir;
 *   (3) komut metninde klasör adı `product-data` ya da klasördeki apply'li bir betiğin dosya adı geçer (değişken
 *       üzerinden dolaylı çağrı: `S=x.mjs; node $S --apply`).
 * OPS penceresi = kanca girdisinde `agent_type === 'ops-pencere'` VE `agent_id` YOK. Ölçüm (19 Ekim, 2.1.296, başsız
 * `claude -p --agent ops-pencere`): ana oturumda agent_type "ops-pencere", agent_id yok; alt ajan aynı session_id ile gelir,
 * agent_id doludur, agent_type alt ajanın türüdür. Yani session_id kimliği ALT AJANI da OPS yapardı (eski sürümün deliği);
 * artık yalnız agent_id'siz ops-pencere sayılır. Kimlik yazılabilir dosyaya (ops-oturumu.json, `--yaz` ile herkes
 * yazabiliyor) BAĞLI DEĞİL; cwd'ye de bakılmaz. Sınır: `--agent ops-pencere` ile açılan her pencere OPS sayılır; bu ayar
 * Recep/OPS'un elindedir (settings.local.json yazımı protect-config altında).
 * PowerShell aracı da aynı kapıdan geçer (matcher "Bash|PowerShell"); PowerShell'de çalıştırıcı kelimesi aranmaz
 * (Start-Process, iex, & ... çok), bayrak + product-data işareti yeter.
 * Gizlenmiş bayrak: tırnak/ters bölü/`$`/süslü parantez sökülünce de bayrak aranır (`--appl'y'`, `--app\<satır sonu>ly`),
 * ve `--ap`/`--ro` başlangıcı product-data bağlamında bayrak sayılır (`A=--app; node x.mjs ${A}ly`); ayrıca product-data +
 * çalıştırıcı + değişken/komut ikamesi/`\x`/eval/base64 birlikteyse DENY (bayrak düz görünmese de).
 *
 * ── HATA YOLLARI ──
 *
 * Ayrıştırma ya da kimlik okuma çökerse: komutta hem `--apply|--rollback` hem `product-data` varsa DENY (kapalı düşer),
 * yoksa geçer. `settings.json` kaydına `onFailure "block"` ARC-180 / #2004 ile gelir (kanca süreci çökerse Claude Code
 * komutu durdursun); #2004 birleşince bu kapının satırına da eklenir.
 *
 * Bilinen sınır: betik adı ve bayrak dosyadan/ortamdan okunuyorsa (komutta hiç geçmiyorsa) yakalanmaz; o durumda
 * settings.json deny satırları ve OPS onayı son savunmadır.
 */
const fs = require('fs')
const path = require('path')

// ARC-433: scripts/icerik-hatti betikleri canlıya `--yaz` / `--geri-al` / `--uygula` ile yazar (product-data: `--apply` / `--rollback`).
// Bayrak kümesi birleşiktir: ikisinde de herhangi biri, korunan klasöre işaret eden çalıştırıcı parçasında geçerse OPS dışı DENY.
// ARC-436: Python argparse uzun seçenek önekini kabul eder (`--y` = `--yaz`); bu yüzden her bayrağın boş olmayan TÜM önekleri de bayraktır.
const YAZIM_BAYRAKLARI = ['apply', 'rollback', 'yaz', 'geri-al', 'uygula']
const YAZIM_ONEKLERI = [...new Set(YAZIM_BAYRAKLARI.flatMap((b) => Array.from({ length: b.length }, (_, i) => b.slice(0, i + 1))))].sort((a, b) => b.length - a.length)
const BAYRAK = new RegExp(`(^|\\s|["'=,(])--(${YAZIM_ONEKLERI.join('|')})(\\s|=|$|["'),<>&;|])`)
// PowerShell kurucuları: dize birleştirme, iex, [char], -join, -f: bayrak düz görünmez, product-data işareti varsa DENY.
const PSKUR = /\biex\b|Invoke-Expression|Invoke-Command|\bicm\b|\[char\]|-join\b|\[string\]::|\+\s*["']|["']\s*\+|-f\s+["']/i
// OPS kimliği taklidi: başka pencere `claude --agent ops-pencere` ile kendini OPS yapıp komut koşturamaz.
const OPS_TAKLIT = /\bclaude(\.exe|\.cmd)?\b[\s\S]*--agent[\s=]+["']?ops-pencere/i
// Söküm sonrası gevşek başlangıç: `${A}ly` gibi parçalanmış bayrağın A=--app kısmı.
const GEVSEK = /--(ap|ro|ya|ge|uy)/
// Gizleme belirtisi: değişken/komut ikamesi, $'..', \x kaçışı, eval, base64, satır sonu kaçışı.
const OBFUSK = /\$\{?[A-Za-z_@*#?0-9]|\$'|\$\(|`|\\x[0-9a-fA-F]{2}|\beval\b|base64|\\\r?\n/

/** Tırnak, ters bölü, `$`, süslü parantez ve satır sonu kaçışını söker (gizlenmiş bayrağı düzleştirir). */
function sokum(m) {
  return String(m).replace(/\\\r?\n/g, '').replace(/["'`\\${}]/g, '')
}
/** Bayrak düz ya da gizlenmiş olarak geçiyor mu. */
function bayrakVar(m) {
  if (BAYRAK.test(m)) return true
  const s = sokum(m)
  if (s !== m && (BAYRAK.test(s) || GEVSEK.test(s))) return true
  // argparse kisaltmasi: python betigi '--ya' ile '--yaz'i calistirir (allow_abbrev); icerik-hatti .py komutunda onek de bayrak sayilir
  // python yorumlayici kelimesi de yeter: betik adi glob (.p?) ya da -m modulu ile gizlenebilir
  const python = /\.py\b/i.test(m) || /(^|[\s/\\&;|(){}`"'=])(pythonw?[0-9.]*|pyw?[0-9.]*|pypy[0-9.]*)(\.exe)?(?=[\s<>"'&;|)]|$)/i.test(m)
  return python && GEVSEK.test(m)
}
const CALISTIRICI = /^(node|nodejs|pnpm|npx|npm|yarn|tsx|ts-node|bun|deno|bash|sh|zsh|env|xargs|eval|exec|time|nohup|start|cmd|powershell|pwsh|pythonw?[0-9.]*|pyw?[0-9.]*|pypy[0-9.]*)(\.exe|\.cmd)?$/i
const BETIK_UZANTI = /\.(mjs|cjs|js|ts|mts|cts|py)$/i
const KLASOR = /scripts[\\/]+(db[\\/]+product-data|icerik-hatti)([\\/]|$)/i
const ICERIK_KLASOR = /scripts[\\/]+icerik-hatti([\\/]|$)/i

/**
 * ARC-433: `--yaz` bayrağının YEREL dosya yazdığı (canlıya yazmayan) icerik-hatti betikleri. Bu betikler OPS dışında da koşar.
 * Liste bir ratchet'tir: kanca testi her ad için dosyada canlı yazım göstergesi (POST/PATCH/PUT/DELETE, .update/.upsert/.insert/
 * .delete, rpc, PutObject) OLMADIĞINI ölçer; betiğe canlı yazım eklenirse test kırmızı olur ve ad buradan çıkarılır.
 *  - kaynak-eslemesi.mjs, toplu-sunum.py, paket-sozlesme.mjs: paket CSV'sine/raporuna yerel yazar.
 *  - katalog-disa-aktar.mjs: canlıyı yalnız OKUR (GET), yerel dosyaya dışa aktarır.
 */
const YEREL_YAZIM = new Set(['kaynak-eslemesi.mjs', 'toplu-sunum.py', 'paket-sozlesme.mjs', 'katalog-disa-aktar.mjs'])

/** Betik argümanı, çözülünce icerik-hatti klasöründe ve adı YEREL_YAZIM'da mı (canlıya yazmayan, bayrağı yerel yazım olan betik). */
function yerelBetikMi(k, mevcut) {
  const tam = path.resolve(mevcut, gitBashYolu(k))
  // Yalnız DEPO KÖKÜNÜN scripts/icerik-hatti klasörü: başka bir yerde aynı adlı betik (C:/tmp/x/scripts/icerik-hatti/kaynak-eslemesi.mjs) muaf DEĞİL
  const icerik = gercekYol(path.join(kokDizin(), 'scripts', 'icerik-hatti')).replace(/\\/g, '/').toLowerCase()
  const gercek = gercekYol(tam).replace(/\\/g, '/').toLowerCase() // adi ve dizini AYNI cozulmus yoldan (symlink adi hedefi gizleyemez)
  // dizin TAM esit: alt klasordeki ayni adli dosya muaf degil
  return path.posix.dirname(gercek) === icerik && YEREL_YAZIM.has(path.posix.basename(gercek))
}

/**
 * Siki biçim (ARC-433, güvenlik taraması): muafiyet yalnız `<node|python> <yerel betik> [argümanlar]` biçimine verilir. Yorumlayıcı
 * seçeneği, ortam atamasi, sarmal, satır ici kod ve baska bir betik adı (yem) bu biçimi bozar. Başka her şey muaf DEĞİL (kapalı yön).
 */
function sikiYerelBicim(parca, mevcut) {
  if (OBFUSK.test(parca) || /["'\\*?[\]]/.test(parca)) return false
  const kel = kelimele(parca)
  if (kel.length < 2 || !/^(node|nodejs|python[0-9.]*|py[0-9.]*)(\.exe)?$/i.test(path.basename(String(kel[0]).replace(/\\/g, '/')))) return false
  if (!yerelBetikMi(kel[1], mevcut)) return false
  // başka betik adı (ham metinde, tırnak içi dahil) yalnız bu betik olabilir
  return (parca.match(HAM_BETIK) || []).every((k) => yerelBetikMi(k, mevcut)) && !SATIR_ICI.test(parca)
}

/** Satır içi kod çalıştırma ya da modül yükleme (`-e`, `-c`, `import(`, `require(`, `exec(`): betik argümanı tek başına güvenilir değil. */
const SATIR_ICI = /(^|\s)(-e|-c|-p|-r|--eval|--print|--import|--require|--loader)(\s|=|$)|\bimport\s*\(|\brequire\s*\(|\bexec\s*\(|\bexecfile\s*\(|\bruntpy\b|\brunpy\b/i
/** Komutun HAM metnindeki bütün betik adları (tırnak/parantez içindekiler dahil). */
const HAM_BETIK = /[\w.\-/\\:]+\.(?:mjs|cjs|js|mts|cts|ts|py)\b/gi

function kokDizin() {
  return path.resolve(__dirname, '..', '..')
}

/** product-data klasöründeki, apply/rollback bayrağını anan betiklerin dosya adları (küçük harf). */
function yazanBetikAdlari(kok = kokDizin()) {
  const dizin = path.join(kok, 'scripts', 'db', 'product-data')
  const adlar = new Set()
  try {
    for (const ad of fs.readdirSync(dizin)) {
      if (!BETIK_UZANTI.test(ad)) continue
      try {
        if (/--(apply|rollback)/.test(fs.readFileSync(path.join(dizin, ad), 'utf8'))) adlar.add(ad.toLowerCase())
      } catch {
        adlar.add(ad.toLowerCase()) // okunamayan betik: yazıyor say (kapalı düş)
      }
    }
  } catch {
    /* klasör yok: yalnız yol/ad kuralları çalışır */
  }
  // ARC-433: icerik-hatti (alt klasörler dahil): canlıya yazma bayrağını anan betikler; yerel yazanlar (YEREL_YAZIM) listeye girmez.
  const icerik = (d, derinlik) => {
    let girdiler = []
    try { girdiler = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of girdiler) {
      const yol = path.join(d, e.name)
      if (e.isDirectory()) {
        if (derinlik < 2 && e.name !== '__tests__' && e.name !== 'node_modules') icerik(yol, derinlik + 1)
        continue
      }
      if (!BETIK_UZANTI.test(e.name) || YEREL_YAZIM.has(e.name.toLowerCase())) continue
      try {
        if (/--(apply|rollback|yaz|geri-al|uygula)/.test(fs.readFileSync(yol, 'utf8'))) adlar.add(e.name.toLowerCase())
      } catch {
        adlar.add(e.name.toLowerCase()) // okunamayan betik: yazıyor say (kapalı düş)
      }
    }
  }
  icerik(path.join(kok, 'scripts', 'icerik-hatti'), 0)
  return adlar
}

function gercekYol(p) {
  const coz = (y) => (fs.realpathSync.native ? fs.realpathSync.native(y) : fs.realpathSync(y))
  try {
    return coz(p)
  } catch {
    // Dosya henüz yoksa üst klasörü çöz (bağlantı/junction üzerinden gelen yeni dosya adı)
    try {
      return path.join(coz(path.dirname(p)), path.basename(p))
    } catch {
      return path.resolve(p)
    }
  }
}

const gitBashYolu = (y) => String(y).replace(/^\/([a-zA-Z])(\/|$)/, '$1:/')

function klasordeMi(p) {
  return KLASOR.test(gercekYol(p).replace(/\\/g, '/') + '/')
}

/** Tırnakları sıyırarak kelimelere böl (ayrıştırıcı sıkı değil, yalnız yönlendirme için; karar muhafazakâr). */
function kelimele(parca) {
  const k = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let m
  while ((m = re.exec(parca))) k.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3])
  return k
}

/** Parçanın ilk gerçek komut kelimesi (VAR=değer atamaları atlanır). */
function komutKelimesi(kelimeler) {
  for (const k of kelimeler) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(k)) continue
    return path.basename(k.replace(/\\/g, '/'))
  }
  return ''
}

/**
 * Komut product-data betiğine --apply/--rollback ile işaret ediyorsa sebep, yoksa null.
 * `cwd`: kancaya gelen çalışma dizini. `betikler`: yazanBetikAdlari() (test için dışarıdan verilebilir).
 */
function incele(komut, cwd, betikler = yazanBetikAdlari(), ps = false) {
  const metin = String(komut || '')
  const kucuk = metin.toLowerCase()
  // Dosya adı BÜTÜN bir kelime olarak geçmeli ("baska.mjs" içinde "a.mjs" eşleşmesin).
  const kacis = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const dosyaAdiGecer = [...betikler].some((ad) => new RegExp('(^|[\\s/\\\\"\'=$])' + kacis(ad) + '($|[\\s"\';&|)`}])').test(kucuk))
  const productAdiGecer = /product-data/i.test(metin)
  // ARC-433: icerik-hatti klasör adı YALNIZ bayrakla birlikte işaret sayılır; bayraksız kuru koşum ve okuma/dışa aktarma serbest
  // kalır (aşağıda gizleme kuralı da klasör adına değil, yazan betiğin ADINA bağlanır).
  const icerikAdiGecer = /icerik-hatti/i.test(metin)
  const klasorAdiGecer = productAdiGecer || icerikAdiGecer
  let mevcut = path.resolve(gitBashYolu(cwd || process.cwd()))
  let korunanCwd = klasordeMi(mevcut) // baslangic cwd ve gordugumuz HER cd hedefi (gercek kabuk dizini simulasyondan farkli olabilir: kapali yon)
  // Ayırıcılar geniş: & ; | satır sonu, ( ) { } ters tırnak ve $( — ayrıştırıcı farkıyla parça gizlenemesin.
  for (const parca of metin.split(/(?<![<>])&(?!>)|;|\||\r?\n|\(|\)|\{|\}|`|\$\(/)) {
    const kelimeler = kelimele(parca)
    if (!kelimeler.length) continue
    const ilk = komutKelimesi(kelimeler)
    if (/^(cd|pushd)$/i.test(ilk)) {
      const hedef = kelimeler.filter((k) => !/^(cd|pushd|\/d|-[a-zA-Z]+)$/i.test(k))[0]
      if (hedef) { mevcut = path.resolve(mevcut, gitBashYolu(hedef)); if (klasordeMi(mevcut)) korunanCwd = true }
      continue
    }
    // Çalıştırıcı YALNIZ ilk kelime olmak zorunda değil (sudo/time/env sarmalları): parçadaki herhangi bir kelime.
    const calistiriciVar = ps || kelimeler.some((w) => CALISTIRICI.test(path.basename(String(w).replace(/\\/g, '/'))))
    if (!calistiriciVar || !bayrakVar(parca)) continue
    // ARC-433: parçadaki TÜM betik argümanları yerel yazan icerik-hatti betikleriyse (`--yaz` paket CSV'sine yazar) ve gizleme yoksa karışma
    if (sikiYerelBicim(parca, mevcut)) continue
    // (1) betik argümanı çözülünce klasöre düşüyor mu
    for (const k of kelimeler) {
      if (!BETIK_UZANTI.test(k)) continue
      const tam = path.resolve(mevcut, gitBashYolu(k))
      if (klasordeMi(tam)) return 'betik canli yazim klasorunde (product-data/icerik-hatti): ' + path.basename(tam)
    }
    // (2) cwd ya da cd hedefi klasörün içinde ve parçada betik adı var
    // betik uzantili kelime ARANMAZ: cwd korunan klasordeyken calistirici + yazim bayragi yeter (python -m modul, glob .p? gizlenebilir)
    if (korunanCwd || klasordeMi(mevcut)) {
      return 'calisma dizini canli yazim klasorunde (product-data/icerik-hatti)'
    }
    // (3) klasör adı ya da apply'li bir betiğin adı komutta geçiyor (dolaylı çağrı)
    if (klasorAdiGecer || dosyaAdiGecer) return 'komutta product-data betigine dolayli isaret'
  }
  // Kapalı düşen yedek: parçalar ayrıldığında çalıştırıcı, bayrak ve betik parçalara dağılabilir
  // (`node $(echo …/product-data/a.mjs) --apply`). Bütün komutta üçü birden varsa parçalamaya bakmadan reddet.
  const tumKelimeler = kelimele(metin)
  const tumCalistirici = ps || tumKelimeler.some((w) => CALISTIRICI.test(path.basename(String(w).replace(/\\/g, '/'))))
  const productVar = klasorAdiGecer || dosyaAdiGecer || korunanCwd
  // Gizleme kuralının kapsamı: product-data klasör adı ya da yazan betiğin ADI (icerik-hatti klasör adı tek başına yetmez: bayraksız
  // kuru koşum ve okuma betikleri değişkenle çağrılabilir).
  const obfuskKapsami = productAdiGecer || icerikAdiGecer || dosyaAdiGecer || korunanCwd
  // ARC-433: komuttaki TÜM betik argümanları yerel yazan icerik-hatti betikleriyse ve gizleme yoksa yedek kurallar karışmaz.
  const yerelKomut = !productAdiGecer && !/&|;|\||\r?\n|\(|\)|\{|\}|`|\$\(/.test(metin) &&
    sikiYerelBicim(metin, path.resolve(gitBashYolu(cwd || process.cwd())))
  if (!yerelKomut && tumCalistirici && productVar && bayrakVar(metin)) {
    return 'komutta calistirici, yazim bayragi (--apply/--rollback/--yaz/--geri-al/--uygula) ve product-data/icerik-hatti birlikte (parcalanmis ya da gizlenmis cagri)'
  }
  if (tumCalistirici && obfuskKapsami && OBFUSK.test(metin)) {
    return 'product-data/icerik-hatti yazan betigi degisken/komut ikamesi/kacis ile cagriliyor (bayrak gorunmeyebilir)'
  }
  // PowerShell: bayrak sayısız yolla kurulabilir; product-data işareti + kurucu yapı varsa çalıştırıcı/bayrak aranmadan DENY
  if (ps && obfuskKapsami && PSKUR.test(metin)) {
    return 'PowerShell: product-data betigi dize birlestirme/iex/[char]/-join ile cagriliyor (bayrak gorunmeyebilir)'
  }
  return null
}

/** OPS kimliği taklidi: `claude ... --agent ops-pencere` (sökülmüş halde de). */
function opsTaklidi(metin) {
  // Yalnız komutun KENDİSİ claude (ya da bir çalıştırıcı sarmalının içinde claude) ise: `git commit -m "... claude --agent ..."`
  // gibi metinler yanlış alarm vermesin.
  for (const parca of String(metin).split(/&|;|\||\r?\n|`|\$\(/)) {
    const ilk = komutKelimesi(kelimele(parca))
    const claudeMi = /^claude(\.exe|\.cmd)?$/i.test(ilk)
    const sarmal = CALISTIRICI.test(ilk) && /\bclaude\b/i.test(parca)
    if ((claudeMi || sarmal) && (OPS_TAKLIT.test(parca) || OPS_TAKLIT.test(sokum(parca)))) return true
  }
  return false
}

/**
 * OPS penceresi mi: harness'in verdiği agent_type "ops-pencere" ve agent_id YOK. Alt ajan ebeveynin session_id'si ile gelir
 * ama agent_id taşır (19 Ekim ölçümü); session_id ve cwd'ye bakılmaz, yazılabilir kimlik dosyasına bağlı değil.
 */
function opsMu(girdi) {
  return girdi.agent_type === 'ops-pencere' && !girdi.agent_id
}

function reddet(sebep) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason:
          '[canli-yazim-kapisi] ' +
          sebep +
          ' — canli veritabani yazimi (--apply/--rollback) yalniz OPS penceresinde, Recep "yaz" dedikten sonra kosulur. ' +
          'Kuru kosumu (bayraksiz) kos, komutu ve geri alma yolunu OPS\'a SendMessage ile ver (ARC-178).',
      },
    }),
  )
}

/**
 * Beklenmeyen çöküş (ARC-251): settings kaydı onFailure "block" olduğu için komut zaten durur (karar 390, gevşetilmez);
 * burada yalnız SEBEBİ görünür kılınır. Önceden "No stderr output" ile durduğu için kimse çöküşün nedenini bilemiyordu.
 * Çıkış 2 = engelle + stderr'i modele göster. Süreç hiç başlayamazsa/zaman aşımına uğrarsa bu satır yazılamaz (bellek baskısı).
 */
function cokus(e) {
  try {
    process.stderr.write(
      '[canli-yazim-kapisi] kapi COKTU, komut onFailure=block geregi durduruldu (canli yazim sebebi DEGIL): ' +
        String((e && e.message) || e).slice(0, 200) +
        ' — komut salt-okumaysa ayni komutu yeniden dene; tekrar ederse ARAC\'a (ARC-251) bildir.\n',
    )
  } catch {
    /* stderr yazılamıyorsa yapılacak bir şey yok */
  }
  process.exit(2)
}

function main() {
  process.on('uncaughtException', cokus)
  // Yalnız test için: çöküş yolunu sınar (kapıyı gevşetmez; bu değişken kapıyı yalnız KAPATIR/engeller, açmaz).
  if (process.env.VENTHUB_CANLI_YAZIM_COKUS_SINAMA === '1') throw new Error('sinama: yapay cokus')
  let girdi = {}
  try {
    girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  } catch {
    process.stderr.write('[canli-yazim-kapisi] girdi cozulemedi, karisilmadi (fail-open)\n')
    process.exit(0)
  }
  // `null`, dizi ya da sayı gibi geçerli ama nesne olmayan JSON: tool_input okunurken try dışında patlıyordu.
  if (!girdi || typeof girdi !== 'object') process.exit(0)
  const komut = (girdi.tool_input || {}).command || ''
  const ps = girdi.tool_name === 'PowerShell'
  if (girdi.tool_name !== 'Bash' && !ps) process.exit(0)
  let sebep = null
  try {
    if (opsTaklidi(komut)) sebep = 'OPS kimligi taklidi: claude --agent ops-pencere baska pencereden baslatilamaz'
    // Ön süzgeç: gizleme belirtisi/bayrak/PowerShell kurucusu yoksa (ve PowerShell'de product-data de yoksa) karışma
    else if (ps || bayrakVar(komut) || OBFUSK.test(komut)) sebep = incele(komut, girdi.cwd, undefined, ps)
  } catch (e) {
    sebep = /product-data/i.test(komut) ? 'komut ayristirilamadi (' + ((e && e.message) || 'bilinmeyen') + ')' : null
  }
  if (!sebep) process.exit(0)
  let ops = false
  try {
    ops = opsMu(girdi)
  } catch {
    ops = false // kimlik okunamadı: OPS sayma (kapalı düş)
  }
  if (ops) process.exit(0)
  reddet(sebep)
  process.exit(0)
}

module.exports = { incele, yazanBetikAdlari, klasordeMi }
if (require.main === module) main()
