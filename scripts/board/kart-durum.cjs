#!/usr/bin/env node
/**
 * KART DURUMU — ALT-326 (yeni site: "bekleyen menü sayfası" listesinin kart durumu).
 *
 * NİÇİN VAR: canlı menü testi (apps/site/e2e/menu.e2e.ts, INV-YENI-SITE-MENU-1) henüz yazılmamış sayfalar yüzünden kırmızıdır.
 * Kapı gevşemez; bunun yerine "bekleyen sayfa" listesi (apps/site/e2e/bekleyen-menu.ts) her adresi bir Ürün kartına (URN-…) bağlar.
 * Test, 4xx veren bir adresi YALNIZ kartı AÇIKSA "bilinen" sayar; kart Done ise ya da adres listede yoksa kırmızıdır.
 * Testin Kanban'a erişimi yoktur (CI'da pano dosyası yok). Bu betik kart durumunu panodan okuyup commit'li bir dosyaya
 * (apps/site/e2e/kart-durum.json) yazar; dosyanın doğruluğu iki yerden ölçülür:
 *   - DB'siz (her PR, vitest): hash içerikle tutarlı, alanlar tutarlı, listedeki her URN dosyada var (elle düzenleme yakalanır).
 *   - DB'li (yerel, merge ritüeli): `--dogrula` dosyayı panonun O ANKİ okumasıyla karşılaştırır (kart Done olmuş ama dosya
 *     "açık" diyorsa kırmızı). Hash TEK BAŞINA kimlik kanıtı değildir: dosyayı da hash'i de elle yazan biri DB'siz ölçümü geçer;
 *     o yüzden panoyla karşılaştırma (--dogrula) ayrıca vardır ve ritüelde koşar.
 *
 * KULLANIM:
 *   node scripts/board/kart-durum.cjs --yaz [--degisirse]   dosyayı üretir (yalnız bekleyen-menu.ts'teki URN'ler);
 *                                                           --degisirse: içerik (hash) aynıysa dosyaya dokunmaz
 *   node scripts/board/kart-durum.cjs --dogrula             dosyayı panonun şimdiki durumuyla karşılaştırır
 *   Ortak: --db <sqlite> --menu <bekleyen-menu.ts> --cikti <kart-durum.json> --simdi <ISO> (son ikisi testler için)
 *
 * ÇIKIŞ KODU (sessiz yeşil YOK):
 *   0 = tamam (yazıldı / değişmedi / doğrulandı)
 *   1 = kırmızı: fark, dosya bozuk/elle düzenlenmiş, kart bulunamadı ya da belirsiz, Done kartta completedAt yok
 *   2 = kullanım hatası
 *   3 = ÖLÇÜLEMEDİ: pano dosyası yok ya da okunamadı (CI'da beklenen durum; "geçti" DEĞİLDİR)
 *
 * PANO: ana deponun `.wrongstack/kanbans/_kanban.sqlite` dosyası, node:sqlite `readOnly` (kanban-anlik.cjs ile aynı yol; ASLA YAZMAZ).
 * kanban-anlik.cjs'in kendisi çağrılmaz: o arşivli kartları atlar, burada Done+arşivli kart "Done" olarak görünmeli. Kartlar NUMARAYLA değil
 * kart kimliğiyle (UUID) eşlenir: numara tekil değildir (kanban-anlik belgesi). Numara yalnız ilk bağlamada kullanılır ve belirsizse
 * (aynı numaralı birden çok kart) tahmin edilmez, kırmızıdır.
 *
 * DOSYA (apps/site/e2e/kart-durum.json): { surum, not, uretici, generatedAt, hash, kartlar: [{ urn, id, numara, sutun, columnId,
 * durum, acik, completedAt }] }. Hash = sha256(kanonik kartlar JSON'u: urn'e göre sıralı, alan sırası sabit). `generatedAt` hash'e
 * GİRMEZ (aynı içerik yeniden üretilince hash değişmesin); tazelik ayrı ölçülür (e2e: 3 günden eskiyse bilinen sayılmaz).
 * Done = `columnId === 'done'` (arşivli de olsa); Done kartta `completedAt` ZORUNLU, yoksa üretim reddedilir (tarih uydurulmaz).
 * Açık kartta completedAt her zaman null yazılır (Done'dan geri alınan kartın eski tarihi dosyaya girmesin).
 */
