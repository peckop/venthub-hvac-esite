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
 *     · ARC-463: sesli asistanın `Claude (voice):` konuşması YALNIZ geri almada sayılmaz (`asistanSesliniAt`; gerçek döküm yapısında:
 *       tek konuşmacılı `<voice-call-talk>` bloğu ya da defterde ayraçla başlayan döküm). `User (voice):`, karışık/bozuk döküm ve klavye
 *       metnindeki ayraç eskisi gibi sayılır; çağrı dökümü yine hiçbir koşulda onay değildir.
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
 * BİLİNEN SINIRLAR (PR 3281, iki bağımsız denetim + güvenlik taraması; kabul edilmiş, gizlenmemiş):
 *   · "Kim koşar" bu dosyada ayrışmaz: Recep'in sözünden sonraki 24 saat, canli-yazim-kapisi.cjs'yi atlatan her dolaylı çağrı
 *     (komutta bayrak görünmeden) betik kapısından geçer. Yalnız o kanca kimin koştuğunu ayırır.
 *   · Onay "<iş no> evet" sözüdür, içerik taşımaz. Betik tarafındaki manifest özeti bağı (OPS-ONAY-MANIFEST-SHA256) ÖZ-BEYANDIR:
 *     özet diskteki sabit manifestten hesaplanır ve başlıkla karşılaştırılır, ama başlığı ve manifesti birlikte değiştiren ajan
 *     bağı bozmaz; betik KODU (hangi tabloya/URL'ye nasıl yazdığı) hiçbir şeye bağlı değildir. Yedek doğrulaması (özet, sku/alan üyeliği,
 *     canlı yedekte değer eşleşmesi, önceki değer boş) elle hazırlanmış bir yedeği MANİFESTTEKİ hücrelerle sınırlar, kanıtlamaz.
 *     Onay tek kullanımlık DEĞİLDİR (24 saat içinde tekrar koşar).
 *   · OPS-ONAY-NO başlığı bir İDDİADIR: başlığa başka numara yazan betik o numaranın onayıyla açılır (kopyala-yapıştır riski).
 *   · Rol kanıtı transkriptin `…-ops-pencere` proje klasöründe durmasıdır; o dizinde başlayan her oturum aynı klasöre düşer.
 *   · Sesli ayrımı harness'in "voice call" uyarı metnine dayanır (köken alanı sesliyi ayırmaz, 50/50 ölçüldü); cümle değişirse bozulur.
 *   · Geri alma yalnız OPS proje klasörlerindeki transkriptlerde ve söz defterinde aranır; başka departman penceresinde söylenen
 *     serbest metin görülmez. Rakam yazıyla söylenirse ("sekiz yüz üç hayır") numaralı geri alma görülmez.
 *   · ARC-438: numarasız durdurma yalnız AÇIK EMİR cümlesi varsa onayı düşürür ("dur", "yazma", "vazgeçtim", "iptal et", "hepsini durdur, yazma",
 *     "şimdilik bekle", uzun mesajda ayrı cümle "… Neyse, yazma."; kesin fiille biten cümle de emirdir: "canlı yazımı durdur", "bu gece yazma", "işi iptal et"). Sıradan cümledeki "sorun, yanlış, değil, sonra, bekliyor" ve soru cümlesi düşürmez.
 *     Sınır: emir cümlesi yalnız tanınan durdurma sözcüklerinden ve dolgudan oluşmalı; "bu işi şimdi yazmayı bırakır mısın" gibi serbest
 *     biçimli (tanınmayan sözcüklü) bir emir onayı DÜŞÜRMEZ, açık biçimle ("dur", "yazma") söylenmelidir. Defter yolu numarasız söz için yalnız OPS
 *     olarak tanınmayan satırı (başka pencere ya da rolü bilinmeyen) sayar (defterde köken yok, gözcü/periyodik istemler de yazılıyor); OPS penceresinin sözü transkriptte köken ile okunur.
 *   · Onay İZİNLİ BİÇİMLE verilir (`<no> evet|onay|kabul|olur`, ops- öneki, devam/yaz/tamam/lütfen soneki); başka her mesaj onay DEĞİL.
 *   · ARC-437: tek mesajda BİRDEN ÇOK numara onaylanabilir ("813 evet, 815 evet" · "813, 815 ve 816 evet" · "evet 813 ve 815" · satır satır ·
 *     "813'e evet"); her numara yalnız kendi işini açar. Mesajda olumsuz/belirsiz tek söz ya da eşleşmeyen numara ("813 evet 815 hayır",
 *     "813 evet 815") TÜM mesajı reddeder (soru sorulur). Geri alma numara bazındadır: "815 hayır" 813'ü düşürmez, numarasız durdurma sözü hepsini düşürür.
 *     Gevşetme Recep'in isteğidir (22 Aralık 2026, OPS penceresi); numara aralığı ("813-815") ve "hepsi/tümü" gibi toplu sözler KABUL EDİLMEZ.
 *   · Okunamayan oturum dosyası, 4 MB üstü numaralı satır ve 32 MB üstü düşürülen satır geri alma varsayılır / kapalı düşer.
 *   · ÖLÇÜLDÜ (22 Aralık 2026, OPS transkripti 69c8cf17, 16 Aralık'tan beri): mcp send_message ile gelen mesajlar ("uds" ve "local_"
 *     adresli, 982 girdi) HEPSİ origin.kind=peer düşer, human düşen yok; kapıdan onay olarak geçemez.
 *
 * Bu kapı metin taramasına dayanan canli-yazim-kapisi.cjs (#1998) kancasının ARKASINDAKİ ikinci katmandır:
 * kanca komut metnine bakar, bu dosya betiğin kendisine.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { masterdanOku } from './_git-oku.mjs'
import { paketAdi } from './_paket-arguman.mjs'
import { PAKET_AD } from './veri-paketi-kurallar.mjs'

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
/** Türkçe harfler ASCII'ye katlanır (ı→i, ğ→g ...): "DEGIL", "IPTAL", "değil" aynı biçime düşer. */
const katla = (t) => t.normalize('NFC').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
/** Katlanmış metinde durdurma/çekince sözcükleri (doğal Türkçe: yazma, dur, vazgeç, geri al, sakın, ama ...). */
const OLUMSUZ = /\b(hayir|degil|olmaz|yapma\w*|yazma\w*|durdur\w*|dur|vazgec\w*|geri al\w*|sakin|iptal|bekle\w*|bekliyor\w*|dokunma\w*|reddet\w*|ret|ama|fakat|ancak|not yet|stop|cancel|dont|don't)\b/u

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

const BURASI = path.dirname(fileURLToPath(import.meta.url))
/** KTL-306: yazılı onay yolunda genel yazıcının TEK izinli giriş betiği (gerçek yol karşılaştırılır; başka dizindeki aynı adlı kopya ya da başka betiğe giden bağlantı eşleşmez). */
const GENEL_YAZICI = path.join(BURASI, 'veri-paketi-yaz.mjs')
const GIT_PAKET_DIZINI = 'scripts/db/product-data/paketler'
const BASLIK_BAYT = 4096
const gercekYol = (p) => {
  try { return fs.realpathSync.native(p) } catch { return null }
}
const lfOzet = (metin) => crypto.createHash('sha256').update(metin.replace(/\r\n/g, '\n')).digest('hex')

function betikBasligi(dosyaYolu) {
  try {
    const fd = fs.openSync(dosyaYolu, 'r')
    try {
      const b = Buffer.alloc(BASLIK_BAYT)
      const n = fs.readSync(fd, b, 0, b.length, 0)
      return b.toString('utf8', 0, n)
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return ''
  }
}

/**
 * KTL-306: başlıkta TAM BİR `OPS-ONAY-NO:` satırı var ve değeri sabit işaret `paket` mi? (Sayı biçimi `betikIsNo`dadır; iki satır varsa belirsizlik: false.)
 * Bu işaret numarayı betiğin başlığından değil, onaylı paket dosyasından okumayı söyler (`paketOnayNo`); yalnız `genelYaziciMi` betik için geçerlidir.
 */
export function betikIsaretiPaket(dosyaYolu) {
  const satirlar = [...betikBasligi(dosyaYolu).matchAll(/^[ \t]*\*?[ \t]*OPS-ONAY-NO:[ \t]*(.*?)[ \t]*\r?$/gm)]
  return satirlar.length === 1 && satirlar[0][1] === 'paket'
}

/** KTL-306: dosya, gerçek yoluyla `scripts/db/product-data/veri-paketi-yaz.mjs` mi? */
export function genelYaziciMi(dosyaYolu) {
  const a = gercekYol(dosyaYolu)
  const b = gercekYol(GENEL_YAZICI)
  return a !== null && a === b
}

/**
 * KTL-306 (B7): `paketler/<ad>.json` için YAZILI onayın aranacağı iş numarası; hiçbir şey verilmezse ya da herhangi bir kontrol tutmazsa null (modül düzeyi kapıda yazılı yol KAPALI; `veri-paketi-yaz.mjs` yazımda null'ı İKİ YOLDA DA ret sayar, anahtar yolu dahil hiçbir yazım yapılmaz).
 * Numarayı koşan seçemez: komut satırı bayrağı yok; numara pakette durur ve ŞUNLARIN HEPSİ tutmalıdır:
 *   · diskteki paket dosyasının (CRLF→LF) SHA-256'sı = `origin/master`'daki (GitHub master ile doğrulanmış, bkz. `_git-oku.mjs`) paketin SHA-256'sı,
 *   · master'daki `paketler/onayli-ozetler.json[onay_no]` = aynı özet,
 *   · `onay_no` 1-4 haneli, başı sıfırsız sayı DİZGESİ; `paket` alanı dosya adıyla aynı.
 * Yani onay, paketle birlikte OPS'un master'a birleştirdiği çifte bağlıdır; yerelde paketi ve özet kaydını birlikte değiştirmek master ile eşleşmez.
 * Üretim imzasında enjeksiyon parametresi YOKTUR; sınama modül taklidiyle yapılır.
 */
export function paketOnayNo(ad) {
  if (typeof ad !== 'string' || !PAKET_AD.test(ad)) return null
  let disk
  try { disk = fs.readFileSync(path.join(BURASI, 'paketler', `${ad}.json`), 'utf8') } catch { return null }
  const diskOzet = lfOzet(disk)
  const masterPaket = masterdanOku(`${GIT_PAKET_DIZINI}/${ad}.json`)
  if (typeof masterPaket !== 'string' || lfOzet(masterPaket) !== diskOzet) return null
  let no
  try {
    const p = JSON.parse(masterPaket)
    if (p?.paket !== ad) return null
    no = p.onay_no
  } catch { return null }
  if (typeof no !== 'string' || !/^[1-9]\d{0,3}$/.test(no)) return null
  const masterOzetler = masterdanOku(`${GIT_PAKET_DIZINI}/onayli-ozetler.json`)
  if (typeof masterOzetler !== 'string') return null
  try {
    const kayitlar = JSON.parse(masterOzetler)
    return kayitlar && typeof kayitlar === 'object' && Object.hasOwn(kayitlar, no) && kayitlar[no] === diskOzet ? no : null
  } catch { return null }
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

/**
 * ARC-463: GERİ ALMA taramasında sesli asistanın ("Claude (voice):") kendi cümlesi sayılmaz; Recep'in sözü ("User (voice):") ve konuşmacısı
 * belirsiz her döküm bugünkü gibi sayılır. Yalnız İKİ gerçek döküm yapısında bölünür: (1) transkriptte tek konuşmacılı `<voice-call-talk>` bloğu,
 * (2) defterde metnin en başından "User|Claude (voice): " ayraçlarıyla dizilmiş döküm. Bunların dışında (klavye metninde geçen ayraç, ayraçsız
 * ya da bozuk döküm) metin DEĞİŞMEZ. Bu yalnız geri almayı daraltır: sesli metin onay SAYILMAZ (`yaziliOnayMetni` SESLI_IZ'de durur).
 * Sınır: klavyeyle harness etiketinin kendisi yazılırsa blok gerçek sayılır; bu yalnız yazanın kendi geri almasını gizler (ajan insan girdisi üretemez).
 */
const ASISTAN_AYRACI = 'Claude (voice):'
const KONUSMACI_AYRACI = /^\s*(?:User|Claude) \(voice\):/
const AYRAC_IZI = /\(voice\)/i
const SATIR_SONU = /\r\n|\r|\n/
export function asistanSesliniAt(ham, defterMi = false) {
  let m = String(ham)
  const AC = '<voice-call-talk>'
  const KAPA = '</voice-call-talk>'
  if (m.includes(AC)) {
    let out = ''
    let i = 0
    for (;;) {
      const a = m.indexOf(AC, i)
      if (a < 0) break
      const k = m.indexOf(KAPA, a + AC.length)
      if (k < 0) break // kapanmamış blok: olduğu gibi kalır (sıkı yön)
      const ic = m.slice(a + AC.length, k).trim()
      // tek konuşmacılı asistan bloğu: ilk ayraç asistan, gövdede (satır ortası, girintili, başka etiket dahil) başka "(voice)" izi ve iç içe blok yok
      const tekAsistan = ic.startsWith(ASISTAN_AYRACI) && !ic.includes(AC) && !AYRAC_IZI.test(ic.slice(ASISTAN_AYRACI.length))
      out += tekAsistan ? m.slice(i, a) + '\n' : m.slice(i, k + KAPA.length) // silinen bloğun iki yanı bitişmesin
      i = k + KAPA.length
    }
    m = out + m.slice(i)
  }
  if (defterMi && KONUSMACI_AYRACI.test(m)) {
    // Yalnız asistan ETİKETLİ satırın kendisi atılır (tek satır); etiketsiz devam satırı insan metni sayılır, şüphede onay düşer (ARC-463 sıkılaştırma:
    // asistan satırından sonra boş satırsız gelen "803 hayır" gizlenip geri alma kaçıyordu). Asistan cümlesi birden çok satıra yayılırsa devamı insan sayılır.
    const tut = []
    let belirsiz = false
    for (const x of m.trimStart().split(SATIR_SONU)) {
      if (KONUSMACI_AYRACI.test(x) && x.trimStart().startsWith(ASISTAN_AYRACI)) {
        if (AYRAC_IZI.test(x.slice(x.indexOf(ASISTAN_AYRACI) + ASISTAN_AYRACI.length))) belirsiz = true
        else continue
      }
      tut.push(x)
    }
    if (!belirsiz) m = tut.join('\n')
  }
  return m
}

/** Saf: bu YAZILI metin yalnız `isNo` için olumlu bir karar mı? Sesli işareti, soru dışı olumsuzluk ve başka numara reddedilir. */
export function yaziliOnayMetni(hamMetin, isNo) {
  const ham = String(hamMetin || '')
  if (ham.length > 20_000 || SESLI_IZ.test(ham) || SESLI_IZ.test(ham.replace(/\s+/g, ' '))) return false
  const m = sistemBloklariniAt(ham).replace(/\s+/g, ' ').trim()
  const kucuk = katla(m) // olumsuzluk ve karar AYNI katlanmış metinde aranır (DEĞİL, İPTAL, DEGIL büyük harfle de yakalanır)
  if (!m || m.length > 600 || m.includes('?') || OLUMSUZ.test(kucuk)) return false // soru ("803 evet mi?") onay değildir
  // İZİNLİ BİÇİM (kara liste değil): tüm mesaj numara(lar) + olumlu sözcük dilbilgisine uymalı (onaylananNolar). Başka her şey onay DEĞİL.
  return onaylananNolar(kucuk).has(isNo)
}

/**
 * ARC-437: tek mesajdaki onaylı iş numaraları. SAF; girdi katlanmış, sistem blokları atılmış, olumsuzluk/soru taramasından geçmiş metin.
 * Dilbilgisi (tüm mesaj bu biçimde olmalı, aksi hâlde BOŞ küme döner = hiçbir iş açılmaz):
 *   numara listesi + olumlu sözcük   "813 evet, 815 evet" · "813, 815 ve 816 evet" · "813'e evet" · "ops-813 onay"
 *   olumlu sözcük + numara listesi   "evet 813 ve 815"
 *   sonda tek "devam|yaz|tamam|lutfen"; ayraç yalnız , . ; : ! ve "ve"; numara olumlu sözcükle eşleşmediyse ("813 evet 815") HİÇBİRİ açılmaz.
 * Numara aralığı ("813-815") ve tanınmayan her sözcük (5 dakika, de olsun, mi ...) mesajı bütünüyle reddeder.
 */
function onaylananNolar(kucuk) {
  const bos = new Set()
  let s = kucuk.replace(/(?<![a-z0-9])ops[- ]?(?=\d)/g, '').replace(/(\d{1,4})['\u2019\u2018`](?:ye|ya|de|da|yi|yu|ni|nu|nin|nun|in|un|le|la|e|a|i|u)(?![a-z0-9])/g, '$1')
  s = s.replace(/[\s,.;:!]*(?:\b(?:devam|yaz|tamam|lutfen)\b)?[\s.!]*$/, '')
  if (/\d\s*-\s*\d/.test(s)) return bos
  const jeton = /\s*(?:(\d{1,4})(?!\d)|([a-z]+)|([,.;:!-]))/y
  const onay = new Set()
  let bekleyen = []
  let sozOnde = false // "evet 813 ve 815": olumlu sözcük numaralardan ÖNCE geldi
  let konum = 0
  while (konum < s.length) {
    jeton.lastIndex = konum
    const e = jeton.exec(s)
    if (!e) {
      if (/^\s*$/.test(s.slice(konum))) break
      return bos
    }
    konum = jeton.lastIndex
    if (e[1] !== undefined) {
      if (sozOnde) onay.add(e[1])
      else bekleyen.push(e[1])
    } else if (e[2] !== undefined) {
      if (OLUMLU.has(e[2])) {
        if (bekleyen.length) { for (const n of bekleyen) onay.add(n); bekleyen = []; sozOnde = false } else if (sozOnde || onay.size) return bos // fazladan "evet" sonraki numarayı sızdırmaz
        else sozOnde = true
      } else if (e[2] !== 've') return bos
    }
  }
  return bekleyen.length ? bos : onay
}

/**
 * ARC-438: numarasız durdurma. Numara anmayan bir mesaj onayı YALNIZ içinde AÇIK BİR DURDURMA EMRİ olan bir cümle (ya da virgülle ayrılmış
 * yan cümle) varsa düşürür; emir cümlesi yalnız durdurma sözcüklerinden ve dolgudan oluşur ("dur", "yazma", "vazgeçtim", "iptal et",
 * "hepsini durdur, yazma", "şimdilik bekle", "... Neyse, yazma."). Sıradan cümle içinde geçen "sorun, yanlış, değil, sonra, bekliyor,
 * etmiyorsunuz" sözcükleri tek başına düşürmez; soru cümlesi ("yazma mı?") emir değildir. "hayır" yalnız mesajın TAMAMI durdurma
 * sözcüklerinden ibaretse sayılır ("hayır", "hayır, yazma"): "hayır, sorun değil" bir durdurma değildir.
 * Numarayı anan mesajlar bu işlevden bağımsız `geriAlmaMi` ile (numara + temiz onay değil → düşer) ayrıca korunur.
 */
const DURDUR_SOZ = new Set([
  'dur', 'durun', 'durdur', 'durdurun', 'dursun', 'duralim', 'yazma', 'yazmayin', 'yazdirma', 'yazdirmayin', 'yapma', 'yapmayin', 'dokunma', 'dokunmayin',
  'calistirma', 'calistirmayin', 'kosma', 'kosmayin', 'baslatma', 'baslatmayin', 'gonderme', 'gondermeyin', 'uygulamayin', 'ilerlemeyin', 'etmeyin', 'etme',
  'vazgec', 'vazgectim', 'vazgectik', 'vazgeciyorum', 'vazgecin', 'iptal', 'olmaz', 'olmasin', 'yazilmasin', 'yapilmasin', 'calistirilmasin', 'uygulanmasin',
  'yazilmamali', 'yapilmamali', 'olmamali', 'bekle', 'bekleyin', 'beklet', 'bekletin', 'beklesin', 'bekleyelim', 'bekletelim', 'geri_al', 'birak', 'birakin', 'sakin',
  'reddet', 'reddediyorum', 'reddettim', 'red', 'ret', 'istemiyorum', 'yazmiyorum', 'yapmiyorum', 'onaylamiyorum', 'stop', 'cancel', 'abort', 'halt', 'hold', 'wait', 'dont',
])
const DURDUR_DOLGU = new Set([
  'neyse', 'tamam', 'peki', 'ama', 'fakat', 'evet', 'tabi', 'tabii', 'o', 'zaman', 'simdilik', 'simdi', 'hemen', 'su', 'an', 'lutfen', 'kesinlikle', 'hepsini', 'hepsi', 'bunu', 'bunlari',
  'sunu', 'hicbirini', 'hicbir', 'sey', 'seyi', 've', 'de', 'da', 'bir', 'tane', 'daha', 'tekrar', 'et', 'edin', 'ediyorum', 'ettim', 'yani', 'artik', 'devam', 'yazimi', 'yazmayi', 'yapmayi', 'islemi', 'isi', 'bu', 'onay', 'onayi', 'onayimi', 'tum', 'her', 'biraz',
])
/**
 * KESİN durdurma fiili: soru olmayan bir cümle/yan cümle BU sözcüklerden biriyle (ya da "iptal et/edin/edelim") BİTİYORSA, önündeki sözcüklerden
 * bağımsız emirdir ("canlı yazımı durdur", "bu gece yazma", "veritabanına yazma", "işi iptal et", "yazmayalım", "yazmayı bırak"). İki anlamlı sözcükler
 * (dur, olmaz, bekle, sakin, ret, wait, hold) burada YOK: onlar yalnız tam-cümle kuralında sayılır.
 */
// Bu sözcükler sıradan cümleyi de bitirir ("merak etme", "sorun olmasın", "müşteri beklesin", "bunu ben yazmıyorum"): son-fiil kuralında YOK, yalnız tam-cümle kuralında ("devam etme" yine düşer)
const IKI_ANLAMLI = new Set([
  'dur', 'olmaz', 'bekle', 'sakin', 'ret', 'red', 'wait', 'hold', 'etme', 'etmeyin', 'istemiyorum', 'olmasin', 'olmamali', 'beklesin', 'bekleyin', 'beklet', 'bekletin',
  'bekleyelim', 'bekletelim', 'dursun', 'durun', 'duralim', 'yazmiyorum', 'yapmiyorum', 'onaylamiyorum', 'reddettim',
])
// DURDUR_SOZ'den türetilir (iki küme birbirinden kopmasın: güvenlik taraması) + "-alım/-elim" önerme kipleri
const DURDUR_SON = new Set([
  ...[...DURDUR_SOZ].filter((t) => !IKI_ANLAMLI.has(t)),
  'durduralim', 'yazmayalim', 'yapmayalim', 'calistirmayalim', 'vazgecelim', 'birakalim', 'dokunmayalim', 'gondermeyelim',
])
/** Son sözcükten sonra gelen nezaket/zaman dolgusu ("yazma lütfen", "durdur hemen") sondaki fiili gizlemesin. */
const SON_DOLGU = new Set(['lutfen', 'artik', 'hemen', 'simdi', 'simdilik', 'tamam', 'yani', 'de', 'da', 'ya'])
/** Tam cümle olarak erteleme/çekme ifadeleri (ARC-435'ten kalan açık emirler): cümlenin TAMAMI bunlardan biriyse durdurmadır, içinde geçmesi değil. */
const DURDUR_IFADE = new RegExp(
  '^(?:(?:neyse|peki|tamam|ama|evet|simdilik) )*(?:' + [
    '(?:daha )?sonra(?: yapalim| bakalim| konusalim)?', '(?:simdi|simdilik|henuz|hazir) degil', 'onay yok', 'once bakalim', 'bir (?:dakika|saniye)',
    'yeter(?: artik)?', 'bu kadar', 'ertele(?:yelim|in)?', 'kapat(?:in)?', '(?:onayi(?:mi)? )?(?:geri )?cekiyorum', 'revert', 'undo', 'not now', 'emin degilim', 'degil',
  ].join('|') + ')$', 'u')
function numarasizGeriAlma(ham, defterMi = false) {
  // ARC-420: konuşmacı etiketleri (Belirsiz/User/Claude (voice):) durdurma sözünü emir olmaktan çıkarmasın: satır başındaki etiket atılır.
  const etiketsiz = sistemBloklariniAt(asistanSesliniAt(ham, defterMi)).replace(/(^|\n)[ \t]*(?:belirsiz|user|claude)\s*\(\s*voice\s*\)\s*:/gi, '$1')
  const tum = katla(etiketsiz.replace(/\r?\n/g, '.').replace(/[ \t]+/g, ' ').trim())
    .replace(/\bgeri (?:al|alin|alalim|cek|cekin)\b/g, 'geri_al').replace(/\bdo not\b/g, 'dont').replace(/(?<=\w)['\u2019](?=t\b)/g, '').replace(/[^\p{L}\p{N}_\s?]+/gu, '.') // harf/rakam/_/boşluk/? dışındaki her işaret (… — / emoji tırnak parantez) yan cümle ayracı
  if (!tum) return false
  const parcalar = []
  for (const e of tum.matchAll(/([^.!?;,:]+)([.!?;,:]*)/g)) {
    const kelimeler = e[1].trim().split(/\s+/).filter(Boolean)
    if (kelimeler.length) parcalar.push({ kelimeler, soru: e[2].includes('?') })
  }
  const emirMi = (kelimeler, hayirSayilir) => {
    if (kelimeler.length > 8) return false
    let soz = false
    for (const k of kelimeler) {
      if (DURDUR_SOZ.has(k) || (hayirSayilir && k === 'hayir')) soz = true
      else if (!DURDUR_DOLGU.has(k)) return false
    }
    return soz
  }
  const sonaEmir = (kelimeler) => {
    const k = [...kelimeler]
    while (k.length > 1 && SON_DOLGU.has(k[k.length - 1])) k.pop()
    return DURDUR_SON.has(k[k.length - 1]) || (k.length > 1 && k[k.length - 2] === 'iptal' && ['et', 'edin', 'edelim'].includes(k[k.length - 1]))
  }
  if (parcalar.some((p) => !p.soru && (emirMi(p.kelimeler, false) || DURDUR_IFADE.test(p.kelimeler.join(' ')) || sonaEmir(p.kelimeler)))) return true
  // "hayır" yalnız mesajın tamamı durdurma sözcüklerinden ibaretse (soru işareti yok)
  const hepsi = parcalar.flatMap((p) => p.kelimeler)
  return !parcalar.some((p) => p.soru) && hepsi.includes('hayir') && emirMi(hepsi, true)
}

/**
 * Geri alma kuralı sözcük listesine DEĞİL yapıya bağlıdır (güvenlik denetimi, PR 3281): onaydan SONRA bu numarayı anan her insan
 * mesajı (sesli dahil, uzunluk sınırı yok), kendisi temiz bir olumlu onay değilse onayı DÜŞÜRÜR. Sıkı yön: tartışma da onayı düşürür.
 * Sınır: rakam yazıyla söylenirse ("sekiz yüz üç") görülmez; defter satırı (no alanı) yine yakalar.
 */
function geriAlmaMi(ham, isNo, defterMi = false) {
  const m = katla(sistemBloklariniAt(asistanSesliniAt(ham, defterMi)).replace(/\s+/g, ' ').trim())
  if (!m.includes(isNo)) return false
  return !yaziliOnayMetni(ham, isNo)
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

/**
 * ARC-464 (yalnız ONAY kolu): tur ortasında yazılan klavye mesajı transkriptte iki METİN parçalı kuyruk girdisidir: parça0 harness bağlamı
 * (`<system-reminder>` blokları: departman raporları), parça1 Recep'in kendi metni. Rapor "sesli" izlerini anarsa (rapor metni, ajan yazar) bütün
 * girdi SESLI_IZ'den reddediliyordu ve Recep'in gerçek onayı düşüyordu (iki kez yaşandı). Şekil KESİN uyarsa insan metni = SON parça:
 * tam 2 metin parçası (görsel vb. sayılmaz), parça0 YALNIZ kapalı `<system-reminder>` bloklarından ibaret, parça0'ın hiçbir yerinde harness sesli başlığı yok (görülürse FALSE döner: eski yola düşmeden ret),
 * parça1'de etiket/zarf/sıfır genişlikli karakter izi yok. Uymazsa null: eski davranış (sesli iz görülürse ret). Geri alma kolu bunu KULLANMAZ
 * (geniş girdi okunur: sıkı yön).
 */
const SISTEM_ACILIS = /^\s*<system-reminder(?:\s[^>]*)?>/
// Harness sesli başlığı ya da sesli döküm bloğu parça0'ın HERHANGİ bir yerinde görülürse ret (güvenlik taraması: blok başına bağlamak yetmez; rapor gövdesinde anılan başlık da reddedilir, güvenli yön).
const SESLI_BASLIK = /Spoken on a voice call|came from a voice call|said aloud on a voice call|passed in[\s\S]{0,200}voice call|<voice-call-talk/i
const GORUNMEZ = /[\u200b-\u200f\u2060\ufeff\u00ad\u180e]/ // başlığı bölüp SESLI_BASLIK'ten kaçırabilen görünmez karakterler (parça0'da gerçek veride 0)
const ZARF_IZI = /<\/?[a-z]|Another Claude session|\[(?:Cross-session|SYSTEM NOTIFICATION|Subagent)|[\u200b-\u200f\u2060\ufeff]/i
/** Parça0 YALNIZ kapalı `<system-reminder ...>...</system-reminder>` bloklarından ibaret ise blok gövdelerini döndürür (blok dışı metin ya da kapanmamış blok: null). */
function sistemBloklari(p) {
  const govdeler = []
  let kalan = p.trimStart()
  while (kalan) {
    if (!SISTEM_ACILIS.test(kalan)) return null
    const k = kalan.indexOf('</system-reminder>')
    if (k < 0) return null
    govdeler.push(kalan.slice(0, k).replace(/^<system-reminder(?:\s[^>]*)?>/, ''))
    kalan = kalan.slice(k + '</system-reminder>'.length).trimStart()
  }
  return govdeler
}
/** Teyitli oturum/departman raporu bloğu: gövde BAŞI `The session "<ad>" you started (` (ölçüldü: 182 blokta 6 oturum adı). Parça0'da sesli iz yalnız burada hoş görülür. */
const RAPOR_BLOGU = /^\s*The session "[^"\n]{1,120}" you started \(/
const SESLI_GENIS = /voice call|\(voice\)|voice-call-talk/i
export function insanMetniSonParca(o) {
  const a = o && o.attachment
  if (!o || o.type !== 'attachment' || !a || a.type !== 'queued_command' || !Array.isArray(a.prompt)) return null
  const metinler = a.prompt.filter((x) => x && x.type === 'text' && typeof x.text === 'string').map((x) => x.text)
  if (metinler.length !== 2) return null
  const [p0, p1] = metinler
  if (GORUNMEZ.test(p0) || SESLI_BASLIK.test(p0.replace(/\s+/g, ' '))) return false // görünmez karakter ya da sesli başlık: eski yola DÜŞME, bu girdiden onay çıkmaz
  const bloklar = sistemBloklari(p0)
  if (bloklar === null || ZARF_IZI.test(p1)) return null
  // Rapor bloğu dışında geniş sesli iz (başka sistem bloğu) görülürse eski yola DÜŞME: ret
  if (bloklar.some((b) => !RAPOR_BLOGU.test(b) && SESLI_GENIS.test(b.replace(/\s+/g, ' ')))) return false
  return p1
}

function sonBaytlariOku(dosya, bayt, satirIsle) {
  const fd = fs.openSync(dosya, 'r')
  try {
    const boy = fs.fstatSync(fd).size
    let konum = Math.max(0, boy - bayt)
    let atla = konum > 0 // ortadan başlayan ilk satır kesiktir
    let artik = Buffer.alloc(0)
    let dusen = false
    while (konum < boy) {
      const n = Math.min(PARCA_BAYT, boy - konum)
      const parca = Buffer.alloc(n)
      fs.readSync(fd, parca, 0, n, konum)
      konum += n
      const tum = Buffer.concat([artik, parca])
      const son = tum.lastIndexOf(0x0a)
      if (son < 0) {
        if (tum.length > 32 * 1024 * 1024) { artik = Buffer.alloc(0); dusen = true } else artik = tum // dev satır: sınırı aşarsa bırak ama KANIT EKSİK say
        continue
      }
      const tamam = tum.subarray(0, son)
      artik = Buffer.from(tum.subarray(son + 1))
      let satirlar = tamam.toString('utf8').split('\n')
      if (atla) { satirlar = satirlar.slice(1); atla = false }
      for (const s of satirlar) if (s && satirIsle(s)) return true
    }
    if (dusen) throw new Error('32 MB üstü satır düşürüldü: transkript kanıtı eksik (kapalı düşer)')
    if (artik.length && !atla) return satirIsle(artik.toString('utf8')) === true
    return false
  } finally {
    fs.closeSync(fd)
  }
}

/** Defter: yalnız İŞARETÇİ. Aday = OPS penceresinde, bu numara için olumlu, sesli işareti olmayan, son 24 saatte yazılmış satırlar. `olumsuz` = bu numarayı olumlu OLMAYAN cevapla anan her satırın zamanı (rol/oturum fark etmez). */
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
  const olumsuz = []
  for (const s of metin.split('\n')) {
    if (!s.trim()) continue
    let k
    try { k = JSON.parse(s) } catch { continue }
    if (!k || typeof k !== 'object' || typeof k.soz !== 'string' || typeof k.sid !== 'string' || !UUID.test(k.sid)) continue
    const t = Date.parse(k.ts)
    if (!Number.isFinite(t) || simdi - t > ONAY_SURESI_MS || t - simdi > ZAMAN_PAYI_MS) continue
    const anar = k.no === isNo || (Array.isArray(k.nolar) && k.nolar.includes(isNo))
    // kırpılmış kayıt: geri alma SOZ_TAVAN kırpmasında kaybolmuş olabilir, fail-closed (sıkı yön). Belirsiz/karışık kayıt ya da OPS dışı pencere; OPS penceresinin
    // bayraksız kırpık sözü transkriptten okunur (yukarıdaki açıklama).
    if (k.kirpildi === true && (k.belirsiz === true || k.karisik === true || String(k.rol || '').toUpperCase() !== 'OPS')) olumsuz.push(t)
    // geri alma cevap alanına DEĞİL ham söze de bakar (sözü yazan kanca cevabı sınıflayamamış olabilir): numarayı anan temiz-olmayan her satır
    if (anar && typeof k.cevap === 'string' && k.cevap && !OLUMLU.has(k.cevap)) olumsuz.push(t)
    else if (katla(k.soz).includes(isNo) && geriAlmaMi(k.soz, isNo, String(k.rol || '').toUpperCase() === 'OPS')) olumsuz.push(t) // etiketsiz defter bölmesi yalnız OPS satırında (başka pencerede klavye metni asistan sözünün ardına gelebilir)
    // numarasız durdurma sözü de düşürür (ARC-435). ARC-438: OPS penceresinin sözü transkriptte KÖKENLE (human) okunur; defterde köken yok ve gözcü/periyodik
    // istemler de "Recep sözü" gibi yazılıyor (ölçüm: son 30 günde numarasız durdurmaya takılan otomatik satırın büyük kısmı rol OPS), bu yüzden defter yolu
    // yalnız OPS OLARAK TANINMAYAN satırların sözünü sayar (rol boş/bilinmiyorsa FAIL-CLOSED: sayılır, güvenlik taraması bulgusu).
    else if (String(k.rol || '').toUpperCase() !== 'OPS' && numarasizGeriAlma(k.soz)) olumsuz.push(t)
    // ARC-437: aday seçimi defterin no/nolar/cevap alanlarına DEĞİL sözün kendi ayrıştırmasına bağlı (kanca "813, 815 ve 816 evet" gibi biçimlerde yalnız birini
    // ya da hiçbirini alana yazar); asıl kanıt yine transkripttir.
    if (String(k.rol || '').toUpperCase() !== 'OPS' || SESLI_IZ.test(k.soz) || !yaziliOnayMetni(k.soz, isNo)) continue
    aday.push({ sid: k.sid, ts: t, soz: k.soz.replace(/\s+/g, ' ').trim() })
  }
  return { aday, olumsuz }
}

/** OPS proje klasörlerindeki (…-ops-pencere) tüm oturum dosyaları; `sonra`dan beri değişenler (yeni oturum açılmış olabilir). */
function opsTranskriptleri(projeler, sonra) {
  const out = []
  for (const d of fs.readdirSync(projeler, { withFileTypes: true })) {
    if (!d.isDirectory() || !/-ops-pencere$/i.test(d.name)) continue
    for (const f of fs.readdirSync(path.join(projeler, d.name))) {
      if (!f.endsWith('.jsonl')) continue
      const yol = path.join(projeler, d.name, f)
      try { if (fs.statSync(yol).mtimeMs >= sonra) out.push(yol) } catch { out.push(yol) } // okunamayan dosya: tarama açılışta hata verir, kapalı düşer
    }
  }
  return out
}

/**
 * ARC-472: 4 MB üstü satır JSON'a ayrıştırılamaz (çoğu base64 görsel). Sıkı yön korunur, yalnız iki kesin yanlış alarm elenir:
 * (1) satırın zaman damgası okunur ve onaydan önceyse geri alma olamaz; (2) numara yalnız iki yanı da base64 harfi olan
 * konumlarda geçiyorsa rastlantıdır. Damga okunamaz ya da numara metin bağlamında (boşluk, noktalama) geçerse geri alma sayılır.
 * @param {string} satir
 * @param {string} isNo
 * @param {number} onayTs
 * @returns {string | null} geri alma nedeni (içeriksiz) ya da null
 */
function buyukSatirGeriAlmaMi(satir, isNo, onayTs) {
  if (!satir.includes(isNo)) return null
  const m = /"timestamp":"([^"]+)"/.exec(satir) // içerik JSON kaçışlıdır (\"), yapısal anahtarla karışmaz
  const t = m ? Date.parse(m[1]) : NaN
  if (!Number.isFinite(t)) return 'büyük satır, damga okunamadı' // sıkı yön
  if (t <= onayTs + 1000) return null
  const b64 = /[A-Za-z0-9+/=]/
  for (let i = satir.indexOf(isNo); i !== -1; i = satir.indexOf(isNo, i + 1)) {
    const once = i > 0 ? satir[i - 1] : ''
    const sonra = satir[i + isNo.length] ?? ''
    if (!(b64.test(once) && b64.test(sonra))) return `büyük satır, metin bağlamında numara, damga ${new Date(t).toISOString()}`
  }
  return null
}

/** Bir transkripti tarar: onay mesajı bulundu mu, onaydan sonra geri alma var mı. Tarama sona kadar sürer. */
function transkriptTara(dosya, isNo, a) {
  let bulundu = false
  let iptal = false
  let neden = null
  sonBaytlariOku(dosya, TRANSKRIPT_TARAMA_BAYT, (satir) => {
    if (satir.length > 4_000_000) { const n = buyukSatirGeriAlmaMi(satir, isNo, a.ts); if (n) { iptal = true; neden = n }; return false } // değerlendirilemeyen büyük satır: sıkı yön (ARC-472: yalnız onaydan sonraki, metin bağlamında numara)
    if (!satir.includes(isNo) && !satir.includes('"human"')) return false
    let o
    try { o = JSON.parse(satir) } catch { return false }
    const t = Date.parse(o && o.timestamp)
    if (!Number.isFinite(t)) return false
    const ham = insanGirdisi(o)
    if (ham === null) return false
    if (t > a.ts + 1000 && (geriAlmaMi(ham, isNo) || numarasizGeriAlma(ham))) { iptal = true; neden = `mesaj girdisi, damga ${new Date(t).toISOString()}` }
    if (Math.abs(t - a.ts) <= ZAMAN_PAYI_MS) {
      const son = insanMetniSonParca(o) // ARC-464: yalnız onay kolu; null ise eski yol, false ise bu girdi onay SAYILMAZ (sesli başlık)
      const norm = (x) => x.replace(/\s+/g, ' ').trim()
      if (son === false) { /* sesli başlık: onay yok */ } else if (son !== null ? yaziliOnayMetni(son, isNo) && norm(son) === norm(a.soz) : yaziliOnayMetni(ham, isNo) && sistemBloklariniAt(ham).replace(/\s+/g, ' ').includes(a.soz)) bulundu = true
    }
    return false
  })
  return { bulundu, iptal, neden }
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
  const d = defterAdaylari(isNo, simdi, s.defter ?? DEFTER_DOSYASI)
  if (d === null) return { izin: false, sebep: 'söz defteri okunamadı' }
  if (d.aday.length === 0) return { izin: false, sebep: `OPS penceresinde ${isNo} için son 24 saatte yazılı onay kaydı yok` }
  const projeler = s.projeler ?? PROJELER_DIZINI
  for (const a of d.aday.sort((x, y) => y.ts - x.ts)) {
    const dosya = transkriptBul(a.sid, projeler)
    if (!dosya) continue
    let r
    try { r = transkriptTara(dosya, isNo, a) } catch { continue }
    if (!r.bulundu) continue
    let iptal = r.iptal || d.olumsuz.some((t) => t > a.ts + 1000)
    let kaynak = r.iptal ? `aynı OPS transkripti (${path.basename(dosya).slice(0, 8)}…), ${r.neden}` : d.olumsuz.some((t) => t > a.ts + 1000) ? 'söz defteri kaydı' : ''
    // onaydan sonra başka oturumda (/clear, yeniden başlatma) yazılan geri almalar da sayılır; okunamayan dosya = geri alma varsayılır (sıkı yön)
    try {
      for (const diger of opsTranskriptleri(projeler, a.ts - ZAMAN_PAYI_MS)) if (diger !== dosya) { const x = transkriptTara(diger, isNo, a); if (x.iptal) { iptal = true; kaynak ||= `başka OPS transkripti (${path.basename(diger).slice(0, 8)}…), ${x.neden}` } }
    } catch { iptal = true; kaynak ||= 'transkript okunamadı' }
    if (iptal) return { izin: false, sebep: `${isNo} onayı sonradan geri alındı (onaydan sonra bu numarayı anan, temiz onay olmayan bir mesaj ya da defter kaydı var; kaynak: ${kaynak || 'bilinmiyor'})` }
    return { izin: true, sebep: `yazılı onay OPS transkriptinde doğrulandı (${isNo})` }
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
  return y.izin ? { ...y, yol: 'yazili' } : { izin: false, sebep: `${eski.sebep}; ${y.sebep}`, yol: 'yok' }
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
  return crypto.timingSafeEqual(a, b) ? { izin: true, sebep: 'onay eşleşti', yol: 'anahtar' } : { izin: false, sebep: 'onay değeri eşleşmiyor' }
}

/**
 * KTL-306: modül düzeyi kapının giriş betiği için verdiği karar. Genel yazıcıda numara başlıktan değil PAKETTEN gelir (başlıkta sabit işaret `paket`);
 * işaret başka hiçbir betikte geçerli DEĞİLDİR (red). Genel yazıcıda başlık işareti yoksa ya da yazım bayrağı yoksa numara verilmez (yazılı yol kapalı).
 * @returns {{ red: string | null, isNo: string | null }}
 */
export function girisKarari(girisBetigi, komutArgumanlari) {
  if (!girisBetigi) return { red: null, isNo: null }
  const genelYazici = genelYaziciMi(girisBetigi)
  const paketIsareti = betikIsaretiPaket(girisBetigi)
  if (paketIsareti && !genelYazici) return { red: 'başlıktaki paket işareti yalnız scripts/db/product-data/veri-paketi-yaz.mjs için geçerlidir', isNo: null }
  if (!genelYazici) return { red: null, isNo: betikIsNo(girisBetigi) }
  if (!paketIsareti || !yazimIsteniyor(komutArgumanlari)) return { red: null, isNo: null }
  try { return { red: null, isNo: paketOnayNo(paketAdi(komutArgumanlari)) } } catch { return { red: null, isNo: null } }
}

// Modül düzeyi kontrol: giriş betiğinin (process.argv[1]) kendi bildirimi varsa YOL 2 de denenir.
const girisBetigi = process.argv[1] ? path.resolve(process.argv[1]) : ''
const komutArgumanlari = process.argv.slice(2)
const giris = girisKarari(girisBetigi, komutArgumanlari)
if (giris.red) {
  console.error(`[ops-onay] ${giris.red}; bu betik DURDURULDU.`)
  process.exit(1)
}
const durum = onayDurumu(komutArgumanlari, process.env, ANAHTAR_DOSYASI, { isNo: giris.isNo })
if (!durum.izin) {
  console.error(`[ops-onay] canlı yazım (--apply/--rollback) DURDURULDU: ${durum.sebep}.`)
  console.error('Canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur. Kuru koşum (bayraksız) serbest.')
  process.exit(1)
}
