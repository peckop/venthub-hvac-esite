import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import type { PanelOlcumVerisi } from '@/lib/panel-olcum/sahte-istemci'

/**
 * Ortak listeler ÖLÇÜM yolu örnek verisi (URN-413 B; şartname OL-23, OL-24). YALNIZ `(panel-olcum)/panel-olcum/ortak-listeler/page.tsx` okur ve kapıdan SONRA
 * dinamik içe alır (üretim sayfası bu dosyayı bilmez). Ölçü birimi tabloları ortak ölçüm verisinde (`PANEL_OLCUM_VERISI`) yoktur; bu dosya onun kopyasına ekler.
 * Dolu hâl: prototip `stok.js` BIRIM0'ın 13 birimi (kod, tam sayı işareti prototiptekiyle aynı; ad sözlükteki `pk.b2-*` adıdır), biri pasif (`paket`), biri 12 kayıtta
 * kullanımda (`adet`). Boş hâl (`?bos=1`): iki tablo da boş, ölçü birimi kartı "Liste boş." gösterir; öbür dört kart sabit listelerini yine çizer.
 */

const KIRACI = PANEL_OLCUM_VERISI.kullanici.kiraciId

/** [kod, tam sayı, TR ad, EN ad]: prototip BIRIM0 sırası. */
const BIRIM0: ReadonlyArray<readonly [string, boolean, string, string]> = [
  ['adet', true, 'adet', 'piece'],
  ['set', true, 'set', 'set'],
  ['takim', true, 'takım', 'kit'],
  ['kutu', true, 'kutu', 'box'],
  ['paket', true, 'paket', 'pack'],
  ['metre', false, 'metre', 'metre'],
  ['m2', false, 'm²', 'm²'],
  ['m3', false, 'm³', 'm³'],
  ['kg', false, 'kg', 'kg'],
  ['litre', false, 'litre', 'litre'],
  ['saat', false, 'saat', 'hour'],
  ['gun', false, 'gün', 'day'],
  ['goturu', true, 'götürü', 'lump sum'],
]

const PASIF_KOD = 'paket'
const KULLANIMDAKI_KOD = 'adet'
const KULLANIM_SAYISI = 12

export function ortakListelerOlcumVerisi(bos: boolean): PanelOlcumVerisi {
  const birimler = bos
    ? []
    : BIRIM0.map(([kod, tam, adTr, adEn], i) => ({
        id: `00000000-0000-4000-8000-0000000007${String(i + 1).padStart(2, '0')}`,
        tenant_id: KIRACI,
        kod,
        ad_tr: adTr,
        ad_en: adEn,
        tam_sayi: tam,
        pasif: kod === PASIF_KOD,
      }))
  const kullanim = bos ? [] : [{ tenant_id: KIRACI, kod: KULLANIMDAKI_KOD, kullanim_sayisi: KULLANIM_SAYISI }]
  return { ...PANEL_OLCUM_VERISI, tablolar: { ...PANEL_OLCUM_VERISI.tablolar, birim_sozlugu: birimler, birim_sozlugu_kullanim: kullanim } }
}
