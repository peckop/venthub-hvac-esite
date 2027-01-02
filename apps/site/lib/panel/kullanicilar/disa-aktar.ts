import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { dosyaAdi } from '@/lib/panel/liste/disa-aktar'
import { sinyalle } from '@/lib/panel/liste/sinyal'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import type { Rol } from '@/lib/yetki/roller'

import { type DisaAktarMetni, kullaniciCsv, kullaniciExcel } from './csv'
import { type KullaniciKaydi, kullanicilariOku } from './okuma'

export type { DisaAktarMetni } from './csv'

/**
 * Kullanıcı listesi dışa aktarımı (STS-126). KVKK: kişisel veri içeren her dışa aktarım `admin_audit_log`'a İZ bırakır ve İZ YAZILAMAZSA DOSYA VERİLMEZ.
 *  - Yalnız firma sahibi (`super_admin`, belirteçten); başka rolde hiçbir sorgu atılmaz.
 *  - Sıra: liste okunur → İZ YAZILIR → ancak iz yazıldıysa dosya üretilip döner. Okuma ya da e-postalar okunamadıysa iz de dosya da yoktur.
 *  - İz satırı: kim (`actor` = çağıranın doğrulanmış kimliği), ne zaman (`at` varsayılanı), kaç satır (`after.satir`). E-posta, ad ya da başka kişisel veri YAZILMAZ.
 *  - Yazma yolu: oturumlu istemciyle doğrudan INSERT. Migration kanıtı: `authenticated`'a tablo INSERT hakkı (20260530220000) ve `admin_audit_log_insert_v2`
 *    politikası (kiracı = belirteç kiracısı, canlı yönetici, actor = auth.uid(); 20261225170000 ile canlı profile bağlı). Canlı veritabanında 25 Aralık 2026'da
 *    salt okuma sorgusuyla ölçüldü: `authenticated`'ın tablo INSERT hakkı ve bu politika VAR. Yine de insert reddedilirse bu işlev `iz-yazilamadi`
 *    döner (kapalı karar, dosya yok).
 * Kolonlar ve biçim `csv.ts`'dedir (Ad, E-posta, Rol, Kayıt tarihi; telefon ve kimlik yok).
 */
export type DisaAktarHatasi = { kod: 'yetkisiz' } | { kod: 'okunamadi' } | { kod: 'iz-yazilamadi' } | { kod: 'gecersiz-suzgec' } | { kod: 'cok-istek' }

/**
 * Ekrandaki süzgeçle dışa aktarma (prototip `liste-kalip.js`: İndir ekrandaki SÜZÜLMÜŞ listeyi verir). İstemci YALNIZ bir süzgeç KODU gönderir; kod burada, sunucuda, bu
 * izinli kümeye karşı doğrulanır. Bilinmeyen kod süzgeçsiz (tüm liste) sayılmaz: İSTEK REDDEDİLİR (`gecersiz-suzgec`), hiçbir sorgu ve iz atılmaz. Her kod bir koşul işlevine
 * bağlıdır; kod kümesinin dışındaki hiçbir değer koşula dönüşemez. `etkin`: hesap kapatma işlevi olmadığından okunan her personel etkindir (Durum sütunuyla aynı kabul).
 */
export const SUZGEC_KODLARI = ['etkin'] as const
export type SuzgecKodu = (typeof SUZGEC_KODLARI)[number]
export const SUZGEC_KOSULLARI: Record<SuzgecKodu, (k: KullaniciKaydi) => boolean> = {
  etkin: () => true,
}
const suzgecKodu = (ham: unknown): ham is SuzgecKodu => typeof ham === 'string' && (SUZGEC_KODLARI as readonly string[]).includes(ham)

export type DisaAktarSonucu = { ok: true; dosyaAdi: string; icerik: string; satir: number; kesildi: boolean } | { ok: false; hata: DisaAktarHatasi }

export interface DisaAktarIstegi {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly aktorId: string | null
  readonly metin: DisaAktarMetni
  readonly dil: ListeDili
  /**
   * `csv` (varsayılan, davranış değişmez) ya da `xlsx` (STS-135). Excel dosyası ikilidir; sunucu eylemi sınırından güvenle geçsin diye `icerik` BASE64 metindir.
   * İz kuralı iki biçimde de aynıdır: önce iz, iz yoksa dosya yok. Excel izinde `after.bicim = 'xlsx'` vardır; CSV izi eskisi gibi yalnız `{ satir }`.
   */
  readonly bicim?: 'csv' | 'xlsx'
  /** Ekrandaki süzgeç KODU (istemciden gelir, ham değer; `SUZGEC_KODLARI`na karşı doğrulanır). `undefined`/`null` = süzgeç yok (tüm liste). */
  readonly suzgec?: string | null | undefined
}

