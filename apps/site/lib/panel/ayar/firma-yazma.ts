import type { Database, Json } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { E_BELGE_TURLERI, FIRMA_TURLERI, type FirmaAyari, PARA_BIRIMLERI, type ParaBirimi } from './firma-okuma'

/**
 * Panel › Ayarlar › Firma bilgileri yazma katmanı (TSR-256 PR2; şartname MA-3..MA-8, MM-2, MM-3). Servis kalıbı: ilk parametre oturumlu istemci
 * (kural 2); yönetici anahtarı YOK, modül düzeyinde istemci YOK. Yazma doğrudan `firma_ayar` tablosuna yapılır: ekleme ve değiştirme politikaları
 * yalnız yönetici eylemine (`erp_eylem_k('firma_ayar')`) ve oturumdaki kiracıya izin verir; asıl kapı veritabanıdır, buradaki doğrulama ön denetimdir.
 *
 * GÜVENLİK:
 *  - Kiracı kimliği parametredir ve çağıran onu YALNIZ oturum belirtecinden (`kiraciKimligiOku`) alır; istemci girdisi kiracıyı belirleyemez.
 *    `kiraciId` null ise hiçbir sorgu atılmaz, `yetkisiz` döner.
 *  - Yazılan anahtarlar BEYAZ LİSTEDEDİR: `firma` için düzenlenebilir yirmi anahtar, `genel` için yalnız `para_birimi`. Satırdaki başka anahtarlar
 *    (örn. `belge_banka_hesaplari`, `varsayilan_dil`) okunur ve OLDUĞU GİBİ geri yazılır; bu ekran onlara dokunmaz.
 *  - Hata ayrıntısı (veritabanı mesajı, SQLSTATE metni) ve kiracı kimliği sonuçta ASLA yoktur; yalnız `kod` ve alan adları döner.
 *  - İyimser kilit: istemci okuduğu `firma` satırının `updated_at` HAM metnini (`beklenen`; satır yoksa null) gönderir. Satır bu arada değiştiyse
 *    `eski` döner; kullanıcının girdisi silinmez, sessiz üzerine yazma yoktur. Güncelleme `updated_at` koşuluyla yapılır (okuma ile yazma arası yarış kapanır).
 *  - İki satır tek işlemde yazılamaz (yeni migration yok): önce `firma` (kilitli), sonra yalnız değiştiyse `genel`. `genel` yazılamazsa `firma`
 *    zaten yazılmıştır; sonuçta yeni damga `guncelleme` ile döner ki yeniden deneme yanlışlıkla `eski` çıkmasın.
 */

/** Ekranın düzenlediği değerler (`FirmaAyari`'ndan logo ve banka listesi çıkarılmış hâli; ikisi bu ekranda yazılmaz). */
export type FirmaYazilan = Omit<FirmaAyari, 'logoYolu' | 'belgeBankaHesaplari'>

/** Okunan ayardan düzenlenen değerler (logo ve banka listesi bu ekranda yazılmaz, bu yüzden çıkarılır). */
export function yazilanDegeri(a: FirmaAyari): FirmaYazilan {
  return {
    firmaAdi: a.firmaAdi,
    telefon: a.telefon,
    whatsapp: a.whatsapp,
    eposta: a.eposta,
    calismaSaatleri: a.calismaSaatleri,
    adres: a.adres,
    instagram: a.instagram,
    linkedin: a.linkedin,
    firmaTuru: a.firmaTuru,
    ticaretUnvani: a.ticaretUnvani,
    vkn: a.vkn,
    tckn: a.tckn,
    vergiDairesi: a.vergiDairesi,
    mersisNo: a.mersisNo,
    ticaretSicilNo: a.ticaretSicilNo,
    eBelgeMukellefiyet: a.eBelgeMukellefiyet,
    ozelEntegrator: a.ozelEntegrator,
    gbEtiketi: a.gbEtiketi,
    pkEtiketi: a.pkEtiketi,
    paraBirimi: a.paraBirimi,
    maliYilBasi: a.maliYilBasi,
  }
}

