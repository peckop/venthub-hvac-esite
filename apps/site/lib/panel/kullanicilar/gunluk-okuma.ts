import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Kullanıcılar › İşlem günlüğü okuma katmanı (STS-135 PR-B). SALT OKUMA (`admin_audit_log`; yazma, indirme ve CSV yok: KVKK izi tasarımı ayrı iş).
 * Kalıp okuma.ts: ilk parametre oturumlu istemci (kural 2), AÇIK `.eq('tenant_id', kiraciId)` (kural 12; RLS ikinci kat: `tenant_id = jwt_tenant_id() AND is_admin_user()`).
 *
 * KİŞİSEL VERİ KURALI (KVKK): `before` / `after` içinde e-posta, ad, telefon, IP olabilir. Bu veri SİTE SUNUCUSUNA BİLE GELMEZ: sorgu bütün jsonb'yi çekmez,
 * yalnız ROL VE YETKİ alanlarının ayrı ayrı çıkarılmış değerlerini ister (`e_<alan>:before->>alan`, `y_<alan>:after->>alan`; kalıp site-siparisleri/okuma.ts DENETIM_KOLONLARI).
 * Kişisel alan adı listesi (`KISISEL_ALANLAR`) yalnız savunmadır: izinli alan listesiyle KESİŞMEZ (test sabitler) ve değer biçimi ikinci kat süzgeçtir.
 *
 * Boş sonuç: RLS reddi sessiz boştur (42501 gelmez). Kiracının işlem kaydı gerçekten boş olabileceğinden boş = "kayıt yok" okunur; reddedilmiş oturum bu
 * tablodan ayırt edilemez (rol listesi okumasındaki gibi bir tohum satırı yok). Ekran yalnız firma sahibinindir ve politika koşulu (yönetici + kiracı) o oturum için
 * geçer; hata kodu (42501), ağ ve bozuk yanıt ayrı durumlardır.
 */

export const GUNLUK_SINIRI = 50

/** Ekrana çizilebilen TEK alan kümesi: rol ve yetki alanları. */
export const GUNLUK_ALANLARI = ['role', 'rol', 'rol_id', 'alan', 'g', 'e', 'd', 's'] as const
type GunlukAlani = (typeof GUNLUK_ALANLARI)[number]

/** Asla çizilmeyecek kişisel alan adları (savunma listesi; `GUNLUK_ALANLARI` ile kesişmemesi test edilir). */
export const KISISEL_ALANLAR = ['email', 'eposta', 'e_posta', 'full_name', 'ad', 'name', 'phone', 'telefon', 'ip', 'ip_address', 'adres', 'address'] as const

const TEMEL_KOLONLAR = 'id, at, actor, table_name, row_pk, action'
export const GUNLUK_KOLONLARI = [TEMEL_KOLONLAR, ...GUNLUK_ALANLARI.flatMap((a) => [`e_${a}:before->>${a}`, `y_${a}:after->>${a}`])].join(', ')

/** Rol kodu, kimlik, alan adı ya da mantıksal değer biçimi; e-posta, ad, telefon, IP bu desene UYMAZ. */
const DEGER_DESENI = /^[A-Za-z0-9_-]{1,40}$/

export interface GunlukDegisimi {
  alan: GunlukAlani
  eski: string | null
  yeni: string | null
}

export interface GunlukKaydi {
  id: string
  at: string
  actor: string | null
  tablo: string
  satir: string | null
  eylem: string
  degisimler: readonly GunlukDegisimi[]
}

export type GunlukOkuma = { durum: 'tamam'; kayitlar: readonly GunlukKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinYaDaNull = (x: unknown): x is string | null => x === null || typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Değer biçime uymazsa (kişisel veri ya da beklenmedik biçim) `null`: o yarım değişim çizilmez. */
function degerSuz(x: unknown): string | null {
  return typeof x === 'string' && DEGER_DESENI.test(x) ? x : null
}

/** Satırdan YALNIZ izinli alanların değişimini çıkarır; eski = yeni olanlar ve biçime uymayanlar düşer. */
export function degisimleriCikar(r: Record<string, unknown>): readonly GunlukDegisimi[] {
  const sonuc: GunlukDegisimi[] = []
  for (const alan of GUNLUK_ALANLARI) {
    const eski = degerSuz(r[`e_${alan}`])
    const yeni = degerSuz(r[`y_${alan}`])
    if (eski === null && yeni === null) continue
    if (eski === yeni) continue
    sonuc.push({ alan, eski, yeni })
  }
  return sonuc
}

/** Bozuk satır bütün sonucu `null` yapar. */
export function gunluguCoz(ham: unknown): readonly GunlukKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: GunlukKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.at) || !bosDegil(r.table_name) || !bosDegil(r.action) || !metinYaDaNull(r.actor) || !metinYaDaNull(r.row_pk)) return null
    sonuc.push({ id: r.id, at: r.at, actor: r.actor === '' ? null : r.actor, tablo: r.table_name, satir: r.row_pk === '' ? null : r.row_pk, eylem: r.action, degisimler: degisimleriCikar(r) })
  }
  return sonuc
}

/** En son {GUNLUK_SINIRI} kayıt (yeniden eskiye); bir fazlası istenir, taşarsa `kesildi`. */
export async function gunluguOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<GunlukOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase.from('admin_audit_log').select(GUNLUK_KOLONLARI).eq('tenant_id', kiraciId).order('at', { ascending: false }).limit(GUNLUK_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const kayitlar = gunluguCoz(yanit.data)
    if (kayitlar === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', kesildi: kayitlar.length > GUNLUK_SINIRI, kayitlar: kayitlar.slice(0, GUNLUK_SINIRI) }
  } catch {
    return { durum: 'olculemedi' }
  }
}