'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const DEPO = path.resolve(__dirname, '..', '..')
const MENU_DOSYASI = path.join(DEPO, 'apps', 'site', 'e2e', 'bekleyen-menu.ts')
const CIKTI_DOSYASI = path.join(DEPO, 'apps', 'site', 'e2e', 'kart-durum.json')
const SURUM = 1
/** Kanonik alan sırası: hash bu sırayla serileştirilen kayıt üstünden alınır. */
const KANONIK_ALANLAR = ['urn', 'id', 'numara', 'sutun', 'columnId', 'durum', 'acik', 'completedAt']
const URN_DESENI = /^URN-\d{1,5}$/
/** Başlığın başındaki kart numarası; bitişik harf eki ("URN-202a") numara sayılmaz (siradaki-kart-no.cjs ile aynı kural). */
const BASLIK_NUMARASI = /^\s*([A-Za-z0-9]{2,6})-(\d{1,5})(?![A-Za-z0-9])/
const NOT = 'Elle düzenlenmez: node scripts/board/kart-durum.cjs --yaz (ALT-326). Doğrulama: node scripts/board/kart-durum.cjs --dogrula'

const CIKIS = { TAMAM: 0, KIRMIZI: 1, KULLANIM: 2, OLCULEMEDI: 3 }

class OlculemediHatasi extends Error {}

// ─────────────────────────────────────────────────────────────────────────────
// SAF YARDIMCILAR (DB'siz; testler ve e2e doğrudan çağırır)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * bekleyen-menu.ts'ten URN listesini ve adresleri çıkarır. SAF. Biçim KATI: `export const BEKLEYEN_MENU … = {` ile ilk satır başı `}`
 * arasındaki her satır boş, `//` yorumu ya da `'/yol': 'URN-NNN',` olmalı; başka biçim (örn. çok satırlı değer, hesaplanan anahtar)
 * sessizce atlanmaz, hata verir (atlanan satır "kartı olmayan adres" olurdu).
 * @returns {{ girdiler: Array<{adres: string, urn: string}>, urnler: string[] }}
 */
function bekleyenGirdileri(menuMetni) {
  const metin = String(menuMetni).replace(/\r\n/g, '\n')
  const bas = /^export const BEKLEYEN_MENU\b[^=\n]*=[ \t]*\{[ \t]*$/m.exec(metin)
  if (!bas) throw new Error('bekleyen-menu.ts: "export const BEKLEYEN_MENU … = {" satırı bulunamadı')
  const kalan = metin.slice(bas.index + bas[0].length).split('\n')
  const girdiler = []
  const goruldu = new Set()
  let kapandi = false
  for (const ham of kalan.slice(1)) {
    const satir = ham.trim()
    if (ham === '}' || ham.startsWith('} ')) {
      kapandi = true
      break
    }
    if (satir === '' || satir.startsWith('//')) continue
    const m = /^'(\/[^']+)':\s*'(URN-\d{1,5})',?\s*(?:(?<!:)\/\/.*)?$/.exec(satir)
    if (!m) throw new Error(`bekleyen-menu.ts: tanınmayan satır (biçim "'/yol': 'URN-NNN'," olmalı): ${satir.slice(0, 80)}`)
    if (goruldu.has(m[1])) throw new Error(`bekleyen-menu.ts: aynı adres iki kez: ${m[1]}`)
    goruldu.add(m[1])
    girdiler.push({ adres: m[1], urn: m[2] })
  }
  if (!kapandi) throw new Error('bekleyen-menu.ts: BEKLEYEN_MENU bloğu kapanmıyor (satır başında "}" yok)')
  // ARC-425: BOŞ LİSTE GEÇERLİDİR (menüdeki her adres 200 vermek zorunda = en sıkı hâl). "Ayrıştırma başarısız, liste boş göründü" yine kırmızıdır
  // ve BU DÖNGÜDEN gelir: `BEKLEYEN_MENU … = {` bildirimi bulunmadıysa, blok `}` ile kapanmadıysa ya da gövdede boş/yorum dışı tanınmayan
  // bir satır varsa yukarıda hata verilir; yani boş sonuç yalnız gövdenin gerçekten boş/yorum olduğu iki satırlı bloktan çıkar.
  // Tek satırlık `= {}` biçimi bilerek tanınmaz (vitrin-teslim-kapisi.cjs de iki satırlı gövdeyi bekler).
  return { girdiler, urnler: [...new Set(girdiler.map((g) => g.urn))].sort(), bos: girdiler.length === 0 }
}

