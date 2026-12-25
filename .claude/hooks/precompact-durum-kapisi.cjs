#!/usr/bin/env node
/**
 * PreCompact DURUM KAPISI — REC-86 Faz 1 (ALTYAPI).
 *
 * NİÇİN VAR (ölçülmüş vakalar, hipotez değil):
 *  · 2026-08-27: compact dönüşünde durum dosyası okunmadı, gün boyu bedel ödendi.
 *  · 2026-08-28: Recep'in geçiş anında yazdığı mesaj yutuldu — 3 tur kayıp + güven hasarı.
 *  · Bugüne kadar compact dayanıklılığı TAMAMEN ajan disiplinine dayanıyordu: bu makinede
 *    hiçbir ayar katmanında PreCompact kancası TANIMLI DEĞİLDİ (ölçüldü: proje/kullanıcı/local
 *    settings + 11 eklenti hooks.json → 0 eşleşme; negatif kontrol SessionStart 153 dosya).
 *    Platform olayı destekliyor, biz yazmamışız. Bu dosya o boşluğu kapatır.
 *
 * NE YAPAR: compact'e girmeden önce oturumun kendi durum dosyasını bulur ve TAZE olup
 * olmadığını ölçer. Bulamazsa BLOKLAR (exit 2); bayatsa UYARIR (exit 0, stdout).
 *
 * ⚠ ÖLÇÜLMEMİŞ VARSAYIM, BİLEREK YAZIYORUM: platform belgesi exit 2 için "blocking error,
 * stderr fed back to Claude" diyor ama PreCompact'ta compact'i GERÇEKTEN iptal ettiği bu
 * makinede ölçülmedi (compact'i kullanıcı tetikler, ajan tetikleyemez). Tasarım buna
 * GÜVENMİYOR: blok çalışmasa bile stderr Claude'a beslenir ve uyarı görünür. Yani kapının
 * değeri exit 2'nin semantiğine bağlı değil. İlk gerçek compact'te davranış ölçülüp bu yorum
 * güncellenecek.
 *
 * GÜVENLİK VALFİ: kilitlenme riskine karşı `VENTHUB_PRECOMPACT_KAPALI=1` kapıyı atlar.
 * Blok YALNIZ "hiç durum dosyası yok" halinde; bayatlık asla bloklamaz (compact'i
 * engellemek, kaybettiğinden fazlasını maliyet yazabilir).
 */

const fs = require('fs')
const os = require('os')
const path = require('path')

// Eşik SAYIYLA yazılı (OPS hükmü: "bayatlık eşiği cetvelde SAYIYLA olacak").
// ÖLÇÜLDÜ 2026-08-28: aktif beş şeridin durum dosyaları 1 / 9 / 17 / 27 / 35 / 39 / 46
// dakika yaşındaydı; bir sonraki değer 356 dakika (dünkü, kapanmış gün). Aradaki boşluk
// büyük ve nettir. 60 dakika, en eski AKTİF dosyaya %30 pay bırakır ve kapanmış günü
// ayırt eder. Eşiği düşürmek (ör. 30) AUTH'u yanlış alarmla vururdu — o gün 46 dakikaydı.
const BAYAT_ESIK_DK = 60

// ── ÖZET YÖNERGESİ (ARC-69, karar 321, 2026-10-10) ──
// Otomatik compact (500k) uyarısız gelir; özet durum dosyasını taşımazsa pencere dönüşte "neredeydim"i kaybeder.
// PreCompact'ın stdout'u özet talimatı olarak işlenir (10-08 deneme: kancanın yazdığı cümle özete AYNEN geçti).
// Bu yüzden kapı, durum dosyasının SON bloğunu "özete aynen taşı" yönergesiyle stdout'a da yazar.
// YÖNERGE_BAYAT_DK uyarı eşiği DEĞİL (o 60'tır, yukarıda ölçülü): burada bayatlık özetin başına konan bir not,
// yanlış alarm üretmez; 30 dakika kart (ARC-69) hükmüdür.
// Uzunluk sınırı: SessionStart 4500 karakterde bloğu ortadan kesiyordu (10-07 dersi); baş ve son korunur.
const YONERGE_MAX_KARAKTER = 2800
const YONERGE_BAS_KARAKTER = 2000
const YONERGE_SON_KARAKTER = 700
const YONERGE_BAYAT_DK = 30

// MEMORY.md boyut bekçisi. ÖLÇÜM TABANI (HARİTA, REC-433 1.9, 2026-09-29): gerçek kırpma sınırı
// 200 SATIR YA DA 25.000 KARAKTER (ARC-350), hangisi önce dolarsa. Eski "16384 bayt" yanlış ölçümdü ve satır
// sınırını hiç izlemiyordu. Aynı eşikler `hafiza-indeks-bekcisi.cjs`te de var (orada yazım engellenir).
const MEMORY_ESIK_KARAKTER = 25000
const MEMORY_ESIK_SATIR = 200

/**
 * ⭐YUMUŞAK EŞİK (REC-280) — SERT eşiğin uyarısı GEÇ KALIYORDU, ölçüldü.
 *
 * VAKA (2026-09-07 20:41–20:57Z, üç şerit): dosya 16414 → 16510 bayta çıktı ve alt satırlar
 * SESSİZCE kırpıldı; en alttaki dersler hiçbir oturuma yüklenmedi. Sert eşik ancak taşma
 * OLDUKTAN sonra yanar — yani kırpma zaten gerçekleşmiştir ve uyarı "haber" değil "otopsi"dir.
 * 20000 karakter / 160 satır, taşmaya 5.000 karakter / 40 satır kala uyarır: bir indeks satırı ortalama 60-120 bayt,
 * yani katlamak için bolca pay vardır.
 * İKİ EŞİK, İKİ AD: yumuşak = "satır ekleme, katla" · sert = "taşma OLDU, alt satırlar gitti".
 * Aynı sayıyı iki anlam için kullanmak, ikisinden birinin sessizce yanlış olması demekti.
 */
const MEMORY_YUMUSAK_ESIK_KARAKTER = 20000
const MEMORY_YUMUSAK_ESIK_SATIR = 160

