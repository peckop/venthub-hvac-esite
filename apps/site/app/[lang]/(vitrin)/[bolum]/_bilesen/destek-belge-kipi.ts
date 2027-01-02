/**
 * Destek formunun belge kipi kararı (URN-352; prototip `Destek.dc.html:103` ve `:32`, `katalog.js` `belgeler(sku)`): konu "Belge talebi" ve adreste
 * `?model=` varken modelin serisinin kataloğu "{ad} · belgeler" kartında bağlantı olur; sitede bulunmayan türler tek cümlede sayılır.
 * SAF işlev: istemci dosyaları bunu içe alır, bu yüzden `i18n/` ve rota tablosu içe alınmaz (metni ve kataloglar sunucudan düz veri gelir).
 */

/** Belge dizininden sunucuda hazırlanan, seri koduyla (ya da aile kimliğiyle) bulunan katalog (`seriKatalogu` çıktısı). */
export interface DestekSeriKatalogu {
  /** Seri kodu ya da dizin aile kimliği. */
  kod: string
  /** Katalogun adı (dizinde yazılı). */
  ad: string
  /** PDF adresi (`pdfAdresi` kurucusundan; ikinci kurucu yok). */
  pdf: string
}

/** Sitede model başına verisi bulunan tek tür katalogdur; öteki dört tür modelde yoktur ve hep eksik sayılır (model sayfasındaki Belgeler bölümüyle aynı kural). */
export interface DestekBelgeKipiMetni {
  /** `ds.destek-bl-b`: "{ad} · belgeler". */
  baslik: string
  /** `ds.destek-bl-alt`. */
  alt: string
  /** `ds.destek-bl-yok`: "Sitede henüz olmayan: {tur}. …". */
  yok: string
  /** Tür adı: `js.Kataloglar`. */
  katalog: string
  /** Her zaman eksik türlerin adları, sırayla: föy, CAD, uygunluk, kılavuz. */
  eksikTurler: readonly string[]
}

export interface DestekBelgeKipi {
  baslik: string
  alt: string
  /** Sitede var olan belge satırları (ad = tür adı, alt = belge adı, href = PDF). */
  satirlar: { ad: string; alt: string; href: string }[]
  /** Eksik türleri sayan cümle; eksik tür yoksa `null`. */
  yok: string | null
}

export interface DestekBelgeKipiGirdisi {
  /** Seçili konu kimliği (`belge` iken kip açılır). */
  konu: string
  /** Adresteki model kodu (`?model=`); yoksa `null`. */
  model: string | null
  /** Modelin görünen adı (son baktıkları ya da teklif listesinden); yoksa `null` (kod yazılır). */
  modelAd: string | null
  /** Modelin seri kodu (son baktıkları kaydından); çözülemediyse `null`. */
  seriKodu: string | null
  kataloglar: readonly DestekSeriKatalogu[]
  metin: DestekBelgeKipiMetni
}

/**
 * Kip yoksa `null`: konu belge değil, adreste model yok ya da modelin serisi çözülemedi (seri bilinmeden "katalog var/yok" denemez; uydurma yok).
 * Seri çözülünce katalog bulunursa satır olur; bulunamazsa "Kataloglar" da eksik türlere eklenir.
 */
export function destekBelgeKipi({ konu, model, modelAd, seriKodu, kataloglar, metin }: DestekBelgeKipiGirdisi): DestekBelgeKipi | null {
  if (konu !== 'belge' || model === null || seriKodu === null || seriKodu.trim() === '') return null
  const katalog = kataloglar.find((k) => k.kod === seriKodu)
  const eksik = [...(katalog === undefined ? [metin.katalog] : []), ...metin.eksikTurler]
  return {
    baslik: metin.baslik.split('{ad}').join(modelAd ?? model),
    alt: metin.alt,
    satirlar: katalog === undefined ? [] : [{ ad: metin.katalog, alt: katalog.ad, href: katalog.pdf }],
    yok: eksik.length === 0 ? null : metin.yok.split('{tur}').join(eksik.join(', ')),
  }
}
