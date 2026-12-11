/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez: `node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>`.
 * Kalıcı olarak kalkmış eski adresler (ALT-261 Dalga 0 parça E): `proxy.ts` bunlara 410 verir. Anahtar haritayla aynı biçimde
 * (dil önekli, sorgusuz, sondaki `/` yok); hedefi yoktur. Harita ile kesişemez, `/admin/**` (eski uygulama) buraya girmez.
 * Kaynaklar: 'urn157' (URN-157'de 410 ve başka kaynak yok), 'karar' (`GONE_GIRDILERI`). Kapı: INV-ADRES-HARITA-1.
 */
export type GoneKaynagi = 'karar' | 'urn157'
export type GoneSatiri = readonly [eski: string, kaynak: GoneKaynagi]

export const GONE_SATIRLARI: readonly GoneSatiri[] = [

]