/** Kayıtları kanonik biçime sokar: urn'e göre sıralı, alan sırası sabit, fazladan alan atılır. SAF. */
function kanonikKartlar(kartlar) {
  return [...kartlar]
    .sort((a, b) => (a.urn < b.urn ? -1 : a.urn > b.urn ? 1 : 0))
    .map((k) => Object.fromEntries(KANONIK_ALANLAR.map((alan) => [alan, k[alan] === undefined ? null : k[alan]])))
}

/** "sha256:<hex>": kanonik kartların JSON'u üstünden. `generatedAt` ve dosya biçimi hash'e girmez. SAF. */
function hashHesapla(kartlar) {
  return 'sha256:' + crypto.createHash('sha256').update(JSON.stringify(kanonikKartlar(kartlar)), 'utf8').digest('hex')
}

function gecerliTarih(deger) {
  return typeof deger === 'string' && deger !== '' && Number.isFinite(Date.parse(deger))
}

/**
 * Dosyanın DB'siz tutarlılığı: biçim, alan türleri, sıra, tekillik, hash, acik/completedAt kuralları, listedeki URN kümesiyle eşitlik.
 * SAF; boş dizi = sorun yok. Elle düzenleme (alan değişti ama hash eski) burada yakalanır.
 * @param {unknown} dosya  JSON.parse sonucu
 * @param {{ beklenenUrnler?: readonly string[] }} [secenek]
 * @returns {string[]}
 */
