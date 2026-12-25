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
/** ALT-442 A2 süzgeçleri (adres `lk-s-grup`, `lk-s-tur`, `lk-s-marka`, `lk-s-stok`). */
export const URUN_SUZGEC_GRUP = 'grup'
export const URUN_SUZGEC_TUR = 'tur'
export const URUN_SUZGEC_MARKA = 'marka'
export const URUN_SUZGEC_STOK = 'stok'
export const URUN_STOK_DEGERLERI = ['var', 'yok'] as const
export type UrunStokDegeri = (typeof URUN_STOK_DEGERLERI)[number]

/**
 * ALT-442 A2/A3 RPC'si (#3807: `katalog_panel_model_liste` yeni parametreleri `p_grup`, `p_tur`, `p_marka`, `p_stok`) canlıda mı.
 * KAPALIYKEN adres okunur ve ayrıştırılır (`yeniSuzgecleriOku`) ama RPC çağrısına HİÇBİR yeni parametre girmez: bugünkü canlı imza yeni
 * parametreyi tanımaz (PGRST202). Birleşip migration canlıya uygulanınca tek satırla `true` yapılır; ayrıca `okuma.ts` rpcArgumanlari'ndaki
 * tip (üretilmiş veritabanı tipi yenilenince) ve sayfanın ağaç okuması (`katalog_panel_kategori_agaci`) bağlanır.
 */
export const SUZGEC_RPC_HAZIR = false

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const urunStokDegeriMi = (deger: unknown): deger is UrunStokDegeri => typeof deger === 'string' && (URUN_STOK_DEGERLERI as readonly string[]).includes(deger)

/** Adresteki UUID süzgeci geçerli mi (bozuk değer RPC'ye 22023 verirdi; hiç gitmez). */
export const uuidMi = (deger: unknown): deger is string => typeof deger === 'string' && UUID.test(deger)

export const urunDurumuMu = (deger: unknown): deger is UrunDurumu => typeof deger === 'string' && (URUN_DURUMLARI as readonly string[]).includes(deger)

const ESLEME: SunucuEsleme = {
  suzgec: {
    [URUN_SUZGEC_DURUM]: 'p_durum',
    [URUN_SUZGEC_SERI]: 'p_aile_id',
    [URUN_SUZGEC_GRUP]: 'p_grup',
    [URUN_SUZGEC_TUR]: 'p_tur',
    [URUN_SUZGEC_MARKA]: 'p_marka',
    [URUN_SUZGEC_STOK]: 'p_stok',
  },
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
  /** Yalnız `SUZGEC_RPC_HAZIR` açıkken vardır (kapalıyken anahtar HİÇ yoktur, `null` bile değil). Açıkken dolu ya da `null`. */
  p_grup?: string | null
  p_tur?: string | null
  p_marka?: string | null
  p_stok?: UrunStokDegeri | null
}

/** Adresten ayrıştırılmış A2 süzgeçleri (bayraktan bağımsız; geçersiz değer `null`). */
export interface YeniSuzgecler {
  grup: string | null
  tur: string | null
  marka: string | null
  stok: UrunStokDegeri | null
}

const suzgecDegeri = (durum: ListeDurumu, anahtar: string): string | undefined => (Object.hasOwn(durum.suzgec, anahtar) ? durum.suzgec[anahtar] : undefined)

/** `lk-s-grup|tur|marka` UUID biçiminde, `lk-s-stok` var|yok olmalı; bozuk değer yok sayılır (RPC 22023'e düşmesin). */
export function yeniSuzgecleriOku(durum: ListeDurumu): YeniSuzgecler {
  const uuid = (anahtar: string): string | null => {
    const d = suzgecDegeri(durum, anahtar)
    return uuidMi(d) ? d : null
  }
  const stok = suzgecDegeri(durum, URUN_SUZGEC_STOK)
  return { grup: uuid(URUN_SUZGEC_GRUP), tur: uuid(URUN_SUZGEC_TUR), marka: uuid(URUN_SUZGEC_MARKA), stok: urunStokDegeriMi(stok) ? stok : null }
}

export function urunSorgusu(durum: ListeDurumu, rpcHazir: boolean = SUZGEC_RPC_HAZIR): UrunRpcParametreleri {
  const ham = suzgecDegeri(durum, URUN_SUZGEC_DURUM)
  const seri = suzgecDegeri(durum, URUN_SUZGEC_SERI)
  const fotosuz = ham === URUN_FOTOSUZ
  const yeni = yeniSuzgecleriOku(durum)
  const temiz: Record<string, string> = {}
  if (urunDurumuMu(ham)) temiz[URUN_SUZGEC_DURUM] = ham
  if (seri !== undefined && UUID.test(seri)) temiz[URUN_SUZGEC_SERI] = seri
  if (yeni.grup !== null) temiz[URUN_SUZGEC_GRUP] = yeni.grup
  if (yeni.tur !== null) temiz[URUN_SUZGEC_TUR] = yeni.tur
  if (yeni.marka !== null) temiz[URUN_SUZGEC_MARKA] = yeni.marka
  if (yeni.stok !== null) temiz[URUN_SUZGEC_STOK] = yeni.stok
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
    ...(rpcHazir ? { p_grup: yeni.grup, p_tur: yeni.tur, p_marka: yeni.marka, p_stok: yeni.stok } : {}),
  }
}

/** Süzgeç ya da arama var mı (boş katalog ile süzgeçle boşalan liste ayrımı, UL-88/UL-90). A2 süzgeçleri yalnız RPC'ye gidiyorsa sayılır. */
export const urunSuzgecVar = (p: UrunRpcParametreleri): boolean =>
  p.p_ara !== null ||
  p.p_durum !== null ||
  p.p_aile_id !== null ||
  p.p_fotosuz !== null ||
  (p.p_grup ?? null) !== null ||
  (p.p_tur ?? null) !== null ||
  (p.p_marka ?? null) !== null ||
  (p.p_stok ?? null) !== null
