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

/**
 * İade ve servis özet sayıları (HT-19). `acikServis` servis kaydı kaynağı olmadığı için (servis kaydı yok, form gönderimi kapalı,
 * onaylı karar 6) bugün hep 0'dır; iade sayıları kullanıcının iade kayıtlarından gelir. Kaynak okunamadıysa özet `null` olur
 * ve ekran "0" yazmaz: tire ve "yeniden deneyin" ipucu çizer (okunamadı ile kayıt yok ayrı iletilerdir).
 */
export interface IadeOzeti {
  /** Açık servis talebi: servis kaydı kaynağı yok, 0. */
  acikServis: number
  /** Bekleyen iade: durumu henüz kapanmamış iade talepleri. */
  bekleyenIade: number
  /** İade kayıtlarının tümü (servis kaydı kaynağı yok, yalnız iade). */
  iade: number
  /** Toplam talep (iade + servis). */
  toplam: number
}

/**
 * Henüz kapanmamış (bekleyen) iade durumları. Kapanan: `refunded` (çözüldü), `rejected` ve `cancelled` (kapandı); prototipteki
 * açık, çözüldü, kapandı gruplarıyla aynı ayrım (HesapIadeServis.dc.html `grupOf`). Durum kodları DB `venthub_returns_status_check`'tir.
 */
const BEKLEYEN_IADE_DURUMLARI: readonly string[] = ['requested', 'approved', 'in_transit', 'received']

/** İade satırlarından özet. Bilinmeyen bir durum kodu "bekleyen" sayılmaz (kapanış varsayılmaz, açık da varsayılmaz: yalnız toplamda görünür). */
export function iadeOzeti(iadeler: readonly { status: string }[]): IadeOzeti {
  const bekleyenIade = iadeler.filter((i) => BEKLEYEN_IADE_DURUMLARI.includes(i.status)).length
  return { acikServis: 0, bekleyenIade, iade: iadeler.length, toplam: iadeler.length }
}
