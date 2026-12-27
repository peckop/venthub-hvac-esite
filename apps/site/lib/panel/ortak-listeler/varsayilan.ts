import { SEKTORLER } from '@/lib/teklif/form/veri'

/**
 * Panel › Ayarlar › Ortak listeler: SABİT liste değerleri (URN-413 B; şartname OL-17, OL-18, OL-20, OL-21). Dört liste (ödeme, teslim, para, proje) için kiracı
 * tablosu YOKTUR (canlı SELECT 26 Aralık; prototipte hepsi tarayıcı kaydıdır), bu yüzden değerler prototipin koddaki temel listesinden sabit gelir. Hiçbir yazma yolu yok.
 * Ölçü birimleri bu dosyada değildir: kartı `birim_sozlugu` tablosundan okunur (`lib/panel/ortak-listeler/okuma.ts`).
 *
 * Kaynaklar: ödeme kodları prototip `cari.js` ODEME, para PARA (ad `pf.p-<KOD>`); teslim şekli GİB kod listesi `teslimSekli` (Incoterms 2020, e-Fatura DeliveryTerms);
 * proje türleri sitedeki teklif formunun 15 sektörüdür: TEK KAYNAK `lib/teklif/form/veri.ts` `SEKTORLER` (burada ikinci liste yoktur).
 */

/** Ödeme şekilleri; ad sözlükte `ca.odeme-<kod>`. */
export const ODEME_KODLARI = ['pesin', 'havale', 'cek', 'senet', 'kart'] as const

/** Teslim şekilleri (11, GİB kod listesi sırası); adı yoktur, kod gösterilir. */
export const TESLIM_KODLARI = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'] as const

/** Para birimleri; ad sözlükte `pf.p-<KOD>`. */
export const PARA_KODLARI = ['TRY', 'USD', 'EUR'] as const

/** Yerel para: silinmez, pasife alınmaz (prototip `cari.js`; sözlük `ol.h-ol-yerel`). */
export const YEREL_PARA = 'TRY'

/** Proje türü: kod ve görünen adın sözlük anahtarı (teklif formundaki sektör listesiyle aynı kayıtlar, aynı sıra). */
export interface ProjeTuru {
  readonly kod: string
  readonly anahtar: string
}

export const PROJE_TURLERI: readonly ProjeTuru[] = SEKTORLER.map((s) => ({ kod: s.id, anahtar: s.sozlukAnahtari }))
