import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

import type { SeriYazmaSonucu } from './yeni-seri-tipleri'
import { type AlanHatasi, SINIRLAR, type YazmaHatasi } from './yazma-tipleri'

/**
 * Yeni seri yazma servisi (URN-409; `katalog_seri_ekle`, Katalog 20261229120500). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı YOK, modül düzeyinde istemci YOK.
 *
 * GÜVENLİK (`yazma.ts` ile aynı kalıp):
 *  - Kiracı kimliği parametredir ve çağıran onu YALNIZ oturum belirtecinden (`kiraciKimligiOku`) alır; gövdede kiracı alanı KABUL EDİLMEZ (`strictObject`: kod hatası).
 *    `kiraciId` null ise RPC çağrılmaz, `yetkisiz` döner.
 *  - İstemcinin gönderebildikleri: ad, tür (kategori kimliği), marka kimliği YA DA yeni marka adı (tam biri), seri açıklaması (TR). Kapak, İngilizce ad ve açıklama, seri kodu ve üst aile RPC'ye ULAŞMAZ
 *    (kapak şimdilik "Henüz açık değil"; bilinmeyen alan kod hatasıdır). Yeni marka için `p_marka_id` açık `null` gider (Katalog 20261229170000: dolu ikisi birlikte 22023).
 *  - Hata ayrıntısı (RPC mesajı) log'a ve istemciye YAZILMAZ; yalnız `YazmaHatasi.kod` ve alan adı döner.
 *  - İşlev yalnız TASLAK seri açar (durum sabit, RPC'de); aynı marka ve ad varsa yenisi AÇILMAZ, mevcut seri döner (`islem: 'var'`).
 */

const NUL = String.fromCharCode(0)
const hata = (h: YazmaHatasi): SeriYazmaSonucu => ({ ok: false, hata: h })

/** Yeni marka adı en çok 120, seri açıklaması en çok 4000 karakter (`katalog_seri_ekle` ile aynı sınırlar; RPC aşımı 22023 ile reddeder, burada ön denetim). */
const MARKA_AD_EN_COK = 120
const ACIKLAMA_EN_COK = 4000

/**
 * Marka: ya mevcut `marka_id` ya da yeni `marka_ad` (tam biri; ikisi birlikte RPC'de 22023). Boş metin "yok" sayılır (`bosuAyikla`).
 * Kapak görseli ve İngilizce açıklama bu şemada YOKTUR: kapak şimdilik kapalıdır (bilinmeyen alan = kod hatası).
 */
const girdiSemasi = z.strictObject({
  ad_tr: z.string().trim().min(1).max(SINIRLAR.ad).refine((s) => !s.includes(NUL)),
  kategori_id: z.guid(),
  marka_id: z.guid().nullish(),
  marka_ad: z.string().trim().min(1).max(MARKA_AD_EN_COK).refine((s) => !s.includes(NUL)).nullish(),
  aciklama_tr: z.string().trim().max(ACIKLAMA_EN_COK).refine((s) => !s.includes(NUL)).nullish(),
})

/** İstemciye giden alan adları (formun kendi dili): ad_tr → seri_ad, kategori_id → tur, marka_id → marka, marka_ad → marka_ad, aciklama_tr → seri_aciklama. */
const ALAN_ADI: Readonly<Record<string, string>> = { ad_tr: 'seri_ad', kategori_id: 'tur', marka_id: 'marka', marka_ad: 'marka_ad', aciklama_tr: 'seri_aciklama' }

const bosMu = (x: unknown): boolean => x === undefined || x === null || (typeof x === 'string' && x.trim() === '')

/** Yalnız boşluktan oluşan marka ve açıklama alanları "verilmedi" sayılır (`null`); kalan alanlara dokunulmaz. */
function bosuAyikla(ham: Record<string, unknown>): Record<string, unknown> {
  const kopya: Record<string, unknown> = { ...ham }
  for (const alan of ['marka_id', 'marka_ad', 'aciklama_tr']) if (alan in kopya && bosMu(kopya[alan])) kopya[alan] = null
  return kopya
}

type UretilmisArgumanlar = Database['public']['Functions']['katalog_seri_ekle']['Args']
/** Üretilmiş tip `p_marka_id: string` der (SQL'de `uuid` NOT NULL değil, yalnız varsayılansız); yeni markada açık `null` gider. Daralma yalnız `rpcCagir`dadır. */
type SeriArgumanlari = Omit<UretilmisArgumanlar, 'p_marka_id'> & { p_marka_id: string | null }

