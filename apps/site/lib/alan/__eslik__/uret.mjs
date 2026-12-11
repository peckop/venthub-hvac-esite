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

function cariVakalari(P) {
  const C = P.pencere.VHCari
  const B = P.pencere.VHBelge
  const gruplar = {}
  const sifirla = () => {
    P.ayarYaz('cari', undefined)
    P.depoYaz('cari', [])
    P.depoYaz('belge', [])
  }

  // cariKod: kayıt sayacı sira-1 iken açılan carinin kodu (kod sayaçtan gelir; sayaç veritabanının işi).
  sifirla()
  gruplar.cariKod = [1, 2, 9, 10, 42, 99, 100, 1234, 9999, 10000, 12345].map((sira) => {
    P.depoYaz('cari', [], sira - 1)
    return { girdi: sira, beklenen: C.kaydet({ unvan: 'Eşlik' }).kod }
  })

  // bicimHata: vergi no, vade, risk ve yetkili e-posta/telefon biçim denetimi (telefon: yalnız rakam ve + ( ) - boşluk, en az 10 rakam).
  const bicimGirdileri = [
    {},
    { vergiNo: '' },
    { vergiNo: null },
    { vergiNo: '1234567890' },
    { vergiNo: '12345678901' },
    { vergiNo: '123456789' },
    { vergiNo: '123456789012' },
    { vergiNo: ' 123 456 7890 ' },
    { vergiNo: '12345-67890' },
    { vergiNo: 'ABC1234567' },
    { vade: '30' },
    { vade: 30 },
    { vade: 0 },
    { vade: '' },
    { vade: ' ' },
    { vade: null },
    { vade: '3O' },
    { vade: '-5' },
    { vade: '30.5' },
    { risk: '250.000' },
    { risk: '1.500,50' },
    { risk: '250000' },
    { risk: 250000 },
    { risk: '250 000' },
    { risk: 'abc' },
    { risk: '-5' },
    { risk: '5 TL' },
    { risk: '' },
    { risk: null },
    { yetkililer: [] },
    { yetkililer: null },
    { yetkililer: [{ eposta: 'a@b.co' }] },
    { yetkililer: [{ eposta: ' a@b.co ' }] },
    { yetkililer: [{ eposta: 'a@b' }] },
    { yetkililer: [{ eposta: 'a b@c.d' }] },
    { yetkililer: [{ eposta: 'a@@b.c' }] },
    { yetkililer: [{ eposta: 'x' }] },
    { yetkililer: [{ eposta: '' }] },
    { yetkililer: [{ tel: '05321234567' }] },
    { yetkililer: [{ tel: '0532 123 45 67' }] },
    { yetkililer: [{ tel: '+90 (532) 123-45-67' }] },
    { yetkililer: [{ tel: '532.123.4567' }] },
    { yetkililer: [{ tel: '12345' }] },
    { yetkililer: [{ tel: 'abc' }] },
    { yetkililer: [{ tel: '123456789' }] },
    { yetkililer: [{ tel: '1234567890' }] },
    { yetkililer: [{ tel: '+90 532' }] },
    { yetkililer: [{ tel: '' }] },
    { yetkililer: [{ tel: null }] },
    { yetkililer: [{ tel: '5321234567 ext' }] },
    {
      vergiNo: '123',
      vade: 'x',
      risk: 'y',
      yetkililer: [
        { eposta: 'x', tel: 'y' },
        { eposta: 'ok@ok.com', tel: '5321234567' },
        { eposta: '', tel: '12' },
      ],
    },
  ]
  gruplar.bicimHata = bicimGirdileri.map((girdi) => ({ girdi, beklenen: C.bicimHata(girdi) }))

  // hizliHata: hızlı ekleme formunun hatalı alan adları.
  const hizliGirdiler = [
    null,
    {},
    { vergiNo: '1234567890' },
    { vergiNo: '123' },
    { eposta: 'a@b.co' },
    { eposta: 'a@b' },
    { tel: '05321234567' },
    { tel: '12345' },
    { vergiNo: '123', eposta: 'x', tel: '1' },
    { vergiNo: '12345678901', eposta: 'a@b.co', tel: '+90 532 123 45 67' },
  ]
  gruplar.hizliHata = hizliGirdiler.map((girdi) => ({ girdi, beklenen: C.hizliHata(girdi) }))

  // vergiGecerli: VKN (10 hane) ve TCKN (11 hane) sağlaması. Geçerli örnekler prototipin kendi sağlamasından seçilir.
  const gecerliVkn = []
  for (let i = 1; i <= 8; i++) {
    const onek = String((i * 123456791) % 1e9).padStart(9, '0')
    const son = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => C.vergiGecerli(onek + d) === true)
    gecerliVkn.push(onek + son)
  }
  const gecerliTckn = []
  for (let i = 1; i <= 8; i++) {
    const onek = String(1 + ((i * 987654323) % 8999999999)).padStart(10, '1').slice(0, 9) // ilk hane sıfır değil
    const son = []
    for (let a = 0; a <= 9; a++) for (let b = 0; b <= 9; b++) if (C.vergiGecerli(onek + a + b) === true) son.push(String(a) + b)
    gecerliTckn.push(onek + son[0])
  }
  const vergiNolar = [
    null,
    '',
    ' ',
    'abc',
    '1',
    '123456789',
    '1234567890',
    '12345678901',
    '123456789012',
    '0000000001',
    '0000000002',
    '0000000003',
    '0000000004',
    '10000000146',
    '10000000147',
    '01234567890',
    '00000000000',
    '10 000 000 146',
    '100-000-001-46',
    'TR10000000146',
    ...gecerliVkn,
    ...gecerliVkn.map((n) => n.slice(0, 9) + ((Number(n[9]) + 1) % 10)),
    ...gecerliTckn,
    ...gecerliTckn.map((n) => n.slice(0, 10) + ((Number(n[10]) + 1) % 10)),
  ]
  gruplar.vergiGecerli = vergiNolar.map((girdi) => ({ girdi, beklenen: C.vergiGecerli(girdi) }))

  // riskTL: risk limiti metni (Türkçe yazım: nokta binlik, virgül ondalık) TL sayısına.
  const riskMetinleri = [
    null,
    '',
    ' ',
    '0',
    '250.000',
    '250000',
    '1.500,50',
    '1500,5',
    '1.500.000',
    ' 1 000 ',
    '0,5',
    '0,004',
    '1e3',
    'abc',
    '-5',
    '12,34,56',
    '5 TL',
    '1.5',
    '100.000,00',
  ]
  gruplar.riskTL = riskMetinleri.map((girdi) => ({ girdi, beklenen: C.riskTL({ risk: girdi }) }))

  // cariAyar, yeniCari, bosCari ve yeniCariAlanlari (hızlı cari varsayılanları).
  const ayarHamlari = [
    null,
    {},
    { vade: '45' },
    { vade: '' },
    { vade: '  ' },
    { vade: null },
    { vade: 0 },
    { vade: 15 },
    { para: 'USD' },
    { para: '' },
    { odeme: 'cek' },
    { odeme: '' },
    { risk: 'engelle' },
    { risk: 'yok' },
    { riskTeklif: true },
    { zVergi: true, zYetkili: true, zAdres: true, mutGun: '30' },
    { ekAlan: 1 },
  ]
  const ayarKur = (ham) => P.ayarYaz('cari', ham === null ? undefined : ham)
  gruplar.cariAyar = ayarHamlari.map((girdi) => {
    ayarKur(girdi)
    return { girdi, beklenen: C.ayar() }
  })
  gruplar.yeniCari = ayarHamlari.map((girdi) => {
    ayarKur(girdi)
    return { girdi, beklenen: C.yeni() }
  })
  P.ayarYaz('cari', undefined)
  gruplar.bosCari = [{ girdi: null, beklenen: C.bos() }]

  const yeniGirdiler = [
    {},
    { unvan: 'A' },
    { vade: '60' },
    { vade: 0 },
    { vade: '' },
    { vade: null },
    { odeme: 'cek' },
    { odeme: '' },
    { para: 'EUR' },
    { para: '' },
    { vade: '10', odeme: 'kart', para: 'USD' },
  ]
  const yeniAyarlar = [null, { vade: '45', odeme: 'kart', para: 'USD' }, { vade: '' }, { vade: 0, para: 'EUR' }]
  gruplar.yeniCariAlanlari = yeniAyarlar.flatMap((ham) =>
    yeniGirdiler.map((k) => {
      ayarKur(ham)
      P.depoYaz('cari', [])
      const kayit = C.kaydet({ ...k })
      return { girdi: { k, ham }, beklenen: { vade: kayit.vade, odeme: kayit.odeme, para: kayit.para } }
    }),
  )
  P.ayarYaz('cari', undefined)

  // riskKullanimi: belge + açık siparişler + evrak + bakiye ile limit karşılaştırması (VHBelge.risk). Cari kartı, ekstre bakiyesi
  // ve ayar prototipte başka modüllerden okunur; burada girdi olarak verilir (kuruş).
  const satir = (net) => ({ fiyat: net, miktar: 1, isk: [], kdv: 20 }) // genel = net × 1,2 TL
  const temel = { id: 'b0', tur: 'teklif', cari: 'c1', durum: 'taslak', para: 'TRY', kur: 1, satirlar: [satir(1000)] }
  const rk = (o) => ({ limit: '100.000', bakiye: 0, ayar: {}, evraklar: [], belgeler: [], belge: temel, ...o })
  const sip = (id, durum, o = {}) => ({ id, tur: 'siparis', cari: 'c1', durum, para: 'TRY', kur: 1, satirlar: [satir(5000)], ...o })
  const tkl = (id, durum, o = {}) => ({ id, tur: 'teklif', cari: 'c1', durum, para: 'TRY', kur: 1, satirlar: [satir(2000)], ...o })
  const evr = (durum, o = {}) => ({ cari: 'c1', yon: 'alinan', durum, tutar: 250000, ...o })
  const riskGirdileri = [
    rk({}),
    rk({ limit: undefined }),
    rk({ limit: null }),
    rk({ limit: '' }),
    rk({ limit: '0' }),
    rk({ limit: 'abc' }),
    rk({ limit: '0,001', bakiye: 100 }),
    rk({ belge: { ...temel, cari: '' } }),
    rk({ ayar: { risk: 'yok' } }),
    rk({ ayar: { risk: 'yok' }, hep: true }),
    rk({ ayar: { risk: 'uyar' } }),
    rk({ ayar: { risk: 'engelle' } }),
    rk({ ayar: { risk: '' } }),
    rk({ ayar: { risk: 'engelle' }, bakiye: 9900000 }),
    rk({ ayar: { risk: 'uyar' }, bakiye: 9900000 }),
    rk({ ayar: { risk: 'yok' }, bakiye: 9900000, hep: true }),
    rk({ bakiye: 10000000 - 120000 }),
    rk({ bakiye: 10000000 - 120000 + 1 }),
    rk({ bakiye: -500000 }),
    rk({ belge: { ...temel, tur: 'fatura', durum: 'kesildi' }, bakiye: 9950000 }),
    rk({ belge: { ...temel, tur: 'fatura', durum: 'taslak' }, bakiye: 9950000 }),
    rk({ belge: { ...temel, iade: true }, bakiye: 9950000 }),
    ...['siparise_dondu', 'kayip', 'iptal', 'eski_surum', 'suresi_doldu', 'faturalandi', 'kapandi', 'gonderildi'].map((durum) =>
      rk({ belge: { ...temel, durum }, bakiye: 9950000 }),
    ),
    rk({ belgeler: [sip('s1', 'acik'), sip('s2', 'kismi_sevk'), sip('s3', 'sevk_edildi')] }),
    rk({ belgeler: [sip('s1', 'taslak'), sip('s2', 'faturalandi'), sip('s3', 'iptal'), sip('s4', 'kapandi')] }),
    rk({ belgeler: [sip('s1', 'acik', { cari: 'c2' }), sip('b0', 'acik')] }),
    rk({ belgeler: [sip('s1', 'acik', { bag: [{ belge: 'b0', tur: 'teklif' }] })] }),
    rk({ belge: { ...temel, bag: [{ belge: 's1', tur: 'siparis' }] }, belgeler: [sip('s1', 'acik'), sip('s2', 'acik')] }),
    rk({ belgeler: [sip('s1', 'acik', { para: 'USD', kur: 32.5 }), sip('s2', 'acik', { para: 'EUR', kur: 0 })] }),
    rk({ belgeler: [sip('s1', 'acik', { para: 'USD', kur: '35,5' }), sip('s2', 'acik', { para: 'TRY', kur: 40 })] }),
    rk({ belge: { ...temel, para: 'USD', kur: 32.5 } }),
    rk({ belgeler: [tkl('t1', 'gonderildi')] }),
    rk({ ayar: { riskTeklif: true }, belgeler: [tkl('t1', 'gonderildi'), tkl('t2', 'onay_bekliyor'), tkl('t3', 'kabul'), tkl('t4', 'kismi_siparis')] }),
    rk({ ayar: { riskTeklif: true }, belgeler: [tkl('t1', 'taslak'), tkl('t2', 'iptal'), tkl('t3', 'kayip'), tkl('t4', 'gonderildi', { cari: 'c2' }), tkl('b0', 'gonderildi')] }),
    rk({ ayar: { riskTeklif: true }, belgeler: [{ id: 't1', cari: 'c1', durum: 'gonderildi', para: 'TRY', kur: 1, satirlar: [satir(2000)] }] }),
    rk({ ayar: { riskTeklif: true }, belgeler: [tkl('t1', 'gonderildi', { bag: [{ belge: 'b0' }] })] }),
    rk({ evraklar: [evr('portfoyde'), evr('tahsilde'), evr('teminatta'), evr('ciro')] }),
    rk({ evraklar: [evr('tahsil'), evr('iade'), evr('karsiliksiz'), evr('verildi'), evr('portfoyde', { yon: 'verilen' }), evr('portfoyde', { cari: 'c2' })] }),
    rk({ evraklar: [evr('portfoyde', { tutar: '120000' }), evr('portfoyde', { tutar: 'x' }), evr('portfoyde', { tutar: null })] }),
    rk({
      ayar: { risk: 'engelle', riskTeklif: true },
      bakiye: 3000000,
      belgeler: [sip('s1', 'acik'), tkl('t1', 'gonderildi')],
      evraklar: [evr('portfoyde', { tutar: 4000000 })],
    }),
  ]
  P.depoYaz('cari', [])
  const orijinal = { al: C.al, ayar: C.ayar, ekstre: C.ekstre, evrak: C.evrak }
  try {
    gruplar.riskKullanimi = riskGirdileri.map((girdi) => {
      C.al = (id) => (girdi.limit === undefined ? null : { id, risk: girdi.limit })
      C.ayar = () => girdi.ayar
      C.ekstre = () => ({ bakiye: girdi.bakiye })
      C.evrak = { liste: () => girdi.evraklar }
      P.depoYaz('belge', girdi.belgeler)
      const beklenen = B.risk(girdi.belge, girdi.hep ? { hep: true } : {})
      return { girdi, beklenen }
    })
  } finally {
    Object.assign(C, orijinal)
  }
  P.depoYaz('belge', [])

  return gruplar
}

