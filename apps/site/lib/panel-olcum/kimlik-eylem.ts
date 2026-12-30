'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { gorselKimlikleriOku } from '@/lib/panel/gorseller/okuma'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { iliskiKimlikleriOku } from '@/lib/panel/urun-iliskileri/okuma'
import { urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { urunKimlikleriOku } from '@/lib/panel/urunler/okuma'
import { seriSorgusu } from '@/lib/panel/urunler/seri-esleme'
import { seriKimlikleriOku } from '@/lib/panel/urunler/seri-okuma'
import { iliskiMetniDilden } from '@/app/[lang]/(panel)/panel/urun-iliskileri/metin-dilden'
import { panelOlcumIstemcisi } from './istemci'

/**
 * Panel ÖLÇÜM yolu "Süzgece uyan N satırın hepsini seç" kimlik eylemleri (URN-435): üretimdeki `kimlik-eylemi.ts` eşlerinin SALT OKUNUR ölçüm karşılığı. Üretim yetki kapısını ve gerçek
 * istemci fabrikasını İÇE ALMAZ; yerine üç ölçüm kilidi (`ortam.ts`: NODE_ENV, VENTHUB_OLCUM_PANEL=1, yerel host) `panelOlcumIstemcisi` içinde ilk işte koşar, kapalıysa 404.
 * Okuma, listenin kendi okumasıdır ama örnek veriyle konuşan sahte istemciyle çalışır: dönen kimlikler örnek satırların kimlikleridir, başka veri ve yazma yoktur.
 * Üretim sayfaları bu dosyayı bağlamaz (`(panel)` yolu `kimlik-eylemi.ts` kullanır); ölçüm sayfaları bağlar ki düğme prototipteki gibi çıksın.
 */

async function oku<T>(isle: (supabase: Awaited<ReturnType<typeof panelOlcumIstemcisi>>, kiraci: string | null) => Promise<T>): Promise<T> {
  const supabase = await panelOlcumIstemcisi()
  return isle(supabase, await kiraciKimligiOku(supabase))
}

const metinMi = (s: unknown): string => (typeof s === 'string' ? s : '')

export async function olcumUrunKimlikleri(sorgu: string): Promise<KimlikSonucu> {
  return oku((s, k) => urunKimlikleriOku(s, k, urunSorgusu(adresiOku(metinMi(sorgu)))))
}

export async function olcumSeriKimlikleri(sorgu: string, dil: string): Promise<KimlikSonucu> {
  const d = dilMi(dil) ? dil : VARSAYILAN_DIL
  return oku((s, k) => seriKimlikleriOku(s, k, seriSorgusu(adresiOku(metinMi(sorgu)), d === 'en' ? 'en' : 'tr')))
}

export async function olcumGorselKimlikleri(sorgu: string): Promise<KimlikSonucu> {
  return oku((s, k) => gorselKimlikleriOku(s, k, adresiOku(metinMi(sorgu))))
}

export async function olcumIliskiKimlikleri(sorgu: string, dil: string): Promise<KimlikSonucu> {
  const metin = iliskiMetniDilden(dilMi(dil) ? dil : VARSAYILAN_DIL)
  return oku((s, k) => iliskiKimlikleriOku(s, k, adresiOku(metinMi(sorgu)), (t) => metin[TUR_AD_ANAHTARI[t]] ?? ''))
}