function dosyaSorunlari(dosya, secenek = {}) {
  if (dosya === null || typeof dosya !== 'object' || Array.isArray(dosya)) return ['dosya bir nesne değil']
  const sorun = []
  if (dosya.surum !== SURUM) sorun.push(`surum ${SURUM} değil (${JSON.stringify(dosya.surum)})`)
  if (!gecerliTarih(dosya.generatedAt)) sorun.push('generatedAt geçerli bir tarih değil')
  if (typeof dosya.hash !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(dosya.hash)) sorun.push('hash "sha256:<64 hex>" biçiminde değil')
  // ARC-425: kartlar BOŞ olabilir YALNIZ çağıran boş beklenen listeyi açıkça verdiyse (bekleyen liste de boş). Beklenen verilmediyse ya da doluysa
  // boş dosya hâlâ kırmızıdır (liste ile dosyanın birlikte boşalması dışında boş kart listesi bozulmadır).
  const bosBeklenir = Array.isArray(secenek.beklenenUrnler) && secenek.beklenenUrnler.length === 0
  if (!Array.isArray(dosya.kartlar) || (dosya.kartlar.length === 0 && !bosBeklenir)) {
    sorun.push('kartlar boş ya da dizi değil')
    return sorun
  }
  const sirali = [...KANONIK_ALANLAR].sort().join(',')
  const urnler = []
  const kimlikler = new Set()
  for (const [i, k] of dosya.kartlar.entries()) {
    const ad = k && typeof k === 'object' && typeof k.urn === 'string' ? k.urn : `kartlar[${i}]`
    if (k === null || typeof k !== 'object' || Array.isArray(k)) {
      sorun.push(`${ad}: kayıt nesne değil`)
      continue
    }
    if (Object.keys(k).sort().join(',') !== sirali) sorun.push(`${ad}: alan kümesi beklenenden farklı (${Object.keys(k).sort().join(',')})`)
    for (const alan of ['urn', 'id', 'numara', 'sutun', 'columnId', 'durum']) {
      if (typeof k[alan] !== 'string' || k[alan] === '') sorun.push(`${ad}: ${alan} boş ya da metin değil`)
    }
    if (typeof k.urn === 'string' && !URN_DESENI.test(k.urn)) sorun.push(`${ad}: urn "URN-NNN" biçiminde değil`)
    if (k.numara !== k.urn) sorun.push(`${ad}: numara (${JSON.stringify(k.numara)}) urn ile aynı değil`)
    if (typeof k.acik !== 'boolean') sorun.push(`${ad}: acik boolean değil`)
    else if (typeof k.columnId === 'string' && k.acik !== (k.columnId !== 'done')) {
      sorun.push(`${ad}: acik=${k.acik} ama columnId=${JSON.stringify(k.columnId)} (Done ⇔ acik=false)`)
    }
    if (k.acik === false && !gecerliTarih(k.completedAt)) sorun.push(`${ad}: kart Done ama completedAt yok ya da geçersiz (Done kartta zorunlu)`)
    if (k.acik === true && k.completedAt !== null) sorun.push(`${ad}: kart açık ama completedAt dolu (açık kartta null olmalı)`)
    if (typeof k.id === 'string') {
      if (kimlikler.has(k.id)) sorun.push(`${ad}: kart kimliği tekrar ediyor`)
      kimlikler.add(k.id)
    }
    if (typeof k.urn === 'string') urnler.push(k.urn)
  }
  if (new Set(urnler).size !== urnler.length) sorun.push('aynı urn birden çok kez var')
  if (urnler.join(',') !== [...urnler].sort().join(',')) sorun.push('kartlar urn sırasında değil')
  if (typeof dosya.hash === 'string' && sorun.length === 0) {
    const hesap = hashHesapla(dosya.kartlar)
    if (hesap !== dosya.hash) sorun.push(`hash içerikle tutarsız (dosya ${dosya.hash.slice(0, 15)}…, içerikten ${hesap.slice(0, 15)}…): dosya elle düzenlenmiş`)
  }
  if (secenek.beklenenUrnler) {
    const beklenen = [...new Set(secenek.beklenenUrnler)].sort()
    const var_ = new Set(urnler)
    const eksik = beklenen.filter((u) => !var_.has(u))
    const fazla = urnler.filter((u) => !beklenen.includes(u))
    if (eksik.length) sorun.push(`bekleyen listede olup dosyada olmayan kart: ${eksik.join(', ')}`)
    if (fazla.length) sorun.push(`dosyada olup bekleyen listede olmayan kart: ${fazla.join(', ')}`)
  }
  return sorun
}

/** Başlığın başındaki "URN-202" numarası (büyük harf) ya da null. SAF. */
function baslikNumarasi(baslik) {
  const m = BASLIK_NUMARASI.exec(String(baslik || ''))
  return m ? `${m[1].toUpperCase()}-${Number(m[2])}` : null
}

/**
 * Bir kart nesnesinden dosya kaydı. SAF; kayıt kurulamazsa Error fırlatır (tahmin yok).
 * @param {string} urn
 * @param {{ id: string, title: string, columnId: string, status: string, completedAt?: string, archived?: boolean }} kart
 * @param {string} sutunAdi
 */