function stokVakalari(P) {
  const S = P.pencere.VHStok
  const gruplar = {}
  const hareketKaydi = (o, i) => ({
    id: 'h' + (i + 1),
    kod: 'SH' + String(i + 1).padStart(4, '0'),
    tarih: '',
    tur: 'giris',
    neden: 'elle',
    sku: '',
    depo: '',
    hedef: '',
    miktar: 0,
    belge: '',
    ters: '',
    not: '',
    ...o,
  })
  const rezKaydi = (o, i) => ({
    id: 'r' + (i + 1),
    sku: '',
    depo: '',
    miktar: 0,
    kaynak: '',
    bitis: '',
    durum: 'aktif',
    neden: '',
    not: '',
    ...o,
  })
  const hareketler = (liste) => liste.map(hareketKaydi)
  const rezervler = (liste) => liste.map(rezKaydi)
  const kur = (hareket, rez, ayar) => {
    P.depoYaz('stok-hareket', hareket)
    P.depoYaz('rezervasyon', rez)
    P.ayarYaz('stok', ayar)
  }
  const r = rastgele(20261212)
  const SKULAR = ['A', 'B', 'C', 'D', 'E']
  const DEPOLAR = ['d1', 'd2', 'd3']
  const rastgeleHareket = () => {
    const tur = sec(r, ['giris', 'giris', 'cikis', 'cikis', 'transfer', 'sayim'])
    const depo = r() < 0.1 ? '' : sec(r, DEPOLAR)
    return {
      tarih: r() < 0.15 ? '' : `2026-0${1 + Math.floor(r() * 6)}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`,
      tur,
      sku: sec(r, SKULAR),
      depo,
      hedef: tur === 'transfer' ? (r() < 0.2 ? '' : sec(r, DEPOLAR)) : '',
      miktar: sec(r, [1, 2, 5, 10, 25, '7', '3.5', 'x', 0, 100, 0.5]),
      belge: r() < 0.3 ? 'irsaliye:b' + Math.floor(r() * 9) : '',
    }
  }
  const rastgeleRez = () => ({
    sku: sec(r, [...SKULAR, 'F']),
    depo: r() < 0.15 ? '' : sec(r, DEPOLAR),
    miktar: sec(r, [1, 2, 5, 10, '4', 'x', 0]),
    durum: sec(r, ['aktif', 'aktif', 'aktif', 'dustu', 'kullanildi', 'beklemede']),
  })

  const sabit = hareketler([
    { sku: 'A', tur: 'giris', depo: 'd1', miktar: 100, tarih: '2026-01-10' },
    { sku: 'A', tur: 'giris', depo: 'd2', miktar: 50, tarih: '2026-02-01' },
    { sku: 'A', tur: 'cikis', depo: 'd1', miktar: 30, tarih: '2026-03-05' },
    { sku: 'A', tur: 'transfer', depo: 'd1', hedef: 'd2', miktar: 20, tarih: '2026-04-20' },
    { sku: 'B', tur: 'giris', depo: 'd1', miktar: '15.5', tarih: '2026-06-10' },
    { sku: 'B', tur: 'cikis', depo: 'd1', miktar: '3', tarih: '2026-06-14' },
    { sku: 'C', tur: 'cikis', depo: 'd1', miktar: 5, tarih: '2026-05-01' },
    { sku: 'D', tur: 'sayim', depo: 'd1', miktar: 99, tarih: '2026-05-02' },
    { sku: 'E', tur: 'giris', depo: 'd1', miktar: 'abc', tarih: '2026-05-03' },
    { sku: 'E', tur: 'giris', depo: '', miktar: 7, tarih: '' },
    { sku: 'A', tur: 'transfer', depo: 'd2', hedef: 'd1', miktar: 5, tarih: '2026-06-01' },
    { sku: 'B', tur: 'transfer', depo: 'd1', hedef: 'd1', miktar: 2, tarih: '2026-06-02' },
  ])
  const hareketSetleri = [[], sabit, ...Array.from({ length: 12 }, () => hareketler(Array.from({ length: 6 + Math.floor(r() * 10) }, rastgeleHareket)))]
  const sorgular = (liste) => {
    const skular = [...new Set(liste.map((h) => h.sku)), 'YOK']
    return skular.flatMap((sku) => [undefined, 'd1', 'd2', 'd3', ''].map((depo) => (depo === undefined ? { sku } : { sku, depo })))
  }

  // miktar: depo verilirse o depo; transfer çıkan depodan düşer, hedefe eklenir; depo verilmezse transfer net 0.
  gruplar.miktar = hareketSetleri.map((hl) => {
    kur(hl, [], undefined)
    const q = sorgular(hl)
    return { girdi: { hareketler: hl, sorgular: q }, beklenen: q.map((x) => S.miktar(x.sku, x.depo)) }
  })

  // rezerve: yalnız aktif rezervasyonlar.
  const rezSetleri = [
    [],
    rezervler([
      { sku: 'A', depo: 'd1', miktar: 10 },
      { sku: 'A', depo: 'd2', miktar: 5 },
      { sku: 'A', depo: 'd1', miktar: 3, durum: 'dustu' },
      { sku: 'A', depo: 'd1', miktar: 4, durum: 'kullanildi' },
      { sku: 'B', depo: '', miktar: '4' },
      { sku: 'B', depo: 'd1', miktar: 'x' },
      { sku: 'C', depo: 'd1', miktar: 2, durum: 'beklemede' },
    ]),
    ...Array.from({ length: 8 }, () => rezervler(Array.from({ length: 4 + Math.floor(r() * 8) }, rastgeleRez))),
  ]
  gruplar.rezerve = rezSetleri.map((rl) => {
    kur([], rl, undefined)
    const q = sorgular(rl)
    return { girdi: { rezervasyonlar: rl, sorgular: q }, beklenen: q.map((x) => S.rezerve(x.sku, x.depo)) }
  })

  // urunSatirlari: hareketi, rezervasyonu ya da kritik seviyesi olan her ürün; ayrılan = eldeki stoktan karşılanan, bekleyen = kalan talep.
  const urunKritikleri = [undefined, { A: 100, B: '5', Z: 3, E: 0, C: 'x' }]
  const urunVakalari = []
  hareketSetleri.slice(1, 8).forEach((hl, i) => {
    const rl = rezSetleri[1 + (i % (rezSetleri.length - 1))]
    urunKritikleri.forEach((kritik) => {
      kur(hl, rl, kritik ? { kritik } : undefined)
      const depolar = [undefined, 'd1', 'd2']
      urunVakalari.push({
        girdi: { hareketler: hl, rezervasyonlar: rl, kritik, depolar, bugun: '2026-06-15' },
        beklenen: depolar.map((depo) => S.urunler(depo ? { depo } : {})),
      })
    })
  })
  gruplar.urunSatirlari = urunVakalari

  // hareketDogrula: miktar, eksi stok (ayar), transfer hedefi; kontrol sırası miktar → eksi → hedef.
  const taban = hareketler([
    { sku: 'A', tur: 'giris', depo: 'd1', miktar: 100 },
    { sku: 'A', tur: 'cikis', depo: 'd1', miktar: 30 },
    { sku: 'A', tur: 'giris', depo: 'd2', miktar: 10 },
    { sku: 'B', tur: 'giris', depo: 'd1', miktar: 5 },
  ])
  const dogrulanacaklar = [
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: 5 },
    { tur: 'giris', sku: '', depo: 'd1', miktar: 5 },
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: 0 },
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: -3 },
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: 'abc' },
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: '' },
    { tur: 'giris', sku: 'A', depo: 'd1', miktar: null },
    { tur: 'giris', sku: 'A', depo: 'd1' },
    { tur: 'giris', sku: 'YENI', depo: 'd9', miktar: 1 },
    { tur: 'cikis', sku: 'A', depo: 'd1', miktar: 70 },
    { tur: 'cikis', sku: 'A', depo: 'd1', miktar: 71 },
    { tur: 'cikis', sku: 'A', depo: 'd1', miktar: '70' },
    { tur: 'cikis', sku: 'A', depo: 'd1', miktar: '70.5' },
    { tur: 'cikis', sku: 'A', depo: 'd2', miktar: 11 },
    { tur: 'cikis', sku: 'A', depo: '', miktar: 80 },
    { tur: 'cikis', sku: 'A', depo: '', miktar: 81 },
    { tur: 'cikis', sku: 'A', miktar: 81 },
    { tur: 'cikis', sku: 'X', depo: 'd1', miktar: 1 },
    { tur: 'cikis', sku: 'A', depo: 'd1', miktar: 0 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd2', miktar: 70 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd2', miktar: 71 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 10 },
    { tur: 'transfer', sku: 'A', depo: 'd1', miktar: 10 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd1', miktar: 10 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 71 },
    { tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd2', miktar: 0 },
    { tur: 'transfer', sku: 'A', depo: '', hedef: 'd2', miktar: 80 },
    { tur: 'transfer', sku: 'A', depo: '', hedef: 'd2', miktar: 81 },
    { tur: 'transfer', sku: 'A', depo: 'd2', hedef: 'd1', miktar: 10 },
    { tur: 'transfer', sku: 'A', depo: 'd2', hedef: 'd1', miktar: 11 },
  ]
  gruplar.hareketDogrula = [undefined, { eksi: true }, { eksi: false }].map((ayar) => {
    kur(taban, [], ayar)
    const sonuclar = dogrulanacaklar.map((h) => {
      kur(taban, [], ayar)
      const sonuc = S.hareket(h)
      if (sonuc.hata) return { ok: false, hata: sonuc.hata, ...(sonuc.var !== undefined ? { mevcut: sonuc.var } : {}) }
      return { ok: true }
    })
    return { girdi: { hareketler: taban, ayar: ayar ?? {}, h: dogrulanacaklar }, beklenen: sonuclar }
  })

  // tersKayit: ters hareket (giriş ↔ çıkış, transfer yön değiştirir); düzeltilmiş ya da olmayan hareket 'yok'.
  const tersGirdileri = [
    null,
    hareketKaydi({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 10, neden: 'mal_kabul', belge: 'mal_kabul:b1' }, 0),
    hareketKaydi({ sku: 'A', tur: 'cikis', depo: 'd1', miktar: 4, neden: 'sevk', belge: 'irsaliye:b2' }, 0),
    hareketKaydi({ sku: 'A', tur: 'transfer', depo: 'd1', hedef: 'd2', miktar: 6, neden: 'transfer' }, 0),
    hareketKaydi({ sku: 'B', tur: 'giris', depo: 'd2', miktar: '2.5', neden: 'iade' }, 0),
    hareketKaydi({ sku: 'B', tur: 'cikis', depo: 'd2', miktar: 3, neden: 'sayim_eksik', belge: 'sayim:s1', not: 'sayım farkı' }, 0),
    hareketKaydi({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 10, ters: 'h9' }, 0),
    hareketKaydi({ sku: 'A', tur: 'sayim', depo: 'd1', miktar: 10 }, 0),
    hareketKaydi({ sku: 'C', tur: 'giris', depo: '', miktar: 1 }, 0),
  ]
  P.ayarYaz('stok', undefined)
  gruplar.tersKayit = tersGirdileri.map((h) => {
    kur(h ? [h] : [], [], undefined)
    const sonuc = S.ters(h ? h.id : 'olmayan')
    const beklenen = sonuc.hata
      ? { ok: false, hata: sonuc.hata }
      : {
          ok: true,
          hareket: Object.fromEntries(['tarih', 'tur', 'neden', 'sku', 'depo', 'hedef', 'miktar', 'belge', 'ters', 'not'].map((k) => [k, sonuc.hareket[k]])),
        }
    return { girdi: { h, bugun: '2026-06-15' }, beklenen }
  })
  kur([], [], undefined)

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

/**
 * Kişisel alan adı taşıyan cari grupları (e-posta, telefon, vergi no, ünvan): depoya-giremeyecek-veri-standard §5.1 gereği
 * JSON dosyasına YAZILMAZ; eşlikleri cari.test.ts içinde elle yazılmış tablolardadır. Yeniden ölçmek için `--kisisel` bayrağı
 * bu grupları dosyaya değil stdout'a yazar (tablo beklenenlerini bugünkü üretici çıktısıyla karşılaştırmak için).
 */
const KISISEL_CARI_GRUPLARI = ['bicimHata', 'hizliHata', 'vergiGecerli', 'yeniCari', 'bosCari', 'yeniCariAlanlari']

const klasor = process.argv[2]
const kisiselIstendi = process.argv[3] === '--kisisel'
if (!klasor || !fs.existsSync(path.join(klasor, 'kayit.js'))) {
  process.stderr.write('Kullanım: node uret.mjs <prototip _kart klasörü> [--kisisel]\n')
  process.exit(1)
}
const P = ortamKur(path.resolve(klasor))
// Sıra korunur (belge, cari, stok): ortam ve rastgele tohum paylaşıldığı için sıra değişirse eşlik dosyaları değişir.
const belge = belgeVakalari(P)
const cariGruplari = Object.entries(cariVakalari(P))
const stok = stokVakalari(P)
if (kisiselIstendi) {
  const kisisel = Object.fromEntries(cariGruplari.filter(([g]) => KISISEL_CARI_GRUPLARI.includes(g)))
  process.stdout.write(JSON.stringify(kisisel) + '\n')
} else {
  yaz('belge', 'prototip _kart/belge.js, ADM-16', belge)
  yaz('cari', 'prototip _kart/cari.js (+ belge.js risk), ADM-16', Object.fromEntries(cariGruplari.filter(([g]) => !KISISEL_CARI_GRUPLARI.includes(g))))
  yaz('stok', 'prototip _kart/stok.js, ADM-16', stok)
}