export type FirmaAlanHatasi ='gecersiz' | 'ayni'

export type FirmaYazmaHatasi =
  | { kod: 'dogrulama'; alanlar: Readonly<Record<string, FirmaAlanHatasi>> }
  | { kod: 'eski' }
  | { kod: 'yetkisiz' }
  | { kod: 'kayit-yapilamadi' }
  | { kod: 'ag' }

/** Eylem dönüşü: SABİT şekil. `guncelleme` = yeni `firma` damgası (bir sonraki kaydın `beklenen` değeri). Başarısızlıkta da verilebilir (kısmi yazma). */
export type FirmaYazmaSonucu = { ok: true; guncelleme: string } | { ok: false; hata: FirmaYazmaHatasi; guncelleme?: string }

/** Sunucu eyleminin istemciye verdiği imza (`page.tsx` verir; testte sahtesi verilir). */
export type FirmaKaydetEylemi = (beklenen: string | null, girdi: unknown) => Promise<FirmaYazmaSonucu>

type Ham = Record<string, unknown>

const nesneMi = (x: unknown): x is Ham => typeof x === 'object' && x !== null && !Array.isArray(x)
const hata = (h: FirmaYazmaHatasi, guncelleme?: string): FirmaYazmaSonucu => ({ ok: false, hata: h, ...(guncelleme === undefined ? {} : { guncelleme }) })

