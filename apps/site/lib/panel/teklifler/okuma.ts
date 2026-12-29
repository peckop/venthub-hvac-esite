import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { belgeToplami } from '@/components/ds/belge/hesap'
import type { BelgeKalemi } from '@/components/ds/belge/tipler'

import { durumCoz, type UiDurum } from './durum'

/**
 * Panel › Satış › Teklifler okuma katmanı (STS-141). SALT OKUMA. Kalıp kullanicilar/okuma.ts: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı
 * yok, AÇIK `.eq('tenant_id', kiraciId)` (kural 12; RLS ikinci kat: `tenant_id = jwt_tenant_id()` ve yönetici ya da kendi teklifi). Kiracı yoksa sorgu
 * ATILMAZ ve `yetkisiz` döner. "Kayıt yok" (`tamam`, boş liste), "yetkisiz" (42501) ve "okunamadı" (ağ, bozuk yanıt) AYRI durumlardır.
 *
 * Tek dar sorgu: teklif satırları ve kalemleri birlikte (`venthub_quote_items(...)` gömülü). Kolon listesi açıktır, `select('*')` yok. İletişim e-postası ve
 * telefonu HİÇ seçilmez (ekran göstermez, CSV'ye girmez): kişisel veri olarak yalnız müşteri adı (`contact_name`) site sunucusuna gelir.
 * Eski sürümler (`superseded`) listede çizilmez ("her teklif tek satır, son revizyon"), sorguda elenir.
 *
 * Tutar (OPS kararı 1): KDV DAHİL genel toplam, belge ekranının kullandığı AYNI işlevle (`belgeToplami`) kalemlerin `line_total` ve `tax_rate` değerinden
 * hesaplanır; ikinci bir formül yoktur. Bir kalemde fiyat ya da oran yoksa (ya da hiç kalem yoksa) tutar `null` ("—"). KDV hariç tutar `total_amount`'tur.
 */

export const TEKLIF_SAYFA_SINIRI = 200

export const KALEM_KOLONLARI = 'product_name, qty, line_total, tax_rate'
/** Seçilen kolonlar: yalnız ekranın gösterdikleri. Test bu dizgeyi sabitler (e-posta ve telefon yok). */
export const TEKLIF_KOLONLARI = `id, quote_no, revision_no, status, source, contact_name, currency, total_amount, valid_until, sent_at, created_at, updated_at, converted_order_id, sales_project_id, venthub_quote_items(${KALEM_KOLONLARI})`

export interface TeklifKalemi {
  ad: string
  adet: number
  /** Satır tutarı (KDV hariç); yoksa `null`. */
  tutar: number | null
}

/** Maliyet yetkisi gerektiren alanlar. `tutar`: toplam maliyet (KDV hariç); `kar`: kâr oranı (yüzde). Yoksa `null`. */
export interface TeklifMaliyeti {
  tutar: number | null
  kar: number | null
}

/** Kâr oranı (yüzde); maliyet nesnesi yoksa (yetkisiz) ya da veri yoksa `null`. */
export const karOrani = (t: Pick<TeklifKaydi, 'maliyet'>): number | null => t.maliyet?.kar ?? null

export interface TeklifKaydi {
  id: string
  /** Yayımda tetikte üretilir; taslakta `null`. */
  no: string | null
  revizyon: number
  durum: UiDurum
  kaynak: string
  /** Müşteri adı (`contact_name`); boş olabilir. */
  musteri: string
  /** ISO para kodu; yoksa `null`. */
  para: string | null
  /** KDV hariç (`total_amount`); yoksa `null` ("—"). */
  vergisiz: number | null
  /** KDV dahil genel toplam (kalemlerden); hesaplanamıyorsa `null` ("—"). */
  genel: number | null
  /** `YYYY-MM-DD`. */
  gecerlilik: string | null
  /** ISO zaman; gönderilmediyse `null`. */
  gonderim: string | null
  olusturma: string
  /**
   * Kaydın SON GÜNCELLEME zamanı (`updated_at`, salt okuma). Sütun başlığındaki "en eski n gün" için "bu durumda kaç gündür" yerine kullanılır: canlıda durum geçmişi okunmuyor,
   * `updated_at` her satır değişikliğinde (durum dışı da) ilerler, bu yüzden hesaplanan gün sayısı gerçek "bu durumda kaç gündür" değerinin ALT sınırıdır (gerçek bekleme bundan kısa olamaz, uzun olabilir).
   * Okumada yoksa alan hiç verilmez; sayım `olusturma`ya düşer (prototip `b.olustu` yedeği).
   */
  guncelleme?: string
  siparisBagli: boolean
  /** Satış projesine bağlı mı (proje adı tablosu henüz yok: ekran adı yazmaz). */
  projeBagli: boolean
  kalemler: readonly TeklifKalemi[]
  /**
   * MALİYET YETKİSİ değerleri TEK nesnede toplanır (kolon eklenince yeni maliyet alanı buraya girer, süzgeç değişmez). Okuma bu dilimde maliyet kolonu okumaz:
   * yetkili rolde alanlar `null`'dır; YETKİSİZ rolde nesnenin kendisi `null`'dır (`yetkiyeGoreSuz` nesneyi bütün olarak siler: istemci prop'una hiçbir maliyet alanı girmez).
   */
  maliyet: TeklifMaliyeti | null
  /**
   * Sorumlu kişi (STS-154, `venthub_quote_assignments`): atama yoksa ya da sorumlu okunamadıysa `null` ("–"). `ad`: `user_profiles.full_name` (e-posta okunmaz), boşsa "–".
   * `ben`: atanan kullanıcı kimliği = oturum kullanıcısı kimliği (ad karşılaştırması değil).
   */
  sorumlu: { ad: string; ben: boolean } | null
}

