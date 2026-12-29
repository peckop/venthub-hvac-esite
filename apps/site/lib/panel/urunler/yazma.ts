import type { Database, Json } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { gunluk } from '@/lib/tazeleme/gunluk'

import { kartKodGecerliMi, urunKartiniOku } from './kart-okuma'
import type { UrunKarti } from './kart-tipleri'
import { slugUret } from './slug'
import { ekleGirdisiniDogrula, guncelleGirdisiniDogrula } from './yazma-dogrulama'
import type { YazmaHatasi, YazmaIslemi, YazmaSonucu } from './yazma-tipleri'

/**
 * Ürün yazma servisi (TSR-260 PR2; VB-23, HL-7..HL-12). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı YOK, modül düzeyinde
 * istemci YOK. Yazma yalnız `katalog_urun_ekle` ve `katalog_urun_guncelle` RPC'leriyle yapılır (`katalog_yukle` doğrudan çağrılmaz, M2 notu K2).
 *
 * GÜVENLİK:
 *  - Kiracı kimliği parametredir ve çağıran onu YALNIZ oturum belirtecinden (`kiraciKimligiOku`) alır; bu dosyadaki hiçbir işlev kiracıyı istemci girdisinden almaz.
 *    `kiraciId` null ise RPC çağrılmaz, `yetkisiz` döner.
 *  - Güncellemede ürünün `kaynak` değeri istemciden değil SUNUCUDA (okuma RPC'leri) okunur; kaynağa göre beyaz liste `yazma-dogrulama.ts` içindedir
 *    (UnoPIM: yalnız durum, teklif_modu, kdv_orani). Bilinmeyen alan RPC'ye hiç ulaşmaz.
 *  - `kaynak`, `tenant_id`, `id`, `created_at`, `updated_at` ve güncellemede `sku` istemciden alınmaz; hiçbir koşulda RPC gövdesine girmez.
 *  - Hata ayrıntısı (RPC mesajı) log'a ve istemciye YAZILMAZ; istemciye yalnız `YazmaHatasi.kod` döner. Tanınmayan SQLSTATE'te sunucu günlüğüne yalnız SQLSTATE ve RPC adı yazılır.
 *  - `ekstra` BÜTÜN değişir (M2): istemci değişmediyse hiç göndermez, değiştiyse tam diziyi gönderir; sunucu alanı yalnız gelmişse iletir.
 *    `hiz_profili`/`isi_egrisi` PR2'de düzenlenmez ve hiçbir şemada yoktur.
 */

export const ISO_DAMGA = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/
export const DAMGA_EN_UZUN = 40

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
/** Doğrulanmış (zod çıktısı) değer JSON'dur; RPC argüman tipi `Json`. Tip iddiası tek yerde. */
const jsonCevir = (x: Record<string, unknown>): Json => JSON.parse(JSON.stringify(x)) as Json
const hata = (h: YazmaHatasi): YazmaSonucu => ({ ok: false, hata: h })

/** RPC hata koduna göre `YazmaHatasi` (HL-7..HL-10). `mesaj` yalnız burada iç ayrım için okunur, dışarı çıkmaz. */
export function rpcHatasiniEsle(kod: string | undefined, mesaj: string | undefined, ipucu: { adEnBos: boolean; teknikGonderildi: boolean; yayinda: boolean; aileDegisti?: boolean }, rpcAdi?: string): YazmaHatasi {
  switch (kod ?? '') {
    // postgrest-js ağ kopmasında FIRLATMAZ: { error: { code: '' }, status: 0 } döner. Boş kod, zaman aşımı (57014) ve kilit zaman aşımı (55P03) geçici hatadır (HL-10).
    case '':
    case '57014':
    case '55P03':
      return { kod: 'ag' }
    case '22004':
      return { kod: 'dogrulama', alanlar: {} }
    case '23505':
      // Yalnız RPC'nin kendi SKU çakışması "model kodu zaten var"dır; başka tekil indeks (adres çakışması) kod hatası sayılır (yanlış alana işaret edilmez).
      return mesaj?.startsWith('katalog_urun_ekle: sku zaten var') === true ? { kod: 'dogrulama', alanlar: { sku: 'var' } } : { kod: 'kayit-yapilamadi' }
    case '23514':
      if (ipucu.adEnBos) return { kod: 'dogrulama', alanlar: { ad_en: 'zorunlu' } }
      // URN-430: seri değişirken doğrulama reddi (`katalog_yukle` 23514): başka kiracının ya da olmayan seri "ebeveyn yok" kuralına takılır; yanlış alan yerine Seri alanı işaretlenir.
      if (ipucu.aileDegisti === true) return { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } }
      // Yayına geçişte hata teknik alandan gelmiş olamaz ya da bilinemez: yanlış alan gösterilmez, genel hata.
      if (ipucu.yayinda) return { kod: 'dogrulama', alanlar: {} }
      if (ipucu.teknikGonderildi) return { kod: 'dogrulama', alanlar: { teknik: 'gecersiz' } }
      return { kod: 'dogrulama', alanlar: {} }
    case '22023':
      return { kod: 'kayit-yapilamadi' }
    // Dış anahtar ihlali: `katalog_model_aile_fk (tenant_id, aile_id)`; başka kiracının (ya da olmayan) serisi. Yalnız model yazmalarında `aile_id` gönderilir (URN-430).
    case '23503':
      return { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } }
    case 'VH409':
      return { kod: 'eski' }
    case 'P0002':
      return { kod: 'yok' }
    case '42501':
      return { kod: 'yetkisiz' }
    case '54000':
      return { kod: 'ag' }
    default:
      // Tanınmayan SQLSTATE sunucu günlüğüne düşer (yalnız kod ve RPC adı; mesaj, girdi ve kiracı kimliği yazılmaz). İstemciye giden sonuç değişmez.
      gunluk('uyari', 'urun-yazma-taninmayan-sqlstate', { sqlstate: sqlstateGunlukDegeri(kod), rpc: rpcAdi ?? 'bilinmiyor' })
      return { kod: 'kayit-yapilamadi' }
  }
}

