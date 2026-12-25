import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Site › İadeler okuma katmanı (şartname sartname-panelsite-iade-kupon-uye-sepet IA-1..IA-7, prototip PanelSite.dc.html). Kalıp site-siparisleri/okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma RLS ile kiracı + (sahip VEYA yönetici) sınırlıdır.
 *
 * `authenticated` rolünde `venthub_returns` için TABLO düzeyi SELECT yoktur, yalnız KOLON düzeyi vardır ve iki kolon OKUNAMAZ
 * (canlı şemadan ölçüldü, has_column_privilege, 25 Aralık 2026): `refund_amount` ve `admin_notes`. Kolon izni AÇILMAZ (müşteri de
 * `authenticated`tır; kendi iadesinin iç notunu okurdu). Liste bu yüzden yönetici okuma işleviyle (`admin_iade_listesi`, SECURITY DEFINER,
 * kiracıyı canlı profilden alır, yönetici değilse 42501) okunur: tutar ve yönetici notu YALNIZ bu dosyadan geçer (ic-not-sizinti.test.ts
 * müşteri tarafı dizinlerde bu adların geçmediğini ölçer). `user_id` işlevden gelir ama çözülürken ATILIR, ekrana ve istemciye gitmez.
 *
 * Hata ayrıntısı (mesaj, satır içeriği) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider. Sipariş (no, e-posta)
 * yardımcı kaynaktır: okunamazsa iade listesi yine gelir ve yalnız o iadelerin sipariş bilgisi `siparisOkunamadi` olur.
 */

export const IADE_SAYFA_SINIRI = 200
/** `.in()` adresi uzamasın diye sipariş kimlikleri bu boyda gruplanır. */
const GRUP = 50

/**
 * İşlev en çok 200 satır döndürür (sunucu sınırı); `toplam` pencere sayımıdır, bu yüzden 201. satırı istemeye gerek yok: `toplam > 200` kesildi demektir.
 * Durum süzgeci (`p_durum`) verilmez: ekran süzgeci ve sayaçları listenin tamamından hesaplar.
 */
export const IADE_RPC = 'admin_iade_listesi'
export const IADE_RPC_ARGUMANLARI = { p_limit: IADE_SAYFA_SINIRI, p_offset: 0 } as const
export const SIPARIS_KOLONLARI = 'id, order_number, customer_email'

export interface IadeKaydi {
  id: string
  siparisId: string
  durum: string
  neden: string
  aciklama: string | null
  talepTarihi: string
  onayTarihi: string | null
  islemTarihi: string | null
  tamamTarihi: string | null
  /** İade tutarı (`refund_amount`); henüz belirlenmemişse `null`. Yalnız yönetici okuma işlevinden gelir. */
  tutar: number | null
  /** Yönetici notu (`admin_notes`); boş metin ve `null` ikisi de `null` olur (ikisi de "not yok"). Müşteri tarafına GİTMEZ. */
  yoneticiNotu: string | null
  /** İade numarası (`iade_no`, ALT-458: IA00001); işlev vermediyse, eksikse ya da boşsa `null` (kartta numara kısmı çizilmez). */
  iadeNo: string | null
  /** `updated_at` HAM metni (geçişte `p_beklenen_guncelleme` olarak aynen gider: iyimser kilit). İşlev vermediyse `null` ve geçiş düğmeleri devre dışıdır. */
  guncelleme: string | null
  /** Siparişin numarası; sipariş okunamadıysa ya da bulunamadıysa `null`. */
  siparisNo: string | null
  eposta: string | null
  /** `true`: sipariş bilgisi okunamadı (RLS ya da hata). "Sipariş yok" ile ayrıdır. */
  siparisOkunamadi: boolean
}

