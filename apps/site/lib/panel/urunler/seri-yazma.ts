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
 *  - İstemcinin gönderebildiği tek şey ad, tür (kategori kimliği) ve marka kimliğidir; açıklama, kapak, İngilizce ad, seri kodu, üst aile ve yeni marka RPC'ye ULAŞMAZ (şimdilik "Henüz açık değil").
 *  - Hata ayrıntısı (RPC mesajı) log'a ve istemciye YAZILMAZ; yalnız `YazmaHatasi.kod` ve alan adı döner.
 *  - İşlev yalnız TASLAK seri açar (durum sabit, RPC'de); aynı marka ve ad varsa yenisi AÇILMAZ, mevcut seri döner (`islem: 'var'`).
 */

const NUL = String.fromCharCode(0)
const hata = (h: YazmaHatasi): SeriYazmaSonucu => ({ ok: false, hata: h })

const girdiSemasi = z.strictObject({
  ad_tr: z.string().trim().min(1).max(SINIRLAR.ad).refine((s) => !s.includes(NUL)),
  kategori_id: z.guid(),
  marka_id: z.guid(),
})

/** İstemciye giden alan adları (formun kendi dili): ad_tr → seri_ad, kategori_id → tur, marka_id → marka. */
const ALAN_ADI: Readonly<Record<string, string>> = { ad_tr: 'seri_ad', kategori_id: 'tur', marka_id: 'marka' }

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
  return { ok: true, islem, id, kod, ad, kategoriId, durum, guncelleme }
}

/** Yeni seri açar (taslak). `hamGirdi` istemciden gelir ve güvenilmezdir; doğrulanır, kiracı yalnız `kiraciId` parametresidir. */
export async function seriyiEkle(supabase: SupabaseClient<Database>, kiraciId: string | null, hamGirdi: unknown): Promise<SeriYazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  if (!nesneMi(hamGirdi)) return hata({ kod: 'kayit-yapilamadi' })
  const ayrisim = girdiSemasi.safeParse(hamGirdi)
  if (!ayrisim.success) {
    // Bilinmeyen alan (kiracı, açıklama, kapak ...) KOD HATASIDIR: alan hatası gibi gösterilmez.
    if (ayrisim.error.issues.some((s) => s.code === 'unrecognized_keys')) return hata({ kod: 'kayit-yapilamadi' })
    const alanlar: Record<string, AlanHatasi> = {}
    for (const sorun of ayrisim.error.issues) {
      const ilk = sorun.path[0]
      const ad = typeof ilk === 'string' ? ALAN_ADI[ilk] : undefined
      if (ad === undefined) return hata({ kod: 'kayit-yapilamadi' })
      const deger = hamGirdi[String(ilk)]
      const eksik = deger === undefined || deger === null || (typeof deger === 'string' && deger.trim() === '')
      alanlar[ad] = alanlar[ad] ?? (eksik ? 'zorunlu' : 'gecersiz')
    }
    return hata({ kod: 'dogrulama', alanlar })
  }
  const girdi = ayrisim.data
  let yanit: { data: unknown; error: { code?: string } | null }
  try {
    yanit = await supabase.rpc('katalog_seri_ekle', { p_tenant_id: kiraciId, p_marka_id: girdi.marka_id, p_kategori_id: girdi.kategori_id, p_ad_tr: girdi.ad_tr })
  } catch {
    return hata({ kod: 'ag' })
  }
  if (yanit.error !== null) return hata(seriHatasiniEsle(yanit.error.code))
  return sonucuCoz(yanit.data)
}
