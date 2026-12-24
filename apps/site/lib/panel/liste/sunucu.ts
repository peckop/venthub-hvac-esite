import type { ListeDurumu, Sira } from './tipler'
import { SAYFA_BOYUTU } from './tipler'

/**
 * SUNUCU kipinin sorgu eşlemesi (şartname D-2). Saf: adres durumunu (`ListeDurumu`) sayfa başına veri okuyan sorgunun parametrelerine çevirir.
 * Arayüz, M0b'deki `katalog_panel_model_liste` RPC imzasına uyar (supabase/migrations/20261224220000_panel_okuma_yetkisi.sql):
 * `p_ara` (≤100 karakter), süzgeç parametreleri (`p_durum`, `p_kaynak` …), `p_sirala` (beyaz liste), `p_yon` (`asc`|`desc`),
 * `p_sayfa` (1-100000), `p_boyut` (1-200). Bu dilimde RPC ÇAĞRILMAZ; yalnız parametre üretimi ve sayfa verisi şekli vardır.
 * Beyaz liste çağıranındır: adresten gelen bilinmeyen süzgeç ya da sıralama sütunu sorguya GİRMEZ.
 */

export interface SunucuEsleme {
  /** Liste sütun kimliği → sorgu parametresi adı (`{ durum: 'p_durum' }`). Bu haritada olmayan süzgeç yok sayılır. */
  suzgec: Readonly<Record<string, string>>
  /** Liste sütun kimliği → sorgunun sıralama anahtarı (`{ ad: 'ad', guncelleme: 'guncelleme' }`). Haritada olmayan sütun yok sayılır. */
  sira: Readonly<Record<string, string>>
  varsayilanSira: Sira
  boyut?: number
}

export type SunucuSorgusu = Record<string, string | number | null>

const ARAMA_SINIRI = 100
const SAYFA_UST = 100000
const BOYUT_UST = 200

export function sunucuSorgusu(durum: ListeDurumu, esleme: SunucuEsleme): SunucuSorgusu {
  const boyut = Math.min(BOYUT_UST, Math.max(1, esleme.boyut ?? SAYFA_BOYUTU))
  const sirala = durum.sira !== null && Object.hasOwn(esleme.sira, durum.sira.id) ? durum.sira : esleme.varsayilanSira
  const anahtar = Object.hasOwn(esleme.sira, sirala.id) ? (esleme.sira[sirala.id] ?? sirala.id) : sirala.id
  const ara = durum.arama.trim().slice(0, ARAMA_SINIRI)
  const sorgu: SunucuSorgusu = {}
  for (const parametre of Object.values(esleme.suzgec)) sorgu[parametre] = null
  for (const [sutun, deger] of Object.entries(durum.suzgec)) {
    const parametre = Object.hasOwn(esleme.suzgec, sutun) ? esleme.suzgec[sutun] : undefined
    if (parametre !== undefined && deger !== '') sorgu[parametre] = deger
  }
  sorgu.p_ara = ara === '' ? null : ara
  sorgu.p_sirala = anahtar
  sorgu.p_yon = sirala.yon === 'azalan' ? 'desc' : 'asc'
  sorgu.p_sayfa = Math.min(SAYFA_UST, Math.max(1, Math.trunc(durum.sayfa) || 1))
  sorgu.p_boyut = boyut
  return sorgu
}

/** Toplam satırdan kaç sayfa var (en az 1); sunucu sayfayı kıstırmışsa çağıran onu kullanır. */
export const sunucuSayfaSayisi = (toplam: number, boyut: number): number => Math.max(1, Math.ceil(Math.max(0, toplam) / Math.max(1, boyut)))
