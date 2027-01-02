import { createHash } from 'node:crypto'

import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { PANEL_ROLLERI, type Rol } from '@/lib/yetki/roller'

import { sinyalle } from './sinyal'

/**
 * Sunucu kipi SEÇİLİ satırların dışa aktarması (URN-435; ALT-476 iz yazan yuva kalıbı). Saf karar katmanı (DI'lı, çerezsiz testli); sunucu eylemleri ince kabuktur.
 *  - Yalnız panel rolleri (`PANEL_ROLLERI`, belirteçten); başka rolde, oturumsuzda ya da kiracısız çağrıda HİÇBİR sorgu ve iz atılmaz.
 *  - Kimlik listesi HAM değerdir: dizi, her biri kimlik biçiminde metin, 1..`SECILI_EN_COK`, yinelenenler teke iner. Geçersiz = `gecersiz-secim`, sınır aşımı = `cok-secim`;
 *    ikisinde ne okuma ne iz vardır. Seçim süzgeçle KESİŞTİRİLMEZ (seçili satır süzgeç dışında kalmış olabilir).
 *  - Kayıtlar yalnız çağıranın kiracısından kimlikle okunur (`oku`): başka kiracının kimliği dosyaya GİRMEZ (kimlik bulunamayan sessizce düşer).
 *  - Sıra: okuma → İZ YAZILIR → ancak iz yazıldıysa kayıtlar döner. Okuma başarısızsa iz de kayıt da yoktur; iz yazılamazsa (`iz-yazilamadi`) kayıt yoktur.
 *  - İz satırı: kim (`actor` = çağıranın doğrulanmış kimliği), ne zaman (`at` varsayılanı), kaç satır (`after.satir` = dosyadaki), kaç kimlik seçildi (`after.secili`).
 *    Satır içeriği ve kişisel veri YAZILMAZ. Yazma yolu: oturumlu istemciyle doğrudan INSERT (`admin_audit_log_insert_v2`: kiracı = belirteç kiracısı, canlı yönetici,
 *    actor = auth.uid()); Kullanıcılar ve Teklifler dışa aktarımıyla aynı yol, yeni şema ya da migration gerekmez.
 */

/** Bir seferde dışa aktarılabilen seçili kimlik üst sınırı (sınır aşılırsa istek reddedilir). Sözlükteki `liste.indir-cok-secim` metni bu sayıyı yazar. */
export const SECILI_EN_COK = 10_000
const KIMLIK_KALIBI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Seçili kimlikleri doğrular: geçersizse `null`, sınır aşımında `'cok'`, aksi hâlde küçük harfli, tekilleştirilmiş dizi (giriş sırası korunur). */
export function seciliKimlikleriCoz(ham: unknown): string[] | null | 'cok' {
  if (!Array.isArray(ham) || ham.length === 0) return null
  if (ham.length > SECILI_EN_COK) return 'cok'
  const kume = new Set<string>()
  for (const k of ham as unknown[]) {
    if (typeof k !== 'string' || !KIMLIK_KALIBI.test(k)) return null
    kume.add(k.toLowerCase())
  }
  return [...kume]
}

/** İz için seçili kimlik listesinin sha256 özeti: kimlikler sıralanıp `\n` ile birleştirilir (sıra ve büyük harf etkisiz); kimlik ve kişisel veri izde yazılmaz, hangi kümenin alındığı doğrulanabilir. */
export function seciliOzeti(kimlikler: readonly string[]): string {
  return createHash('sha256').update([...kimlikler].map((k) => k.toLowerCase()).sort().join('\n')).digest('hex')
}

/** Kimlikleri `in (...)` sorgularının adres uzunluğunu aşmayacak parçalara böler (varsayılan 100 uuid ≈ 3,7 KB). */
export function parcala<T>(dizi: readonly T[], boy = 100): T[][] {
  const sonuc: T[][] = []
  for (let i = 0; i < dizi.length; i += boy) sonuc.push(dizi.slice(i, i + boy))
  return sonuc
}