/** `maliyetYetkisi`: kâr/maliyet değerini görebilen rol mü (sunucuda belirteçten hesaplanır; sütun, özet ve ray bloğu buna bağlıdır). */
export type TeklifOkuma =
  | {
      durum: 'tamam'
      teklifler: readonly TeklifKaydi[]
      kesildi: boolean
      maliyetYetkisi: boolean
      /** STS-154: sorumlu okuması düştü (liste yine gelir, sorumlu hep `null`). "Benim" sayısı ve CSV'si bu durumda "0" gibi gösterilmez; yalnız düşünce vardır. */
      sorumluOkunamadi?: true
    }
  | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/**
 * Yetki süzgeci (SUNUCUDA, istemciye gitmeden önce): maliyet yetkisi olmayan rolde kâr değeri kayıttan SİLİNİR. Sonuç istemci bileşenine
 * prop olarak geçtiği için sızıntı burada kapanır; ekran yalnızca gizlemez, değer o rolün tarayıcısına hiç ulaşmaz.
 */
export function yetkiyeGoreSuz(teklifler: readonly TeklifKaydi[], maliyetYetkisi: boolean): readonly TeklifKaydi[] {
  return maliyetYetkisi ? teklifler : teklifler.map((t) => (t.maliyet === null ? t : { ...t, maliyet: null }))
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinYaDaNull = (x: unknown): x is string | null => x === null || typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const GUN = /^\d{4}-\d{2}-\d{2}/

/** Sayı ya da sayı metni → sonlu sayı; `null` ve boş `null`; başka her şey `undefined` (bozuk). */
function sayiOku(x: unknown): number | null | undefined {
  if (x === null) return null
  if (typeof x === 'number') return Number.isFinite(x) ? x : undefined
  if (typeof x === 'string' && x.trim() !== '') {
    const n = Number(x)
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}

/** Kalemlerden KDV dahil genel toplam (TL). Eksik fiyat ya da oran, kalem yokluğu ya da geçersiz sayı `null`. Tek hesap `belgeToplami`'dır. */
export function kdvDahilGenel(kalemler: readonly TeklifKalemi[], oranlar: readonly (number | null)[]): number | null {
  if (kalemler.length === 0 || kalemler.length !== oranlar.length) return null
  const satirlar: BelgeKalemi[] = []
  for (const [i, k] of kalemler.entries()) {
    const oran = oranlar[i] ?? null
    if (k.tutar === null || oran === null) return null
    satirlar.push({ ad: k.ad, miktar: 1, fiyat: k.tutar, kdv: oran })
  }
  const genel = belgeToplami(satirlar).genel
  return Number.isFinite(genel) ? genel / 100 : null
}

function kalemleriCoz(ham: unknown): { kalemler: TeklifKalemi[]; oranlar: (number | null)[] } | null {
  if (!Array.isArray(ham)) return null
  const kalemler: TeklifKalemi[] = []
  const oranlar: (number | null)[] = []
  for (const k of ham as unknown[]) {
    if (!nesneMi(k)) return null
    const adHam = k.product_name
    if (adHam !== null && adHam !== undefined && typeof adHam !== 'string') return null
    const ad = typeof adHam === 'string' && adHam.trim() !== '' ? adHam : '—'
    const adet = sayiOku(k.qty)
    const tutar = sayiOku(k.line_total)
    const oran = sayiOku(k.tax_rate)
    if (adet === undefined || adet === null || tutar === undefined || oran === undefined) return null
    kalemler.push({ ad, adet, tutar })
    oranlar.push(oran)
  }
  return { kalemler, oranlar }
}

/**
 * Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). Tanınmayan durum da bozuk sayılır: durum kümesi şartnamede kapalıdır, bilinmeyen değer
 * yanlış rozet ve yanlış sayaç üretirdi. Müşterinin yazabildiği metin alanları (kalem adı) ise listeyi düşürmez: boş ad "—" çizilir.
 */
export function teklifleriCoz(ham: unknown): readonly TeklifKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: TeklifKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    const durum = durumCoz(r.status)
    const revizyon = sayiOku(r.revision_no)
    const vergisiz = sayiOku(r.total_amount)
    if (
      !bosDegil(r.id) ||
      durum === null ||
      !bosDegil(r.source) ||
      !bosDegil(r.created_at) ||
      typeof r.contact_name !== 'string' ||
      !metinYaDaNull(r.quote_no) ||
      !metinYaDaNull(r.currency) ||
      !metinYaDaNull(r.valid_until) ||
      !metinYaDaNull(r.sent_at) ||
      !metinYaDaNull(r.converted_order_id) ||
      !metinYaDaNull(r.sales_project_id) ||
      revizyon === undefined ||
      revizyon === null ||
      vergisiz === undefined
    )
      return null
    const kalemler = kalemleriCoz(r.venthub_quote_items)
    if (kalemler === null) return null
    const gecerlilik = r.valid_until !== null && GUN.test(r.valid_until) ? r.valid_until.slice(0, 10) : null
    sonuc.push({
      id: r.id,
      no: r.quote_no === null || r.quote_no === '' ? null : r.quote_no,
      revizyon,
      durum,
      kaynak: r.source,
      musteri: r.contact_name.trim(),
      para: r.currency === null || r.currency === '' ? null : r.currency,
      vergisiz,
      genel: kdvDahilGenel(kalemler.kalemler, kalemler.oranlar),
      gecerlilik,
      gonderim: r.sent_at === null || r.sent_at === '' ? null : r.sent_at,
      olusturma: r.created_at,
      ...(bosDegil(r.updated_at) ? { guncelleme: r.updated_at } : {}),
      siparisBagli: r.converted_order_id !== null && r.converted_order_id !== '',
      projeBagli: r.sales_project_id !== null && r.sales_project_id !== '',
      kalemler: kalemler.kalemler,
      maliyet: { tutar: null, kar: null },
      sorumlu: null,
    })
  }
  return sonuc
}

