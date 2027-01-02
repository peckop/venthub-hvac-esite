import { JET_KAYNAK_SIRASI, KAYNAK, PERDE_KAYNAK_SIRASI, type KaynakAnahtar } from '@/lib/hesaplayici/kaynak'

/**
 * Hesapla sayfası ortak parçaları (TSR-166, TSR-311 dilim 2b). Saf modül: sözlüğe ulaşmaz (INV-YENI-SITE-SOZLUK-3); metin sunucudan
 * `metin` nesnesiyle (sözlük anahtarı → yazı) gelir. Çizilen anahtarlar: `HESAPLA_ANAHTARLARI` (mevcut sözlük) + `ha.*` (hesapla-ek.ts; sunucu ön ekle süzer)
 * + `HA_TAKMA_AD` (üretilmiş sözlükte aynı yazıyla bulunan metinler: yinelenmesin diye ha.* anahtarı mevcut anahtara bağlanır).
 */

/** Ürün bilgisi (Ürün'ün okuması): model adı, ilk görsel ve model sayfası adresi. SKU bilinmiyorsa gövde SKU'yu ad olarak yazar, fotoğraf ve bağlantı çizilmez. */
export interface HesaplaUrun {
  ad: string
  foto?: string
  /** Model sayfası adresi (`lib/katalog/model-adresi.ts`). */
  href?: string
  /** Marka ve seri adı (kart "marka · seri" satırı, HS2-78); yoksa yazılmaz. */
  marka?: string
  seri?: string
}

export type HesaplaMetinFn = (anahtar: string, deger?: Record<string, string | number>) => string

/**
 * Tekil/çoğul (TSR-320): `{?n|tekil|çoğul}` işareti, `n` tam 1 ise tekil, başka sayıysa çoğul yazıdır (İngilizce "1 model / 2 models"). `n` sayı değilse
 * (ör. sahne şablonunda `{n}` yer tutucusu) işaret olduğu gibi kalır; sayı sonradan `doldur` ile gelir ve işaret orada çözülür.
 */
export function cogulCoz(s: string, n: number | string | undefined): string {
  const sayi = typeof n === 'number' ? n : typeof n === 'string' && /^\d+(?:[.,]\d+)?$/.test(n) ? Number(n.replace(',', '.')) : Number.NaN
  if (!Number.isFinite(sayi)) return s
  return s.replace(/\{\?n\|([^|}]*)\|([^}]*)\}/g, (_t, tekil: string, cogul: string) => (sayi === 1 ? tekil : cogul))
}

/** Eksik anahtar `⟦anahtar⟧` yazılır, başka dile düşülmez (DS metin kuralı); `{x}` yer tutucuları doldurulur, `{?n|a|b}` çoğul işareti çözülür. */
export function metinKur(metin: Readonly<Record<string, string>>): HesaplaMetinFn {
  return (anahtar, deger) => {
    let s = metin[anahtar]
    if (s === undefined) return '⟦' + anahtar + '⟧'
    if (deger) {
      for (const x of Object.keys(deger)) s = s.split('{' + x + '}').join(String(deger[x]))
      s = cogulCoz(s, deger.n)
    }
    return bagla(s)
  }
}

/**
 * Bölünmeyen boşluk (U+00A0): sayı ile birimi ("10 V", "92 m³", "2,25 m/s", "39,7 dB(A), 3 m"), "1 model daha", "1 more model" ve
 * "en düşük/yüksek", "lowest/highest speed" ikilisini satır sonunda ayırmaz (TSR-320, TSR-323). Yalnız boşluk türünü değiştirir; sözlük metni aynı kalır.
 * Her `A()` çıktısı bu süzgeçten geçer (telefonda dar sütunda "92 / m³" bölünmesi).
 */
export const bagla = (s: string): string =>
  s
    .replace(/(\d) (?=(?:V|W|kW|dB\(A\)|m³\/h|m\/s|m²|m³|mm|Pa|m)(?![\p{L}\d]))/gu, '$1\u00A0')
    .replace(/\bV (?=hız|speed)/gu, 'V\u00A0')
    .replace(/\b(en) (?=düşük|yüksek)/giu, '$1\u00A0')
    .replace(/\b(lowest|highest|medium|minimum|maximum) (?=speed)/giu, '$1\u00A0')
    .replace(/(\d) (?=(?:model|models|more)(?![\p{L}\d]))/gu, '$1\u00A0')
    .replace(/\b(model|models) (?=daha(?![\p{L}\d]))/gu, '$1\u00A0')