/**
 * ⭐TÜRKÇE HARFLERİ ASCII'YE KATLAR — ölçülmüş kusur (2026-09-01, URUN bildirdi, ALTYAPI ölçtü).
 *
 * VAKA: Bu kapı GÜNDE İKİ KEZ yanlış alarm verdi. `DORT_ALAN` desenleri ASCII yazılıydı
 * (`son girdi` / `SON GIRDI`), oysa şeritlerin başlıkları Türkçe: **`SON GİRDİ`**.
 * JavaScript'in `/i` bayrağı **noktalı İ'yi i'ye KATLAMAZ** (`u` bayrağıyla da katlamaz).
 * Dahası — ve asıl tuzak bu — `'SON GİRDİ'.toLowerCase()` düz `'son girdi'` DEĞİL,
 * **`'son gi̇rdi̇'`** verir: `i` + BİRLEŞİK NOKTA (U+0307). Yani "küçük harfe çevir" TEK BAŞINA
 * ÇÖZMEZ; birleşik işaretlerin de atılması gerekir.
 *
 * ÇÖZÜM: NFD ile ayrıştır → birleşik işaretleri (U+0300-U+036F) at → `ı`/`İ` gibi
 * ayrıştırılamayanları elle eşle → küçült. Böylece `İ→i`, `ş→s`, `ğ→g`, `ö→o`, `ü→u`, `ç→c`,
 * `ı→i` olur ve desenler SADE ASCII kalabilir (desen başına iki varyant yazmak zorunda
 * kalmak, varyantlardan birini unutmanın ta kendisiydi).
 *
 * ⚠KENDİ DOSYAM TESADÜFEN GEÇİYORDU: eski bloklarımda ASCII `SON GIRDI` başlığı vardı, yani
 * kapı bende YEŞİLDİ ama **sebebi doğru değildi**. "Yeşil gördüm" ≠ "ölçüt çalışıyor".
 */
function asciiKatla(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
}

