/**
 * Canlı yazım onayı (ARC-181, OPS-176 / karar 391 sonrası, derinlemesine savunma; OPS-804 ile ikinci yol eklendi).
 *
 * `--apply` ya da `--rollback` ile canlı veritabanına yazan her product-data betiği EN ÜSTTE şunu içe aktarır:
 *   import './_ops-onay.mjs'
 * Bayrak yoksa (kuru koşum) hiçbir şey yapmaz. Bayrak varsa şu İKİ yoldan biri geçerli olmalı, yoksa çıkış kodu 1:
 *
 *   YOL 1 (ARC-181, DEĞİŞMEDİ): ortam değişkeni VENTHUB_OPS_YAZIM_ONAYI dolu VE değeri, OPS'un bir kez oluşturduğu anahtar
 *   dosyasının içeriğiyle birebir aynı (sabit yol: ~/.claude/ops-yazim-onayi.txt; ortam değişkeniyle değiştirilemez).
 *
 *   YOL 2 (OPS-804): Recep'in OPS penceresinde KLAVYEYLE yazdığı onay (`<iş no> evet`) OPS oturumunun TRANSKRİPTİNDE bulunur.
 *   Betik beklediği iş numarasını KENDİ başlığında bildirir (`OPS-ONAY-NO: 803` satırı, dosyanın ilk 4 KB'ı); yalnız o
 *   numaranın onayı o betiği açar. Söz defteri (~/.claude/recep-sozu-defteri.jsonl) yalnız İŞARETÇİDİR (hangi oturum, hangi an);
 *   kanıt transkripttedir, çünkü orada her girdi köken alanıyla (`origin.kind`) gelir:
 *     · `human` + (type=user ya da queued_command/humanTurn=true)  → Recep'in yazdığı/söylediği mesaj
 *     · `peer` (başka oturum), `task-notification` (gözcü, alt ajan, kanca bildirimi) → onay SAYILMAZ
 *     · metinde sesli görüşme işareti (`voice call`, `(voice)`, `voice-call-talk`) → onay SAYILMAZ (sesli söz kaydı
 *       yanlış duyulmuş olabilir; defterde `Claude (voice): ...` satırları da no/cevap taşır, bu yüzden deftere GÜVENİLMEZ)
 *   Şartlar: oturum rolü OPS, onay yalnız o iş numarasını taşır (başka numara + cevap varsa sayılmaz), olumlu cevap (evet, onay,
 *   kabul, olur), olumsuzluk sözcüğü yok, son 24 saat. Kayıt yoksa, okunamıyorsa ya da biçim tanınmıyorsa yazım DURUR.
 *   `--rollback` aynı kurala bağlıdır. Yol sabittir: söz defteri, proje dizini ve anahtar ortam değişkeniyle DEĞİŞTİRİLEMEZ
 *   (aksi hâlde ajan kendi sahte dosyasını gösterirdi); yalnız testte işlev parametresiyle verilir.
 *
 * ⚠SAHTECİLİK SINIRI (aynen): "ajan sahte onay üretebilir mi?" Aynı Windows kullanıcısıyla çalışan bir ajan, dosya yazma
 * aracıyla hem söz defterine hem OPS transkriptine (ya da ~/.claude/projects altındaki dosyaya) satır ekleyebilir; bunu
 * işletim sistemi düzeyinde ENGELLEYEN bir şey yoktur ve bu betik de engelleyemez. Bu kapı onayı UYDURMAYI zorlaştırır (iki
 * ayrı dosyada, harness'in yazdığı alan biçimiyle, zaman ve numara tutarlı kayıt gerekir; ajan mesajı, peer mesajı, gözcü
 * istemi, sesli kayıt ve kendi sözü bu yola GİRMEZ) ama kesin kanıt değildir. YOL 1'deki anahtar dosyası da aynı sınıftadır
 * (okuma iznine dayanır). Kimin koşabileceği ayrı katmandır: canli-yazim-kapisi.cjs kancası `--apply/--rollback` komutunu
 * OPS penceresi dışında DENY eder. Bu iki katman birbirinin yerine geçmez.
 *
 * Bu kapı metin taramasına dayanan canli-yazim-kapisi.cjs (#1998) kancasının ARKASINDAKİ ikinci katmandır:
 * kanca komut metnine bakar, bu dosya betiğin kendisine.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

const YAZIM_BAYRAGI = /^--(apply|rollback)(=|$)/

export function yazimIsteniyor(argv) {
  return argv.some((a) => YAZIM_BAYRAGI.test(a))
}

/** Anahtar dosyası SABİT (os.userInfo: USERPROFILE/HOME değişkeninden etkilenmez): ortam değişkeniyle yolu değiştirmek, ajanın kendi dosyasını göstermesine izin verirdi (güvenlik taraması, 19 Ekim). */
export const ANAHTAR_DOSYASI = path.join(os.userInfo().homedir, '.claude', 'ops-yazim-onayi.txt')
/** OPS-804: söz defteri (işaretçi) ve oturum transkriptleri; aynı nedenle SABİT. */
export const DEFTER_DOSYASI = path.join(os.userInfo().homedir, '.claude', 'recep-sozu-defteri.jsonl')
export const PROJELER_DIZINI = path.join(os.userInfo().homedir, '.claude', 'projects')