const hata = (kod: DisaAktarHatasi['kod']): DisaAktarSonucu => ({ ok: false, hata: { kod } })

/**
 * UCUZ ön kontrol (URN-438): yetki ve süzgeç kodu. Sorgu ve iz atmaz; oran sınırından ÖNCE çağrılır ki yetkisiz ya da geçersiz istek kotadan yemesin ve kilit almasın.
 * Ret yoksa `null`. `kullaniciDisaAktar` aynı kontrolü yineler (savunma: işlev tek başına çağrılırsa da kapı açık kalmaz).
 */
export function kullaniciOnKontrol(istek: Pick<DisaAktarIstegi, 'oturumRolu' | 'kiraciId' | 'aktorId' | 'suzgec'>): DisaAktarSonucu | null {
  const { oturumRolu, kiraciId, aktorId } = istek
  if (oturumRolu !== ROL_YAZAN || kiraciId === null || aktorId === null) return hata('yetkisiz')
  // Süzgeç kodu yetki kararından SONRA, ilk sorgudan ÖNCE doğrulanır: bilinmeyen kod = ret (süzgeçsiz tüm liste DEĞİL), ne sorgu ne iz.
  const suzgec = istek.suzgec ?? null
  if (suzgec !== null && !suzgecKodu(suzgec)) return hata('gecersiz-suzgec')
  return null
}

export async function kullaniciDisaAktar(supabase: SupabaseClient<Database>, istek: DisaAktarIstegi, sinyal?: AbortSignal): Promise<DisaAktarSonucu> {
  const { kiraciId } = istek
  const on = kullaniciOnKontrol(istek)
  if (on !== null) return on
  if (kiraciId === null) return hata('yetkisiz')
  const suzgec = suzgecKodu(istek.suzgec) ? istek.suzgec : null
  const aktorId = istek.aktorId
  if (aktorId === null) return hata('yetkisiz')
  const okuma = await kullanicilariOku(supabase, kiraciId, sinyal)
  if (okuma.durum === 'yetkisiz') return hata('yetkisiz')
  // E-postası okunamayan liste eksik dosya olurdu: iz de dosya da yok.
  if (okuma.durum !== 'tamam' || okuma.epostaOkunamadi) return hata('okunamadi')
  // Dışa aktarılan küme süzgeçle daralır; iz satırındaki sayı DOSYADAKİ (süzülmüş) satır sayısıdır. İze yalnız süzgeç KODU yazılır (kişisel veri yok).
  const kullanicilar = suzgec === null ? okuma.kullanicilar : okuma.kullanicilar.filter(SUZGEC_KOSULLARI[suzgec])
  const satir = kullanicilar.length
  const excel = istek.bicim === 'xlsx'
  const sonEk = suzgec === null ? {} : { suzgec }
  // Süre dolduysa (URN-439) iz YAZILMAZ: geç dönen okuma yan etki bırakmaz.
  if (sinyal?.aborted === true) return hata('okunamadi')
  try {
    const iz = await sinyalle(supabase.from('admin_audit_log').insert({
      actor: aktorId,
      tenant_id: kiraciId,
      table_name: 'user_profiles',
      row_pk: null,
      action: 'CUSTOM',
      after: excel ? { satir, bicim: 'xlsx', ...sonEk } : { satir, ...sonEk },
      comment: `Kullanici listesi ${excel ? 'Excel' : 'CSV'} disa aktarimi: ${satir} satir`,
    }), sinyal)
    if (iz.error) return hata('iz-yazilamadi')
  } catch {
    return hata('iz-yazilamadi')
  }
  if (excel) {
    const icerik = Buffer.from(kullaniciExcel(kullanicilar, istek.metin, istek.dil)).toString('base64')
    return { ok: true, dosyaAdi: dosyaAdi('kullanicilar', 'xlsx'), icerik, satir, kesildi: okuma.kesildi }
  }
  return { ok: true, dosyaAdi: dosyaAdi('kullanicilar', 'csv'), icerik: kullaniciCsv(kullanicilar, istek.metin, istek.dil), satir, kesildi: okuma.kesildi }
}