// 4 SABİT ALAN (filo standardı, REC-86). Compact bloğu bu dördünü taşımazsa dönüşte
// "neredeydim" sorusu cevapsız kalır. Eşleştirme gevşek: başlık metni şeritten şeride
// değişebiliyor, aranan şey ALANIN VARLIĞI.
// Desenler ASCII-KATLANMIŞ metne karşı koşar (bkz. asciiKatla) — o yüzden burada yalnız
// küçük harfli ASCII biçim yazılır, Türkçe varyant YAZILMAZ.
const DORT_ALAN = [
  { ad: 'son girdi', desen: /son\s+girdi|bana ulasan son/ },
  { ad: 'acik kuyruk', desen: /acik\s+kuyruk|sonraki\s+is|kuyruk/ },
  { ad: 'verilen sozler', desen: /verilen\s+soz|taahhut/ },
  { ad: 'bekleyen kararlar', desen: /bekleyen\s+karar|recep(te|'te)\s+bekleyen/ },
]

// ARC-247 (HRT-100): departman penceresi karar sorusunu Recep'e değil OPS'a iletir. Departmanda dördüncü alan "OPS'a iletilen
// sorular"dır: "Recep'te bekleyen" sözü alanı karşılamaz, "OPS'a iletildi" karşılar. OPS ve rolü okunamayan pencerede alan aynen kalır.
// Alan yine ZORUNLU (uyarı kolu); departman için yalnız adı ve kabul edilen söz değişir.
const DEPARTMAN_KARAR_ALANI = { ad: "bekleyen kararlar (departmanda: OPS'a iletilen sorular, kart no ile)", desen: /bekleyen\s+karar|ops['’]?a\s+ilet/ }
function dortAlan(departman) {
  return departman ? [...DORT_ALAN.slice(0, 3), DEPARTMAN_KARAR_ALANI] : DORT_ALAN
}

function girdiOku() {
  let ham = ''
  try {
    ham = fs.readFileSync(0, 'utf8')
  } catch {
    return {}
  }
  try {
    return JSON.parse(ham || '{}')
  } catch {
    return {}
  }
}

/**
 * Proje dizinini SID'DEN çözer, cwd'den DEĞİL.
 *
 * NİÇİN böyle: cwd'den slug türetmek bu filoda YANLIŞ dizine gider — ölçüldü 2026-08-28.
 * Worktree'de açılan oturumlar kendi proje dizinlerini yaratıyor (`C--tmp-vh-altyapi-851`
 * GERÇEKTEN var) ve o dizinlerde `memory/` YOK; hafıza ana dizinin slug'ı altında duruyor.
 * cwd'ye güvenen bir kapı, worktree'de sessizce "durum dosyası yok" derdi — yani en çok
 * ihtiyaç duyulan yerde kör olurdu. Ayırt eden ölçüt: oturumun transcript'i hangi dizinde.
 */
function projeDiziniBul(sid, transcriptPath) {
  // 1) En doğrudan kanıt: transcript yolu zaten proje dizininin içindedir.
  if (transcriptPath) {
    const d = path.dirname(transcriptPath)
    if (fs.existsSync(d)) return d
  }
  // 2) Kanıtı ara: <sid>.jsonl hangi proje dizininde duruyor.
  const kok = path.join(os.homedir(), '.claude', 'projects')
  let adaylar = []
  try {
    adaylar = fs.readdirSync(kok, { withFileTypes: true }).filter(e => e.isDirectory())
  } catch {
    return null
  }
  for (const e of adaylar) {
    if (sid && fs.existsSync(path.join(kok, e.name, sid + '.jsonl'))) return path.join(kok, e.name)
  }
  return null
}

// Durum dosyası ad kalıbı. ÖLÇÜLDÜ 2026-08-28: filodaki gerçek adlar
// `altyapi-lane-day-2026-08-28.md`, `ops-cycle-audit-state.md`, `i18n-lane-day-*.md`.
const AD_KALIBI = /(lane-day|state|durum)/i

/**
 * Bu oturuma AİT DURUM dosyaları.
 *
 * ⚠ İLK UYGULAMAM YANLIŞTI, kapıyı bağlamadan önce testte yakalandı: ölçüt yalnız
 * "originSessionId eşleşen en taze dosya"ydı ve bu AYIRT ETMİYOR — bu oturumun 23 hafıza
 * dosyası var, çoğu DERS dosyası. Kapı `dizin-olcum-kanit-dersleri.md`'yi durum dosyası
 * sanıp "dört alan eksik" diye YANLIŞ ALARM verdi. Ders dosyasında o alanların olmaması
 * doğru; ölçülmesi gereken dosya o değildi.
 *
 * Düzeltme iki katmanlı, çünkü tek katman kırılgan olurdu:
 *  (1) ad kalıbı — filoda gerçekten kullanılan adlar,
 *  (2) ad tutmazsa İÇERİK: dört sabit alandan en az BİRİNİ taşıyan dosya durum dosyasıdır.
 * Bir şerit dosyasını başka türlü adlandırırsa (2) yakalar; hiçbiri yoksa liste boş döner
 * ve blok kolu çalışır — sessiz yanlış eşleşme yerine görünür blok.
 * (2)'nin eşiği ölçümle seçildi; gerekçesi gövdedeki yorumda — önce 2 yazmıştım ve o değer
 * katmanı ÖLÜ bırakıyordu, çünkü gerçek durum dosyaları da dörtten yalnız birini tutuyor.
 */
/**
 * ⭐HAFIZA DİZİNLERİ — ARC-6 + ARC-17 (2026-10-01), ÖLÇÜLMÜŞ iki kusur:
 *
 * (ARC-6) Worktree'de açılan pencerenin transcript'i KENDİ proje dizininde durur
 * (`...--claude-worktrees-<ad>`), ama şeritler durum dosyasını çoğunlukla ANA projenin
 * `memory/` klasörüne yazar. Kapı yalnız transcript'in dizinine baktığı için dosya VAR iken
 * "originSessionId taşıyan dosya 0" deyip compact'ı DURDURDU (ALTYAPI, iki kez; ilk seferde
 * dosyayı worktree dizinine kopyalayarak aşmıştı, kalıcı çözüm bu). Artık ikisine de bakılır.
 *
 * (ARC-17) Şartname (`hafiza-yazma-duzeni`) durum dosyalarının `memory/` kökünde VE
 * `memory/gunluk/<tarih>/` + `memory/gunluk/_sahipsiz/` altında durabileceğini söyler; kod
 * yalnız kökü tarıyordu. Günlük alt klasörler de taranır.
 *
 * @param {string} projeDizini  oturumun (transcript'in) proje dizini
 * @returns {string[]} taranacak memory dizinleri (var olmayanlar elenir; tekrar yok)
 */
function hafizaDizinleri(projeDizini, ipucu) {
  const adaylar = [path.join(projeDizini, 'memory')]
  const ekle = (ana) => {
    if (ana && path.resolve(ana).toLowerCase() !== path.resolve(projeDizini).toLowerCase()) adaylar.push(path.join(ana, 'memory'))
  }
  ekle(process.env.VENTHUB_ANA_PROJE_DIZINI || anaProjeDizini())
  // ⭐GİT'TEN BAĞIMSIZ İKİNCİ YOL (ARC-137, 14 Ekim): anaProjeDizini() `git rev-parse` ister (5 sn zaman aşımı, sessiz null).
  // Git cevap vermediğinde ana kök CLAUDE_PROJECT_DIR'e (= worktree) düşüyor, ana hafıza dizini hiç adaylara girmiyor ve
  // kapı dosya VAR iken "dosya 0" deyip compact'ı durduruyordu (ölçüldü: PATH'ten git çıkarılınca Altyapı'nın gerçek
  // girdisiyle çıkış 2). Worktree proje dizininin adı ana proje adı + `--claude-worktrees-<ad>` olduğundan ana dizin
  // ad önekinden türetilir; cwd/CLAUDE_PROJECT_DIR `.claude/worktrees/<ad>` içindeyse kökü oradan da türetilir.
  ekle(anaProjeDizinindenTuret(projeDizini))
  const cwdler = [ipucu && ipucu.cwd, process.env.CLAUDE_PROJECT_DIR]
  for (const c of cwdler) ekle(anaProjeDizinindenTuret(null, c))
  // Yalnız KÖK memory dizinleri döner; `gunluk/*` alt klasörlerini `oturumunDosyalari` ekler (tek yerde).
  const gorulen = new Set()
  return adaylar.filter((d) => {
    const k = path.resolve(d).toLowerCase()
    if (gorulen.has(k) || !fs.existsSync(d)) return false
    gorulen.add(k)
    return true
  })
}

/**
 * Worktree'den ANA proje dizinini git'siz türetir. `projeDizini` (transcript dizini) ya da `kokYol` (çalışma dizini)
 * verilir; ikisi de worktree DEĞİLSE null. Dönen dizin yalnız VAR ise döner (büyük/küçük harf farkı çözülür).
 * @param {string|null} projeDizini  `~/.claude/projects/<slug>--claude-worktrees-<ad>` biçimi
 * @param {string} [kokYol]  `<ana>/.claude/worktrees/<ad>` biçimi çalışma dizini
 */
function anaProjeDizinindenTuret(projeDizini, kokYol) {
  try {
    const kok = path.join(os.homedir(), '.claude', 'projects')
    let anaSlug = null
    if (projeDizini) {
      const m = path.basename(projeDizini).match(/^(.+?)--claude-worktrees-/i)
      if (m) anaSlug = m[1]
    }
    if (!anaSlug && kokYol) {
      const duz = String(kokYol).replace(/\\/g, '/')
      const m = duz.match(/^(.*?)\/\.claude\/worktrees\//i)
      if (m) anaSlug = m[1].replace(/[^A-Za-z0-9]/g, '-')
    }
    if (!anaSlug) return null
    const e = fs.readdirSync(kok, { withFileTypes: true }).find((x) => x.isDirectory() && x.name.toLowerCase() === anaSlug.toLowerCase())
    return e ? path.join(kok, e.name) : null
  } catch {
    return null
  }
}

/** Ana projenin dizini (`~/.claude/projects/<ana-kök-adı>`). Çözülemezse null (kapı yine worktree dizinine bakar). */
function anaProjeDizini() {
  // Ortam değişkeni ÖNCE (hafizaDizinleri ile aynı sözleşme): SessionStart kimlik devri bu işlevi doğrudan çağırır;
  // testler ve özel kurulumlar ana proje dizinini buradan verir (CI'da gerçek ~/.claude/projects yok → null dönerdi).
  if (process.env.VENTHUB_ANA_PROJE_DIZINI) return process.env.VENTHUB_ANA_PROJE_DIZINI
  try {
    const { anaKok } = require(path.join(__dirname, '..', '..', 'scripts', 'hijyen', 'ana-kok.cjs'))
    // Claude Code yol→ad kuralı: alfasayısal olmayan her karakter '-'. Sürücü harfi büyük/küçük gelebilir.
    const hedef = String(anaKok()).replace(/[^A-Za-z0-9]/g, '-').toLowerCase()
    const kok = path.join(os.homedir(), '.claude', 'projects')
    const e = fs.readdirSync(kok, { withFileTypes: true }).find(x => x.isDirectory() && x.name.toLowerCase() === hedef)
    return e ? path.join(kok, e.name) : null
  } catch {
    return null
  }
}

/**
 * ⭐ŞERİT ADI YEDEĞİ — ARC-6 2. katman (2026-10-01, ÖLÇÜLDÜ): kapı kimliği dosyanın İLK 600 karakterinde arıyor; her yeni
 * oturumun kimliği değiştiği için başlığı güncellenmemiş durum dosyası "dosya 0" diye compact'ı DURDURUYORDU (ARAÇ'ın kendi
 * dosyasında önceki oturumun kimliği vardı; kimliği yenileyince kapı geçti). Kalıcı çözüm: kimlikle eşleşen dosya YOKSA,
 * oturumun şerit adıyla (sessions kaydındaki `name`; Türkçe katlamalı) başlayan durum dosyası KABUL edilir ve
 * "kimlik eski, güncelle" diye UYARILIR. Bloklamaz; başka şeridin dosyasını kabul etmez (ad ÖNEK eşleşmesi + durum kalıbı).
 */
function oturumAdi(sid) {
  if (!sid) return ''
  try {
    const dizin = process.env.VENTHUB_SESSIONS_DIZINI || path.join(os.homedir(), '.claude', 'sessions')
    for (const f of fs.readdirSync(dizin)) {
      if (!f.endsWith('.json')) continue
      try {
        const j = JSON.parse(fs.readFileSync(path.join(dizin, f), 'utf8'))
        if (j && j.sessionId === sid && typeof j.name === 'string') return j.name
      } catch { /* bozuk kayıt atlanır */ }
    }
  } catch { /* sessions dizini yok */ }
  return ''
}

/** Şerit adı düzleştirme: Türkçe katla, harf-rakam dışını at ("Araç" → "arac"). */
function seritSlug(ad) {
  return asciiKatla(ad).trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
}

/**
 * ⭐AD EKİ (ARC-124, 2026-10-13, ÖLÇÜLDÜ): yeni düzen pencereleri "Araç (yeni düzen)", "Geo-SEO (yeni düzen)" adıyla
 * açılıyor; düzleştirilince "aracyeniduzen" olur ve "arac-" önekiyle eşleşmez → kimlik eşleşmesi yokken kapı compact'ı
 * DURDURDU (Geo-SEO ve Altyapı, 13 Ekim). Parantezli/köşeli ek ad parçası değildir; atılır.
 */
function adEkiniAt(ad) {
  return String(ad || '').replace(/\s*[(\[][^)\]]*[)\]]/g, ' ').replace(/\s+/g, ' ').trim()
}

function pencereKimligiModulu() {
  try {
    return require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-kimligi.cjs'))
  } catch {
    return null
  }
}

/**
 * Oturumun şerit ADAYLARI, en kesinden en zayıfa: (1) agent anahtarının rolü (`settings.local.json` agent ya da
 * kancaya gelen `agent_type`; ARC-124), (2) ek atılmış pencere adı, (3) tam pencere adı (ARC-6 davranışı).
 * @param {string} sid
 * @param {{cwd?: string, agentType?: string}} [ipucu]
 * @returns {{slug: string, kaynak: string}[]} tekil, boşsuz
 */
function seritAdaylari(sid, ipucu) {
  const aday = []
  const ekle = (slug, kaynak) => { if (slug && !aday.some(a => a.slug === slug)) aday.push({ slug, kaynak }) }
  const pk = pencereKimligiModulu()
  if (pk && ipucu) ekle(pk.rolSlug(pk.rolAdi(pk.agentAdi({ cwd: ipucu.cwd, agentType: ipucu.agentType }))), 'agent anahtari')
  const ad = oturumAdi(sid)
  if (ad) {
    ekle(seritSlug(adEkiniAt(ad)), 'pencere adi')
    ekle(seritSlug(ad), 'pencere adi')
  }
  return aday
}

/** Bir şerit ÖNEKİYLE (`<slug>-…`) başlayan durum-kalıbı dosyaları (kök + gunluk/*), en yeni önce. */
function seritOnekiDosyalari(memoryDizinleri, slug) {
  const bulunan = []
  if (!slug) return bulunan
  for (const k of [].concat(memoryDizinleri)) {
    const dizinler = [k]
    try {
      const g = path.join(k, 'gunluk')
      for (const e of fs.readdirSync(g, { withFileTypes: true })) if (e.isDirectory()) dizinler.push(path.join(g, e.name))
    } catch { /* gunluk yok */ }
    for (const d of dizinler) {
      let adlar = []
      try { adlar = fs.readdirSync(d).filter(a => a.endsWith('.md')) } catch { continue }
      for (const ad of adlar) {
        if (!asciiKatla(ad).toLowerCase().startsWith(slug + '-') || !AD_KALIBI.test(ad)) continue
        try { bulunan.push({ ad, tam: path.join(d, ad), mt: fs.statSync(path.join(d, ad)).mtimeMs }) } catch { /* atla */ }
      }
    }
  }
  return bulunan.sort((a, b) => b.mt - a.mt)
}

function oturumunDosyalari(memoryDizinleri, sid, ipucu) {
  const sidli = sidIleDosyalar(memoryDizinleri, sid)
  if (sidli.length) return sidli
  for (const a of seritAdaylari(sid, ipucu)) {
    const yedek = seritOnekiDosyalari(memoryDizinleri, a.slug).map(d => ({ ...d, seritEslesmesi: a.slug, eslesmeKaynagi: a.kaynak }))
    if (yedek.length) return yedek
  }
  return sidli
}

/**
 * ⭐KİMLİK DEVRİ (ARC-124): yeni düzen penceresi her açılışta YENİ oturum kimliği alır; rolün durum dosyası ise eski
 * kimliği taşır. SessionStart bu işlevi çağırır: rolün en yeni durum dosyasında frontmatter `originSessionId` eskiyse yeni
 * sid yazılır (dosyanın DEĞİŞTİRME ZAMANI korunur; yoksa bayat dosya taze görünürdü). Devir yapılmayan haller:
 *  · alan yok (frontmatter başka biçimde) — uydurma alan eklenmez,
 *  · eski kimlik hâlâ CANLI bir pencere kaydında (iki pencere aynı dosyayı çekiştirmesin; canlıMi dışarıdan verilir).
 * Fırlatmaz: hata → { devir: false, sebep }.
 * @param {{sid: string, slug: string, memoryDizinleri: string|string[], canliMi?: (sid: string) => boolean}} p
 * @returns {{devir: boolean, sebep?: string, dosya?: string, tam?: string, eski?: string, yeni?: string}}
 */
function kimlikDevret({ sid, slug, memoryDizinleri, canliMi } = {}) {
  try {
    if (!sid || !slug) return { devir: false, sebep: 'girdi-yok' }
    const adaylar = seritOnekiDosyalari(memoryDizinleri, slug)
    if (!adaylar.length) return { devir: false, sebep: 'dosya-yok' }
    const d = adaylar[0]
    const govde = fs.readFileSync(d.tam, 'utf8')
    const m = govde.slice(0, 600).match(/originSessionId:[ \t]*(\S+)/)
    if (!m) return { devir: false, sebep: 'alan-yok', dosya: d.ad }
    const eski = m[1].replace(/^["']|["']$/g, '')
    if (eski.toLowerCase() === String(sid).toLowerCase()) return { devir: false, sebep: 'ayni', dosya: d.ad, eski }
    if (typeof canliMi === 'function' && canliMi(eski)) return { devir: false, sebep: 'eski-canli', dosya: d.ad, eski }
    const st = fs.statSync(d.tam)
    fs.writeFileSync(d.tam, govde.replace(m[0], 'originSessionId: ' + sid), 'utf8')
    try { fs.utimesSync(d.tam, st.atime, st.mtime) } catch { /* zaman geri yazılamadı: devir yine de geçerli */ }
    return { devir: true, dosya: d.ad, tam: d.tam, eski, yeni: sid }
  } catch (e) {
    return { devir: false, sebep: 'hata:' + ((e && (e.code || e.message)) || 'bilinmeyen') }
  }
}

/** Son taramada açılamayan/okunamayan .md sayısı (ARC-137): "okunamadı" ile "yok"u ayırmak için. */
let okumaSorunu = 0
function okumaSorunuSayisi() {
  return okumaSorunu
}

/** Eşzamanlı kısa bekleme (kapı eşzamanlı bir betik; busy-wait değil, Atomics.wait). */
function beklet(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    /* bekleme desteklenmiyorsa hemen devam */
  }
}

/** Frontmatter bloğunda (ilk `---` çifti) `type: feedback` satırı varsa ders dosyasıdır (ARC-22). */
function dersDosyasiMi(govde) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(govde)
  return !!m && /^[ \t]*type:[ \t]*["']?feedback["']?[ \t]*$/im.test(m[1])
}

function sidIleDosyalar(memoryDizinleri, sid) {
  okumaSorunu = 0
  // Eski çağrı biçimi (tek dizin dizgisi) çalışmaya devam eder; günlük alt klasörleri de tarar.
  const kokler = [].concat(memoryDizinleri)
  const dizinler = []
  for (const k of kokler) {
    dizinler.push(k)
    try {
      const g = path.join(k, 'gunluk')
      for (const e of fs.readdirSync(g, { withFileTypes: true })) if (e.isDirectory()) dizinler.push(path.join(g, e.name))
    } catch { /* gunluk yok */ }
  }
  const benzersiz = dizinler.filter((d, i) => dizinler.indexOf(d) === i)
  const adEsleseni = []
  const icerikEsleseni = []
  const tara = (memoryDir) => {
    let adlar = []
    try {
      adlar = fs.readdirSync(memoryDir).filter(a => a.endsWith('.md'))
    } catch (e) {
      // Dizin hiç yoksa (ENOENT) sorun değil: günlük alt klasörleri var-yok diye denenir. Başka hata okunamadı demektir.
      if (!e || e.code !== 'ENOENT') okumaSorunu++
      return
    }
    for (const ad of adlar) {
      const tam = path.join(memoryDir, ad)
      try {
        const govde = fs.readFileSync(tam, 'utf8')
        // Kimlik yalnız frontmatter'da aranır: gövdede geçen bir sid ATIFTIR, sahiplik değil.
        if (!sid || !govde.slice(0, 600).includes(sid)) continue
        // ARC-22: `type: feedback` ders dosyasıdır; adında "state"/"durum" geçse de durum adayı sayılmaz.
        if (dersDosyasiMi(govde)) continue
        const kayit = { ad, tam, mt: fs.statSync(tam).mtimeMs }
        // İçerik eşiği 1 — ÖLÇÜLDÜ 2026-08-28, ilk yazdığım 2 değeri ÖLÜ KATMAN üretiyordu:
        // filodaki gerçek durum dosyaları bu dört desenden yalnız BİRİNİ tutuyor
        // (altyapi-lane-day: 1 alan), ders dosyaları ise SIFIR (dizin-olcum-kanit-dersleri: 0,
        // dizin-kapi-test-dersleri: 0). Yani 1, durum dosyasını yakalar ve dersi yine dışlar;
        // 2 ise ikisini birden dışlıyordu — katman hiç iş görmüyordu ve bunu ancak ölçünce gördüm.
        if (AD_KALIBI.test(ad)) adEsleseni.push(kayit)
        else if (DORT_ALAN.filter(a => a.desen.test(asciiKatla(govde))).length >= 1) icerikEsleseni.push(kayit)
      } catch { okumaSorunu++ /* okunamayan dosya kapıyı düşürmez; ama "yok" denmez (ARC-137) */ }
    }
  }
  for (const d of benzersiz) tara(d)
  const secilen = adEsleseni.length ? adEsleseni : icerikEsleseni
  return secilen.sort((a, b) => b.mt - a.mt)
}

/**
 * DIŞARIDAN kullanılan yüzey — `session-board.cjs`'in SessionStart(compact) kolu bunu çağırır.
 * Aynı çözümleme iki yerde iki kez yazılırsa bir gün ayrışır; bu depoda o sınıf bir gün
 * kaybettirdi (saf fonksiyon doğruydu, yazma noktası onu kullanmıyordu).
 */
function durumDosyasiBul(sid, transcriptPath, ipucu) {
  const pd = projeDiziniBul(sid, transcriptPath)
  if (!pd) return null
  const liste = oturumunDosyalari(hafizaDizinleri(pd, ipucu), sid, ipucu)
  return liste.length ? liste[0] : null
}

/**
 * Dosyanın SON bloğu: son `##` başlığından sonuna kadar.
 *
 * Niçin son blok, tüm dosya değil: durum dosyaları gün boyunca büyüyor (bugün 57 satır) ve
 * hepsini bağlama basmak, kırpılmış bağlamı yeniden doldurmak olur. En taze blok, dönüşte
 * gereken tek şey. Başlık yoksa son 40 satır — biçimi tutmayan dosyada da bir şey vermek,
 * hiçbir şey vermemekten iyi.
 */
function sonBlok(yol, enFazlaSatir = 60) {
  let govde = ''
  try {
    govde = fs.readFileSync(yol, 'utf8')
  } catch {
    return '(durum dosyasi okunamadi)'
  }
  const satirlar = govde.split(/\r?\n/)
  let bas = -1
  for (let i = satirlar.length - 1; i >= 0; i--) {
    if (/^##\s/.test(satirlar[i])) { bas = i; break }
  }
  const dilim = bas >= 0 ? satirlar.slice(bas) : satirlar.slice(-40)
  return dilim.slice(0, enFazlaSatir).join('\n')
}

/**
 * Yaşı okunur yazar (Ops 09-29: iki günlük dosya "2880 dakika" diye görünüyordu): 2 saate kadar dakika,
 * 2 güne kadar saat, sonrası gün. Uyarının işi bayatlığın BÜYÜKLÜĞÜNÜ tek bakışta göstermek.
 */
function yasMetni(dk) {
  if (dk < 120) return dk + ' dakika'
  if (dk < 48 * 60) return Math.round(dk / 60) + ' saat'
  return Math.round(dk / 1440) + ' gun'
}

/**
 * Özete AYNEN taşınacak yönerge metni (ARC-69). Durum dosyasının SON bloğunu sınırlı uzunlukta verir; bayatsa
 * (YONERGE_BAYAT_DK) dönüşte ilk işin son konuşma dökümünü okumak olduğunu söyler. Blok okunamazsa yönerge
 * ÜRETİLMEZ ama bunu açıkça söyler (sessiz değil). Saf işlev: dosya okumak dışında yan etkisi yok.
 *
 * @param {{ad: string, tam: string}} dosya  durum dosyası (oturumunDosyalari öğesi)
 * @param {number} yasDk  dosyanın yaşı (dakika)
 * @param {string} sid  oturum kimliği (son-konusma dökümünün adı için)
 * @returns {string}
 */
function ozetYonergesi(dosya, yasDk, sid) {
  let blok = sonBlok(dosya.tam)
  if (blok === '(durum dosyasi okunamadi)') {
    return '[precompact] OZET YONERGESI URETILEMEDI: ' + dosya.ad + ' okunamadi. Donuste durum dosyani ELLE ac.\n'
  }
  if (blok.length > YONERGE_MAX_KARAKTER) {
    const atilan = blok.length - YONERGE_BAS_KARAKTER - YONERGE_SON_KARAKTER
    blok =
      blok.slice(0, YONERGE_BAS_KARAKTER) +
      '\n[... ' + atilan + ' karakter kirpildi: blogun tamami ' + dosya.ad + ' dosyasinda ...]\n' +
      blok.slice(-YONERGE_SON_KARAKTER)
  }
  const satirlar = [
    '[precompact] OZET YONERGESI: asagidaki blok ' + dosya.ad + ' dosyasinin SON blogudur (' + yasMetni(yasDk) +
      ' once guncellenmis). Ozetin ILK satirlarina AYNEN tasi; ozetleme, kisaltma, yeniden yazma.',
  ]
  if (yasDk > YONERGE_BAYAT_DK) {
    const dokum = sid ? 'son-konusma-' + sid + '.md' : 'son konusma dokumunu'
    satirlar.push(
      '[precompact] DURUM DOSYASI BAYAT (' + yasMetni(yasDk) + '): bu blok son konusmayi yansitmiyor olabilir. ' +
        'Donuste ILK IS: ' + dokum + ' dosyasini oku (Recep\'in son sozleri orada).',
    )
  }
  satirlar.push('<<<DURUM-DOSYASI-SON-BLOK', blok, 'DURUM-DOSYASI-SON-BLOK>>>')
  return satirlar.join('\n') + '\n'
}

function main() {
const girdi = girdiOku()
const sid = girdi.session_id || girdi.sessionId || process.env.CLAUDE_SESSION_ID || ''
const tetik = girdi.trigger || 'manual'
try { require('./kanca-sayac.cjs').say('precompact-durum-kapisi', 'kosu', sid) } catch { /* sayaç kancayı bozmaz */ }

if (process.env.VENTHUB_PRECOMPACT_KAPALI === '1') {
  process.stdout.write('[precompact] kapi ATLANDI (VENTHUB_PRECOMPACT_KAPALI=1).\n')
  process.exit(0)
}

const projeDizini = projeDiziniBul(sid, girdi.transcript_path || girdi.transcriptPath)
if (!projeDizini) {
  // Kapıyı fail-open bırakıyoruz AMA sessiz değil: sebebi bilinmeli.
  process.stdout.write(
    '[precompact] proje dizini COZULEMEDI (sid=' + (sid || 'YOK') + ') — durum tazeligi ' +
      'OLCULEMEDI. Compact bloklanmadi; durum dosyani ELLE guncelle.\n',
  )
  process.exit(0)
}

const memoryDir = path.join(projeDizini, 'memory')
const ipucu = { cwd: girdi.cwd, agentType: girdi.agent_type }
// ARC-247: OPS dışı pencere rolü = departman. Alt ajan (agent_id dolu) ya da rol okunamazsa false: eski alan aynen.
const departmanPenceresi = (() => {
  if (girdi.agent_id) return false
  const pk = pencereKimligiModulu()
  if (!pk) return false
  try {
    const rol = pk.rolAdi(pk.agentAdi(ipucu))
    return rol !== '' && rol !== 'OPS'
  } catch {
    return false
  }
})()
const tarananDizinler = hafizaDizinleri(projeDizini, ipucu)

// ⭐ÇÖZÜLEMEDİ ≠ DOSYA YOK (ARC-137): hiçbir hafıza dizini bulunamadıysa kapı "dosya 0" diyemez; bakacağı yer yoktu.
// Önceden bu hal da bloklanıyordu (ana kök git'ten çözülemeyince yanlış dizin taranıp compact durduruluyordu).
if (tarananDizinler.length === 0) {
  process.stdout.write(
    '[precompact] hafiza dizini COZULEMEDI (' + memoryDir + ' yok; sid=' + (sid || 'YOK') + ') — durum dosyasi ' +
      'OLCULEMEDI. Compact bloklanmadi; durum dosyani ELLE guncelle.\n',
  )
  process.exit(0)
}

let dosyalar = oturumunDosyalari(tarananDizinler, sid, ipucu)
// ⭐OKUNAMAYAN DOSYA ≠ DOSYA YOK (ARC-137): bir .md kilitliyken/yazılırken okunamazsa tarama onu sessizce atlıyordu ve
// "dosya 0" çıkıyordu. Okuma sorunu varsa bir kez yeniden denenir; hâlâ boşsa kapı bloklamaz, sebebi söyler.
let okumaSorunu = okumaSorunuSayisi()
if (dosyalar.length === 0 && okumaSorunu > 0) {
  beklet(400)
  dosyalar = oturumunDosyalari(tarananDizinler, sid, ipucu)
  okumaSorunu = okumaSorunuSayisi()
}
if (dosyalar.length === 0 && okumaSorunu > 0) {
  process.stdout.write(
    '[precompact] durum dosyasi OLCULEMEDI — ' + okumaSorunu + ' hafiza dosyasi okunamadi (' +
      tarananDizinler.join(' + ') + '). Compact bloklanmadi; durum dosyani ELLE guncelle.\n',
  )
  process.exit(0)
}
const uyarilar = []

// KOL 1 — durum dosyası hiç yok mu? Tek BLOKLAYAN kol.
if (dosyalar.length === 0) {
  process.stderr.write(
    '⛔ COMPACT DURDURULDU — bu oturumun HIC durum dosyasi yok (' +
      (tarananDizinler.length ? tarananDizinler.join(' + ') : memoryDir) + ' ve gunluk/* altlarinda ' +
      'originSessionId=' + (sid || 'YOK') + ' tasiyan dosya 0).\n' +
      'Compact baglami kirpar; yazilmayan sey KAYBOLUR. Once durum dosyani yaz:\n' +
      '  <serit>-lane-day-<tarih>.md, frontmatter metadata.originSessionId = ' + sid + '\n' +
      'Icinde DORT SABIT ALAN olsun: son girdi / acik kuyruk / verilen sozler / ' +
      (departmanPenceresi ? "bekleyen kararlar (departmanda: OPS'a iletilen sorular, kart no ile; Recep'e soru yazilmaz).\n" : 'bekleyen kararlar.\n') +
      'Yazdiktan sonra /compact tekrar. Zorunluysa: VENTHUB_PRECOMPACT_KAPALI=1\n',
  )
  try { require('./kanca-sayac.cjs').say('precompact-durum-kapisi', 'deny', sid) } catch { /* sayaç kancayı bozmaz */ }
  process.exit(2)
}

// KOL 2 — en taze dosya bayat mı? (uyarır, bloklamaz)
const enTaze = dosyalar[0]
if (enTaze.seritEslesmesi) {
  uyarilar.push(
    'KIMLIK ESKI: ' + enTaze.ad + ' dosyasinin originSessionId alani bu oturumu (' + sid + ') gostermiyor; "' +
      enTaze.seritEslesmesi + '" serit ' + (enTaze.eslesmeKaynagi === 'agent anahtari' ? '(agent anahtari)' : 'adiyla') +
      ' eslesti ve KABUL edildi. Kimligi guncelle (sonraki acilis ayni yere takilmasin; SessionStart devri bunu kendiliginden yapar).',
  )
}
const yasDk = Math.round((Date.now() - enTaze.mt) / 60000)
if (yasDk > BAYAT_ESIK_DK) {
  uyarilar.push(
    'BAYAT: en taze durum dosyan ' + yasMetni(yasDk) + ' onceki (esik ' + BAYAT_ESIK_DK +
      ' dk) — ' + enTaze.ad + '. Bu turda konusulanlar ORADA YOK.',
  )
}

// KOL 3 — dört sabit alan var mı? (uyarır, bloklamaz)
try {
  const govde = fs.readFileSync(enTaze.tam, 'utf8')
  const katlanmis = asciiKatla(govde)
  const eksik = dortAlan(departmanPenceresi).filter(a => !a.desen.test(katlanmis)).map(a => a.ad)
  if (eksik.length) {
    uyarilar.push('EKSIK ALAN (' + enTaze.ad + '): ' + eksik.join(', ') + ' — donuste bu sorular cevapsiz kalir.')
  }
} catch { /* gövde okunamadıysa alan denetimi atlanır, bayatlık kolu yine çalışır */ }

// KOL 4 — MEMORY.md boyut bekçisi. Kırpma SESSIZ olduğu için uyarı compact anında değerli:
// hafıza yazımı tam bu anda yoğunlaşıyor ve indeks satırı eklemek isteyen burada uyarılmalı.
try {
  const idx = path.join(memoryDir, 'MEMORY.md')
  // Satır sayısı: sondaki satır sonu fazladan satır sayılmaz (bekçi kancasıyla aynı ölçü).
  const govde = fs.readFileSync(idx, 'utf8')
  const satir = govde === '' ? 0 : govde.split(/\r?\n/).length - (/\r?\n$/.test(govde) ? 1 : 0)
  const boy = govde.trim().length // Claude'un kestiği birim: kırpılmış metnin karakter uzunluğu
  const ol = boy + ' karakter / ' + satir + ' satir'
  if (boy > MEMORY_ESIK_KARAKTER || satir > MEMORY_ESIK_SATIR) {
    uyarilar.push(
      '⛔MEMORY.md ' + ol + ' — SERT esik ' + MEMORY_ESIK_KARAKTER + ' karakter / ' + MEMORY_ESIK_SATIR +
        ' satir ASILDI. Bu bir haber degil OTOPSI: alt satirlar SESSIZCE kirpilmis olabilir ve o ' +
        'dersler hicbir oturuma yuklenmez. HEMEN katla; olcu karakter YA DA satir, hangisi once dolarsa.',
    )
  } else if (boy >= MEMORY_YUMUSAK_ESIK_KARAKTER || satir >= MEMORY_YUMUSAK_ESIK_SATIR) {
    // ⭐YUMUŞAK eşik: taşmadan ÖNCE söyler; sert eşiğe hâlâ pay var (5.000 karakter / 40 satır).
    uyarilar.push(
      'MEMORY.md ' + ol + ' — YUMUSAK esik ' + MEMORY_YUMUSAK_ESIK_KARAKTER + ' karakter / ' +
        MEMORY_YUMUSAK_ESIK_SATIR + ' satir asildi, sert esige ' + (MEMORY_ESIK_KARAKTER - boy) + ' karakter / ' +
        (MEMORY_ESIK_SATIR - satir) + ' satir kaldi. Yeni satir EKLEMEDEN once ' +
        'eski ders satirlarini dizin-*.md dosyalarina katla; indekste isaretci birak.',
    )
  }
} catch { /* indeks yoksa bu kol sessiz geçer */ }

// KOL 5 — durum dosyası büyüdüyse eski blokları arşive TAŞIR (ARC-449, OPS onayı 25 Aralık; ARC-341 betiği, silme yok).
// Taşıma yalnız oturumun KENDİ durum dosyasında, eşik (varsayılan 500 KB) aşılınca, 30 günden eski bloklarda olur; son blok hiç taşınmaz,
// dosya zamanı korunur, arşive önce eklenir. Hata kancayı bozmaz. VANA: VENTHUB_DURUM_ARSIV_KAPAT=1.
if (process.env.VENTHUB_DURUM_ARSIV_KAPAT !== '1') {
  try {
    const esik = Number(process.env.VENTHUB_DURUM_ARSIV_BAYT) > 0 ? Number(process.env.VENTHUB_DURUM_ARSIV_BAYT) : 500 * 1024
    // Yalnız oturumun KENDİ dosyası: şerit adı/önek eşleşmesiyle (başka pencerenin olabilir) gelen dosyaya YAZILMAZ (denetçi U3).
    if (!enTaze.seritEslesmesi && fs.statSync(enTaze.tam).size > esik) {
      const r = require('../../scripts/hijyen/durum-arsivle.cjs').arsivle(enTaze.tam, { yaz: true })
      if (r.yazildi) uyarilar.push('ARSIV: ' + enTaze.ad + ' ' + Math.round(esik / 1024) + ' KB esigini astigi icin ' + r.tasinan + ' eski blok arsiv/ dizinine tasindi (silinmedi): ' + r.arsiv)
    }
  } catch (e) {
    // compact etkilenmez ama sessiz kalmaz: başarısız taşıma arşive kopya bırakmış olabilir (denetçi U4), her compact'ta görünür.
    uyarilar.push('ARSIV BASARISIZ: ' + enTaze.ad + ' eski bloklar tasinamadi (' + String((e && e.message) || e).split('\n')[0].slice(0, 100) + '); arsiv/ dizininde kopya kalmis olabilir, elle: node scripts/hijyen/durum-arsivle.cjs <dosya>')
  }
}

if (uyarilar.length) {
  process.stdout.write(
    '[precompact] durum kapisi — ' + uyarilar.length + ' uyari (tetik: ' + tetik + ', compact BLOKLANMADI):\n' +
      uyarilar.map(u => '  ⚠ ' + u).join('\n') + '\n' +
      '  YAPILACAK: compact ONCESI ' + enTaze.ad + ' dosyasini guncelle.\n',
  )
} else {
  process.stdout.write(
    '[precompact] durum kapisi TEMIZ — ' + enTaze.ad + ' ' + yasDk + ' dk once guncellenmis, dort alan tam.\n',
  )
}
// ARC-69: uyarı olsun olmasın özetin başına durum dosyasının son bloğu yönergesi (kapı BLOKLAMADI, yalnız ekler).
process.stdout.write(ozetYonergesi(enTaze, yasDk, sid))
process.exit(0)
}

// `require` edildiğinde kapı KOŞMAMALI: session-board.cjs bu dosyayı modül olarak çağırıyor ve
// stdin okuyup process.exit çağıran bir modül, çağıranın oturumunu öldürürdü.
module.exports = {
  durumDosyasiBul, sonBlok, projeDiziniBul, hafizaDizinleri, oturumunDosyalari, BAYAT_ESIK_DK, MEMORY_ESIK_KARAKTER, DORT_ALAN, dortAlan, AD_KALIBI, yasMetni,
  ozetYonergesi, YONERGE_MAX_KARAKTER, YONERGE_BAYAT_DK,
  // ARC-124 (yeni düzen kimlik devri): şerit adayları, önekli dosya listesi, SessionStart devri.
  seritAdaylari, seritOnekiDosyalari, kimlikDevret, adEkiniAt, seritSlug, anaProjeDizini,
  // ARC-137: git'siz ana dizin türetme ve "okunamadı ≠ yok" sayacı.
  anaProjeDizinindenTuret, okumaSorunuSayisi, sidIleDosyalar,
  // Testin ölçütü KOPYALAMAMASI için dışa açık: kapının katlaması ile testin katlaması
  // ayrışırsa biri bayatlar ve yanlış alarm sessizce geri gelir.
  asciiKatla,
}
if (require.main === module) main()