export const ONAY_SURESI_MS = 24 * 60 * 60 * 1000
/** Defter satırı ile transkript girdisinin zamanı en çok bu kadar ayrışabilir. */
const ZAMAN_PAYI_MS = 120 * 1000
/** Transkriptin yalnız SON bu kadar baytı taranır (24 saatlik trafik ölçüldü: ~36 MB/gün). */
const TRANSKRIPT_TARAMA_BAYT = 150 * 1024 * 1024
const PARCA_BAYT = 8 * 1024 * 1024
const DEFTER_OKUMA_BAYT = 256 * 1024
const SESLI_IZ = /voice call|\(voice\)|voice-call-talk/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const OLUMLU = new Set(['evet', 'onay', 'kabul', 'olur'])
const OLUMSUZ = /\b(hay[ıi]r|de[ğg]il|olmaz|yapma\w*|durdur\w*|iptal|bekle\w*|dokunma\w*|reddet\w*|\bret\b)/iu
const KARAR = /(?<![\d\-:/.])(\d{1,4})\s*[.:,;-]?\s*(evet|hay[ıi]r|kabul|ret|reddet|onay|olur|tamam|beklemede|iptal|ertele)\b/giu

/** Betiğin kendi başlığındaki `OPS-ONAY-NO: 803` bildirimi (ilk 4 KB). Yoksa null: o betik YOL 2'den yararlanamaz. */
export function betikIsNo(dosyaYolu) {
  try {
    const fd = fs.openSync(dosyaYolu, 'r')
    try {
      const b = Buffer.alloc(4096)
      const n = fs.readSync(fd, b, 0, b.length, 0)
      const e = /^[ \t]*\*?[ \t]*OPS-ONAY-NO:[ \t]*(\d{1,4})[ \t]*\r?$/m.exec(b.toString('utf8', 0, n))
      return e ? e[1] : null
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return null
  }
}

/** Mesaj metninden sistem hatırlatma bloklarını atar (doğrusal tarama; sınırsız lazy regex yok). */
function sistemBloklariniAt(metin) {
  let out = ''
  let i = 0
  for (;;) {
    const a = metin.indexOf('<system-reminder>', i)
    if (a < 0) break
    out += metin.slice(i, a)
    const k = metin.indexOf('</system-reminder>', a)
    if (k < 0) return out // kapanmamış blok: kalanı blok sayılır
    i = k + '</system-reminder>'.length
  }
  return out + metin.slice(i)
}

/** Saf: bu YAZILI metin yalnız `isNo` için olumlu bir karar mı? Sesli işareti, soru dışı olumsuzluk ve başka numara reddedilir. */
export function yaziliOnayMetni(hamMetin, isNo) {
  const ham = String(hamMetin || '')
  if (ham.length > 20_000 || SESLI_IZ.test(ham)) return false
  const m = sistemBloklariniAt(ham).replace(/\s+/g, ' ').trim()
  const kucuk = m.toLocaleLowerCase('tr') // olumsuzluk ve karar AYNI normalleştirilmiş metinde aranır (DEĞİL, İPTAL büyük harfle de yakalanır)
  if (!m || m.length > 600 || OLUMSUZ.test(kucuk)) return false
  const k = [...kucuk.matchAll(KARAR)]
  return k.length > 0 && k.every((x) => x[1] === isNo && OLUMLU.has(x[2]))
}

/** Mesaj bu iş numarasını OLUMSUZ anıyor mu (geri alma)? Sesli mesaj da geri alabilir (sıkı yön). */
function olumsuzAnma(ham, isNo) {
  const m = sistemBloklariniAt(String(ham)).replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr')
  if (!m.includes(isNo) || m.length > 4000) return false
  return OLUMSUZ.test(m) || [...m.matchAll(KARAR)].some((x) => x[1] === isNo && !OLUMLU.has(x[2]))
}

function metinCikar(icerik) {
  if (typeof icerik === 'string') return icerik
  if (Array.isArray(icerik)) return icerik.map((x) => (x && x.type === 'text' && typeof x.text === 'string' ? x.text : '')).join('\n')
  return ''
}

/** Transkript girdisi Recep'in kendi mesajı mı (köken alanından)? Sesli işareti ayrıca metinde aranır. */
export function insanGirdisi(o) {
  if (!o || typeof o !== 'object') return null
  if (o.type === 'user' && !o.isMeta && o.origin && o.origin.kind === 'human') return metinCikar(o.message && o.message.content)
  const a = o.attachment
  if (o.type === 'attachment' && a && a.type === 'queued_command' && a.origin && a.origin.kind === 'human' && a.humanTurn === true) return metinCikar(a.prompt)
  return null
}

function sonBaytlariOku(dosya, bayt, satirIsle) {
  const fd = fs.openSync(dosya, 'r')
  try {
    const boy = fs.fstatSync(fd).size
    let konum = Math.max(0, boy - bayt)
    let atla = konum > 0 // ortadan başlayan ilk satır kesiktir
    let artik = Buffer.alloc(0)
    while (konum < boy) {
      const n = Math.min(PARCA_BAYT, boy - konum)
      const parca = Buffer.alloc(n)
      fs.readSync(fd, parca, 0, n, konum)
      konum += n
      const tum = Buffer.concat([artik, parca])
      const son = tum.lastIndexOf(0x0a)
      if (son < 0) {
        artik = tum.length > 32 * 1024 * 1024 ? Buffer.alloc(0) : tum // dev satır: sınırı aşarsa bırak
        continue
      }
      const tamam = tum.subarray(0, son)
      artik = Buffer.from(tum.subarray(son + 1))
      let satirlar = tamam.toString('utf8').split('\n')
      if (atla) { satirlar = satirlar.slice(1); atla = false }
      for (const s of satirlar) if (s && satirIsle(s)) return true
    }
    if (artik.length && !atla) return satirIsle(artik.toString('utf8')) === true
    return false
  } finally {
    fs.closeSync(fd)
  }
}

/** Defter: yalnız İŞARETÇİ. Aday = OPS penceresinde, bu numara için olumlu, sesli işareti olmayan, son 24 saatte yazılmış satırlar. */
function defterAdaylari(isNo, simdi, defterDosya) {
  let tampon
  try {
    const fd = fs.openSync(defterDosya, 'r')
    try {
      const boy = fs.fstatSync(fd).size
      const bas = Math.max(0, boy - DEFTER_OKUMA_BAYT)
      tampon = Buffer.alloc(boy - bas)
      fs.readSync(fd, tampon, 0, tampon.length, bas)
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return null
  }
  let metin = tampon.toString('utf8')
  if (tampon.length === DEFTER_OKUMA_BAYT) metin = metin.slice(metin.indexOf('\n') + 1)
  const aday = []
  for (const s of metin.split('\n')) {
    if (!s.trim()) continue
    let k
    try { k = JSON.parse(s) } catch { continue }
    if (!k || typeof k !== 'object' || typeof k.soz !== 'string' || typeof k.sid !== 'string' || !UUID.test(k.sid)) continue
    const t = Date.parse(k.ts)
    if (!Number.isFinite(t) || simdi - t > ONAY_SURESI_MS || t - simdi > ZAMAN_PAYI_MS) continue
    if (String(k.rol || '').toUpperCase() !== 'OPS' || k.no !== isNo || !OLUMLU.has(String(k.cevap)) || SESLI_IZ.test(k.soz)) continue
    if (Array.isArray(k.nolar) && k.nolar.some((n) => n !== isNo)) continue
    aday.push({ sid: k.sid, ts: t, soz: k.soz.replace(/\s+/g, ' ').trim() })
  }
  return aday
}

function transkriptBul(sid, projeler) {
  try {
    for (const d of fs.readdirSync(projeler, { withFileTypes: true })) {
      // rol kanıtı defterdeki `rol` alanı DEĞİL: transkript OPS penceresinin proje klasöründe (…-ops-pencere) durmalı
      if (!d.isDirectory() || !/-ops-pencere$/i.test(d.name)) continue
      const yol = path.join(projeler, d.name, `${sid}.jsonl`)
      if (fs.existsSync(yol)) return yol
    }
  } catch { /* dizin yok */ }
  return null
}

/**
 * OPS-804: `isNo` işi için Recep'in OPS penceresindeki YAZILI onayı OPS transkriptinde doğrular.
 * @param {string} isNo
 * @param {{simdi?: number, defter?: string, projeler?: string}} [s] yalnız testte verilir
 * @returns {{izin: boolean, sebep: string}}
 */
export function yaziliOnayVar(isNo, s = {}) {
  const simdi = s.simdi ?? Date.now()
  if (typeof isNo !== 'string' || !/^\d{1,4}$/.test(isNo)) return { izin: false, sebep: 'betik iş numarası bildirmiyor (OPS-ONAY-NO)' }
  const adaylar = defterAdaylari(isNo, simdi, s.defter ?? DEFTER_DOSYASI)
  if (adaylar === null) return { izin: false, sebep: 'söz defteri okunamadı' }
  if (adaylar.length === 0) return { izin: false, sebep: `OPS penceresinde ${isNo} için son 24 saatte yazılı onay kaydı yok` }
  for (const a of adaylar.sort((x, y) => y.ts - x.ts)) {
    const dosya = transkriptBul(a.sid, s.projeler ?? PROJELER_DIZINI)
    if (!dosya) continue
    let bulundu = false
    let iptal = false
    try {
      // Tarama sona kadar sürer (true dönmez): en yeni karar kazanır. Onaydan SONRA bu numarayı olumsuz anan insan mesajı (sesli dahil) onayı geri alır.
      sonBaytlariOku(dosya, TRANSKRIPT_TARAMA_BAYT, (satir) => {
        if (!satir.includes(isNo) || satir.length > 4_000_000) return false
        let o
        try { o = JSON.parse(satir) } catch { return false }
        const t = Date.parse(o && o.timestamp)
        if (!Number.isFinite(t)) return false
        const ham = insanGirdisi(o)
        if (ham === null) return false
        if (t > a.ts + 1000 && olumsuzAnma(ham, isNo)) iptal = true
        if (Math.abs(t - a.ts) <= ZAMAN_PAYI_MS && yaziliOnayMetni(ham, isNo) && sistemBloklariniAt(ham).replace(/\s+/g, ' ').includes(a.soz)) bulundu = true
        return false
      })
    } catch {
      continue
    }
    if (bulundu && iptal) return { izin: false, sebep: `${isNo} onayı sonradan geri alındı (OPS penceresinde onaydan sonra bu numarayı olumsuz anan bir mesaj var)` }
    if (bulundu) return { izin: true, sebep: `yazılı onay OPS transkriptinde doğrulandı (${isNo})` }
  }
  return { izin: false, sebep: `${isNo} için defter kaydı var ama OPS transkriptinde Recep'in yazdığı bir mesajla doğrulanamadı (sesli, başka oturum ya da gözcü mesajı onay sayılmaz)` }
}

/**
 * dosya/secenek parametreleri yalnız testte işlevi doğrudan çağırmak içindir; modül düzeyindeki kontrol hep sabit yolları kullanır.
 * `secenek.isNo`: betiğin kendi başlığında bildirdiği iş numarası; verilirse YOL 2 de denenir.
 */
export function onayDurumu(argv, ortam, dosya = ANAHTAR_DOSYASI, secenek = {}) {
  if (!yazimIsteniyor(argv)) return { izin: true, sebep: 'kuru koşum' }
  const eski = anahtarKarari(ortam, dosya)
  if (eski.izin || !secenek.isNo) return eski
  const y = yaziliOnayVar(secenek.isNo, secenek)
  return y.izin ? y : { izin: false, sebep: `${eski.sebep}; ${y.sebep}` }
}

function anahtarKarari(ortam, dosya) {
  const girilen = ortam.VENTHUB_OPS_YAZIM_ONAYI
  if (!girilen) return { izin: false, sebep: 'VENTHUB_OPS_YAZIM_ONAYI tanımlı değil' }
  let beklenen
  try {
    beklenen = fs.readFileSync(dosya, 'utf8').trim()
  } catch {
    return { izin: false, sebep: 'anahtar dosyası okunamadı (OPS oluşturmadı)' }
  }
  if (!beklenen) return { izin: false, sebep: 'anahtar dosyası boş' }
  const a = crypto.createHash('sha256').update(girilen).digest()
  const b = crypto.createHash('sha256').update(beklenen).digest()
  return crypto.timingSafeEqual(a, b) ? { izin: true, sebep: 'onay eşleşti' } : { izin: false, sebep: 'onay değeri eşleşmiyor' }
}

// Modül düzeyi kontrol: giriş betiğinin (process.argv[1]) kendi OPS-ONAY-NO bildirimi varsa YOL 2 de denenir.
const girisBetigi = process.argv[1] ? path.resolve(process.argv[1]) : ''
const durum = onayDurumu(process.argv.slice(2), process.env, ANAHTAR_DOSYASI, { isNo: girisBetigi ? betikIsNo(girisBetigi) : null })
if (!durum.izin) {
  console.error(`[ops-onay] canlı yazım (--apply/--rollback) DURDURULDU: ${durum.sebep}.`)
  console.error('Canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur. Kuru koşum (bayraksız) serbest.')
  process.exit(1)
}
