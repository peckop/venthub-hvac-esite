/**
 * Hesabım "Gönderdiğim talepler", SERVİS ayağı (ALT-392, prototip Hesap.dc `talepler`, HT-11 ve HT-12; plan hesap-veri-istekleri §2(b), §7.4).
 *
 * NE YAPAR: müşteri KENDİ gönderdiği teklif ve geri arama taleplerini okur (Gönderdiğim talepler sekmesi ve menü rozeti). YALNIZ OKUMA: bu modülde ekleme,
 * güncelleme ya da silme YOKTUR (talep kaydını yazan uç Edge'dir, `satis_talep` yazımı yalnız service_role). DI (kural 2): ilk parametre `supabase`;
 * yalnız oturum istemcisi, service_role yok.
 *
 * KİMLİK (kural 12): bu işlev kullanıcı kimliği PARAMETRESİ ALMAZ ve RPC'ye kimlik GÖNDERMEZ. `hesap_taleplerim()` parametresiz bir SECURITY DEFINER
 * işlevdir; çağıranı yalnız `auth.uid()` (JWT) belirler (`supabase/migrations/20261224120000_hesap_talepler.sql`). Oturumun varlığı yine de önce
 * sunucuda doğrulanır (`oturumKullanicisi`): oturum yoksa RPC HİÇ çağrılmaz, `oturum_yok` döner. Yanlışlıkla fazladan bir argüman verilse bile
 * (çağıran tipi aşsa) yok sayılır: RPC çağrısı her zaman argümansızdır (testle sabit).
 *
 * SÖZLEŞME: RPC'nin çıktı kolonları SABİTTİR (id, tur, durum, created_at, urun_sayisi, urun_adedi, toplam) ve burada TEK TEK okunur, nesne yayılımı yoktur:
 * RPC bir gün fazla kolon döndürse bile sonuca yalnız sözleşmedeki alanlar girer. e-posta, telefon, ad, ek_not, ihtiyaç metni, ürün satırı ayrıntısı
 * RPC çıktısında zaten yoktur (migration ve `hesap-talepler.test.ts` ölçer); bu sözleşme ikinci katmandır. Kolonlar `database.types.ts` satırına bağlıdır
 * (bağ testtedir: talepler.sozlesme.test.ts).
 *
 * OKUNAMADI ≠ KAYIT YOK: veri yoksa `talepler` boş dizidir (`tamam`, toplam 0); sorgu hatası, ağ hatası ya da bozuk satır `hata` döner (bozuk bir satırı
 * sessizce atlayıp kalanını göstermek eksik listeyi "tam liste" gibi sunardı).
 *
 * ⚠KAPSAM SINIRI (AÇIK): bu okuma yalnız `kullanici_id` dolu taleplere bakar. Kullanıcı kimliğini yazan uç (Edge, PR-B) canlıya çıkana dek ve geçmiş kayıtlar için
 * liste BOŞ dönebilir; talep gönderimi kapalı olduğundan prototip boş metni (`hs.tal-bos`) bugün doğrudur.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { hata, oturumKullanicisi, sorgula, type HesapSonucu } from './ortak'

/** RPC çıktısının sözleşmesi (sıra önemsiz). `database.types.ts` → Functions.hesap_taleplerim.Returns ile aynı küme olmalıdır. */
export const TALEP_OKUNAN_KOLONLAR = ['id', 'tur', 'durum', 'created_at', 'urun_sayisi', 'urun_adedi', 'toplam'] as const

/** Ekranın gördüğü talep. `toplam` satırda DEĞİL, sonuçtadır (`talepleriListele`). */
export interface HesapTalebi {
  id: string
  /** `teklif` | `geri-arama` (DB `satis_talep_tur_ck`); tanınmayan değer ekranda etiketsiz kalır, ham değer yazılmaz. */
  tur: string
  /** `alindi` | `teklif_hazirlaniyor` | `teklif_gonderildi` | `reddedildi` | `kapandi` (DB `satis_talep_durum_ck`). */
  durum: string
  created_at: string
  urun_sayisi: number
  urun_adedi: number
}

const tamSayi = (d: unknown): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0

/** Güvenilmez satırı sözleşmeye çevirir; biçim tutmuyorsa null (çağıran bütün sonucu `veri_hatasi` yapar). */
function talepSatiri(ham: unknown): { talep: HesapTalebi; toplam: number } | null {
  if (ham === null || typeof ham !== 'object') return null
  const { id, tur, durum, created_at, urun_sayisi, urun_adedi, toplam } = ham as Record<string, unknown>
  if (typeof id !== 'string' || id === '' || typeof tur !== 'string' || typeof durum !== 'string' || typeof created_at !== 'string') return null
  if (!tamSayi(urun_sayisi) || !tamSayi(urun_adedi) || !tamSayi(toplam)) return null
  return { talep: { id, tur, durum, created_at, urun_sayisi, urun_adedi }, toplam }
}

/**
 * Kullanıcının talepleri, en yeni önce, en çok 100 satır (sınırı RPC koyar); `toplam` kullanıcının GERÇEK talep sayısıdır (listeden büyük olabilir).
 * Talep yoksa `talepler` boş dizi ve `toplam` 0'dır (hata değil). Parametre YOKTUR: kimlik oturumdan gelir.
 */
export async function talepleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ talepler: HesapTalebi[]; toplam: number }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(supabase.rpc('hesap_taleplerim'))
  if (yanit.tur === 'hata') return yanit
  const ham: unknown = yanit.data ?? []
  if (!Array.isArray(ham)) return hata('veri_hatasi')
  const satirlar = ham.map(talepSatiri)
  const talepler: HesapTalebi[] = []
  let toplam = 0
  for (const s of satirlar) {
    if (s === null) return hata('veri_hatasi')
    talepler.push(s.talep)
    toplam = Math.max(toplam, s.toplam)
  }
  // Sayı listeden küçük olamaz (aynı sorgunun pencere sayımı); küçük gelirse tutarsızlıktır, liste uzunluğu esas alınır.
  return { tur: 'tamam', talepler, toplam: Math.max(toplam, talepler.length) }
}