function kartKaydi(urn, kart, sutunAdi) {
  const numara = baslikNumarasi(kart.title)
  if (numara !== urn) throw new Error(`${urn}: kartın başlığı bu numarayla başlamıyor (kart ${kart.id}, başlık numarası ${numara ?? 'yok'})`)
  const done = kart.columnId === 'done'
  const arsivli = kart.status === 'archived' || kart.archived === true
  if (arsivli && !done) throw new Error(`${urn}: kart arşivli ama Done sütununda değil (kart ${kart.id}): açık/kapalı belirsiz`)
  if (done && !gecerliTarih(kart.completedAt)) {
    // Done + arşivli + completedAt'sız = iptal edilmiş kart: sayfa yazılmadı ve kart kapandı. Kart reddedilir (tarih uydurulmaz); ne yapılacağı söylenir.
    const yonlendirme = arsivli ? ' Kart iptal edilmiş görünüyor: adresi başka karta bağla ya da menüden çıkar (apps/site/e2e/bekleyen-menu.ts).' : ''
    throw new Error(`${urn}: kart Done ama completedAt yok (kart ${kart.id}): tarih uydurulmaz.${yonlendirme}`)
  }
  return {
    urn,
    id: kart.id,
    numara,
    sutun: String(sutunAdi),
    columnId: String(kart.columnId),
    durum: String(kart.status),
    acik: !done,
    completedAt: done ? kart.completedAt : null,
  }
}

/** Kayıt listesinden dosya gövdesi. SAF (zaman dışarıdan). */
function dosyaOlustur(kartlar, simdi) {
  const kanonik = kanonikKartlar(kartlar)
  return {
    surum: SURUM,
    not: NOT,
    uretici: 'scripts/board/kart-durum.cjs --yaz',
    generatedAt: simdi.toISOString(),
    hash: hashHesapla(kanonik),
    kartlar: kanonik,
  }
}

/**
 * Pano kartları arasından her URN'nin kartını bulur (önce önceki dosyadaki kimlik, yoksa numara). SAF.
 * @param {string[]} urnler
 * @param {Array<{ kart: object, sutun: string }>} panoKartlari
 * @param {Map<string, string>} oncekiKimlikler  urn → kart kimliği (varsa)
 * @returns {{ kartlar: object[], sorunlar: string[] }}
 */
function kartlariBagla(urnler, panoKartlari, oncekiKimlikler) {
  const kartlar = []
  const sorunlar = []
  const kimlikIle = new Map(panoKartlari.map((p) => [p.kart.id, p]))
  for (const urn of urnler) {
    let secilen = null
    const onceki = oncekiKimlikler.get(urn)
    if (onceki && kimlikIle.has(onceki) && baslikNumarasi(kimlikIle.get(onceki).kart.title) === urn) secilen = kimlikIle.get(onceki)
    if (!secilen) {
      const adaylar = panoKartlari.filter((p) => baslikNumarasi(p.kart.title) === urn)
      const arsivsiz = adaylar.filter((p) => p.kart.status !== 'archived' && p.kart.archived !== true)
      const havuz = arsivsiz.length > 0 ? arsivsiz : adaylar
      if (havuz.length === 0) {
        sorunlar.push(`${urn}: panoda bu numarayla başlayan kart yok`)
        continue
      }
      if (havuz.length > 1) {
        sorunlar.push(`${urn}: ${havuz.length} kart bu numarayla başlıyor (belirsiz, tahmin edilmez): ${havuz.map((p) => p.kart.id).join(', ')}`)
        continue
      }
      secilen = havuz[0]
    }
    try {
      kartlar.push(kartKaydi(urn, secilen.kart, secilen.sutun))
    } catch (e) {
      sorunlar.push(e instanceof Error ? e.message : String(e))
    }
  }
  return { kartlar, sorunlar }
}

/**
 * Dosyadaki kayıtları panonun şimdiki durumuyla karşılaştırır (kart KİMLİĞİYLE). SAF.
 * @returns {string[]} fark satırları; boş = pano dosyayla aynı
 */
