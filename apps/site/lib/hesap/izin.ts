/**
 * Hesabım "İletişim izinleri", SERVİS ayağı (ALT-399, prototip HB-41, plan hesap-veri-istekleri §2(f) ve §7.1).
 *
 * NE YAPAR: müşterinin KENDİ iletişim izni (açık rıza) durumunu okur ve verir / geri çeker. Defter yalnız-ekleme bir tablodur (`kullanici_riza`); müşteri tabloya
 * DOĞRUDAN erişemez, her yol üç SECURITY DEFINER işlevdendir: `riza_durumum()` (okuma), `riza_ver()` ve `riza_geri_al()` (yazma). DI (kural 2): ilk parametre `supabase`;
 * yalnız oturum istemcisi, service_role yok.
 *
 * KİMLİK (kural 12): bu modül kullanıcı kimliği PARAMETRESİ ALMAZ ve RPC'lere kimlik GÖNDERMEZ; çağıranı yalnız `auth.uid()` (JWT) belirler
 * (`supabase/migrations/20261224130000_kullanici_riza.sql`). Oturumun varlığı önce sunucuda doğrulanır (`oturumKullanicisi`): oturum yoksa RPC HİÇ çağrılmaz,
 * `oturum_yok` döner. Okuma RPC'si her zaman ARGÜMANSIZDIR; yazma RPC'lerinin argümanları yalnız tür, metin sürümü, metin özeti ve kaynaktır (testle sabit).
 * ZAMAN sunucudadır (`clock_timestamp()`): istemci zaman gönderemez.
 *
 * OKUNAMADI ≠ İZİN YOK: "izin verilmedi" yalnız BAŞARILI bir okumanın sonucudur (o tür için satır yok ya da son kayıt geri çekmedir). Sorgu hatası, ağ hatası, oturum yokluğu
 * ya da bozuk satır `hata` döner; ekran bu durumda izin durumu ÇİZMEZ, "okunamadı" der. Bozuk bir satırı sessizce atlayıp kalanını "tam durum" gibi sunmak da yok.
 *
 * ⚠DÜRÜST SINIR: metin kanıtının (sürüm, özet) doğruluğu yalnız SUNUCU EYLEMİ yolu için sağlanır. RPC oturum çerezi (httpOnly değil) ile doğrudan çağrılırsa kullanıcı KENDİ
 * kaydına sahte sürüm/özet yazabilir; DB onaylı (tür, kaynak, sürüm, özet) listesi tutmaz. Açık kalemler: rıza metnini kullanan gönderen uç özeti bilinen onaylı listeye
 * karşı denetlemeli; saklama/imha ve anonimleştirme ayrı kayıt (migration başlığı "AÇIK KALEMLER").
 * ÖDEME ADIMI ayrı tür değildir: aynı `sepet_hatirlatma` rızasını `kaynak = 'odeme'` ile yazar (ödeme ekranına BAĞLANMADI; izin zaten varsa kutu çizilmez, ck.rz-var).
 *
 * ⚠KAPSAM SINIRI (AÇIK): sepet hatırlatma e-postasını GÖNDEREN akış bu depoda YOKTUR; bu modül yalnız rıza kaydını tutar. Rıza metni ve sürümü MEVZUAT onayına bağlıdır
 * (`izin-metin.ts`: sürüm "taslak" etiketli; MEVZUAT onayı satış açılışı şartıdır, taslak sürümle gönderim yapılmaz).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { hata, oturumKullanicisi, sorgula, type HesapSonucu } from './ortak'

/** Veritabanı `kullanici_riza_tur_ck` kapalı listesi. Yeni tür DB CHECK'ini ve buradaki listeyi birlikte değiştirir. */
export const RIZA_TURLERI = ['sepet_hatirlatma'] as const
export type RizaTuru = (typeof RIZA_TURLERI)[number]

/** Veritabanı `kullanici_riza_kaynak_ck` kapalı listesi: rızanın verildiği yüzey. */
export const RIZA_KAYNAKLARI = ['hesap', 'odeme'] as const
export type RizaKaynagi = (typeof RIZA_KAYNAKLARI)[number]

/** RPC çıktısının sözleşmesi (sıra önemsiz). `database.types.ts` → Functions.riza_durumum.Returns ile aynı küme olmalıdır. */
export const RIZA_OKUNAN_KOLONLAR = ['tur', 'verildi', 'zaman', 'metin_surumu', 'kaynak'] as const

/** Bir türün GÜNCEL durumu. `yok`: bu tür için hiç kayıt yok (başarılı okumada); `geri_alindi`: son kayıt geri çekme. */
export interface RizaDurumu {
  tur: RizaTuru
  durum: 'verildi' | 'geri_alindi' | 'yok'
  /** Son kaydın zamanı (ISO, sunucu `now()`); `yok` iken null. */
  zaman: string | null
}

export const RIZA_OZET_BICIMI = /^[0-9a-f]{64}$/
export const RIZA_SURUM_EN_COK = 60

const turMu = (d: unknown): d is RizaTuru => typeof d === 'string' && (RIZA_TURLERI as readonly string[]).includes(d)
const kaynakMi = (d: unknown): d is RizaKaynagi => typeof d === 'string' && (RIZA_KAYNAKLARI as readonly string[]).includes(d)
const zamanMi = (d: unknown): d is string => typeof d === 'string' && d !== '' && !Number.isNaN(Date.parse(d))