const URN_ETIKET = /^urn:mail:[^@\s<>"]{1,100}@[^@\s.<>"]{1,100}(\.[^@\s.<>"]{1,100}){1,5}$/
const HTTPS = /^https:\/\/[^\s<>"]{1,200}$/
const EPOSTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Veritabanı biçim tablosunun düz metin sınırları (migration 20261224170000, `firma_ayar_bicim_gecerli`). */
const UZUNLUK: Readonly<Record<string, number>> = {
  firmaAdi: 200,
  telefon: 40,
  whatsapp: 40,
  eposta: 200,
  calismaSaatleri: 200,
  adres: 500,
  ticaretUnvani: 300,
  vergiDairesi: 120,
  ticaretSicilNo: 60,
  ozelEntegrator: 120,
}

/** Metin alanı → veritabanı anahtarı (yalnız `firma` satırı). */
const ANAHTAR: Readonly<Record<string, string>> = {
  firmaAdi: 'firma_adi',
  telefon: 'telefon',
  whatsapp: 'whatsapp',
  eposta: 'eposta',
  calismaSaatleri: 'calisma_saatleri',
  adres: 'adres',
  instagram: 'instagram',
  linkedin: 'linkedin',
  firmaTuru: 'firma_turu',
  ticaretUnvani: 'ticaret_unvani',
  vkn: 'vkn',
  tckn: 'tckn',
  vergiDairesi: 'vergi_dairesi',
  mersisNo: 'mersis_no',
  ticaretSicilNo: 'ticaret_sicil_no',
  eBelgeMukellefiyet: 'e_belge_mukellefiyet',
  ozelEntegrator: 'ozel_entegrator',
  gbEtiketi: 'gb_etiketi',
  pkEtiketi: 'pk_etiketi',
  maliYilBasi: 'mali_yil_basi',
}

/** Bu ekranın yazdığı `firma` anahtarları (beyaz liste). Satırdaki öteki anahtarlar korunur. */
export const FIRMA_YAZILAN_ANAHTARLAR: readonly string[] = Object.values(ANAHTAR)

const METIN_ALANLARI = [
  'firmaAdi',
  'telefon',
  'whatsapp',
  'eposta',
  'calismaSaatleri',
  'adres',
  'instagram',
  'linkedin',
  'ticaretUnvani',
  'vkn',
  'tckn',
  'vergiDairesi',
  'mersisNo',
  'ticaretSicilNo',
  'ozelEntegrator',
  'gbEtiketi',
  'pkEtiketi',
] as const

/** Her metin alanı için ortak üst sınır: regex'lerden ÖNCE uygulanır (aşırı büyük girdide regex hiç koşmaz). */
const HAM_TAVAN = 600
// Kontrol karakterleri ve yön değiştirme (bidi) karakterleri hiçbir alanda kabul edilmez (belge ve ileti başlığı güvenliği); satır sonu ve sekme yalnız adreste.
const YASAK_KARAKTER = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/
const SATIR_SONU = /[\r\n\t]/

export type FirmaDogrulama = { ok: true; girdi: FirmaYazilan; /** İstemcinin formu açtığı andaki para birimi (iyimser kilit). */ okunanPara: ParaBirimi } | { ok: false; alanlar: Readonly<Record<string, FirmaAlanHatasi>> }

/**
 * Ham girdiyi (istemciden gelen herhangi bir değer) doğrular. Metinler kırpılır. Boş değer "alanı sil" demektir (veritabanı boş metni reddeder,
 * anahtar hiç yazılmaz). Biçim hataları alan alan toplanır (tek turda hepsi). MM-3: posta etiketi gönderici etiketiyle (büyük/küçük harf ayırt etmeden) aynı olamaz.
 * Yalnız e-belge türüne uyan alanlar anlamlıdır; uymayanlar yazılmaz (`yazilacakFirma`).
 */
export function firmaGirdisiniDogrula(ham: unknown): FirmaDogrulama {
  if (!nesneMi(ham)) return { ok: false, alanlar: { form: 'gecersiz' } }
  const alanlar: Record<string, FirmaAlanHatasi> = {}
  const metinler: Record<string, string> = {}
  for (const ad of METIN_ALANLARI) {
    const deger = ham[ad]
    if (typeof deger !== 'string') {
      alanlar[ad] = 'gecersiz'
      continue
    }
    const kirpilmis = deger.trim()
    if (kirpilmis.length > HAM_TAVAN || YASAK_KARAKTER.test(kirpilmis) || (ad !== 'adres' && SATIR_SONU.test(kirpilmis))) {
      alanlar[ad] = 'gecersiz'
      metinler[ad] = ''
      continue
    }
    metinler[ad] = kirpilmis
  }
  const sinir = (ad: string, kural: (d: string) => boolean): void => {
    const d = metinler[ad]
    if (d !== undefined && d !== '' && !kural(d)) alanlar[ad] = 'gecersiz'
  }
  for (const [ad, en] of Object.entries(UZUNLUK)) sinir(ad, (d) => d.length <= en)
  sinir('eposta', (d) => EPOSTA.test(d))
  sinir('instagram', (d) => HTTPS.test(d))
  sinir('linkedin', (d) => HTTPS.test(d))
  sinir('vkn', (d) => /^[0-9]{10}$/.test(d))
  sinir('tckn', (d) => /^[0-9]{11}$/.test(d))
  sinir('mersisNo', (d) => /^[0-9]{16}$/.test(d))
  sinir('gbEtiketi', (d) => URN_ETIKET.test(d))
  sinir('pkEtiketi', (d) => URN_ETIKET.test(d))
  const gb = metinler.gbEtiketi ?? ''
  const pk = metinler.pkEtiketi ?? ''
  if (gb !== '' && pk !== '' && gb.toLowerCase() === pk.toLowerCase() && alanlar.gbEtiketi === undefined && alanlar.pkEtiketi === undefined) alanlar.pkEtiketi = 'ayni'

  const firmaTuru = FIRMA_TURLERI.find((t) => t === ham.firmaTuru)
  if (firmaTuru === undefined) alanlar.firmaTuru = 'gecersiz'
  const eBelgeHam = ham.eBelgeMukellefiyet
  const eBelge = eBelgeHam === null ? null : E_BELGE_TURLERI.find((t) => t === eBelgeHam)
  if (eBelge === undefined) alanlar.eBelgeMukellefiyet = 'gecersiz'
  const para = PARA_BIRIMLERI.find((p) => p === ham.paraBirimi)
  if (para === undefined) alanlar.paraBirimi = 'gecersiz'
  const okunanHam = ham.okunanParaBirimi
  const okunan = okunanHam === undefined ? para : PARA_BIRIMLERI.find((p) => p === okunanHam)
  if (okunan === undefined && okunanHam !== undefined) alanlar.okunanParaBirimi = 'gecersiz'
  const yil = ham.maliYilBasi
  if (typeof yil !== 'number' || !Number.isInteger(yil) || yil < 1 || yil > 12) alanlar.maliYilBasi = 'gecersiz'

  if (Object.keys(alanlar).length > 0 || firmaTuru === undefined || eBelge === undefined || para === undefined || okunan === undefined || typeof yil !== 'number') return { ok: false, alanlar }
  const m = (ad: (typeof METIN_ALANLARI)[number]): string => metinler[ad] ?? ''
  return {
    ok: true,
    okunanPara: okunan,
    girdi: {
      firmaAdi: m('firmaAdi'),
      telefon: m('telefon'),
      whatsapp: m('whatsapp'),
      eposta: m('eposta'),
      calismaSaatleri: m('calismaSaatleri'),
      adres: m('adres'),
      instagram: m('instagram'),
      linkedin: m('linkedin'),
      firmaTuru,
      ticaretUnvani: m('ticaretUnvani'),
      vkn: m('vkn'),
      tckn: m('tckn'),
      vergiDairesi: m('vergiDairesi'),
      mersisNo: m('mersisNo'),
      ticaretSicilNo: m('ticaretSicilNo'),
      eBelgeMukellefiyet: eBelge,
      ozelEntegrator: m('ozelEntegrator'),
      gbEtiketi: m('gbEtiketi'),
      pkEtiketi: m('pkEtiketi'),
      paraBirimi: para,
      maliYilBasi: yil,
    },
  }
}

/**
 * `firma` satırının yeni değeri: mevcut nesnenin bu ekranca yazılmayan anahtarları korunur; yazılan anahtarlar silinip dolu olanlar yeniden konur.
 * e-Belge kuralı: özel entegratör yalnız e-Fatura ya da e-Arşiv'de, GB/PK etiketi yalnız e-Fatura'da yazılır; başka türde bu anahtarlar kaldırılır.
 * Boş metin yazılmaz (anahtar çıkar).
 */
export function yazilacakFirma(mevcut: Ham, girdi: FirmaYazilan): Ham {
  const sonuc: Ham = {}
  for (const [anahtar, deger] of Object.entries(mevcut)) if (!FIRMA_YAZILAN_ANAHTARLAR.includes(anahtar)) sonuc[anahtar] = deger
  const eBelge = girdi.eBelgeMukellefiyet
  const yaz = (ad: keyof FirmaYazilan, deger: string | number | null): void => {
    if (deger === null || deger === '') return
    const anahtar = ANAHTAR[ad]
    if (anahtar !== undefined) sonuc[anahtar] = deger
  }
  for (const ad of METIN_ALANLARI) {
    if (ad === 'ozelEntegrator' && eBelge !== 'efatura' && eBelge !== 'earsiv') continue
    if ((ad === 'gbEtiketi' || ad === 'pkEtiketi') && eBelge !== 'efatura') continue
    yaz(ad, girdi[ad])
  }
  yaz('firmaTuru', girdi.firmaTuru)
  yaz('eBelgeMukellefiyet', eBelge)
  yaz('maliYilBasi', girdi.maliYilBasi)
  return sonuc
}

/** Veritabanı hata kodu → `FirmaYazmaHatasi` (iç ayrım; mesaj dışarı çıkmaz). */
export function firmaHatasiniEsle(kod: string | undefined): FirmaYazmaHatasi {
  switch (kod ?? '') {
    // postgrest-js ağ kopmasında FIRLATMAZ: { error: { code: '' }, status: 0 } döner. Boş kod, zaman aşımı, kilit zaman aşımı ve boyut geçici hatadır.
    case '':
    case '57014':
    case '55P03':
    case '54000':
      return { kod: 'ag' }
    case '42501':
      return { kod: 'yetkisiz' }
    case '23505':
      return { kod: 'eski' }
    case '23514':
      return { kod: 'dogrulama', alanlar: {} }
    default:
      return { kod: 'kayit-yapilamadi' }
  }
}

export interface SatirOkuma {
  deger: Ham
  damga: string
}

export type Okuma = { durum: 'tamam'; satir: SatirOkuma | null } | { durum: 'hata'; hata: FirmaYazmaHatasi }

export async function satirOku(supabase: SupabaseClient<Database>, kiraciId: string, alan: 'firma' | 'genel' | 'magaza'): Promise<Okuma> {
  let yanit
  try {
    yanit = await supabase.from('firma_ayar').select('deger, updated_at').eq('tenant_id', kiraciId).eq('alan', alan).maybeSingle()
  } catch {
    return { durum: 'hata', hata: { kod: 'ag' } }
  }
  if (yanit.error !== null) return { durum: 'hata', hata: firmaHatasiniEsle(yanit.error.code) }
  const veri: unknown = yanit.data
  if (veri === null) return { durum: 'tamam', satir: null }
  if (!nesneMi(veri) || !nesneMi(veri.deger) || typeof veri.updated_at !== 'string' || veri.updated_at === '') return { durum: 'hata', hata: { kod: 'ag' } }
  return { durum: 'tamam', satir: { deger: veri.deger, damga: veri.updated_at } }
}

/** `Json` tipi iddiası tek yerde: değer doğrulanmış düz nesnedir. */
export const jsonCevir = (x: Ham): NonNullable<Json> => JSON.parse(JSON.stringify(x)) as NonNullable<Json>

/** Satırı yazar: var olan satırda `updated_at` koşuluyla güncelleme, yoksa ekleme. Dönen: yeni damga ya da hata. */
export async function satirYaz(
  supabase: SupabaseClient<Database>,
  kiraciId: string,
  alan: 'firma' | 'genel' | 'magaza',
  deger: Ham,
  onceki: SatirOkuma | null,
): Promise<{ ok: true; damga: string } | { ok: false; hata: FirmaYazmaHatasi }> {
  // `updated_at` GÖNDERİLMEZ: `authenticated` rolünün o kolona yazma izni yoktur (insert: tenant_id, alan, deger; update: deger). Damgayı insert'te varsayılan
  // `now()`, update'te `firma_ayar_updated_at_tg` tetiği basar; istemci saatine yazma hakkı verilmez (kilit zayıflar). Dönen damga yoksa hata sayılır.
  try {
    if (onceki === null) {
      const { data, error } = await supabase.from('firma_ayar').insert({ tenant_id: kiraciId, alan, deger: jsonCevir(deger) }).select('updated_at').single()
      if (error !== null) return { ok: false, hata: firmaHatasiniEsle(error.code) }
      return typeof data.updated_at === 'string' && data.updated_at !== '' ? { ok: true, damga: data.updated_at } : { ok: false, hata: { kod: 'ag' } }
    }
    const { data, error } = await supabase
      .from('firma_ayar')
      .update({ deger: jsonCevir(deger) })
      .eq('tenant_id', kiraciId)
      .eq('alan', alan)
      .eq('updated_at', onceki.damga)
      .select('updated_at')
    if (error !== null) return { ok: false, hata: firmaHatasiniEsle(error.code) }
    if (data.length === 0) {
      // Satır değişmiş (eski) ya da güncelleme politikası reddetti: ikisi PostgREST'te aynı görünür; yeniden okuyup ayırırız.
      const yeni = await satirOku(supabase, kiraciId, alan)
      if (yeni.durum === 'hata') return { ok: false, hata: yeni.hata }
      // Satır arada silindiyse de sürüm değişmiştir (eski); yalnız satır duruyor ve damgası aynıysa politika reddetmiştir.
      return { ok: false, hata: yeni.satir === null || yeni.satir.damga !== onceki.damga ? { kod: 'eski' } : { kod: 'yetkisiz' } }
    }
    const damga = data[0]?.updated_at
    return typeof damga === 'string' && damga !== '' ? { ok: true, damga } : { ok: false, hata: { kod: 'ag' } }
  } catch {
    return { ok: false, hata: { kod: 'ag' } }
  }
}

/**
 * Firma bilgilerini kaydeder. `beklenen` istemcinin okuduğu `firma` satırının `updated_at` HAM metni (satır yoktu → null). Değişiklik yoksa
 * (yazılacak değer mevcutla aynı) hiçbir yazma yapılmaz ve mevcut damga döner.
 */
export async function firmaAyariniYaz(supabase: SupabaseClient<Database>, kiraciId: string | null, beklenen: string | null, hamGirdi: unknown): Promise<FirmaYazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  if (beklenen !== null && (typeof beklenen !== 'string' || beklenen === '' || beklenen.length > 40)) return hata({ kod: 'kayit-yapilamadi' })
  const dogru = firmaGirdisiniDogrula(hamGirdi)
  if (!dogru.ok) return hata({ kod: 'dogrulama', alanlar: dogru.alanlar })

  const firmaOkuma = await satirOku(supabase, kiraciId, 'firma')
  if (firmaOkuma.durum === 'hata') return hata(firmaOkuma.hata)
  const mevcutFirma = firmaOkuma.satir
  // Kilit: istemcinin okuduğu sürüm ile bugünkü sürüm aynı olmalı (satır yoksa ikisi de null).
  if ((mevcutFirma?.damga ?? null) !== beklenen) return hata({ kod: 'eski' })

  const genelOkuma = await satirOku(supabase, kiraciId, 'genel')
  if (genelOkuma.durum === 'hata') return hata(genelOkuma.hata)
  const mevcutGenel = genelOkuma.satir

  const yeniFirma = yazilacakFirma(mevcutFirma?.deger ?? {}, dogru.girdi)
  const firmaDegisti = mevcutFirma === null ? Object.keys(yeniFirma).length > 0 : JSON.stringify(sirala(yeniFirma)) !== JSON.stringify(sirala(mevcutFirma.deger))
  // Para birimi (`genel` satırı) kendi damgasını taşımaz: kullanıcı DEĞİŞTİRDİYSE (form açıldığındaki değerden farklı) ve sunucudaki değer o arada
  // başkasınca değiştiyse `eski` döner (sessiz üzerine yazma yok); değiştirmediyse `genel` hiç yazılmaz (başkasının değişikliği ezilmez).
  // Hiç `genel` satırı yokken geçerli para birimi varsayılan TRY'dir. Bu denetim `firma` yazılmadan ÖNCE yapılır (kısmi yazma olmasın).
  const sunucuPara = PARA_BIRIMLERI.find((p) => p === mevcutGenel?.deger.para_birimi) ?? 'TRY'
  const kullaniciParayiDegistirdi = dogru.girdi.paraBirimi !== dogru.okunanPara
  if (kullaniciParayiDegistirdi && sunucuPara !== dogru.okunanPara) return hata({ kod: 'eski' })
  const yeniGenel: Ham = { ...(mevcutGenel?.deger ?? {}), para_birimi: dogru.girdi.paraBirimi }
  const genelDegisti = kullaniciParayiDegistirdi && sunucuPara !== dogru.girdi.paraBirimi

  let damga = mevcutFirma?.damga ?? ''
  if (firmaDegisti) {
    const yazildi = await satirYaz(supabase, kiraciId, 'firma', yeniFirma, mevcutFirma)
    if (!yazildi.ok) return hata(yazildi.hata)
    damga = yazildi.damga
  }
  if (genelDegisti) {
    const yazildi = await satirYaz(supabase, kiraciId, 'genel', yeniGenel, mevcutGenel)
    // `firma` yazılmış olabilir: yeni damga ile döner (yeniden deneme `eski` çıkmaz).
    if (!yazildi.ok) return hata(yazildi.hata, firmaDegisti ? damga : undefined)
  }
  // Satır hiç yoksa ve yazılacak bir şey de yoksa damga boş metindir (istemci bunu "satır yok" sayar).
  return { ok: true, guncelleme: damga }
}

/** Anahtar sırasından bağımsız karşılaştırma için. */
function sirala(x: Ham): Ham {
  return Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
