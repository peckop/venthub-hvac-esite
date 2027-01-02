import type { Dil } from '@/lib/dil'

/** Panel › Yazılar liste süzgeci (TSR-262; şartname YZ-3: arama kod, ad TR/EN üzerinde; konu adı da aranır). İstemci bileşeni kullanır; veri katmanını içe almaz. */

export interface YaziGorunumu {
  id: string
  kod: string
  ad: string
  adEn: string
  /** Etkin dilde durum adı (Taslak / Yayında / Arşiv). */
  durumAd: string
  durum: 'taslak' | 'yayinda' | 'arsiv'
  /** Etkin dilde konu adı; konu yoksa ya da tanımsızsa boş. */
  konuAd: string
  /** `güncellendi gg.aa.yyyy`; tarih yoksa boş. */
  tarihMetni: string
  /** "TR · EN" ya da "EN eksik". */
  dilMetni: string
  enEksik: boolean
}

export function yazilariSuz(satirlar: readonly YaziGorunumu[], sorgu: string, dil: Dil): readonly YaziGorunumu[] {
  const yerel = dil === 'en' ? 'en' : 'tr'
  const q = sorgu.trim().toLocaleLowerCase(yerel)
  if (q === '') return satirlar
  return satirlar.filter((s) => `${s.kod} ${s.ad} ${s.adEn} ${s.konuAd}`.toLocaleLowerCase(yerel).includes(q))
}
