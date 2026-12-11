// ADM-16 eşlik üreticisi (ELLE koşar; CI koşmaz). Plan: saf alan fonksiyonlarının (belge.ts, cari.ts, stok.ts) prototiple
// aynı sonucu verdiğini sabit girdi tablosuyla ölçmek.
//
// Kullanım (depo kökünden):
//   node apps/site/lib/alan/__eslik__/uret.mjs <prototip _kart klasörü>
// Yol bilinçli olarak varsayılansız: depo herkese açık, makineye özgü yol yazılmaz.
//
// Ne yapar: prototipin tarayıcı betiklerini (kayit.js, stok.js, cari.js, belge.js; bu sırayla) bir Node bağlamında yükler
// (window, document, location, localStorage, XMLHttpRequest ve sabit saat taklidiyle), aşağıdaki girdi tablolarını prototip
// fonksiyonlarından geçirir ve YALNIZ { girdi, beklenen } çiftlerini bu klasördeki JSON dosyalarına yazar.
// Prototip dosyası, yorumları ya da içindeki kişi sözleri depoya kopyalanmaz.
//
// Kural: JSON dosyaları elle düzenlenmez; girdi eklemek için bu betik yeniden koşulur. Üretim kararlıdır
// (saat sabit, rastgele girdi tohumludur): aynı prototipte ikinci koşu aynı baytları verir.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'

process.env.TZ = 'Europe/Istanbul'

const CIKTI_DIZINI = path.dirname(fileURLToPath(import.meta.url))
const YUKLENECEK = ['kayit', 'stok', 'cari', 'belge']
const OKUNABILIR = new Set([...YUKLENECEK, 'proje-tur'])

/** Prototipin beklediği tarayıcı ortamı; sabit saat `__simdi` ile kurulur. */
function ortamKur(klasor) {
  const depo = new Map()
  const localStorage = {
    getItem: (k) => (depo.has(k) ? depo.get(k) : null),
    setItem: (k, v) => {
      depo.set(String(k), String(v))
    },
    removeItem: (k) => {
      depo.delete(k)
    },
    clear: () => depo.clear(),
    key: (i) => [...depo.keys()][i] ?? null,
    get length() {
      return depo.size
    },
  }
  const dinleyiciler = new Map()
  class CustomEvent {
    constructor(type, init) {
      this.type = type
      this.detail = init ? init.detail : null
    }
  }
  class XMLHttpRequest {
    open(_yontem, url) {
      this.url = String(url)
      this.status = 0
      this.responseText = ''
    }
    send() {
      try {
        const dosya = fileURLToPath(new URL(this.url))
        const ad = path.basename(dosya, '.js')
        if (path.dirname(dosya) !== path.resolve(klasor) || !OKUNABILIR.has(ad)) throw new Error('izinsiz')
        this.responseText = fs.readFileSync(dosya, 'utf8')
        this.status = 200
      } catch {
        this.status = 404
      }
    }
  }
  const sessiz = () => undefined
  const belge = {
    currentScript: null,
    scripts: [],
    addEventListener: sessiz,
    removeEventListener: sessiz,
    createElement: () => ({ style: {}, setAttribute: sessiz, appendChild: sessiz, addEventListener: sessiz }),
    body: { appendChild: sessiz },
  }
  const kutu = {
    localStorage,
    document: belge,
    location: { href: pathToFileURL(path.join(klasor, 'belge.js')).href },
    navigator: { onLine: true },
    XMLHttpRequest,
    CustomEvent,
    console: { log: sessiz, warn: sessiz, error: sessiz },
    setTimeout: sessiz,
    clearTimeout: sessiz,
    addEventListener: (tur, f) => {
      dinleyiciler.set(tur, (dinleyiciler.get(tur) || []).concat(f))
    },
    removeEventListener: (tur, f) => {
      dinleyiciler.set(tur, (dinleyiciler.get(tur) || []).filter((x) => x !== f))
    },
    dispatchEvent: (e) => {
      ;(dinleyiciler.get(e.type) || []).forEach((f) => f(e))
      return true
    },
    __simdi: Date.UTC(2026, 5, 15, 9, 0, 0),
  }
  kutu.window = kutu
  vm.createContext(kutu)
  // Sabit saat: argümansız Date ve Date.now `__simdi`yi verir (belgelerin yıl/gün kararları deterministik olsun).
  vm.runInContext(
    `(() => { const Gercek = Date; class SabitTarih extends Gercek { constructor(...a) { if (a.length === 0) super(globalThis.__simdi); else super(...a) } static now() { return globalThis.__simdi } } globalThis.Date = SabitTarih })()`,
    kutu,
  )
  for (const ad of YUKLENECEK) {
    vm.runInContext(fs.readFileSync(path.join(klasor, ad + '.js'), 'utf8'), kutu, { filename: ad + '.js' })
  }
  return {
    pencere: kutu,
    saatKur: (yil, ay = 6, gun = 15) => {
      kutu.__simdi = Date.UTC(yil, ay - 1, gun, 9, 0, 0)
    },
    /** Bir kayıt deposunu (vh-<ad>) verilen kayıtlarla değiştirir; okuma önbelleği storage olayıyla boşalır. */
    depoYaz: (ad, kayitlar, sayac = 0) => {
      localStorage.setItem('vh-' + ad, JSON.stringify({ L: kayitlar, n: sayac }))
      kutu.dispatchEvent({ type: 'storage', key: 'vh-' + ad })
    },
    ayarYaz: (ad, deger) => {
      if (deger === undefined) localStorage.removeItem('vh-ayar-' + ad)
      else localStorage.setItem('vh-ayar-' + ad, JSON.stringify(deger))
    },
    localStorage,
  }
}