export const SORUMLU_YOK_AD = '–'

/**
 * Sorumlu okuması (STS-154): iki ek sorgu, ikisi de AÇIK `.eq('tenant_id', kiraciId)` ile (RLS ikinci kat). Atama satırları sayfadaki teklif kimlikleriyle sınırlıdır (en çok sayfa sınırı);
 * sorumlu adları yalnız `full_name`'dir (e-posta okunmaz, `admin_list_all_users` kullanılmaz). HERHANGİ BİR hata (yetki, ağ, bozuk yanıt) listeyi DÜŞÜRMEZ: dönen harita boştur,
 * sorumlu `null` ("–") görünür ve `okunamadi: true` döner ("Benim" sayısı ve "Benim" CSV'si bunu "0" ya da boş dosya gibi göstermesin). Adlar adımı düşerse atama satırları tek başına
 * çizilmez: yarım bilgi göstermek yerine hepsi "–" kalır. Atama satırı HİÇ dönmediyse `erp_yetki_alan_k('teklif','gor')` ile sorulur: yetki yoksa ya da sorgu düşerse `okunamadi` (RLS sessiz 0 satırı "atama yok" sanılmaz).
 * ⚠ Atama tablosunu ERP teklif alanı `gor` yetkisi (sales dahil) okur ama `user_profiles` SELECT politikası yalnız kendi satırı + yönetici verir:
 * yönetici olmayan personelde başka kişilerin adı gelmez (`ad === undefined` → sorumlu "–", `okunamadi` false). Panel kapısı bugün yalnız admin/super_admin'e açıktır (roller.ts PANEL_ROLLERI), bu yüzden
 * görünür bozukluk yok; sales'e panel açılırken ad okuması için ayrı çözüm (DEFINER okuma işlevi ya da politika) GEREKİR. Kimlik listeleri `SORUMLU_PARCA` büyüklüğünde parçalanır (tek GET adresinde 200 kimlik yok).
 */
export const SORUMLU_PARCA = 100
const parcala = <T>(liste: readonly T[], boyut: number): T[][] => Array.from({ length: Math.ceil(liste.length / boyut) }, (_, i) => liste.slice(i * boyut, (i + 1) * boyut))

export interface SorumluOkumasi {
  readonly harita: ReadonlyMap<string, { ad: string; ben: boolean }>
  /** Atama ya da ad okuması düştü (yetki, ağ, bozuk yanıt): harita boştur ve "atama yok" ile karıştırılmamalıdır. */
  readonly okunamadi: boolean
}