function panoFarklari(dosyaKartlari, panoKartlari) {
  const kimlikIle = new Map(panoKartlari.map((p) => [p.kart.id, p]))
  const fark = []
  for (const k of dosyaKartlari) {
    const p = kimlikIle.get(k.id)
    if (!p) {
      fark.push(`${k.urn}: kart ${k.id} panoda YOK (silindi ya da kimlik değişti)`)
      continue
    }
    let simdiki
    try {
      simdiki = kartKaydi(k.urn, p.kart, p.sutun)
    } catch (e) {
      fark.push(e instanceof Error ? e.message : String(e))
      continue
    }
    for (const alan of KANONIK_ALANLAR) {
      if (JSON.stringify(simdiki[alan]) !== JSON.stringify(k[alan])) {
        fark.push(`${k.urn}: ${alan} dosyada ${JSON.stringify(k[alan])}, panoda ${JSON.stringify(simdiki[alan])}`)
      }
    }
  }
  return fark
}

// ─────────────────────────────────────────────────────────────────────────────
// PANO OKUMA (salt okunur)
// ─────────────────────────────────────────────────────────────────────────────

// --db > VENTHUB_KANBAN_DB > ana deponun .wrongstack/kanbans/_kanban.sqlite (worktree'den de ana depo; kanban-anlik.cjs ile aynı).
function panoDosyasi(db) {
  if (db) return db
  if (process.env.VENTHUB_KANBAN_DB) return process.env.VENTHUB_KANBAN_DB
  let kok = DEPO
  try {
    const r = spawnSync('git', ['-C', DEPO, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8', timeout: 5000 })
    if (r.status === 0 && r.stdout.trim() !== '') kok = path.dirname(r.stdout.trim())
  } catch {
    // git yoksa betiğin deposu kullanılır.
  }
  return path.join(kok, '.wrongstack', 'kanbans', '_kanban.sqlite')
}

/** Tüm panoların TÜM kartları (arşivli dahil) + sütun adı. Pano yoksa/okunamazsa OlculemediHatasi. */
function panoKartlariniOku(db) {
  const yol = panoDosyasi(db)
  if (!fs.existsSync(yol)) throw new OlculemediHatasi(`pano dosyası yok (${path.basename(yol)}); bu ortamda ölçülemez`)
  let satirlar
  try {
    const { DatabaseSync } = require('node:sqlite')
    const veritabani = new DatabaseSync(yol, { readOnly: true })
    try {
      veritabani.exec('PRAGMA busy_timeout = 3000')
      satirlar = veritabani.prepare('select payload from kanban_boards').all()
    } finally {
      veritabani.close()
    }
  } catch (e) {
    throw new OlculemediHatasi('pano okunamadı: ' + (e instanceof Error ? e.message : String(e)).slice(0, 160))
  }
  const sonuc = []
  for (const s of satirlar) {
    let pano
    try {
      pano = JSON.parse(s.payload)
    } catch (e) {
      throw new OlculemediHatasi('pano içeriği okunamadı (JSON değil): ' + (e instanceof Error ? e.message : String(e)).slice(0, 120))
    }
    const sutunlar = new Map((pano.columns || []).map((c) => [c.id, c.title || c.name || c.id]))
    for (const kart of pano.tasks || []) {
      if (!kart || typeof kart.id !== 'string' || typeof kart.title !== 'string') continue
      sonuc.push({ kart, sutun: sutunlar.get(kart.columnId) ?? kart.columnId ?? '?' })
    }
  }
  return sonuc
}

// ─────────────────────────────────────────────────────────────────────────────
// KİPLER
// ─────────────────────────────────────────────────────────────────────────────

function argumanlar(argv) {
  const a = { yaz: false, dogrula: false, degisirse: false, db: null, menu: MENU_DOSYASI, cikti: CIKTI_DOSYASI, simdi: null, bilinmeyen: [] }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--yaz') a.yaz = true
    else if (k === '--dogrula') a.dogrula = true
    else if (k === '--degisirse') a.degisirse = true
    else if (k === '--db') a.db = argv[++i] ?? null
    else if (k === '--menu') a.menu = argv[++i] ?? a.menu
    else if (k === '--cikti') a.cikti = argv[++i] ?? a.cikti
    else if (k === '--simdi') a.simdi = argv[++i] ?? null
    else a.bilinmeyen.push(k)
  }
  return a
}

function dosyayiOku(yol) {
  return JSON.parse(fs.readFileSync(yol, 'utf8'))
}

/** @returns {{ kod: number, satirlar: string[] }} */
function yazKipi(a) {
  const satirlar = []
  let urnler
  try {
    urnler = bekleyenGirdileri(fs.readFileSync(a.menu, 'utf8')).urnler
  } catch (e) {
    return { kod: CIKIS.KIRMIZI, satirlar: [`KIRMIZI: ${e instanceof Error ? e.message : String(e)}`] }
  }
  const oncekiKimlikler = new Map()
  let onceki = null
  try {
    onceki = dosyayiOku(a.cikti)
    if (onceki && Array.isArray(onceki.kartlar)) for (const k of onceki.kartlar) if (k && typeof k.urn === 'string' && typeof k.id === 'string') oncekiKimlikler.set(k.urn, k.id)
  } catch {
    // dosya yok ya da bozuk: ilk bağlama numarayla yapılır
  }
  let panoKartlari
  try {
    // ARC-425: bekleyen liste boşsa bağlanacak kart yoktur; pano okunmaz (DB'siz ortamda boşuna ÖLÇÜLEMEDİ vermesin).
    panoKartlari = urnler.length === 0 ? [] : panoKartlariniOku(a.db)
  } catch (e) {
    if (e instanceof OlculemediHatasi) return { kod: CIKIS.OLCULEMEDI, satirlar: [`ÖLÇÜLEMEDİ: ${e.message}. Dosyaya dokunulmadı.`] }
    throw e
  }
  const { kartlar, sorunlar } = kartlariBagla(urnler, panoKartlari, oncekiKimlikler)
  if (sorunlar.length > 0) return { kod: CIKIS.KIRMIZI, satirlar: [...sorunlar.map((s) => `KIRMIZI: ${s}`), 'Dosyaya dokunulmadı.'] }
  const simdi = a.simdi ? new Date(a.simdi) : new Date()
  if (!Number.isFinite(simdi.getTime())) return { kod: CIKIS.KULLANIM, satirlar: ['kullanım: --simdi geçerli bir ISO tarihi olmalı'] }
  const dosya = dosyaOlustur(kartlar, simdi)
  const acik = dosya.kartlar.filter((k) => k.acik).length
  const ozet = `${dosya.kartlar.length} kart (${acik} açık, ${dosya.kartlar.length - acik} Done), hash ${dosya.hash.slice(0, 19)}…`
  if (a.degisirse && onceki && onceki.hash === dosya.hash && dosyaSorunlari(onceki).length === 0) {
    satirlar.push(`KART-DURUM: değişmedi, dosyaya dokunulmadı — ${ozet}`)
    return { kod: CIKIS.TAMAM, satirlar }
  }
  const gecici = `${a.cikti}.${process.pid}.tmp`
  try {
    fs.writeFileSync(gecici, JSON.stringify(dosya, null, 2) + '\n', 'utf8')
    fs.renameSync(gecici, a.cikti)
  } finally {
    // Başarıda geçici dosya zaten yok (rename taşıdı); yarıda kalan yazım/yeniden adlandırmada çöp bırakılmaz.
    fs.rmSync(gecici, { force: true })
  }
  satirlar.push(`KART-DURUM: yeniden üretildi — ${ozet}`)
  return { kod: CIKIS.TAMAM, satirlar }
}

/** @returns {{ kod: number, satirlar: string[] }} */
function dogrulaKipi(a) {
  let dosya
  try {
    dosya = dosyayiOku(a.cikti)
  } catch (e) {
    return { kod: CIKIS.KIRMIZI, satirlar: [`KIRMIZI: kart-durum.json okunamadı ya da JSON değil: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`] }
  }
  let beklenen
  try {
    beklenen = bekleyenGirdileri(fs.readFileSync(a.menu, 'utf8')).urnler
  } catch (e) {
    return { kod: CIKIS.KIRMIZI, satirlar: [`KIRMIZI: ${e instanceof Error ? e.message : String(e)}`] }
  }
  const sorunlar = dosyaSorunlari(dosya, { beklenenUrnler: beklenen })
  if (sorunlar.length > 0) {
    return { kod: CIKIS.KIRMIZI, satirlar: [...sorunlar.map((s) => `KIRMIZI: ${s}`), 'Düzeltme: node scripts/board/kart-durum.cjs --yaz (elle düzenleme yapılmaz).'] }
  }
  let panoKartlari
  try {
    // ARC-425: liste ve dosya birlikte boşsa (dosyaSorunlari geçti) karşılaştırılacak kart yoktur; pano okunmaz.
    panoKartlari = dosya.kartlar.length === 0 ? [] : panoKartlariniOku(a.db)
  } catch (e) {
    if (e instanceof OlculemediHatasi) {
      return { kod: CIKIS.OLCULEMEDI, satirlar: [`ÖLÇÜLEMEDİ: ${e.message}. Dosya DB'siz kurallardan geçti ama panoyla karşılaştırılamadı: "geçti" DEĞİLDİR.`] }
    }
    throw e
  }
  const farklar = panoFarklari(dosya.kartlar, panoKartlari)
  if (farklar.length > 0) {
    return { kod: CIKIS.KIRMIZI, satirlar: [...farklar.map((s) => `KIRMIZI: ${s}`), 'Pano dosyadan farklı: node scripts/board/kart-durum.cjs --yaz, sonra commit + PR.'] }
  }
  const acik = dosya.kartlar.filter((k) => k.acik).length
  return {
    kod: CIKIS.TAMAM,
    satirlar: [`KART-DURUM: doğrulandı — dosya panoyla aynı (${dosya.kartlar.length} kart, ${acik} açık, ${dosya.kartlar.length - acik} Done; hash ${dosya.hash.slice(0, 19)}…, generatedAt ${dosya.generatedAt})`],
  }
}

function main(argv) {
  const a = argumanlar(argv)
  if (a.bilinmeyen.length > 0 || a.yaz === a.dogrula) {
    process.stderr.write(
      'kullanım: node scripts/board/kart-durum.cjs (--yaz [--degisirse] | --dogrula) [--db <sqlite>] [--menu <bekleyen-menu.ts>] [--cikti <kart-durum.json>]\n' +
        '  çıkış: 0 tamam · 1 kırmızı (fark/bozuk) · 2 kullanım · 3 ölçülemedi (pano dosyası yok)\n',
    )
    return CIKIS.KULLANIM
  }
  let sonuc
  try {
    sonuc = a.yaz ? yazKipi(a) : dogrulaKipi(a)
  } catch (e) {
    sonuc = { kod: CIKIS.KIRMIZI, satirlar: [`KIRMIZI: beklenmeyen hata: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`] }
  }
  const akis = sonuc.kod === CIKIS.TAMAM ? process.stdout : process.stderr
  for (const s of sonuc.satirlar) akis.write(s + '\n')
  return sonuc.kod
}

if (require.main === module) {
  // node:sqlite "ExperimentalWarning" yazar; stderr'i kirletmesin. YALNIZ komut satırı kipinde: modül başka süreçte (vitest, Playwright)
  // içe alınırken ev sahibi sürecin uyarı dinleyicilerine dokunulmaz.
  process.removeAllListeners('warning')
  // process.exit değil exitCode: boru (pipe) çıktısı yazılmadan süreç kesilmesin (ritüel ve kanca çıktıyı borudan okur).
  process.exitCode = main(process.argv.slice(2))
}

module.exports = {
  bekleyenGirdileri,
  kanonikKartlar,
  hashHesapla,
  dosyaSorunlari,
  baslikNumarasi,
  kartKaydi,
  dosyaOlustur,
  kartlariBagla,
  panoFarklari,
  panoKartlariniOku,
  main,
  KANONIK_ALANLAR,
  SURUM,
  CIKIS,
  MENU_DOSYASI,
  CIKTI_DOSYASI,
}