/** Tohumlu sözde rastgele sayı üreteci (LCG): aynı tohum aynı tabloyu verir. */
function rastgele(tohum) {
  let s = tohum >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}
const sec = (r, liste) => liste[Math.floor(r() * liste.length)]

function belgeVakalari(P) {
  const B = P.pencere.VHBelge
  const gruplar = {}

  gruplar.turTablosu = [{ girdi: null, beklenen: JSON.parse(JSON.stringify(B.TUR)) }]

  // numaraBicimle: tür × yıl × sıra; ardından ayar değişimleri (önek, biçim, e-belge seri kuralı).
  const numara = []
  const numaraEkle = (girdi) => {
    P.saatKur(girdi.yil)
    P.localStorage.setItem('vh-numara-belge', JSON.stringify({ [`${girdi.tur}:${girdi.yil}`]: girdi.sira - 1 }))
    numara.push({ girdi, beklenen: B.numaraOnizle(girdi.tur, girdi.ayar ?? {}) })
  }
  const turler = Object.keys(B.TUR)
  for (const tur of turler) {
    for (const yil of [2026, 2027]) {
      for (const sira of [1, 7, 142, 1234, 9999, 10000, 123456, 999999999]) numaraEkle({ tur, yil, sira })
    }
  }
  const ayarlar = [
    ['teklif', { onek: 'XY' }],
    ['teklif', { onek: '' }],
    ['teklif', { onek: 'T1' }],
    ['teklif', { bicim: '{O}{YYYY}{000000}' }],
    ['teklif', { bicim: '{O}{YYYY}{00}' }],
    ['teklif', { bicim: '{O}-{YYYY}-{0000}' }],
    ['teklif', { bicim: '{O}/{YYYY}/{0000}' }],
    ['teklif', { bicim: '{O} {YYYY} {0000}' }],
    ['teklif', { bicim: '{YYYY}{O}{0000}' }],
    ['teklif', { bicim: '{O}{0000}' }],
    ['teklif', { bicim: '{O}{YYYY}' }],
    ['teklif', { bicim: '{O}{YYYY}{0000}{0000}' }],
    ['teklif', { bicim: '' }],
    ['teklif', { onek: 'AB', bicim: '{O}{YYYY}{00000}' }],
    ['siparis', { onek: 'SIP', bicim: '{O}{YYYY}{00000}' }],
    ['siparis', { onek: 'S$&' }],
    ['gider_pusulasi', { onek: 'GPX' }],
    ['fatura', { onek: 'ABC' }],
    ['fatura', { onek: 'AB1' }],
    ['fatura', { onek: '123' }],
    ['fatura', { onek: 'AB' }],
    ['fatura', { onek: 'ABCD' }],
    ['fatura', { onek: 'abc' }],
    ['fatura', { onek: 'A B' }],
    ['fatura', { onek: 'AB-' }],
    ['fatura', { onek: 'İAB' }],
    ['fatura', { onek: '' }],
    ['fatura', { onek: 'ABC', bicim: '{O}{YYYY}{0000}' }],
    ['fatura', { bicim: '{O}-{YYYY}-{000000000}' }],
    ['irsaliye', { onek: 'XYZ' }],
    ['irsaliye', { onek: 'XY' }],
    ['irsaliye', { onek: 'XYZ', bicim: '{O}/{YYYY}/{0}' }],
  ]
  for (const [tur, ayar] of ayarlar) {
    for (const sira of [1, 142]) numaraEkle({ tur, yil: 2026, sira, ayar: { [tur]: ayar } })
  }
  // Başka türün ayarı bu türü etkilemez.
  numaraEkle({ tur: 'teklif', yil: 2026, sira: 5, ayar: { siparis: { onek: 'ZZ' } } })
  gruplar.numaraBicimle = numara

  // belgeNo: numara + revizyon soneki; numarasız belgede geçici numara.
  const belgeNolar = [
    null,
    {},
    { kod: 'TK20260142' },
    { kod: 'TK20260142', revizyon: 0 },
    { kod: 'TK20260142', revizyon: 1 },
    { kod: 'TK20260142', revizyon: 2 },
    { kod: 'TK20260142', revizyon: 9 },
    { kod: 'TK20260142', revizyon: 10 },
    { kod: 'FTR2026000000142', revizyon: 3 },
    { kod: '', geciciNo: 'G-AB12-0003' },
    { kod: '', geciciNo: 'G-AB12-0003', revizyon: 2 },
    { kod: '' },
    { geciciNo: 'G-ZZ99-0001' },
    { kod: 'TK20260142', geciciNo: 'G-AB12-0003', revizyon: 1 },
  ]
  gruplar.belgeNo = belgeNolar.map((girdi) => ({ girdi, beklenen: B.no(girdi) }))

  // silinebilir: yalnız numarasız ve bağsız belge silinir (prototipte B.sil süzgeci).
  const silinebilirler = [
    null,
    {},
    { kod: '' },
    { kod: '', bag: [] },
    { kod: 'TK20260142' },
    { kod: 'TK20260142', bag: [] },
    { kod: '', bag: [{ belge: 'x1', tur: 'siparis' }] },
    { kod: 'TK20260142', bag: [{ belge: 'x1', tur: 'siparis' }] },
    { kod: '', geciciNo: 'G-AB12-0003', bag: [] },
    { kod: '', durum: 'gonderildi', bag: [] },
    { kod: '', durum: 'kesildi' },
  ]
  gruplar.silinebilir = silinebilirler.map((girdi) => {
    P.depoYaz('belge', girdi ? [{ ...girdi, id: 'b1' }] : [])
    return { girdi, beklenen: B.sil(['b1']) === 1 }
  })

  // satirTutar ve toplam: elle seçilmiş sınır durumları + tohumlu rastgele tablo.
  const elleSatirlar = [
    { fiyat: 100, miktar: 1, isk: [0, 0, 0], kdv: 20, tevkifat: 0 },
    { fiyat: 100.5, miktar: 3, isk: [10, 5, 0], kdv: 20, tevkifat: 0 },
    { fiyat: 1.005, miktar: 1, isk: [], kdv: 20 },
    { fiyat: 0.005, miktar: 1, isk: [], kdv: 0 },
    { fiyat: 19.99, miktar: 3, isk: [33.33], kdv: 10, tevkifat: 0.5 },
    { fiyat: 250, miktar: 4, isk: [12.5, 12.5], kdv: 20, tevkifat: 0.7 },
    { fiyat: 1000, miktar: 2, isk: [0, 0, 0], kdv: 20, tevkifat: 0.9 },
    { fiyat: '100,5', miktar: '2', isk: ['10'], kdv: '20' },
    { fiyat: '12.50', miktar: '2', isk: ['10', '5'], kdv: '8' },
    { fiyat: '', miktar: 1, isk: [], kdv: 20 },
    { fiyat: 50, miktar: '', isk: [], kdv: 20 },
    { fiyat: 50, miktar: 0, isk: [], kdv: 20 },
    { fiyat: 50, miktar: -2, isk: [], kdv: 20 },
    { fiyat: -50, miktar: 2, isk: [10], kdv: 20 },
    { fiyat: 0.001, miktar: -1, isk: [], kdv: 20 },
    { fiyat: 99.99, miktar: 0.333, isk: [], kdv: 20 },
    { fiyat: 100, miktar: 1, kdv: 20 },
    { fiyat: 100, miktar: 1, isk: [0, 0, 0] },
    { fiyat: 100, miktar: 1, isk: [100], kdv: 20 },
    { fiyat: 100, miktar: 1, isk: [150], kdv: 20 },
    { fiyat: 100, miktar: 2, isk: [10], kdv: 20, para: 'USD', kurOran: 32.15 },
    { fiyat: 100, miktar: 2, isk: [10], kdv: 20, para: 'USD', kurOran: 0 },
    { fiyat: 100, miktar: 2, isk: [10], kdv: 20, para: 'USD' },
    { fiyat: 100, miktar: 2, isk: [10], kdv: 20, kurOran: 32.15 },
    { fiyat: 100, miktar: 2, isk: [10], kdv: 20, para: 'EUR', kurOran: '35,5' },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, alternatif: true },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, opsiyonel: true },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, bedel: 'dahil' },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, bedel: 'haric' },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, bedel: 'bedelsiz' },
    { fiyat: 100, miktar: 1, isk: [], kdv: 20, bedel: 'fiyatli' },
    { fiyat: 'abc', miktar: 1, isk: [], kdv: 20 },
    { fiyat: 100, miktar: 1, isk: ['x'], kdv: 20 },
    { fiyat: null, miktar: null, isk: null, kdv: null, tevkifat: null },
    {},
  ]
  const r = rastgele(20261211)
  const FIYAT = () => (r() < 0.2 ? Math.round(r() * 1e7) / 1e4 : Math.round(r() * 1e5) / 100)
  const rastgeleSatir = () => {
    const s = {
      fiyat: FIYAT(),
      miktar: sec(r, [1, 2, 3, 0.5, 7, 12, 100, 0.333, 2.5, 1.25, 10]),
      isk: Array.from({ length: Math.floor(r() * 4) }, () => sec(r, [0, 5, 10, 12.5, 15, 20, 33.33, 7.77])),
      kdv: sec(r, [0, 1, 8, 10, 20, 20, 20]),
    }
    if (r() < 0.25) s.tevkifat = sec(r, [0.2, 0.4, 0.5, 0.7, 0.9])
    if (r() < 0.15) Object.assign(s, { para: sec(r, ['USD', 'EUR']), kurOran: sec(r, [32.15, 35.5, 0.0312, 1.0842]) })
    if (r() < 0.07) s.alternatif = true
    if (r() < 0.07) s.opsiyonel = true
    if (r() < 0.1) s.bedel = sec(r, ['dahil', 'haric', 'bedelsiz', 'fiyatli'])
    return s
  }
  const rastgeleSatirlar = Array.from({ length: 150 }, rastgeleSatir)
  gruplar.satirTutar = [...elleSatirlar, ...rastgeleSatirlar].map((girdi) => ({ girdi, beklenen: B.satirTutar(girdi) }))

  const belgeler = [
    { satirlar: [] },
    {},
    { satirlar: elleSatirlar.slice(0, 2) },
    { satirlar: elleSatirlar.slice(0, 31) },
    { satirlar: [elleSatirlar[0], elleSatirlar[0], elleSatirlar[0]] },
    { satirlar: elleSatirlar.slice(20, 25) },
    { satirlar: elleSatirlar.slice(25, 31) },
    { satirlar: [{ fiyat: 10, miktar: 1, isk: [], kdv: 20 }, { fiyat: 20, miktar: 1, isk: [], kdv: '20' }] },
    { satirlar: [{ fiyat: 10, miktar: 1, isk: [] }, { fiyat: 20, miktar: 1, isk: [], kdv: 0 }] },
    { satirlar: [elleSatirlar[32], elleSatirlar[0]] },
  ]
  for (let i = 0; i < 60; i++) belgeler.push({ satirlar: Array.from({ length: 1 + Math.floor(r() * 6) }, rastgeleSatir) })
  gruplar.toplam = belgeler.map((girdi) => ({ girdi, beklenen: B.toplam(girdi) }))

  return gruplar
}

