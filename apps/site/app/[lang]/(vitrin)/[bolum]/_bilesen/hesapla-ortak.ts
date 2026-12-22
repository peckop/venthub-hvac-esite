import { JET_KAYNAK_SIRASI, KAYNAK, PERDE_KAYNAK_SIRASI } from '@/lib/hesaplayici/kaynak'

/**
 * Hesapla sayfası sunum gövdesinin ortak parçaları (TSR-166). Saf modül: sözlüğe ulaşmaz (INV-YENI-SITE-SOZLUK-3); metin sunucudan
 * `metin` nesnesiyle (sözlük anahtarı → yazı) gelir. Anahtar listesi `HESAPLA_ANAHTARLARI`dır: sunucu tarafı `sozluk(dil)`'den yalnız bunları süzer.
 */

/** Ürün bilgisi (Ürün'ün okuması): model adı, ilk görsel ve model sayfası adresi. SKU bilinmiyorsa gövde SKU'yu ad olarak yazar, fotoğraf ve bağlantı çizilmez. */
export interface HesaplaUrun {
  ad: string
  foto?: string
  /** Model sayfası adresi (`lib/katalog/model-adresi.ts`). */
  href?: string
}

export type HesaplaMetinFn = (anahtar: string, deger?: Record<string, string | number>) => string

/** Eksik anahtar `⟦anahtar⟧` yazılır, başka dile düşülmez (DS metin kuralı); `{x}` yer tutucuları doldurulur. */
export function metinKur(metin: Readonly<Record<string, string>>): HesaplaMetinFn {
  return (anahtar, deger) => {
    let s = metin[anahtar]
    if (s === undefined) return '⟦' + anahtar + '⟧'
    if (deger) for (const x of Object.keys(deger)) s = s.split('{' + x + '}').join(String(deger[x]))
    return s
  }
}

/** Adrese sorgu ekler; boş değerler yazılmaz (prototip KJ:544). Adreste zaten `?` varsa `&` ile eklenir. */
export function sorguluAdres(adres: string, sorgu: Readonly<Record<string, string | undefined>>): string {
  const parcalar = Object.keys(sorgu).filter((a) => (sorgu[a] ?? '') !== '').map((a) => encodeURIComponent(a) + '=' + encodeURIComponent(sorgu[a] ?? ''))
  if (parcalar.length === 0) return adres
  return adres + (adres.includes('?') ? '&' : '?') + parcalar.join('&')
}

const EL = ['menfez', 'panjur', 'bdd', 'g4Filtre', 'aktifKarbon', 'elektrikliIsitici', 'davlumbaz'] as const

const KAYNAKLI_ANAHTAR = (sira: readonly (keyof typeof KAYNAK)[]): string[] =>
  sira.flatMap((x) => (KAYNAK[x].kaynak ? ['hk.' + x, 'hk.' + x + '-k'] : ['hk.' + x]))

/** Sayfanın çizdiği her sözlük anahtarı (şartname HS-134…HS-139; çizilmeyen `ds.bk-not`, `ds.bk-hiz-uyari`, `ds.bk-eleman-not`, `ds.bk-debi-ust`, `ds.hesapla-yazilar` yok). */
export const HESAPLA_ANAHTARLARI: readonly string[] = [
  't.hesapla', 't.debi', 'tx.e_anasayfa',
  'ds.hesapla-alt', 'ds.hesapla-debi', 'ds.hesapla-debi-alt', 'ds.hesapla-alan', 'ds.hesapla-yukseklik', 'ds.hesapla-degisim', 'ds.hesapla-sonuc', 'ds.hesapla-hacim', 'ds.hesapla-sifir', 'ds.hesapla-bu-debiyle',
  'ds.bk-baslik', 'ds.bk-alt', 'ds.bk-k-parca', 'ds.bk-k-olcu', 'ds.bk-k-boy', 'ds.bk-k-dirsek', 'ds.bk-k-te', 'ds.bk-k-damper', 'ds.bk-k-gc',
  'ds.bk-kanal-yuvarlak', 'ds.bk-kanal-dik', ...EL.map((e) => 'ds.bk-el-' + e),
  'ds.bk-cap', 'ds.bk-genislik', 'ds.bk-yukseklik', 'ds.bk-boy', 'ds.bk-dirsek', 'ds.bk-te', 'ds.bk-damper', 'ds.bk-gc',
  'ds.bk-hiz-kisa', 'ds.bk-sil-l', 'ds.bk-satir-ekle', 'ds.bk-sonuc', 'ds.bk-hat-debi', 'ds.bk-sonuc-toplam', 'ds.bk-nokta', 'ds.bk-fan-bul', 'ds.bk-teklif-iste',
  'hp.baslik', 'hp.alt', 'hp.uygulama', 'hp.u-konfor', 'hp.u-bocek', 'hp.u-soguk', 'hp.ruzgar', 'hp.r-yok', 'hp.r-hafif', 'hp.r-orta', 'hp.r-siddetli', 'hp.trafik', 'hp.t-dusuk', 'hp.t-orta', 'hp.t-yuksek',
  'hp.en', 'hp.boy', 'hp.debi', 'hp.cikis', 'hp.zemin', 'hp.guc', 'hp.nozul-en', 'hp.nozul-der', 'hp.yeterlilik', 'hp.y-iyi', 'hp.y-kabul', 'hp.y-yetersiz',
  'hp.hata-olcu', 'hp.uy-genis', 'hp.uy-ruzgar', 'hp.uy-yuksek', 'hp.oner', 'hp.oner-n', 'hp.oner-girdi', 'hp.oner-veri', 'hp.oner-yuksek', 'hp.oner-hiz',
  'jf.baslik', 'jf.alt', 'jf.tip', 'jf.t-otopark', 'jf.t-tunel', 'jf.mod', 'jf.m-normal', 'jf.m-duman', 'jf.boy', 'jf.en', 'jf.yukseklik', 'jf.kapasite', 'jf.kapasite-tunel', 'jf.birim-arac', 'jf.trafik', 'jf.birim-trafik',
  'jf.hacim', 'jf.debi', 'jf.belirleyen', 'jf.b-alan', 'jf.b-co', 'jf.b-duman', 'jf.debi-co', 'jf.arac', 'jf.ach', 'jf.hiz', 'jf.itki', 'jf.ana-fan', 'jf.uy-hiz', 'jf.uy-kritik', 'jf.uy-kapasite', 'jf.cfd',
  'jf.hata-olcu', 'jf.hata-arac', 'jf.oner', 'jf.oner-n', 'jf.oner-aralik', 'jf.oner-girdi', 'jf.oner-veri', 'jf.oner-yok',
  'hs.kaynak-goster', 'hs.kaynak-gizle', 'hs.kaynaklar', 'hs.kaynaksiz', 'hs.varsayim', 'hs.ornek', 'hs.yaklasik-not', 'hs.on-boyut', 'hs.modeli-ac', 'hs.adet',
  ...new Set([...KAYNAKLI_ANAHTAR(PERDE_KAYNAK_SIRASI), ...KAYNAKLI_ANAHTAR(JET_KAYNAK_SIRASI)]),
]