/** Tipli RPC çağrısı; üretilmiş `p_marka_id: string` ile gerçek imza (`uuid`, null "verilmedi") arasındaki tek daralma burada (düz `as`, çift dönüşüm ve `any` yok: `string` ⊂ `string | null`). */
function rpcCagir(supabase: SupabaseClient<Database>, args: SeriArgumanlari) {
  return supabase.rpc('katalog_seri_ekle', args as UretilmisArgumanlar)
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'

/** RPC hata koduna göre `YazmaHatasi`. `kod` yalnız burada okunur; ham mesaj bu işleve hiç girmez. */
export function seriHatasiniEsle(kod: string | undefined): YazmaHatasi {
  switch (kod ?? '') {
    // postgrest-js ağ kopmasında FIRLATMAZ: { error: { code: '' } } döner. Boş kod, zaman aşımı (57014), kilit zaman aşımı (55P03) ve boyut (54000) geçici hatadır.
    case '':
    case '57014':
    case '55P03':
    case '54000':
      return { kod: 'ag' }
    // 22004 zorunlu alan boş: istemci ön denetimden geçtiği için hangi alan olduğu bilinmiyor, genel doğrulama hatası.
    case '22004':
      return { kod: 'dogrulama', alanlar: {} }
    // 22023: geçersiz değer. Gönderilen tek serbest metin ad olduğundan (uzunluk, harf/rakam yok, adres üretilemedi) alan seri adıdır.
    case '22023':
      return { kod: 'dogrulama', alanlar: { seri_ad: 'gecersiz' } }
    // P0002: marka ya da tür bulunamadı (başka kiracının kimliği de buraya düşer: ayırt edilemez, veri sızdırılmaz). Hangisi olduğu söylenmez, ikisi işaretlenir.
    case 'P0002':
      return { kod: 'dogrulama', alanlar: { tur: 'gecersiz', marka: 'gecersiz' } }
    // 23505: kod/adres başka seride var ya da aynı ad arşivde (RPC aynı marka+ad için yeni seri açmaz, `var` döner).
    case '23505':
      return { kod: 'dogrulama', alanlar: { seri_ad: 'var' } }
    // 23514: doğrulama tetiği; yaprak olmayan kategoriye seri bağlanmaz.
    case '23514':
      return { kod: 'dogrulama', alanlar: { tur: 'gecersiz' } }
    case '42501':
      return { kod: 'yetkisiz' }
    default:
      return { kod: 'kayit-yapilamadi' }
  }
}

function sonucuCoz(veri: unknown): SeriYazmaSonucu {
  if (!nesneMi(veri)) return hata({ kod: 'ag' })
  const { id, kod, ad_tr: ad, kategori_id: kategoriId, durum, updated_at: guncelleme, islem } = veri
  if (!metinMi(id) || id === '' || !metinMi(kod) || !metinMi(ad) || !metinMi(kategoriId) || kategoriId === '' || !metinMi(durum) || !metinMi(guncelleme) || guncelleme === '') return hata({ kod: 'ag' })
  if (islem !== 'ekle' && islem !== 'var') return hata({ kod: 'ag' })
  // `marka_id` ve `marka_islem` yeni işlevden gelir; eksik ya da tanınmayan değer başarıyı bozmaz (seri açıldı), yalnız marka bilgisi `null` olur.
  const markaIslem = veri.marka_islem === 'secili' || veri.marka_islem === 'var' || veri.marka_islem === 'ekle' ? veri.marka_islem : null
  const markaId = metinMi(veri.marka_id) && veri.marka_id !== '' ? veri.marka_id : null
  return { ok: true, islem, id, kod, ad, kategoriId, durum, guncelleme, markaId, markaIslem }
}

/** Yeni seri açar (taslak). `hamGirdi` istemciden gelir ve güvenilmezdir; doğrulanır, kiracı yalnız `kiraciId` parametresidir. */
export async function seriyiEkle(supabase: SupabaseClient<Database>, kiraciId: string | null, hamGirdi: unknown): Promise<SeriYazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  if (!nesneMi(hamGirdi)) return hata({ kod: 'kayit-yapilamadi' })
  const ham = bosuAyikla(hamGirdi)
  const ayrisim = girdiSemasi.safeParse(ham)
  // Bilinmeyen alan (kiracı, kapak, İngilizce açıklama ...) KOD HATASIDIR: alan hatası gibi gösterilmez.
  if (!ayrisim.success && ayrisim.error.issues.some((s) => s.code === 'unrecognized_keys')) return hata({ kod: 'kayit-yapilamadi' })
  const alanlar: Record<string, AlanHatasi> = {}
  if (!ayrisim.success) {
    for (const sorun of ayrisim.error.issues) {
      const ilk = sorun.path[0]
      const ad = typeof ilk === 'string' ? ALAN_ADI[ilk] : undefined
      if (ad === undefined) return hata({ kod: 'kayit-yapilamadi' })
      alanlar[ad] = alanlar[ad] ?? (bosMu(ham[String(ilk)]) ? 'zorunlu' : 'gecersiz')
    }
  }
  // Marka: tam biri. İkisi birlikte RPC'de 22023, ikisi de yoksa 22004: ikisi de istek atılmadan alan hatası olur.
  if (!bosMu(ham.marka_id) && !bosMu(ham.marka_ad)) alanlar.marka = 'gecersiz'
  else if (bosMu(ham.marka_id) && bosMu(ham.marka_ad)) alanlar.marka = alanlar.marka ?? 'zorunlu'
  if (!ayrisim.success || Object.keys(alanlar).length > 0) return hata({ kod: 'dogrulama', alanlar })
  const girdi = ayrisim.data
  // `p_marka_id` HER çağrıda gider: işlevde varsayılanı yok (PostgREST adla eşler, eksik zorunlu argüman PGRST202 verir); yeni markada açık `null`, işlevde "verilmedi" sayılır
  // (20261229170000 satır 80-84: `p_marka_id is null and v_marka_ad is not null` → marka açılır).
  const args: SeriArgumanlari = {
    p_tenant_id: kiraciId,
    p_kategori_id: girdi.kategori_id,
    p_ad_tr: girdi.ad_tr,
    p_marka_id: girdi.marka_id ? girdi.marka_id : null,
    ...(girdi.marka_ad ? { p_marka_ad: girdi.marka_ad } : {}),
    ...(girdi.aciklama_tr ? { p_aciklama_tr: girdi.aciklama_tr } : {}),
  }
  let yanit: Awaited<ReturnType<typeof rpcCagir>>
  try {
    yanit = await rpcCagir(supabase, args)
  } catch {
    return hata({ kod: 'ag' })
  }
  const { error, data } = yanit
  if (error !== null && error !== undefined) return hata(seriHatasiniEsle(typeof error.code === 'string' ? error.code : undefined))
  return sonucuCoz(data)
}
