/**
 * Hesabım proje listesi, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski karşılığı src/lib/services/project.service.ts).
 *
 * NE YAPAR: kullanıcının projelerini listeler, ekler ve siler; projeye ürün ekler, çıkarır ve proje kalemlerini listeler.
 * DI (kural 2): ilk parametre `supabase`; modül düzeyinde istemci yok. Hatalar sonuç birleşimiyle döner (`ortak.ts`).
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve burada
 * ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (proje.sozlesme.test.ts). `select('*')` yok.
 *
 * ÜRÜN BİLGİSİ YOK: eski servis kalemleri gömülü `products(...)` birleşimiyle okurdu. Yeni vitrinde katalog tabloları yeniden
 * kurulduğu için kalem yalnız `product_id` taşır; ürün adı/görseli çağıranın katalog servisinden çözülür (plan §2 notu).
 *
 * KİMLİK VE KAPSAM (kural 12): `user_id` oturumdan gelir; proje işlemleri açıkça `user_id` süzgeciyle yapılır. `project_items`
 * tablosunda kullanıcı kolonu YOKTUR: her kalem işleminden ÖNCE proje sahipliği (id + user_id) doğrulanır. Böylece başkasının ya
 * da olmayan projesi `bulunamadi` döner ve "boş proje" ile karışmaz (RLS tek başına satırı gizler, hata vermez).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert } from '@db/database.types'
import { hata, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const PROJE_OKUNAN_KOLONLAR = ['id', 'name', 'description'] as const
/** INSERT yükünün anahtarları (user_id oturumdan). */
export const PROJE_YAZILAN_KOLONLAR = ['user_id', 'name', 'description'] as const
export const PROJE_KALEM_OKUNAN_KOLONLAR = ['id', 'product_id', 'quantity'] as const
export const PROJE_KALEM_YAZILAN_KOLONLAR = ['project_id', 'product_id', 'quantity'] as const

export type HesapProje = Pick<Tables<'user_projects'>, (typeof PROJE_OKUNAN_KOLONLAR)[number]>
export type HesapProjeKalemi = Pick<Tables<'project_items'>, (typeof PROJE_KALEM_OKUNAN_KOLONLAR)[number]>

export interface ProjeGirdisi {
  name: string
  description?: string | null
}

const PROJE_SECIM = secim(PROJE_OKUNAN_KOLONLAR)
const KALEM_SECIM = secim(PROJE_KALEM_OKUNAN_KOLONLAR)

/** Proje oturum kullanıcısının mı? Değilse (ya da yoksa) `bulunamadi`. */
async function projeSahibiMi(supabase: SupabaseClient<Database>, kullaniciId: string, projeId: string): Promise<HesapSonucu<Record<never, never>>> {
  const yanit = await sorgula(supabase.from('user_projects').select('id').eq('id', projeId).eq('user_id', kullaniciId).maybeSingle())
  if (yanit.tur === 'hata') return yanit
  return yanit.data === null ? hata('bulunamadi') : { tur: 'tamam' }
}

/** Kullanıcının projeleri, en son güncellenen önce. Proje yoksa `projeler` boş dizidir (hata değil). */
export async function projeleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ projeler: HesapProje[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase.from('user_projects').select(PROJE_SECIM).eq('user_id', oturum.kullaniciId).order('updated_at', { ascending: false }),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', projeler: yanit.data ?? [] }
}

/** Proje ekler. Ad (kırpılmış) boşsa ağa ÇIKILMAZ. */
export async function projeOlustur(supabase: SupabaseClient<Database>, girdi: ProjeGirdisi): Promise<HesapSonucu<{ proje: HesapProje }>> {
  const ad = girdi.name.trim()
  if (ad === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yuk: TablesInsert<'user_projects'> = { user_id: oturum.kullaniciId, name: ad, description: girdi.description ?? null }
  const eklendi = await sorgula(supabase.from('user_projects').insert(yuk).select(PROJE_SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  return { tur: 'tamam', proje: eklendi.data }
}

/** Projeyi siler (kalemleri DB zinciriyle gider). Hiçbir satır silinmediyse (yok ya da RLS gizledi) `bulunamadi`. */
export async function projeSil(supabase: SupabaseClient<Database>, projeId: string): Promise<HesapSonucu<Record<never, never>>> {
  if (projeId.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const silindi = await sorgula(supabase.from('user_projects').delete().eq('id', projeId).eq('user_id', oturum.kullaniciId).select('id'))
  if (silindi.tur === 'hata') return silindi
  if (silindi.data === null || silindi.data.length === 0) return hata('bulunamadi')
  return { tur: 'tamam' }
}

/** Proje kalemleri (yalnız kendi alanları; ürün bilgisi katalogdan çözülür). Proje sahipliği önce doğrulanır. */
export async function projeKalemleriniListele(supabase: SupabaseClient<Database>, projeId: string): Promise<HesapSonucu<{ kalemler: HesapProjeKalemi[] }>> {
  if (projeId.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const sahip = await projeSahibiMi(supabase, oturum.kullaniciId, projeId)
  if (sahip.tur === 'hata') return sahip
  const yanit = await sorgula(supabase.from('project_items').select(KALEM_SECIM).eq('project_id', projeId))
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', kalemler: yanit.data ?? [] }
}

/** Projeye ürün ekler (adet verilmezse 1; pozitif tamsayı olmalı). Proje sahipliği önce doğrulanır. */
export async function projeyeUrunEkle(
  supabase: SupabaseClient<Database>,
  projeId: string,
  urunId: string,
  adet = 1,
): Promise<HesapSonucu<{ kalem: HesapProjeKalemi }>> {
  if (projeId.trim() === '' || urunId.trim() === '' || !Number.isInteger(adet) || adet < 1) return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const sahip = await projeSahibiMi(supabase, oturum.kullaniciId, projeId)
  if (sahip.tur === 'hata') return sahip
  const yuk: TablesInsert<'project_items'> = { project_id: projeId, product_id: urunId, quantity: adet }
  const eklendi = await sorgula(supabase.from('project_items').insert(yuk).select(KALEM_SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  return { tur: 'tamam', kalem: eklendi.data }
}

/** Üründen projeden çıkarır. Silinecek kalem yoksa `bulunamadi`. Proje sahipliği önce doğrulanır. */
export async function projedenUrunCikar(supabase: SupabaseClient<Database>, projeId: string, urunId: string): Promise<HesapSonucu<Record<never, never>>> {
  if (projeId.trim() === '' || urunId.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const sahip = await projeSahibiMi(supabase, oturum.kullaniciId, projeId)
  if (sahip.tur === 'hata') return sahip
  const silindi = await sorgula(supabase.from('project_items').delete().match({ project_id: projeId, product_id: urunId }).select('id'))
  if (silindi.tur === 'hata') return silindi
  if (silindi.data === null || silindi.data.length === 0) return hata('bulunamadi')
  return { tur: 'tamam' }
}