/** Adrese sorgu ekler; boş değerler yazılmaz (prototip KJ:544). Adreste zaten `?` varsa `&` ile eklenir. */
export function sorguluAdres(adres: string, sorgu: Readonly<Record<string, string | undefined>>): string {
  const parcalar = Object.keys(sorgu).filter((a) => (sorgu[a] ?? '') !== '').map((a) => encodeURIComponent(a) + '=' + encodeURIComponent(sorgu[a] ?? ''))
  if (parcalar.length === 0) return adres
  return adres + (adres.includes('?') ? '&' : '?') + parcalar.join('&')
}

/**
 * "Modeli aç" adresi (HS2-114): fan sonucunda model sayfası kullanıcının hattının ihtiyacını (`ihtD` m³/h, `ihtP` Pa) taşır; debi yoksa ya da adres yoksa
 * değişmez. Sayı teklif adresiyle aynı yazımda (`String`). Boş değer adrese yazılmaz.
 */
export function modelAdresi(href: string | undefined, Q: number | null | undefined, P: number | null | undefined): string | undefined {
  if (href === undefined || !Q) return href
  return sorguluAdres(href, { ihtD: String(Q), ihtP: P ? String(P) : undefined })
}

const EL = ['menfez', 'panjur', 'bdd', 'g4Filtre', 'aktifKarbon', 'elektrikliIsitici', 'davlumbaz'] as const

/** Kaynak satırının ad anahtarı (kaynak yazısı aynı anahtar + `-k`): üretilmiş sözlükte `hk.*`, `ek` satırlarında `ha.hk-*` (TSR-338). */
export const kaynakAnahtari = (x: KaynakAnahtar): string => ('ek' in KAYNAK[x] ? 'ha.hk-' + x : 'hk.' + x)

/** Üretilmiş sözlükten istenecek kaynak anahtarları (`ha.*` satırları zaten ön ekle süzülür). */
const KAYNAKLI_ANAHTAR = (sira: readonly KaynakAnahtar[]): string[] =>
  sira.map((x) => [kaynakAnahtari(x), KAYNAK[x].kaynak] as const).filter(([a]) => a.startsWith('hk.')).flatMap(([a, kaynak]) => (kaynak ? [a, a + '-k'] : [a]))

/**
 * Üretilmiş sözlükte aynı yazıyla bulunan metinler (`site-ek.test.ts` yinelemeyi kırmızı sayar): `ha.*` anahtarı bu mevcut anahtarın değerini taşır.
 * İki dilde de anlam doğrulanmıştır (`hesapla-metin.test.ts`).
 */
export const HA_TAKMA_AD: Readonly<Record<string, string>> = {
  'ha.detay-kapat': 't.kapat',
  'ha.adim-model-n': 'ds.n-model',
  'ha.hesaplanan': 'ds.hesaplanan',
  'ha.mekan-soru': 'ds.secici-uygulama',
  'ha.mekan-mutfak': 't.mutfak',
  'ha.kullanim': 't.kullanim',
  'ha.kul-konut': 't.konut',
  'ha.kul-yatak': 'js.Yatak odası',
  'ha.kul-lokanta': 'yr.tur-restoran',
  'ha.kul-atolye': 'ds.atolye',
  'ha.birim-adet': 't.adet',
  'ha.birim-adet-tek': 't.adet',
  'ha.s-menfez': 'ds.bk-el-menfez',
  'ha.s-cikis': 'ez.st-cikis',
  'ha.sonuc-basinc': 't.statik-basinc',
  'ha.tablo-hiz': 't.hiz-m-s',
  'ha.tablo-pay': 'kk.c-pay',
  'ha.tablo-sira': 'ia.hl-satir',
  'ha.tablo-sil': 'ds.bk-sil',
  'ha.tumu': 'kt.hepsi',
  'ha.tekrar': 'tx.tekrar',
  'ha.perde-isitma': 't.isitma',
  'ha.perde-isitmasiz': 't.isiticisiz',
  'ha.perde-isitmali': 'ds.bul-isitici-var',
  'ha.perde-h-yeter': 't.yeter-2',
  'ha.adim-model-1': 'ds.n-model-1',
  'ha.arac-etiket': 't.hesaplayici',
  'ha.egri-calisma': 't.calisma-noktasi',
  'ha.egri-hat': 't.hat-direnci',
  'ha.egri-ihtiyac': 't.ihtiyac',
  'ha.icin-mutfak': 't.mutfak',
  'ha.s-egzoz': 't.egzoz',
  'ha.s-fan': 'ds.sahne-kelime-fanlar',
  'ha.s-ruzgar': 'hp.ruzgar',
  'ha.tip-kanal': 't.kanal-tipi',
  // Otopark kat planı (TSR-332)
  'ha.ot-dikd': 'ds.bk-dikdortgen',
  'ha.ot-olculer': 'ds.olculer',
  'ha.ot-w': 'jf.boy',
  'ha.ot-b': 'pk.lj-en',
  'ha.ot-h': 't.tavan-yuksekligi',
  'ha.ot-hacim': 'jf.hacim',
  'ha.ot-kolon-n': 'hs.adet',
  'ha.ot-taze': 'ds.bul-ihtiyac-taze',
  'ha.ot-yeni-sekme': 'ds.yeni-sekme',
  'ha.ot-liste-ac': 'ds.liste-ac',
  'ha.ot-ornek': 'tz.ornek',
  'ha.ot-d-yalniz': 't.yalniz-yanginda',
}