export async function sorumlulariOku(supabase: SupabaseClient<Database>, kiraciId: string, teklifKimlikleri: readonly string[], benimId: string | null): Promise<SorumluOkumasi> {
  const bos: SorumluOkumasi = { harita: new Map<string, { ad: string; ben: boolean }>(), okunamadi: false }
  const dustu: SorumluOkumasi = { harita: bos.harita, okunamadi: true }
  if (teklifKimlikleri.length === 0) return bos
  try {
    const eslesme = new Map<string, string>()
    for (const parca of parcala(teklifKimlikleri, SORUMLU_PARCA)) {
      const atamalar = await supabase.from('venthub_quote_assignments').select('quote_id, user_id').eq('tenant_id', kiraciId).in('quote_id', parca)
      if (atamalar.error || !Array.isArray(atamalar.data)) return dustu
      for (const a of atamalar.data as unknown[]) {
        if (!nesneMi(a) || !bosDegil(a.quote_id) || !metinYaDaNull(a.user_id)) return dustu
        if (a.user_id !== null && a.user_id !== '') eslesme.set(a.quote_id, a.user_id)
      }
    }
    if (eslesme.size === 0) {
      // Sıfır satır iki şey demek olabilir: gerçekten atama yok YA DA RLS satırları gizledi (teklif alanında 'gor' yok). İkincisinde "atama yok" gibi görünmesin: okunamadı.
      const yetki = await supabase.rpc('erp_yetki_alan_k', { p_alan: 'teklif', p_eylem: 'gor' })
      return !yetki.error && yetki.data === true ? bos : dustu
    }
    const adHaritasi = new Map<string, string>()
    for (const parca of parcala([...new Set(eslesme.values())], SORUMLU_PARCA)) {
      const adlar = await supabase.from('user_profiles').select('id, full_name').eq('tenant_id', kiraciId).in('id', parca)
      if (adlar.error || !Array.isArray(adlar.data)) return dustu
      for (const p of adlar.data as unknown[]) {
        if (!nesneMi(p) || !bosDegil(p.id) || !metinYaDaNull(p.full_name)) return dustu
        adHaritasi.set(p.id, (p.full_name ?? '').trim())
      }
    }
    const sonuc = new Map<string, { ad: string; ben: boolean }>()
    for (const [teklif, kullanici] of eslesme) {
      const ad = adHaritasi.get(kullanici)
      // Profil satırı yoksa (silinmiş ya da başka kiracı) sorumlu gösterilmez: uydurma ad yok.
      if (ad === undefined) continue
      sonuc.set(teklif, { ad: ad === '' ? SORUMLU_YOK_AD : ad, ben: benimId !== null && kullanici === benimId })
    }
    return { harita: sonuc, okunamadi: false }
  } catch {
    return dustu
  }
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir ve sorguda AÇIKÇA `.eq('tenant_id', kiraciId)` ile süzülür; kiracı yoksa sorgu ATILMAZ.
 * En yeni {TEKLIF_SAYFA_SINIRI} teklif (bir fazlası istenir, taşarsa `kesildi`). Ayrıntı ve hata metni log'a yazılmaz.
 */
export async function teklifleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, maliyetYetkisi = false, benimId: string | null = null): Promise<TeklifOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase
      .from('venthub_quotes')
      .select(TEKLIF_KOLONLARI)
      .eq('tenant_id', kiraciId)
      .neq('status', 'superseded')
      .order('created_at', { ascending: false })
      .limit(TEKLIF_SAYFA_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const teklifler = teklifleriCoz(yanit.data)
    if (teklifler === null) return { durum: 'olculemedi' }
    const sayfa = teklifler.slice(0, TEKLIF_SAYFA_SINIRI)
    // Oturum kimliği yoksa sorumlu OKUNMAZ ("ben" hesaplanamaz; ek sorgu da atılmaz): sayfa her zaman kimlik verir, CSV yalnız "Benim" süzgecinde verir.
    const sorumlular = benimId === null ? null : await sorumlulariOku(supabase, kiraciId, sayfa.map((t) => t.id), benimId)
    const sorumluyla = sorumlular === null || sorumlular.harita.size === 0 ? sayfa : sayfa.map((t) => ({ ...t, sorumlu: sorumlular.harita.get(t.id) ?? null }))
    return {
      durum: 'tamam',
      kesildi: teklifler.length > TEKLIF_SAYFA_SINIRI,
      teklifler: yetkiyeGoreSuz(sorumluyla, maliyetYetkisi),
      maliyetYetkisi,
      ...(sorumlular?.okunamadi === true ? { sorumluOkunamadi: true as const } : {}),
    }
  } catch {
    return { durum: 'olculemedi' }
  }
}
