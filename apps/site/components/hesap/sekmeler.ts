import type { BayiSekmesi } from './bayi-kapi'

/**
 * Hesabım sekmeleri (TSR-199, HT-3). Sayfa tektir (`/hesap`); sekme sorguda taşınır (`?sekme=<kod>`), sunucuda okunur ve yalnız o sekmenin
 * gövdesi çizilir (onaylı karar B2: bilinmeyen ya da eksik değer Genel bakıştır). Garanti sekmesi YOK; bayi sekmeleri (`bayi-kapi.ts`)
 * yalnız kapıdan geçen hesapta geçerlidir, kapıdan geçmeyen bayi kodu Genel bakış sayılır.
 * Saf modül: bileşenler ve sayfa aynı kodları buradan alır; metin burada yazılmaz (sözlük anahtarı `SEKME_ANAHTARLARI`).
 */

export const HESAP_SEKMELERI = ['genel', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler', 'bilgiler'] as const

export type HesapSekmesi = (typeof HESAP_SEKMELERI)[number] | BayiSekmesi

export const VARSAYILAN_SEKME: HesapSekmesi = 'genel'

/** Sekme → menü etiketi ve başlığın sözlük anahtarı (hazır prototip anahtarları; sayı yer tutucusu `{n}` etikette bulunabilir). */
export const SEKME_ANAHTARLARI: Readonly<Record<HesapSekmesi, string>> = {
  genel: 'hs.genel',
  teklif: 'hs.tekliflerim',
  talepler: 'hs.taleplerim',
  'iade-servis': 'hs.iade-servis',
  siparisler: 'hs.siparislerim',
  adresler: 'hs.adreslerim',
  bilgiler: 'hs.bilgilerim',
  'hizli-siparis': 'hb.hizli',
  'hesap-durumu': 'hb.hesap-durumu',
  belgelerim: 'hb.belgelerim',
  kisiler: 'hb.kisiler',
}

/** Bayi sekmelerinin h1 altındaki açıklaması (HB-8). */
export const SEKME_ALT_ANAHTARLARI: Readonly<Partial<Record<HesapSekmesi, string>>> = {
  'hizli-siparis': 'hb.hizli-alt',
  'hesap-durumu': 'hb.hesap-durumu-alt',
  belgelerim: 'hb.belgelerim-alt',
  kisiler: 'hb.kisiler-alt',
  // Prototip Hesap.dc `BAS.tek`: sekme başlığının altındaki açıklama liste boş ya da dolu fark etmeden çizilir (ALT-400); boş kartın kendi açıklaması ayrıca durur.
  teklif: 'hs.teklif-bos-ac',
}

/** Menü sırası (HB-3..6): bayi sekmeleri Genel bakış'ın altında, Kişiler Adreslerim ile Bilgilerim arasında. */
export function menuSirasi(bayi: readonly BayiSekmesi[]): readonly HesapSekmesi[] {
  const varsa = (kod: BayiSekmesi): HesapSekmesi[] => (bayi.includes(kod) ? [kod] : [])
  return [
    'genel',
    ...varsa('hizli-siparis'),
    ...varsa('hesap-durumu'),
    ...varsa('belgelerim'),
    'teklif',
    'talepler',
    'iade-servis',
    'siparisler',
    'adresler',
    ...varsa('kisiler'),
    'bilgiler',
  ]
}

/** Sekme → h1 anahtarı (HT-8, HT-18): çoğu sekmede menü etiketiyle aynı; teklif sekmesi "Teklif listeniz", iade ekranı "İade ve Servis" der. */
export const SEKME_BASLIK_ANAHTARLARI: Readonly<Record<HesapSekmesi, string>> = {
  ...SEKME_ANAHTARLARI,
  teklif: 'hs.teklif-liste',
  'iade-servis': 'isv.baslik',
}

/**
 * Sorgudaki ham değeri sekmeye çevirir. Dizi (sekme iki kez yazıldı) ilk değerle okunur; geçersiz, eksik ya da kapıdan geçmeyen bayi
 * kodu = Genel bakış. `bayi` kapıdan geçen bayi sekmeleridir (`bayiSekmeleri(kapi)`); verilmezse yalnız temel yedi sekme geçerlidir.
 */
export function sekmeCoz(ham: string | readonly string[] | undefined, bayi: readonly BayiSekmesi[] = []): HesapSekmesi {
  const deger = typeof ham === 'string' ? ham : ham?.[0]
  const gecerli: readonly string[] = [...HESAP_SEKMELERI, ...bayi]
  return deger !== undefined && gecerli.includes(deger) ? (deger as HesapSekmesi) : VARSAYILAN_SEKME
}

/** `?cikis=` sorgusunun iki geçerli değeri (HT-4): çıkış ucu geri dönüş iletisi. Başka değer yok sayılır. */
export type CikisDurumu = 'hata' | 'giris'

export function cikisDurumuCoz(ham: string | readonly string[] | undefined): CikisDurumu | null {
  const deger = typeof ham === 'string' ? ham : ham?.[0]
  return deger === 'hata' || deger === 'giris' ? deger : null
}

/** Sekme bağlantısı: göreli sorgu, hep açık yazılır. Sayfanın adresi dile göre değişir, bu yüzden yol burada verilmez. */
export function sekmeHref(sekme: HesapSekmesi): string {
  return `?sekme=${sekme}`
}

/** Etiketteki sayı yer tutucusunu (`Teklif listem ({n})`) atar: menüde sayı ayrı rozettir, başlıkta sayı yazılmaz. */
export function sadeEtiket(etiket: string): string {
  return etiket.replace(/\s*\(?\{n\}\)?/g, '').trim()
}

/** HT-5: görünen ad; ad yoksa e-postanın `@` öncesi; ikisi de yoksa boş. */
export function kimlikAdi(ad: string | null, eposta: string | null): string {
  const temiz = ad?.trim() ?? ''
  if (temiz !== '') return temiz
  const yerel = eposta?.split('@')[0]?.trim() ?? ''
  return yerel
}

/** HT-2: rozet harfleri, adın baş harfleri (en çok iki), büyük harf (Türkçe kurallı). */
export function rozetHarfleri(ad: string): string {
  return ad
    .trim()
    .split(/\s+/)
    .filter((parca) => parca !== '')
    .slice(0, 2)
    .map((parca) => (Array.from(parca)[0] ?? '').toLocaleUpperCase('tr'))
    .join('')
}