/** Takma adın yazı biçimi: mevcut anahtarın harf büyüklüğü bu yerde farklıdır (\`kucuk\`: tümü küçük; \`ilk\`: küçük, ilk harf büyük). Boşluklar kırpılır. */
export const HA_TAKMA_BICIM: Readonly<Record<string, 'kucuk' | 'ilk' | 'tekil'>> = {
  'ha.arac-etiket': 'ilk', 'ha.egri-calisma': 'kucuk', 'ha.egri-hat': 'kucuk', 'ha.icin-mutfak': 'kucuk', 'ha.s-egzoz': 'kucuk', 'ha.s-ruzgar': 'kucuk', 'ha.s-fan': 'ilk', 'ha.tip-kanal': 'ilk', 'ha.birim-adet-tek': 'tekil',
  'ha.perde-isitmali': 'ilk', 'ha.perde-h-yeter': 'kucuk',
  'ha.ot-ornek': 'kucuk', 'ha.ot-d-yalniz': 'kucuk',
}

/** Sayfanın çizdiği mevcut sözlük anahtarları (şartname HS2-117: eski `hp.*`, `jf.*`, `hk.*`, `hs.*`, `ds.bk-*` korunur). `ha.*` ön ekli olanlar sunucuda ön ekle süzülür. */
export const HESAPLA_ANAHTARLARI: readonly string[] = [
  't.hesapla', 't.debi', 'tx.e_anasayfa',
  // Giriş ekranı (TSR-331): prototipte karşılığı olan hazır metinler (yinelenmez, INV-YENI-SITE-SOZLUK-2)
  't.kapi', 'js.Hazırlanıyor', 'js.Isı geri kazanım', 'js.Sığınak', 'js.çizim', 'js.Sonuç',
  'ds.hesapla-alan', 'ds.hesapla-yukseklik', 'ds.hesapla-degisim', 'ds.hesapla-sonuc', 'ds.hesapla-sifir',
  'ds.bk-baslik', 'ds.bk-k-parca', 'ds.bk-k-olcu', 'ds.bk-k-boy', 'ds.bk-k-dirsek', 'ds.bk-k-te', 'ds.bk-k-damper', 'ds.bk-k-gc',
  'ds.bk-kanal-yuvarlak', 'ds.bk-kanal-dik', ...EL.map((e) => 'ds.bk-el-' + e),
  'ds.bk-cap', 'ds.bk-genislik', 'ds.bk-yukseklik',
  'ds.bk-sil-l', 'ds.bk-satir-ekle', 'ds.bk-hat-debi', 'ds.bk-teklif-iste', 'ds.egri-grafikten',
  // Teklif ve karşılaştırma düğmelerinin sözcükleri (DS `QuoteRequestButton`, `CompareButton` `metin` sözlüğü)
  'ds.teklif-listesinde', 't.teklif-listesine-ekle', 'ds.sepette', 't.sepete-ekle', 'qr.listeye-eklendi', 'qr.sepete-eklendi', 'ds.karsilastirmadan-cikar', 't.karsilastir-2',
  'hp.baslik', 'hp.en', 'hp.boy', 'hp.oner', 'hp.oner-girdi', 'hp.oner-veri', 'hp.oner-yuksek',
  'jf.baslik', 'jf.tip', 'jf.t-otopark', 'jf.t-tunel', 'jf.mod', 'jf.m-normal', 'jf.m-duman', 'jf.boy', 'jf.en', 'jf.yukseklik', 'jf.kapasite', 'jf.kapasite-tunel', 'jf.birim-arac', 'jf.trafik', 'jf.birim-trafik',
  'jf.hacim', 'jf.debi', 'jf.belirleyen', 'jf.b-alan', 'jf.b-co', 'jf.b-duman', 'jf.debi-co', 'jf.arac', 'jf.ach', 'jf.hiz', 'jf.itki', 'jf.ana-fan', 'jf.uy-hiz', 'jf.uy-kapasite', 'jf.cfd',
  'jf.hata-olcu', 'jf.hata-arac', 'jf.oner', 'jf.oner-n', 'jf.oner-aralik', 'jf.oner-girdi', 'jf.oner-veri', 'jf.oner-yok',
  'hs.kaynak-goster', 'hs.kaynak-gizle', 'hs.kaynaklar', 'hs.kaynaksiz', 'hs.varsayim', 'hs.ornek', 'hs.yaklasik-not', 'hs.on-boyut', 'hs.adet',
  ...new Set([...KAYNAKLI_ANAHTAR(PERDE_KAYNAK_SIRASI), ...KAYNAKLI_ANAHTAR(JET_KAYNAK_SIRASI)]),
]