/** SQLSTATE 5 karakterdir (rakam ve büyük harf); başka biçim ham yazılmaz (satır sonu ya da uzun metin günlüğe sızmasın). */
const sqlstateGunlukDegeri = (kod: string | undefined): string => (kod !== undefined && /^[0-9A-Z]{5}$/.test(kod) ? kod : 'bicim-gecersiz')

interface RpcCikti {
  sku: string
  guncelleme: string
  islem: YazmaIslemi
}

function rpcCiktisi(veri: unknown): RpcCikti | null {
  if (!nesneMi(veri)) return null
  const { sku, updated_at: guncelleme, islem } = veri
  if (typeof sku !== 'string' || typeof guncelleme !== 'string' || guncelleme === '') return null
  if (islem !== 'ekle' && islem !== 'guncelle' && islem !== 'degismez') return null
  return { sku, guncelleme, islem }
}

/** Yazma sonrası geçerli ad_en (gönderilmişse o, değilse kartta okunan); yayında ad_en zorunluluğu ipucu için. */
const adEnEtkin = (alanlar: Record<string, unknown>, kart: UrunKarti | null): string => {
  if ('ad_en' in alanlar) return typeof alanlar.ad_en === 'string' ? alanlar.ad_en : ''
  return kart?.adEn ?? ''
}

/**
 * Ürünü günceller. `sku` adresteki kod, `beklenen` istemcinin okuduğu `updated_at` HAM metnidir (iyimser kilit; aynen RPC'ye gider, dönüştürülmez).
 * Değişen alan yoksa RPC ÇAĞRILMAZ ve `degismez` döner (gereksiz yazma yok).
 */
