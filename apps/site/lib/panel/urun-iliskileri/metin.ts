/**
 * Panel › Ürün ilişkileri metni (URN-383). Saf modül: `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4); sayfanın sunucu bileşeni
 * bu anahtarları sözlükten seçip `metin` olarak verir (`app/[lang]/(panel)/panel/urun-iliskileri/metin-dilden.ts`).
 *
 * Bütün anahtarlar üretilmiş sözlükte vardır (`pn.k-iliski`, `pk.il-*`, `pi.*`: #3820); yedek metin yoktur. Anahtar adları prototip kalıbıdır (`pi.e-*` şartname UI-6).
 * Şartname UI-1 alt metni aynen alındı: "satıra basınca o sekme açılır" çift tık / Enter için doğrudur (tek tık hızlı bakışı açar, UI-5).
 */

import type { IliskiTuru } from './tipler'

export const ILISKI_ANAHTARLARI = [
  // başlık, tür adları, "İlişki" sütunu ve süzgeci
  'pn.k-iliski', 'pn.anasayfa', 'pn.geri', 'pk.il-aksesuar', 'pk.il-zorunlu', 'pk.il-alternatif', 'pk.il-yedek', 'pk.il-uyumsuz', 'pk.il-tur',
  // arka ucu / verisi olmayan öğe, temizleme, yükleniyor, durumlar
  'pu.henuz-acik-degil', 'pu.temizle', 'liste.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz',
  // ekranın kendi metni (prototip pi.*)
  'pi.alt', 'pi.durum', 'pi.turler', 'pi.n',
  'pi.e-aksesuar', 'pi.e-zorunlu', 'pi.e-alternatif', 'pi.e-yedek', 'pi.e-uyumsuz',
  'pi.ara-ipucu', 'pi.c-urun', 'pi.c-hedef', 'pi.bos', 'pi.bos-ara', 'pi.urun-ac', 'pi.hedef-ac',
] as const

/** Tür → tür adı anahtarı ve etki anahtarı (UI-6; `pi.e-*`). */
export const TUR_AD_ANAHTARI: Readonly<Record<IliskiTuru, string>> = {
  aksesuar: 'pk.il-aksesuar',
  zorunlu: 'pk.il-zorunlu',
  alternatif: 'pk.il-alternatif',
  yedek: 'pk.il-yedek',
  uyumsuz: 'pk.il-uyumsuz',
}
export const TUR_ETKI_ANAHTARI: Readonly<Record<IliskiTuru, string>> = {
  aksesuar: 'pi.e-aksesuar',
  zorunlu: 'pi.e-zorunlu',
  alternatif: 'pi.e-alternatif',
  yedek: 'pi.e-yedek',
  uyumsuz: 'pi.e-uyumsuz',
}

export type IliskiMetni = Readonly<Record<string, string>>