export type IadeOkuma = { durum: 'tamam'; iadeler: readonly IadeKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

type Cozulen = Omit<IadeKaydi, 'siparisNo' | 'eposta' | 'siparisOkunamadi'>

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const bosDegil = (x: unknown): x is string => metinMi(x) && x !== ''
const metinYaDaNull = (x: unknown): x is string | null | undefined => x === null || x === undefined || metinMi(x)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const aday = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x.trim() : null)
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** Bozuk iade satırı bütün sonucu `null` yapar (yarım liste göstermeyiz). `user_id` ve `toplam` buradan çıkmaz (`toplamCoz`). */
export function iadeleriCoz(ham: unknown): readonly Cozulen[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: Cozulen[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.order_id) || !bosDegil(r.status) || !bosDegil(r.requested_at)) return null
    if (!metinMi(r.reason) || !metinYaDaNull(r.description)) return null
    if (!metinYaDaNull(r.approved_at) || !metinYaDaNull(r.processed_at) || !metinYaDaNull(r.completed_at)) return null
    if (!(r.refund_amount === null || r.refund_amount === undefined || sayiMi(r.refund_amount)) || !metinYaDaNull(r.admin_notes) || !metinYaDaNull(r.iade_no) || !metinYaDaNull(r.updated_at)) return null
    sonuc.push({
      id: r.id,
      siparisId: r.order_id,
      durum: r.status,
      neden: r.reason.trim(),
      aciklama: aday(r.description),
      talepTarihi: r.requested_at,
      onayTarihi: aday(r.approved_at),
      islemTarihi: aday(r.processed_at),
      tamamTarihi: aday(r.completed_at),
      tutar: sayiMi(r.refund_amount) ? r.refund_amount : null,
      yoneticiNotu: aday(r.admin_notes),
      iadeNo: aday(r.iade_no),
      guncelleme: aday(r.updated_at),
    })
  }
  return sonuc
}

/** İşlevin pencere sayımı (`count(*) over ()`): ilk satırdan okunur; satır yoksa 0, bozuksa `null`. */
export function toplamCoz(ham: unknown): number | null {
  if (!Array.isArray(ham)) return null
  if (ham.length === 0) return 0
  const ilk: unknown = ham[0]
  return nesneMi(ilk) && sayiMi(ilk.toplam) && ilk.toplam >= ham.length ? ilk.toplam : null
}

export interface SiparisBilgisi {
  no: string
  eposta: string | null
}

/** Sipariş satırı bozuksa `null` (yalnız bu yardımcı bölüm okunamadı olur; iade listesi düşmez). */
export function siparisleriCoz(ham: unknown): ReadonlyMap<string, SiparisBilgisi> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, SiparisBilgisi>()
  for (const s of ham as unknown[]) {
    if (!nesneMi(s) || !bosDegil(s.id) || !bosDegil(s.order_number) || !metinYaDaNull(s.customer_email)) return null
    harita.set(s.id, { no: s.order_number, eposta: aday(s.customer_email) })
  }
  return harita
}

function gruplar(kimlikler: readonly string[]): string[][] {
  const sonuc: string[][] = []
  for (let i = 0; i < kimlikler.length; i += GRUP) sonuc.push(kimlikler.slice(i, i + GRUP))
  return sonuc
}

async function siparisleriOku(supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[]): Promise<ReadonlyMap<string, SiparisBilgisi> | null> {
  const yanitlar = await Promise.all(gruplar(kimlikler).map((g) => supabase.from('venthub_orders').select(SIPARIS_KOLONLARI).eq('tenant_id', kiraciId).in('id', g)))
  const toplam: unknown[] = []
  for (const y of yanitlar) {
    if (y.error || !Array.isArray(y.data)) return null
    toplam.push(...(y.data as unknown[]))
  }
  return siparisleriCoz(toplam)
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`). İade listesi RPC'den gelir (kiracıyı sunucu canlı profilden alır; işlevin kiracı parametresi YOK,
 * imza değişmez); yardımcı sipariş okuması AÇIKÇA `.eq('tenant_id', kiraciId)` ile süzülür (STS-124). Kiracı yoksa HİÇBİR sorgu (RPC dahil) atılmaz ve `yetkisiz` döner.
 */
export async function iadeleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<IadeOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const ana = await supabase.rpc(IADE_RPC, { ...IADE_RPC_ARGUMANLARI })
    if (yetkisizMi(ana.error)) return { durum: 'yetkisiz' }
    if (ana.error) return { durum: 'olculemedi' }
    const iadeler = iadeleriCoz(ana.data)
    const toplam = toplamCoz(ana.data)
    if (iadeler === null || toplam === null) return { durum: 'olculemedi' }
    const kesildi = toplam > IADE_SAYFA_SINIRI
    if (iadeler.length === 0) return { durum: 'tamam', iadeler: [], kesildi: false }

    const siparisler = await siparisleriOku(supabase, kiraciId, [...new Set(iadeler.map((i) => i.siparisId))])
    return {
      durum: 'tamam',
      kesildi,
      iadeler: iadeler.map((i) => {
        const s = siparisler?.get(i.siparisId)
        return { ...i, siparisNo: s?.no ?? null, eposta: s?.eposta ?? null, siparisOkunamadi: siparisler === null }
      }),
    }
  } catch {
    return { durum: 'olculemedi' }
  }
}