/** Güvenilmez satırı sözleşmeye çevirir. `tanimsiz`: biçim geçerli ama tür bu sürümde bilinmiyor; `null`: biçim bozuk. */
function rizaSatiri(ham: unknown): RizaDurumu | 'tanimsiz' | null {
  if (ham === null || typeof ham !== 'object') return null
  const { tur, verildi, zaman, kaynak } = ham as Record<string, unknown>
  if (typeof tur !== 'string' || typeof verildi !== 'boolean' || !zamanMi(zaman) || !kaynakMi(kaynak)) return null
  if (!turMu(tur)) return 'tanimsiz'
  return { tur, durum: verildi ? 'verildi' : 'geri_alindi', zaman }
}

/** Tek satırlık RPC yanıtı (yazma işlevleri): satır yoksa `yok` (yalnız hiç kaydı olmayan geri çekmede olur). */
function tekDurum(tur: RizaTuru, data: unknown): HesapSonucu<{ izin: RizaDurumu }> {
  if (!Array.isArray(data) || data.length > 1) return hata('veri_hatasi')
  if (data.length === 0) return { tur: 'tamam', izin: { tur, durum: 'yok', zaman: null } }
  const satir = rizaSatiri(data[0])
  if (satir === null || satir === 'tanimsiz' || satir.tur !== tur) return hata('veri_hatasi')
  return { tur: 'tamam', izin: satir }
}

/**
 * Kullanıcının izinleri: BİLİNEN HER TÜR için bir giriş (kayıt yoksa `yok`). Parametre YOKTUR: kimlik oturumdan gelir. Okunamadıysa `hata` (izin "yok" sayılmaz).
 * Tanınmayan bir tür (ileride DB'ye eklenip bu sürümde ekranı olmayan) yok sayılır; biçim bozuksa ya da aynı tür iki kez gelirse bütün sonuç `veri_hatasi`dır.
 */
export async function izinleriOku(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ izinler: RizaDurumu[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(supabase.rpc('riza_durumum'))
  if (yanit.tur === 'hata') return yanit
  const ham: unknown = yanit.data ?? []
  if (!Array.isArray(ham)) return hata('veri_hatasi')
  const bulunan = new Map<RizaTuru, RizaDurumu>()
  for (const h of ham) {
    const satir = rizaSatiri(h)
    if (satir === null) return hata('veri_hatasi')
    if (satir === 'tanimsiz') continue
    if (bulunan.has(satir.tur)) return hata('veri_hatasi')
    bulunan.set(satir.tur, satir)
  }
  return { tur: 'tamam', izinler: RIZA_TURLERI.map((tur) => bulunan.get(tur) ?? { tur, durum: 'yok', zaman: null }) }
}

/** `rizaVer` girdisi: kullanıcı kimliği ve zaman YOKTUR (kimlik `auth.uid()`, zaman sunucu `now()`). */
export interface RizaVerGirdisi {
  tur: RizaTuru
  kaynak: RizaKaynagi
  /** Gösterilen rıza metninin sürümü (1..60 karakter). */
  metinSurumu: string
  /** Gösterilen rıza metninin SHA-256 özeti (64 küçük onaltılık). */
  metinOzeti: string
}

/**
 * Rıza verir. Girdi ağdan gelmez ama yine doğrulanır (tür, kaynak, sürüm, özet biçimi): geçmezse ağa ÇIKILMAZ, oturum bile sorulmaz (`gecersiz_girdi`).
 * Zaten verilmiş rıza için satır EKLENMEZ (idempotent, DB tarafı); dönen değer güncel durumdur.
 */
export async function rizaVer(supabase: SupabaseClient<Database>, girdi: RizaVerGirdisi): Promise<HesapSonucu<{ izin: RizaDurumu }>> {
  const surum = girdi.metinSurumu
  if (!turMu(girdi.tur) || !kaynakMi(girdi.kaynak)) return hata('gecersiz_girdi')
  if (typeof surum !== 'string' || surum.length < 1 || surum.length > RIZA_SURUM_EN_COK) return hata('gecersiz_girdi')
  if (typeof girdi.metinOzeti !== 'string' || !RIZA_OZET_BICIMI.test(girdi.metinOzeti)) return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase.rpc('riza_ver', { p_tur: girdi.tur, p_metin_surumu: surum, p_metin_hash: girdi.metinOzeti, p_kaynak: girdi.kaynak }),
  )
  if (yanit.tur === 'hata') return yanit
  return tekDurum(girdi.tur, yanit.data)
}

/** Rızayı geri çeker (yeni geri çekme satırı; zaten geri çekilmişse ya da hiç verilmemişse satır eklenmez). Argüman yalnız türdür. */
export async function rizaGeriAl(supabase: SupabaseClient<Database>, tur: RizaTuru): Promise<HesapSonucu<{ izin: RizaDurumu }>> {
  if (!turMu(tur)) return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(supabase.rpc('riza_geri_al', { p_tur: tur }))
  if (yanit.tur === 'hata') return yanit
  return tekDurum(tur, yanit.data)
}
