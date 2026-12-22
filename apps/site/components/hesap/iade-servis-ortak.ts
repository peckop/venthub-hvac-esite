/**
 * İade ve servis formlarının seçenek listeleri (TSR-199, HT-25, HT-26). Metin sözlük anahtarıdır (prototip `isv.*`); `deger` kodları
 * formun iç kodudur (bugün hiçbir yere yazılmaz: gönderim kapalı, onaylı karar 6). Sıra şartnameninkidir.
 */

/** İade nedenleri (HT-25: altı seçenek). */
export const IADE_NEDENLERI = [
  { deger: 'hasarli', anahtar: 'isv.n-hasarli' },
  { deger: 'yanlis-urun', anahtar: 'isv.n-yanlis' },
  { deger: 'eksik-parca', anahtar: 'isv.n-eksik' },
  { deger: 'arizali', anahtar: 'isv.n-arizali' },
  { deger: 'vazgectim', anahtar: 'isv.n-vazgectim' },
  { deger: 'diger', anahtar: 'isv.n-diger' },
] as const

/** Servis için uygun zaman (HT-26: dört seçenek). */
export const SERVIS_ZAMANLARI = [
  { deger: 'hafta-ici-sabah', anahtar: 'isv.z-sabah' },
  { deger: 'hafta-ici-ogle', anahtar: 'isv.z-ogle' },
  { deger: 'cumartesi', anahtar: 'isv.z-cumartesi' },
  { deger: 'farketmez', anahtar: 'isv.z-farketmez' },
] as const

/** Fotoğraf sayısı üst sınırı (HT-25, HT-26: en çok 6). Dosyalar bugün yüklenmez, yalnız seçilir. */
export const EN_COK_FOTO = 6