export async function urunuGuncelle(
  supabase: SupabaseClient<Database>,
  kiraciId: string | null,
  sku: string,
  beklenen: string,
  hamAlanlar: unknown,
): Promise<YazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  if (typeof sku !== 'string' || !kartKodGecerliMi(sku)) return hata({ kod: 'kayit-yapilamadi' })
  if (typeof beklenen !== 'string' || beklenen.length > DAMGA_EN_UZUN || !ISO_DAMGA.test(beklenen)) return hata({ kod: 'kayit-yapilamadi' })

  // Kaynak, kimlik ve teknik anahtarlar SUNUCUDA okunur (istemci kaynak beyan edemez).
  const okuma = await urunKartiniOku(supabase, kiraciId, sku)
  if (okuma.durum === 'yok') return hata({ kod: 'yok' })
  if (okuma.durum === 'yetkisiz') return hata({ kod: 'yetkisiz' })
  if (okuma.durum === 'olculemedi') return hata({ kod: 'ag' })
  const kart = okuma.kart

  // URN-430: seri (aile_id) yalnız elle eklenen üründe değişir. UnoPIM kaynaklı ürüne gönderilen aile_id, RPC'nin 42501'iyle AYNI sonucu verir (yetkisiz); RPC'ye ulaşmaz.
  if (kart.kaynak !== 'panel' && nesneMi(hamAlanlar) && 'aile_id' in hamAlanlar) return hata({ kod: 'yetkisiz' })

  const dogru = guncelleGirdisiniDogrula(kart.kaynak, hamAlanlar, new Set(kart.teknik.map((t) => t.anahtar)))
  if (!dogru.ok) return { ok: false, hata: dogru.hata }
  const alanlar: Record<string, unknown> = { ...dogru.alanlar }
  // Seri değişmediyse (istemci aynı kimliği gönderdiyse) gereksiz yazma olmaz: alan düşer.
  if (alanlar.aile_id === kart.aileId) delete alanlar.aile_id
  // Tanınmayan biçimdeki maddeler (nesne vb.) ASLA üzerine yazılmaz: bütün değişen alan olduğundan istemci bunu göndermemeli, gelirse kod hatası.
  if (kart.maddeler.bicim === 'taninmayan' && 'ekstra' in alanlar) return hata({ kod: 'kayit-yapilamadi' })
  if (Object.keys(alanlar).length === 0) return { ok: true, islem: 'degismez', sku: kart.sku, guncelleme: beklenen }

  // Yayına alırken slug_en boştan doldurulur (M1 (C): dolu slug değişmez). Yalnız elle eklenen üründe, yalnız slug_en boşsa, sunucuda üretilir.
  const yayinaGidiyor = (typeof alanlar.durum === 'string' ? alanlar.durum : kart.durum) === 'yayinda'
  if (kart.kaynak === 'panel' && kart.slugEn === null && yayinaGidiyor) {
    const adEn = adEnEtkin(alanlar, kart).trim()
    const slug = adEn === '' ? '' : slugUret(adEn)
    if (slug !== '') alanlar.slug_en = slug
  }

  let yanit: { data: unknown; error: { code?: string; message?: string } | null }
  try {
    yanit = await supabase.rpc('katalog_urun_guncelle', {
      p_tenant_id: kiraciId,
      p_id: kart.id,
      p_alanlar: jsonCevir(alanlar),
      p_beklenen_guncelleme: beklenen,
    })
  } catch {
    return hata({ kod: 'ag' })
  }
  if (yanit.error !== null) {
    return hata(rpcHatasiniEsle(yanit.error.code, yanit.error.message, { adEnBos: yayinaGidiyor && adEnEtkin(alanlar, kart).trim() === '', teknikGonderildi: 'teknik' in alanlar, yayinda: yayinaGidiyor, aileDegisti: 'aile_id' in alanlar }, 'katalog_urun_guncelle'))
  }
  const cikti = rpcCiktisi(yanit.data)
  return cikti === null ? hata({ kod: 'ag' }) : { ok: true, islem: cikti.islem, sku: cikti.sku, guncelleme: cikti.guncelleme }
}

/**
 * Yeni ürün ekler (HL-5). İstemci `sku`, `aile_id`, `ad_tr` (zorunlu) ve isteğe bağlı alanları gönderir; `model_kodu` = `sku`, `slug_tr`/`slug_en`
 * ad alanlarından SUNUCUDA türetilir, `kaynak` RPC'de sabittir. Durum varsayılanı `taslak`; yayına almak için `ad_en` ve slug_en zorunludur (RPC 23514).
 */
export async function urunuEkle(supabase: SupabaseClient<Database>, kiraciId: string | null, hamSatir: unknown): Promise<YazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  const dogru = ekleGirdisiniDogrula(hamSatir)
  if (!dogru.ok) return { ok: false, hata: dogru.hata }
  const { sku, ad_tr: adTr, ad_en: adEn } = dogru.alanlar
  if (typeof sku !== 'string' || typeof adTr !== 'string') return hata({ kod: 'kayit-yapilamadi' })

  const slugTr = slugUret(adTr)
  if (slugTr === '') return hata({ kod: 'dogrulama', alanlar: { ad_tr: 'gecersiz' } })
  const slugEn = typeof adEn === 'string' ? slugUret(adEn) : ''
  if (typeof adEn === 'string' && slugEn === '') return hata({ kod: 'dogrulama', alanlar: { ad_en: 'gecersiz' } })

  const satir: Record<string, unknown> = {
    ...dogru.alanlar,
    durum: dogru.alanlar.durum ?? 'taslak',
    model_kodu: sku,
    slug_tr: slugTr,
    ...(slugEn === '' ? {} : { slug_en: slugEn }),
  }
  const yayinda = satir.durum === 'yayinda'

  let yanit: { data: unknown; error: { code?: string; message?: string } | null }
  try {
    yanit = await supabase.rpc('katalog_urun_ekle', { p_tenant_id: kiraciId, p_satir: jsonCevir(satir) })
  } catch {
    return hata({ kod: 'ag' })
  }
  if (yanit.error !== null) return hata(rpcHatasiniEsle(yanit.error.code, yanit.error.message, { adEnBos: yayinda && typeof adEn !== 'string', teknikGonderildi: false, yayinda }, 'katalog_urun_ekle'))
  const cikti = rpcCiktisi(yanit.data)
  return cikti === null ? hata({ kod: 'ag' }) : { ok: true, islem: cikti.islem, sku: cikti.sku, guncelleme: cikti.guncelleme }
}
