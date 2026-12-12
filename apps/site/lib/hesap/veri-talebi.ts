/**
 * Hesabım KVKK veri talebi, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski karşılığı src/lib/services/dataSubjectRequest.service.ts,
 * yalnız veri sahibinin kendi yüzü).
 *
 * NE YAPAR: müşteri kendi veri talebini açar ve kendi taleplerini (durum, son tarih, sonuç) izler. Talebi ilerletme, sonuçlandırma
 * ve tüm defteri okuma yönetici işidir ve bu modülde YOKTUR. DI (kural 2): ilk parametre `supabase`.
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve burada
 * ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (veri-talebi.sozlesme.test.ts). `select('*')` yok.
 *
 * KİMLİK VE DB KAPISI: INSERT yalnız üç kolon yazar. `p_dsr_insert` politikası `user_id = auth.uid()` ve `applicant_email = JWT
 * e-postası` şartını koyar ve süreç alanlarını (durum, son tarih, sonuç, tamamlanma, kimlik doğrulama damgası, işleyen, saklanan
 * veri notu) DB varsayılanına SABİTLER; istemci bunları yazamaz ve bu servis yazmaya çalışmaz. E-posta ve kimlik ÇAĞIRANDAN
 * değil oturumdan alınır: başkası adına talep açılamaz. E-postası olmayan oturumda (telefonla giriş) DB şartı karşılanamayacağı
 * için yazma denenmez (`yetki_yok`).
 *
 * KİŞİSEL VERİ: bu yüzeyde e-posta ve kimlik dolaşır. Hata sonuçları yalnız `{ tur, kod, sozlukAnahtari }` taşır; ham veritabanı
 * mesajı/ayrıntısı, e-posta ve kimlik sonuca ve konsola ASLA girmez (ortak.ts). Başarı sonucu da başvuranın e-postasını taşımaz.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert } from '@db/database.types'
import { hata, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const VERI_TALEBI_OKUNAN_KOLONLAR = [
  'id',
  'request_type',
  'status',
  'received_at',
  'due_at',
  'completed_at',
  'outcome',
  'retained_data_note',
] as const
/** INSERT yükünün anahtarları: yalnız bunlar; kalan her alan DB varsayılanına sabitlidir. */
export const VERI_TALEBI_YAZILAN_KOLONLAR = ['applicant_email', 'request_type', 'user_id'] as const
/** DB CHECK kısıtının kopyası (data_subject_requests.request_type). */
export const VERI_TALEBI_TURLERI = ['access', 'rectification', 'erasure', 'portability', 'objection', 'restriction'] as const
/** DB CHECK kısıtının kopyası (data_subject_requests.status); ekran durum etiketini buradan eşler. */
export const VERI_TALEBI_DURUMLARI = ['received', 'identity_pending', 'in_progress', 'completed', 'rejected'] as const

export type VeriTalebiTuru = (typeof VERI_TALEBI_TURLERI)[number]
export type HesapVeriTalebi = Pick<Tables<'data_subject_requests'>, (typeof VERI_TALEBI_OKUNAN_KOLONLAR)[number]>

const SECIM = secim(VERI_TALEBI_OKUNAN_KOLONLAR)

function turMu(deger: string): deger is VeriTalebiTuru {
  return (VERI_TALEBI_TURLERI as readonly string[]).includes(deger)
}

/** Kullanıcının kendi talepleri, son tarihe göre artan. Talep yoksa `talepler` boş dizidir (hata değil). */
export async function veriTalepleriniListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ talepler: HesapVeriTalebi[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase.from('data_subject_requests').select(SECIM).eq('user_id', oturum.kullaniciId).order('due_at', { ascending: true }),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', talepler: yanit.data ?? [] }
}

/** Kendi adına talep açar. Tür sözlükte değilse ağa ÇIKILMAZ. Başarı sonucu yalnız okunan kolonları taşır. */
export async function veriTalebiOlustur(supabase: SupabaseClient<Database>, tur: VeriTalebiTuru): Promise<HesapSonucu<{ talep: HesapVeriTalebi }>> {
  if (!turMu(tur)) return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  if (oturum.eposta === null) return hata('yetki_yok')
  const yuk: TablesInsert<'data_subject_requests'> = { applicant_email: oturum.eposta, request_type: tur, user_id: oturum.kullaniciId }
  const eklendi = await sorgula(supabase.from('data_subject_requests').insert(yuk).select(SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  return { tur: 'tamam', talep: eklendi.data }
}