export type SeciliOkuma<T> = { durum: 'tamam'; kayitlar: readonly T[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

export interface SeciliDisaAktarIstegi<T> {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly aktorId: string | null
  /** İstemciden gelen HAM seçili kimlikler. */
  readonly secili: unknown
  /** İz satırının `table_name` değeri ve açıklamadaki liste adı. */
  readonly tablo: string
  readonly liste: string
  /** Kayıtları yalnız `kiraciId` kapsamında ve kimlikle okur; bulunamayan kimlik kayıt vermez. */
  readonly oku: (supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[], sinyal?: AbortSignal) => Promise<SeciliOkuma<T>>
}

export type SeciliHata = 'yetkisiz' | 'okunamadi' | 'iz-yazilamadi' | 'gecersiz-secim' | 'cok-secim' | 'cok-istek'
export type SeciliDisaAktarSonucu<T> = { ok: true; iz: 'yazildi'; kayitlar: readonly T[] } | { ok: false; hata: SeciliHata }

const hata = (kod: SeciliHata): { ok: false; hata: SeciliHata } => ({ ok: false, hata: kod })

/**
 * Ucuz ÖN KONTROL (URN-437): yetki ve seçim biçimi/üst sınırı; hiçbir G/Ç yok. Pahalı eylem sınırından ÖNCE çağrılır ki geçersiz istek kotadan yemesin.
 * Dönen değer `null` ise istek geçerlidir ve temizlenmiş kimlikler `seciliDisaAktar`ta yeniden (aynı sonuçla) çözülür.
 */
export function seciliOnKontrol(istek: Pick<SeciliDisaAktarIstegi<unknown>, 'oturumRolu' | 'kiraciId' | 'aktorId' | 'secili'>): { ok: false; hata: SeciliHata } | null {
  const { oturumRolu, kiraciId, aktorId } = istek
  if (oturumRolu === null || !PANEL_ROLLERI.includes(oturumRolu) || kiraciId === null || aktorId === null) return hata('yetkisiz')
  const kimlikler = seciliKimlikleriCoz(istek.secili)
  if (kimlikler === 'cok') return hata('cok-secim')
  if (kimlikler === null) return hata('gecersiz-secim')
  return null
}

export async function seciliDisaAktar<T>(supabase: SupabaseClient<Database>, istek: SeciliDisaAktarIstegi<T>, sinyal?: AbortSignal): Promise<SeciliDisaAktarSonucu<T>> {
  const { kiraciId, aktorId } = istek
  // Yetki ve kimlikler ilk sorgudan önce doğrulanır: geçersiz ya da çok = ret, ne okuma ne iz.
  const ret = seciliOnKontrol(istek)
  if (ret !== null) return ret
  if (kiraciId === null || aktorId === null) return hata('yetkisiz')
  const kimlikler = seciliKimlikleriCoz(istek.secili)
  if (kimlikler === null || kimlikler === 'cok') return hata('gecersiz-secim')
  let okuma: SeciliOkuma<T>
  try {
    okuma = await istek.oku(supabase, kiraciId, kimlikler, sinyal)
  } catch {
    return hata('okunamadi')
  }
  if (okuma.durum === 'yetkisiz') return hata('yetkisiz')
  if (okuma.durum !== 'tamam') return hata('okunamadi')
  // Hiçbir seçili kimlik bu kiracıda bulunmadıysa "0 satırlık dosya" verilmez (kimlikler eski ya da başka kiracıya ait).
  if (okuma.kayitlar.length === 0) return hata('okunamadi')
  const satir = okuma.kayitlar.length
  // Süre dolduysa (URN-439) iz YAZILMAZ: geç dönen okuma yan etki bırakmaz.
  if (sinyal?.aborted === true) return hata('okunamadi')
  try {
    const iz = await sinyalle(supabase.from('admin_audit_log').insert({
      actor: aktorId,
      tenant_id: kiraciId,
      table_name: istek.tablo,
      row_pk: null,
      action: 'CUSTOM',
      after: { satir, secili: kimlikler.length, ozet: seciliOzeti(kimlikler) },
      comment: `${istek.liste} secili satirlar disa aktarimi: ${satir} satir`,
    }), sinyal)
    if (iz.error) return hata('iz-yazilamadi')
  } catch {
    return hata('iz-yazilamadi')
  }
  return { ok: true, iz: 'yazildi', kayitlar: okuma.kayitlar }
}
