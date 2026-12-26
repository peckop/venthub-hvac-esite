import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { YETKI_ALANLARI } from './roller-okuma'

/**
 * Panel › Kullanıcılar › İşlem günlüğü okuma katmanı (STS-135 PR-B). SALT OKUMA (`admin_audit_log`; yazma, indirme ve CSV yok: KVKK izi tasarımı ayrı iş).
 * Kalıp okuma.ts: ilk parametre oturumlu istemci (kural 2), AÇIK `.eq('tenant_id', kiraciId)` (kural 12; RLS ikinci kat: `tenant_id = jwt_tenant_id() AND is_admin_user()`).
 *
 * KİŞİSEL VERİ KURALI (KVKK): `before` / `after` içinde e-posta, ad, telefon, IP olabilir. Bu veri SİTE SUNUCUSUNA BİLE GELMEZ: sorgu bütün jsonb'yi çekmez,
 * yalnız ROL VE YETKİ alanlarının ayrı ayrı çıkarılmış değerlerini ister (`e_<alan>:before->>alan`, `y_<alan>:after->>alan`; kalıp site-siparisleri/okuma.ts DENETIM_KOLONLARI).
 * Kişisel alan adı listesi (`KISISEL_ALANLAR`) yalnız savunmadır: izinli alan listesiyle KESİŞMEZ (test sabitler). İkinci kat süzgeç ALAN BAŞINA değer kümesidir
 * (rol kodu, UUID, DB alan adı, true/false); kümeye girmeyen değer "gizlendi" olur ve yalnız yetki tablolarında değişim çizilir.
 *
 * Boş sonuç: RLS reddi sessiz boştur (42501 gelmez). Kiracının işlem kaydı gerçekten boş olabileceğinden boş = "kayıt yok" okunur; reddedilmiş oturum bu
 * tablodan ayırt edilemez (rol listesi okumasındaki gibi bir tohum satırı yok). Ekran yalnız firma sahibinindir ve politika koşulu (yönetici + kiracı) o oturum için
 * geçer; hata kodu (42501), ağ ve bozuk yanıt ayrı durumlardır.
 */

/** Prototip: son 30 gün, en çok 200 kayıt (STS-135; `at >= şimdi - 30 gün` SORGUDA, kiracı süzgecinin yanında). */
export const GUNLUK_SINIRI = 200
export const GUNLUK_GUN = 30

/** Ekrana çizilebilen TEK alan kümesi: rol ve yetki alanları. */
export const GUNLUK_ALANLARI = ['role', 'rol', 'rol_id', 'alan', 'g', 'e', 'd', 's'] as const
type GunlukAlani = (typeof GUNLUK_ALANLARI)[number]

/** Asla çizilmeyecek kişisel alan adları (savunma listesi; `GUNLUK_ALANLARI` ile kesişmemesi test edilir). */
export const KISISEL_ALANLAR = ['email', 'eposta', 'e_posta', 'full_name', 'ad', 'name', 'phone', 'telefon', 'ip', 'ip_address', 'adres', 'address'] as const

const TEMEL_KOLONLAR = 'id, at, actor, table_name, row_pk, action'
export const GUNLUK_KOLONLARI = [TEMEL_KOLONLAR, ...GUNLUK_ALANLARI.flatMap((a) => [`e_${a}:before->>${a}`, `y_${a}:after->>${a}`])].join(', ')

/** Değişim METNİ yalnız bu yetki tablolarında çizilir; öteki tablolarda hiçbir değer yazılmaz (satır yine listelenir). */
export const GUNLUK_TABLOLARI = ['user_profiles', 'role_permissions', 'kullanici_rol', 'tenant_roles'] as const

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROL_KODU = /^[a-z][a-z0-9_]{0,39}$/
const TEKNIK_AD = /^[A-Za-z0-9_]{1,64}$/
/** `alan` değerleri: DB `role_permissions_alan_ck` (14) + prototipte olup veride henüz olmayan üç alan. */
const ALAN_DEGERLERI: readonly string[] = [...YETKI_ALANLARI, 'icerik', 'kullanici', 'denetim']

/** ALAN BAŞINA değer kümesi: serbest metin (e-posta, ad, telefon, IP) hiçbir alanın kümesine girmez. */
const DEGER_KURALI: Readonly<Record<GunlukAlani, (v: string) => boolean>> = {
  role: (v) => ROL_KODU.test(v),
  rol: (v) => ROL_KODU.test(v),
  rol_id: (v) => UUID.test(v),
  alan: (v) => ALAN_DEGERLERI.includes(v),
  g: (v) => v === 'true' || v === 'false',
  e: (v) => v === 'true' || v === 'false',
  d: (v) => v === 'true' || v === 'false',
  s: (v) => v === 'true' || v === 'false',
}

/** Değer: kural geçti (metin), yok (null) ya da süzgeç eledi (`gizli`; asıl değer HİÇBİR yere taşınmaz). */
export type GunlukDegeri = string | null | { gizli: true }

