import { sunucuSorgusu, type SunucuEsleme } from '@/lib/panel/liste/sunucu'
import type { ListeDurumu } from '@/lib/panel/liste/tipler'
import { URUN_DURUMLARI, type UrunDurumu } from './tipler'

/**
 * Adres durumu (`lk-` parametreleri) → `katalog_panel_model_liste` parametreleri (UL-49..UL-55).
 * Beyaz liste BURADADIR: RPC bozuk `p_durum`a 22023 fırlatır, bu yüzden bilinmeyen değer RPC'ye hiç gitmez (yok sayılır).
 * Süzgeç sütunları: `durum` (taslak | yayinda | arsiv | fotosuz) ve `seri` (aile kimliği, UUID biçiminde olmalı).
 * `p_kaynak` ve `p_teklif_modu` bu ekranda süzgeç değildir (UL-42, UL-43): her zaman null.
 */

export const URUN_SUZGEC_DURUM = 'durum'
export const URUN_SUZGEC_SERI = 'seri'
/** Seri listesi okunamadığında menüde görünen bilgi satırının DEĞERİ: boş değer "Hepsi" ile çakışırdı; seçilemez (sunucu-liste secilemezDegerler). */
export const URUN_SERI_OKUNAMADI = '__henuz-acik-degil__'
/** Süzgeç değeri `fotosuz`: RPC'de `p_fotosuz = true` (durum süzgeci değil). */
export const URUN_FOTOSUZ = 'fotosuz'
export const URUN_SIRA_AD = 'ad'
export const URUN_BOYUT = 50

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const urunDurumuMu = (deger: unknown): deger is UrunDurumu => typeof deger === 'string' && (URUN_DURUMLARI as readonly string[]).includes(deger)

const ESLEME: SunucuEsleme = {
  suzgec: { [URUN_SUZGEC_DURUM]: 'p_durum', [URUN_SUZGEC_SERI]: 'p_aile_id' },
  sira: { [URUN_SIRA_AD]: 'ad' },
  varsayilanSira: { id: URUN_SIRA_AD, yon: 'artan' },
  boyut: URUN_BOYUT,
}

/** RPC'ye gidecek parametreler (kiracı hariç; kiracıyı çağıran ekler). */
export interface UrunRpcParametreleri {
  p_ara: string | null
  p_durum: UrunDurumu | null
  p_kaynak: null
  p_aile_id: string | null
  p_fotosuz: true | null
  p_teklif_modu: null
  p_sirala: string
  p_yon: 'asc' | 'desc'
  p_sayfa: number
  p_boyut: number
}

export function urunSorgusu(durum: ListeDurumu): UrunRpcParametreleri {
  const ham = Object.hasOwn(durum.suzgec, URUN_SUZGEC_DURUM) ? durum.suzgec[URUN_SUZGEC_DURUM] : undefined
  const seri = Object.hasOwn(durum.suzgec, URUN_SUZGEC_SERI) ? durum.suzgec[URUN_SUZGEC_SERI] : undefined
  const fotosuz = ham === URUN_FOTOSUZ
  const temiz: Record<string, string> = {}
  if (urunDurumuMu(ham)) temiz[URUN_SUZGEC_DURUM] = ham
  if (seri !== undefined && UUID.test(seri)) temiz[URUN_SUZGEC_SERI] = seri
  const s = sunucuSorgusu({ ...durum, suzgec: temiz }, ESLEME)
  return {
    p_ara: typeof s.p_ara === 'string' ? s.p_ara : null,
    p_durum: urunDurumuMu(s.p_durum) ? s.p_durum : null,
    p_kaynak: null,
    p_aile_id: typeof s.p_aile_id === 'string' ? s.p_aile_id : null,
    p_fotosuz: fotosuz ? true : null,
    p_teklif_modu: null,
    p_sirala: typeof s.p_sirala === 'string' ? s.p_sirala : URUN_SIRA_AD,
    p_yon: s.p_yon === 'desc' ? 'desc' : 'asc',
    p_sayfa: typeof s.p_sayfa === 'number' ? s.p_sayfa : 1,
    p_boyut: typeof s.p_boyut === 'number' ? s.p_boyut : URUN_BOYUT,
  }
}

/** Süzgeç ya da arama var mı (boş katalog ile süzgeçle boşalan liste ayrımı, UL-88/UL-90). */
export const urunSuzgecVar = (p: UrunRpcParametreleri): boolean => p.p_ara !== null || p.p_durum !== null || p.p_aile_id !== null || p.p_fotosuz !== null
