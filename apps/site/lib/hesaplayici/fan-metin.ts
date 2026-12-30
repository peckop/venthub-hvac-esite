/**
 * Hesapla aracı: mekân tablosu (TSR-311, şartname HS2-21; çizim `mantik.js` satır 12-19).
 * Bu bir metin anahtarı SÖZLEŞMESİ DEĞİL: kullanıcıya görünen cümleler sözlükten gelecek (dilim 2). Burada yalnız çizimin mekân
 * kaydı aynen durur: `kaynak` cümleleri standart/üretici metnidir, çevrilmez; `kul` seri kaydındaki `kullanim` anahtarıdır.
 * Saf modül: sözlüğe, rotaya, ağa ulaşmaz.
 */

export type MekanAnahtari = 'banyo' | 'mutfak' | 'oda' | 'ev' | 'depo' | 'baska'

export interface MekanKaydi {
  ad: string
  odaAd: string
  /** "… için uygun" süzgecinin metni; "Başka yer"de null */
  icin: string | null
  /** Seri kaydı `kullanim[].mekan` anahtarı; null ise süzgeç YOK */
  kul: string | null
  /** Yalnız kaynağı bulunan debi, m³/h (banyo 85, mutfak 170); yoksa tanımsız */
  debi?: number
  kaynak?: string
  /** Saatlik hava değişimi başlangıcı (evin tamamı 0,5; kaynaklı); yoksa tanımsız */
  deg?: string
  esya: string | null
}

/* Mekân: ad, uygunluk süzgecinin anahtarı (seri kaydı "kullanim[].mekan") ve YALNIZ kaynağı bulunan değer. */
export const MEKAN: Readonly<Record<MekanAnahtari, MekanKaydi>> = {
  banyo: { ad: 'Banyo, WC', odaAd: 'Banyonuz', icin: 'banyo ve tuvalet', kul: 'banyo-tuvalet', debi: 85, kaynak: 'ASHRAE 62.2, banyo egzozu 50 CFM ≈ 85 m³/h', esya: 'banyo' },
  mutfak: { ad: 'Mutfak', odaAd: 'Mutfağınız', icin: 'mutfak', kul: 'mutfak', debi: 170, kaynak: 'ASHRAE 62.2, mutfak egzozu 100 CFM ≈ 170 m³/h', esya: 'mutfak' },
  oda: { ad: 'Oda, ofis', odaAd: 'Odanız', icin: 'yaşam ve çalışma alanı', kul: 'yasam-calisma-alani', esya: 'oda' },
  ev: { ad: 'Evin tamamı', odaAd: 'Eviniz', icin: 'yaşam ve çalışma alanı', kul: 'yasam-calisma-alani', deg: '0.5', kaynak: 'Eurovent, Residential Heat Recovery Ventilation Units Guidebook (2021): konutun tamamı için saatte ortalama 0,5 hava değişimi hedefi', esya: 'ev' },
  depo: { ad: 'Depo, atölye', odaAd: 'Deponuz', icin: 'endüstriyel havalandırma', kul: 'endustriyel-havalandirma', esya: 'depo' },
  baska: { ad: 'Başka yer', odaAd: 'Mekânınız', icin: null, kul: null, esya: null },
}

/**
 * Anahtardan mekân kaydı; bilinmeyen anahtar "Başka yer" olur (çizimde `MEKAN[s.mekan] || MEKAN.baska`).
 * Fark: adres çubuğundan gelebilecek `constructor` gibi nesne-prototip adları kayıt sayılmaz (çizimde sayılırdı).
 */
export const mekanBul = (anahtar: string | null | undefined): MekanKaydi => {
  const a = anahtar == null ? '' : anahtar
  return Object.prototype.hasOwnProperty.call(MEKAN, a) ? MEKAN[a as MekanAnahtari] : MEKAN.baska
}