export interface GunlukDegisimi {
  alan: GunlukAlani
  eski: GunlukDegeri
  yeni: GunlukDegeri
}

export interface GunlukKaydi {
  id: string
  at: string
  actor: string | null
  /** Teknik ad desenine uymazsa `null` ("—"). */
  tablo: string | null
  /** Yalnız UUID ise; değilse `null`. `satirVar`: ham değer vardı (UUID değilse "—" yazılır). */
  satir: string | null
  satirVar: boolean
  /** Teknik ad desenine uymazsa `null` ("—"). */
  eylem: string | null
  degisimler: readonly GunlukDegisimi[]
}

export type GunlukOkuma = { durum: 'tamam'; kayitlar: readonly GunlukKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinYaDaNull = (x: unknown): x is string | null => x === null || typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

function degerSuz(alan: GunlukAlani, x: unknown): GunlukDegeri {
  if (x === null || x === undefined) return null
  return typeof x === 'string' && DEGER_KURALI[alan](x) ? x : { gizli: true }
}

/** Gizlenen değer asla "aynı" sayılmaz (asıl değerler bilinmez, değişim gizli olarak gösterilir). */
const ayni = (a: GunlukDegeri, b: GunlukDegeri): boolean => (typeof a === 'string' && typeof b === 'string' ? a === b : a === null && b === null)

/**
 * Satırdan YALNIZ yetki tablolarının ve izinli alanların değişimini çıkarır; eski = yeni olanlar düşer. Kuralı geçmeyen değer `gizli` olur
 * (ham değer taşınmaz). İzinli tablo dışında (ya da tablo adı geçersizse) `[]`.
 */
export function degisimleriCikar(r: Record<string, unknown>, tablo: string | null): readonly GunlukDegisimi[] {
  if (tablo === null || !(GUNLUK_TABLOLARI as readonly string[]).includes(tablo)) return []
  const sonuc: GunlukDegisimi[] = []
  for (const alan of GUNLUK_ALANLARI) {
    const eski = degerSuz(alan, r[`e_${alan}`])
    const yeni = degerSuz(alan, r[`y_${alan}`])
    if (eski === null && yeni === null) continue
    if (ayni(eski, yeni)) continue
    sonuc.push({ alan, eski, yeni })
  }
  return sonuc
}

/**
 * Yanıt dizi değilse `null` (ölçülemedi). TEK bozuk satır bütün günlüğü düşürmez: zamanı ya da metni okunamayan alan "—" olur (`at` boş dize → ekranda "—", tablo/eylem `null`, actor `null` = Bilinmiyor),
 * nesne olmayan satır tamamen boş "—" satırıdır, kimliği olmayan satıra sıra numarasından kimlik verilir. Tablo ve eylem adı teknik ad desenine uymazsa
 * `null` ("—"); satır kimliği yalnız UUID ise taşınır.
 */
export function gunluguCoz(ham: unknown): readonly GunlukKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: GunlukKaydi[] = []
  let sira = 0
  for (const r of ham as unknown[]) {
    sira += 1
    if (!nesneMi(r)) {
      sonuc.push({ id: `bozuk-${sira}`, at: '', actor: null, tablo: null, satir: null, satirVar: false, eylem: null, degisimler: [] })
      continue
    }
    const tablo = bosDegil(r.table_name) && TEKNIK_AD.test(r.table_name) ? r.table_name : null
    const eylem = bosDegil(r.action) && TEKNIK_AD.test(r.action) ? r.action : null
    const pk = metinYaDaNull(r.row_pk) && r.row_pk !== '' ? r.row_pk : null
    const actor = metinYaDaNull(r.actor) && r.actor !== '' ? r.actor : null
    sonuc.push({ id: bosDegil(r.id) ? r.id : `bozuk-${sira}`, at: bosDegil(r.at) ? r.at : '', actor, tablo, satir: pk !== null && UUID.test(pk) ? pk : null, satirVar: pk !== null, eylem, degisimler: degisimleriCikar(r, tablo) })
  }
  return sonuc
}

/** En son {GUNLUK_SINIRI} kayıt (yeniden eskiye); bir fazlası istenir, taşarsa `kesildi`. */
export async function gunluguOku(supabase: SupabaseClient<Database>, kiraciId: string | null, simdi: Date = new Date()): Promise<GunlukOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase.from('admin_audit_log').select(GUNLUK_KOLONLARI).eq('tenant_id', kiraciId).gte('at', new Date(simdi.getTime() - GUNLUK_GUN * 86_400_000).toISOString()).order('at', { ascending: false }).limit(GUNLUK_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const kayitlar = gunluguCoz(yanit.data)
    if (kayitlar === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', kesildi: kayitlar.length > GUNLUK_SINIRI, kayitlar: kayitlar.slice(0, GUNLUK_SINIRI) }
  } catch {
    return { durum: 'olculemedi' }
  }
}