/**
 * Sunucu tarafı: sözlükten istemciye gidecek metin nesnesini kurar (yalnız çizilen anahtarlar): `HESAPLA_ANAHTARLARI`, bütün `ha.*` ve
 * `HA_TAKMA_AD` bağlantıları (mevcut anahtarın değeri `ha.*` adıyla). Sözlük modülü istemci kapanışına girmez (INV-YENI-SITE-SOZLUK-3).
 */
/** Jet fan sayfasının (tünel ve kapalı otopark kipi) `ha.ot-*` olarak çizdiği anahtarlar (TSR-340): kat planı metinleriyle birlikte süzülürse ham ⟦⟧ görünür. */
export const JET_SAYFASI_OT_ANAHTARLARI: ReadonlySet<string> = new Set(['ha.ot-pay', 'ha.ot-pay-not', 'ha.ot-mevsim', 'ha.ot-m-yaz', 'ha.ot-m-kis', 'ha.ot-salim-not', 'ha.ot-itki-not', 'ha.ot-uretici-not'])
/** Araç sayfalarına (oda, perde, jet) otopark kat planının metinleri inmez; jet sayfasının kendi kullandıkları kalır. */
export const aracSayfasiMetni = (m: Readonly<Record<string, string>>, arac: string): Record<string, string> => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith('ha.ot-') || (arac === 'jet' && JET_SAYFASI_OT_ANAHTARLARI.has(k))))
export function haMetinSuz(s: Readonly<Record<string, string>>, dil: 'tr' | 'en' = 'tr'): Record<string, string> {
  const metin: Record<string, string> = {}
  for (const k of HESAPLA_ANAHTARLARI) { const v = s[k]; if (v !== undefined) metin[k] = v }
  for (const k of Object.keys(s)) if (k.startsWith('ha.')) { const v = s[k]; if (v !== undefined) metin[k] = v }
  const yer = dil === 'en' ? 'en-GB' : 'tr-TR'
  for (const [ha, hedef] of Object.entries(HA_TAKMA_AD)) {
    const v = s[hedef]?.trim()
    if (v === undefined) continue
    const b = HA_TAKMA_BICIM[ha]
    metin[ha] = b === 'kucuk' ? v.toLocaleLowerCase(yer) : b === 'ilk' ? v.toLocaleLowerCase(yer).charAt(0).toLocaleUpperCase(yer) + v.toLocaleLowerCase(yer).slice(1) : b === 'tekil' ? (dil === 'en' ? v.replace(/s$/, '') : v) : v
  }
  return metin
}

/** SectionRail sözcükleri (yol satırı): giriş ve araç sayfası aynı anahtarları okur (`tx.e_konumN`, `ds.konum-gizli-seviyeler`, `ds.bolumler`, `ds.diger-n`). */
export const SERIT_ANAHTARLARI = ['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'] as const

export function seritMetni(s: Readonly<Record<string, string>>): Record<string, string> {
  const serit: Record<string, string> = {}
  for (const anahtar of SERIT_ANAHTARLARI) serit[anahtar] = s[anahtar] ?? ''
  return serit
}