/** Bir eşlik dosyasını yazar: gruplar adlı, her vaka tek satır (diff okunur kalsın). */
function yaz(ad, kaynak, gruplar) {
  const govde = Object.entries(gruplar)
    .map(([grup, vakalar]) => `  ${JSON.stringify(grup)}: [\n${vakalar.map((v) => '    ' + JSON.stringify(v)).join(',\n')}\n  ]`)
    .join(',\n')
  const metin = `{\n  "kaynak": ${JSON.stringify(kaynak)},\n  "gruplar": {\n${govde.replace(/^/gm, '  ')}\n  }\n}\n`
  fs.writeFileSync(path.join(CIKTI_DIZINI, ad + '.json'), metin)
  const sayilar = Object.entries(gruplar).map(([g, v]) => `${g}=${v.length}`)
  process.stdout.write(`${ad}.json: ${sayilar.join(' ')} toplam=${Object.values(gruplar).reduce((t, v) => t + v.length, 0)}\n`)
}

const klasor = process.argv[2]
if (!klasor || !fs.existsSync(path.join(klasor, 'kayit.js'))) {
  process.stderr.write('Kullanım: node uret.mjs <prototip _kart klasörü>\n')
  process.exit(1)
}
const P = ortamKur(path.resolve(klasor))
yaz('belge', 'prototip _kart/belge.js, ADM-16', belgeVakalari(P))
