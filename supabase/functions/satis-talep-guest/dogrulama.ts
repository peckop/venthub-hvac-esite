// SİTEDEN GELEN TALEP — GÖVDE DOĞRULAMASI (STS-46 PR-B). SAF modül: Deno/ağ/içe aktarma YOK, vitest'ten ve
// kök `src` testlerinden içe aktarılır (kök `tsc` bu dosyayı da görür: `.ts` uzantılı içe aktarma burada yasak).
//
// NİÇİN BURADA: uç `service_role` ile yazar ve RLS'i ATLAR; istemciye güvenilmez. Her alan uçta doğrulanır ve sınırlar
// `public.satis_talep` CHECK kısıtlarıyla AYNIDIR (20261222100000_sts46_satis_talep.sql). Uygulama sıkı, tablo gevşek
// kalabilir ama tersi olmaz: bu modülün geçirdiği hiçbir değer tabloda CHECK'e takılmamalıdır (kanıt: sts46-satis-talep-uc
// bekçisi + gerçek CHECK'e koşulan ortak örnek kümesi).
//
// TEL BİÇİMİ (uç gövdesi; PR-D istemcisi bunu üretecek, o güne dek uç tek taraflı tanımlıdır):
//   { tur: 'teklif'|'geri-arama', yol?: 'a'|'b',
//     iletisim: { ad, eposta?, telefon?, firma?, rol? }, donusKanallari?: string[],
//     il?, sektorler?: string[], projeDurumu?, zaman?, projeAdi?, not?, muadil?, montaj?, siklik?, ihtiyac?,
//     teknik?: { debi?, basinc?, ses? }, urunler?: [{ sku, adet, not?, secimBaglami? }],
//     kvkkOnay: true, kvkkAydinlatmaSurumu: string, website?: honeypot,
//     pazarlamaIzni?: boolean (yalnız `true` izin sayılır), pazarlamaIzniMetinSurumu?: string, pazarlamaIzniDil?: 'tr'|'en' }
// Ürün ADI istemciden ALINMAZ (sunucu katalogdan çözer; kimlik avı rölesi bulgusu, quote-request-guest ile aynı gerekçe).

/** apps/site/lib/teklif/form/veri.ts ILLER ile AYNI küme (eşitliği sts46-satis-talep-uc bekçisi ölçer). */
export const ILLER: readonly string[] = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın',
  'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce',
  'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
  'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kilis', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya',
  'Kütahya', 'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun',
  'Şanlıurfa', 'Siirt', 'Sinop', 'Şırnak', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
]

/** apps/site/lib/teklif/form/veri.ts SEKTORLER[].id ile AYNI küme ve sıra. */
export const SEKTORLER: readonly string[] = [
  'konut', 'otel', 'restoran', 'kafe', 'ofis', 'avm-magaza', 'hastane-saglik', 'okul-egitim', 'fabrika-uretim', 'depo-lojistik', 'otopark',
  'spor-havuz', 'laboratuvar', 'tarim-hayvancilik', 'diger',
]

/** apps/site/lib/teklif/form/form-durumu.ts: ROLLER ve birleşim türleri ile AYNI kümeler. */
export const ROLLER: readonly string[] = ['yapi-sahibi-son-kullanici', 'mekanik-muteahhit', 'proje-danismanlik-firmasi', 'bayi-satici', 'tesis-bina-yonetimi', 'diger']
export const PROJE_DURUMLARI: readonly string[] = ['var', 'degisiklik', 'yok']
export const ZAMANLAR: readonly string[] = ['hemen', '1ay', '3ay', 'belirsiz']
export const KANALLAR: readonly string[] = ['eposta', 'telefon', 'whatsapp']
export const EVET_HAYIR: readonly string[] = ['evet', 'hayir']
export const SES_SINIRLARI: readonly string[] = ['cok-sessiz', 'normal', 'onemsiz', 'bilmiyorum']
export const SIKLIKLAR: readonly string[] = ['tek', 'duzenli']

/**
 * Ticari ileti izni metninin YAYIMLANMIŞ sürümleri (YYYY-MM-DD). İzin metni değişince site sabiti (`PAZARLAMA_IZNI_METIN_SURUMU`)
 * ve buradaki liste birlikte artar; eşitlik site tarafındaki sözleşme testinde ölçülür. Listede olmayan sürümle gelen izin
 * SESSİZCE düşürülmez, talep reddedilir (`pazarlama_izni_gecersiz`): kanıt tablosuna bilinmeyen metne ait onay yazılmaz.
 */
export const YAYIMLANMIS_IZIN_SURUMLERI: readonly string[] = ['2026-12-24']
export const IZIN_DILLERI: readonly string[] = ['tr', 'en']

export type TalepTuru = 'teklif' | 'geri-arama'

export interface UrunSatiri {
  sku: string
  adet: number
  not: string | null
  secimBaglami: Record<string, unknown> | null
}

export interface TalepVerisi {
  tur: TalepTuru
  yol: 'a' | 'b' | null
  ad: string
  eposta: string | null
  telefon: string | null
  firma: string | null
  rol: string | null
  donusKanallari: string[]
  il: string | null
  sektorler: string[]
  projeDurumu: string | null
  zaman: string | null
  projeAdi: string | null
  ekNot: string | null
  muadil: string | null
  montaj: string | null
  siklik: string | null
  ihtiyac: string | null
  teknik: { debi?: string; basinc?: string; ses?: string } | null
  urunler: UrunSatiri[]
  kvkkSurum: string
  /** Ticari ileti izni: yalnız gövdede boolean `true` ise true. */
  pazarlamaIzni: boolean
  /** Yalnız izin true iken dolu (yayımlanmış sürüm listesinden); izin yoksa null ve YAZILMAZ. */
  pazarlamaIzniMetinSurumu: string | null
  /** Yalnız izin true iken dolu ('tr' | 'en'); izin yoksa null ve YAZILMAZ. */
  pazarlamaIzniDil: 'tr' | 'en' | null
}

export type DogrulamaSonucu = { ok: true; veri: TalepVerisi } | { ok: false; hata: string }

/** Tablo sınırlarıyla aynı üst sınırlar (karakter = kod noktası, Postgres `char_length` gibi). */
export const SINIR = {
  ad: 120,
  eposta: 200,
  telefon: 40,
  firma: 200,
  rol: 60,
  il: 60,
  projeAdi: 200,
  ekNot: 4000,
  ihtiyac: 4000,
  kvkkSurum: 40,
  kalem: 50,
  kalemNot: 300,
  sku: 64,
  adetEn: 999,
  teknikDeger: 40,
  /** Seçim bağlamı kalem başına bu bayttan büyükse DÜŞÜRÜLÜR (tanısal alan talebi reddettirmez). */
  secimBaglami: 2048,
  /** Seçim bağlamı izin listesi: en çok 12 anahtar, metin değeri en çok 200 kod noktası, sayı |x| <= 1e9. */
  baglamAnahtar: 12,
  baglamMetin: 200,
  baglamSayi: 1e9,
  /**
   * `urunler` jsonb sütunu tabloda 65536 bayt (`octet_length(urunler::text)`; jsonb METNİ `", "` ve `": "` ayraçlarıyla yazılır,
   * JSON.stringify'dan UZUNDUR). Kalem adı katalogdan eklendikten sonra `jsonbBayt` ile ÖLÇÜLÜR ve bu sınırın altı beklenir
   * (65536 − 60000 = 5536 bayt tolerans: emülasyon hatası payı).
   */
  urunlerJson: 60000,
  /** Katalogdan gelen ad bu kadar kod noktasına kırpılır (katalog_model.ad_tr için tabloda üst sınır yok). */
  katalogAdi: 200,
} as const

/** Tek adres: virgül, noktalı virgül ve açılı ayraç yok (alıcı listesi / başlık enjeksiyonu olmasın). Tabloda e-posta CHECK'i yoktur, uç 400 verir. */
export const EPOSTA_DESENI = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/
/** Tablo `satis_talep_telefon_bicim_ck` ile aynı desen. */
export const TELEFON_DESENI = /^[+0-9 ()-]{7,40}$/
export const SKU_DESENI = /^[A-Z0-9-]+$/
export const KVKK_SURUM_DESENI = /^[A-Za-z0-9._-]{1,40}$/

/** Kod noktası sayısı (Postgres char_length ile aynı sayım; `.length` UTF-16 birimi sayar). */
export function uzunluk(s: string): number {
  return Array.from(s).length
}

/** Kontrol karakterlerini atar; `cokSatir` ise yalnız satır sonu ve sekme kalır, aksi hâlde boşluğa çevrilir. */
function temizle(s: string, cokSatir: boolean): string {
  let cikti = ''
  for (const ch of s) {
    const k = ch.codePointAt(0) ?? 0
    // Tekil vekil (eşlenmemiş yarım vekil) JSON/Postgres'te geçersiz metin üretir (\u0000 gibi): atılır.
    if (k >= 0xd800 && k <= 0xdfff) continue
    const kontrol = k < 32 || k === 127 || (k >= 0x80 && k <= 0x9f)
    if (!kontrol) cikti += ch
    else if (cokSatir && (ch === '\n' || ch === '\t')) cikti += ch
    else if (cokSatir && ch === '\r') continue
    else cikti += ' '
  }
  return cokSatir ? cikti.trim() : cikti.replace(/\s+/g, ' ').trim()
}

type Okuma = { durum: 'yok' } | { durum: 'gecersiz' } | { durum: 'ok'; deger: string }

/** İsteğe bağlı metin: yok/boş → yok; metin değil ya da sınırı aşıyor → geçersiz. */
function metinOku(v: unknown, maks: number, cokSatir = false): Okuma {
  if (v === undefined || v === null) return { durum: 'yok' }
  if (typeof v !== 'string') return { durum: 'gecersiz' }
  const s = temizle(v, cokSatir)
  if (s === '') return { durum: 'yok' }
  if (uzunluk(s) > maks) return { durum: 'gecersiz' }
  return { durum: 'ok', deger: s }
}

function nesneMi(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function baytSayisi(s: string): number {
  return new TextEncoder().encode(s).length
}

const BAGLAM_ANAHTAR_DESENI = /^[a-zA-Z0-9_.-]{1,40}$/
const YASAK_ANAHTARLAR = ['__proto__', 'constructor', 'prototype']

/**
 * Seçim bağlamı İZİN LİSTESİ: yalnız düz nesne; anahtar `^[a-zA-Z0-9_.-]{1,40}$` (en çok 12); değer yalnız sonlu sayı (|x| <= 1e9),
 * boolean ya da `temizle`den geçmiş kısa metin (<= 200 kod noktası). Başka her şey (iç içe nesne/dizi, null, dev sayı, uzun metin,
 * fazla anahtar) DÜŞER; geriye hiçbir şey kalmazsa null. Dev sayılar (1e308) `jsonbBayt` ölçümünü şaşırtamaz: dışarıda kalırlar.
 */
export function secimBaglamiSuz(v: unknown): Record<string, string | number | boolean> | null {
  if (!nesneMi(v)) return null
  const cikti: Record<string, string | number | boolean> = {}
  let adet = 0
  for (const [anahtar, deger] of Object.entries(v)) {
    if (adet >= SINIR.baglamAnahtar) break
    if (!BAGLAM_ANAHTAR_DESENI.test(anahtar) || YASAK_ANAHTARLAR.includes(anahtar)) continue
    if (typeof deger === 'number') {
      if (!Number.isFinite(deger) || Math.abs(deger) > SINIR.baglamSayi) continue
      cikti[anahtar] = deger
    } else if (typeof deger === 'boolean') {
      cikti[anahtar] = deger
    } else if (typeof deger === 'string') {
      const t = temizle(deger, false)
      if (t === '' || uzunluk(t) > SINIR.baglamMetin) continue
      cikti[anahtar] = t
    } else {
      continue
    }
    adet += 1
  }
  if (adet === 0) return null
  return baytSayisi(JSON.stringify(cikti)) <= SINIR.secimBaglami ? cikti : null
}

/** Telefon: noktalar boşluğa çevrilir (form `telefonOk` noktaya izin verir, tablo deseni vermez), fazla boşluk sıkıştırılır. */
export function telefonBicimle(ham: string): string {
  return ham.replace(/\./g, ' ').replace(/\s+/g, ' ').trim()
}

/** Sayaç anahtarı için telefon özü: yalnız rakamlar, ülke kodu/baştaki sıfır atılıp son 10 hane (0532… ile +90532… aynı kova). */
export function telefonOzu(t: string): string {
  const rakamlar = t.replace(/\D/g, '')
  return rakamlar.length >= 10 ? rakamlar.slice(-10) : rakamlar
}

function listeOku(v: unknown, kume: readonly string[], enFazla: number): string[] | null {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.length > enFazla) return null
  const cikti: string[] = []
  for (const e of v) {
    if (typeof e !== 'string' || !kume.includes(e)) return null
    if (!cikti.includes(e)) cikti.push(e)
  }
  return cikti
}

function kumeOku(v: unknown, kume: readonly string[]): string | null | undefined {
  if (v === undefined || v === null || v === '') return null
  return typeof v === 'string' && kume.includes(v) ? v : undefined
}

type IzinOkuma =
  | { ok: true; izin: false }
  | { ok: true; izin: true; surum: string; dil: 'tr' | 'en' }
  | { ok: false }

/**
 * Ticari ileti izni: YALNIZ boolean `true` izin sayılır ("true" dizgesi, 1, null, eksik = izin yok; sessiz ve hatasız).
 * İzin yoksa sürüm ve dil alanları YOK SAYILIR. İzin varsa sürüm yayımlanmış listede, dil 'tr'/'en' olmak zorundadır; değilse
 * ret (izni sessizce false'a düşürmek, kullanıcının verdiği izni kaydetmeden "alındı" demek olurdu).
 * İzin metni YALNIZ e-posta kanalını kapsar: e-posta adresi olmayan kayda izin yazılmaz (ret).
 */
function izinOku(govde: Record<string, unknown>): IzinOkuma {
  if (govde.pazarlamaIzni !== true) return { ok: true, izin: false }
  const surum = govde.pazarlamaIzniMetinSurumu
  const dil = govde.pazarlamaIzniDil
  if (typeof surum !== 'string' || !YAYIMLANMIS_IZIN_SURUMLERI.includes(surum)) return { ok: false }
  if (typeof dil !== 'string' || !IZIN_DILLERI.includes(dil)) return { ok: false }
  const iletisim = nesneMi(govde.iletisim) ? govde.iletisim : null
  // Tek kontrol NORMALİZE değere bakar (talepDogrula'nın yazdığı e-postayla aynı okuma): yalnız kontrol karakterinden oluşan
  // ham dizge normalize edilince boş kalır; o kayda izin yazılmaz (STS-88).
  // Yalnız BOŞ (yok) hâl reddedilir; geçersiz (metin değil ya da çok uzun) hâl aşağıda `eposta_gecersiz` ile düşer, izin yine yazılamaz.
  if (!iletisim || metinOku(iletisim.eposta, SINIR.eposta).durum === 'yok') return { ok: false }
  return { ok: true, izin: true, surum, dil: dil as 'tr' | 'en' }
}

/**
 * Ham gövdeyi doğrular ve tabloya yazılacak biçime çevirir. Honeypot ve KVKK onayı çağıranda (uç) denetlenir,
 * çünkü sahte başarı ve ret ayrı yanıttır. Hata kodları kararlıdır (istemci eşler); kişisel veri içermez.
 */
export function talepDogrula(govde: unknown): DogrulamaSonucu {
  if (!nesneMi(govde)) return { ok: false, hata: 'govde_gecersiz' }

  const tur = govde.tur
  if (tur !== 'teklif' && tur !== 'geri-arama') return { ok: false, hata: 'tur_gecersiz' }

  const surum = typeof govde.kvkkAydinlatmaSurumu === 'string' ? govde.kvkkAydinlatmaSurumu.trim() : ''
  if (!KVKK_SURUM_DESENI.test(surum)) return { ok: false, hata: 'kvkk_surum_gecersiz' }

  const izinSonucu = izinOku(govde)
  if (!izinSonucu.ok) return { ok: false, hata: 'pazarlama_izni_gecersiz' }
  const pazarlama = {
    pazarlamaIzni: izinSonucu.izin,
    pazarlamaIzniMetinSurumu: izinSonucu.izin ? izinSonucu.surum : null,
    pazarlamaIzniDil: izinSonucu.izin ? izinSonucu.dil : null,
  }

  const il = nesneMi(govde.iletisim) ? govde.iletisim : null
  if (!il) return { ok: false, hata: 'iletisim_eksik' }

  const adOku = metinOku(il.ad, SINIR.ad)
  if (adOku.durum !== 'ok') return { ok: false, hata: 'ad_gecersiz' }

  const epostaOku = metinOku(il.eposta, SINIR.eposta)
  if (epostaOku.durum === 'gecersiz' || (epostaOku.durum === 'ok' && !EPOSTA_DESENI.test(epostaOku.deger))) {
    return { ok: false, hata: 'eposta_gecersiz' }
  }
  const eposta = epostaOku.durum === 'ok' ? epostaOku.deger : null

  const telOku = metinOku(il.telefon, SINIR.telefon)
  if (telOku.durum === 'gecersiz') return { ok: false, hata: 'telefon_gecersiz' }
  let telefon: string | null = null
  if (telOku.durum === 'ok') {
    const bicimli = telefonBicimle(telOku.deger)
    // Tablo deseni + en az 7 RAKAM: '-------' gibi anlamsız değer "telefonla dönün" kuralını geçmesin.
    if (!TELEFON_DESENI.test(bicimli) || bicimli.replace(/\D/g, '').length < 7) return { ok: false, hata: 'telefon_gecersiz' }
    telefon = bicimli
  }

  const firmaOku = metinOku(il.firma, SINIR.firma)
  if (firmaOku.durum === 'gecersiz') return { ok: false, hata: 'firma_gecersiz' }
  const firma = firmaOku.durum === 'ok' ? firmaOku.deger : null

  if (eposta === null && telefon === null) return { ok: false, hata: 'iletisim_eksik' }

  if (tur === 'geri-arama') {
    if (telefon === null) return { ok: false, hata: 'telefon_gerekli' }
    const notOku = metinOku(govde.not, SINIR.ekNot, true)
    if (notOku.durum === 'gecersiz') return { ok: false, hata: 'not_gecersiz' }
    return {
      ok: true,
      veri: {
        tur,
        yol: null,
        ad: adOku.deger,
        eposta,
        telefon,
        firma,
        rol: null,
        donusKanallari: [],
        il: null,
        sektorler: [],
        projeDurumu: null,
        zaman: null,
        projeAdi: null,
        ekNot: notOku.durum === 'ok' ? notOku.deger : null,
        muadil: null,
        montaj: null,
        siklik: null,
        ihtiyac: null,
        teknik: null,
        urunler: [],
        kvkkSurum: surum,
        ...pazarlama,
      },
    }
  }

  const yol = govde.yol
  if (yol !== 'a' && yol !== 'b') return { ok: false, hata: 'yol_gecersiz' }

  const rol = kumeOku(il.rol, ROLLER)
  if (rol === undefined) return { ok: false, hata: 'rol_gecersiz' }

  const kanallar = listeOku(govde.donusKanallari, KANALLAR, KANALLAR.length)
  if (kanallar === null) return { ok: false, hata: 'kanal_gecersiz' }
  if ((kanallar.includes('telefon') || kanallar.includes('whatsapp')) && telefon === null) {
    return { ok: false, hata: 'telefon_gerekli' }
  }

  let ilAdi: string | null = null
  if (govde.il !== undefined && govde.il !== null && govde.il !== '') {
    if (typeof govde.il !== 'string' || !ILLER.includes(govde.il)) return { ok: false, hata: 'il_gecersiz' }
    ilAdi = govde.il
  }

  const sektorler = listeOku(govde.sektorler, SEKTORLER, 15)
  if (sektorler === null) return { ok: false, hata: 'sektor_gecersiz' }

  const projeDurumu = kumeOku(govde.projeDurumu, PROJE_DURUMLARI)
  if (projeDurumu === undefined) return { ok: false, hata: 'proje_durumu_gecersiz' }
  const zaman = kumeOku(govde.zaman, ZAMANLAR)
  if (zaman === undefined) return { ok: false, hata: 'zaman_gecersiz' }
  const muadil = kumeOku(govde.muadil, EVET_HAYIR)
  if (muadil === undefined) return { ok: false, hata: 'muadil_gecersiz' }
  const montaj = kumeOku(govde.montaj, EVET_HAYIR)
  if (montaj === undefined) return { ok: false, hata: 'montaj_gecersiz' }
  const siklik = kumeOku(govde.siklik, SIKLIKLAR)
  if (siklik === undefined) return { ok: false, hata: 'siklik_gecersiz' }

  const projeAdiOku = metinOku(govde.projeAdi, SINIR.projeAdi)
  if (projeAdiOku.durum === 'gecersiz') return { ok: false, hata: 'proje_adi_gecersiz' }
  const notOku = metinOku(govde.not, SINIR.ekNot, true)
  if (notOku.durum === 'gecersiz') return { ok: false, hata: 'not_gecersiz' }
  const ihtiyacOku = metinOku(govde.ihtiyac, SINIR.ihtiyac, true)
  if (ihtiyacOku.durum === 'gecersiz') return { ok: false, hata: 'ihtiyac_gecersiz' }
  // B yolu: ihtiyaç metni zorunlu (tablo satis_talep_b_ihtiyac_ck).
  if (yol === 'b' && ihtiyacOku.durum !== 'ok') return { ok: false, hata: 'ihtiyac_gerekli' }

  let teknik: TalepVerisi['teknik'] = null
  if (govde.teknik !== undefined && govde.teknik !== null) {
    if (!nesneMi(govde.teknik)) return { ok: false, hata: 'teknik_gecersiz' }
    const t: { debi?: string; basinc?: string; ses?: string } = {}
    const debi = metinOku(govde.teknik.debi, SINIR.teknikDeger)
    const basinc = metinOku(govde.teknik.basinc, SINIR.teknikDeger)
    if (debi.durum === 'gecersiz' || basinc.durum === 'gecersiz') return { ok: false, hata: 'teknik_gecersiz' }
    if (debi.durum === 'ok') t.debi = debi.deger
    if (basinc.durum === 'ok') t.basinc = basinc.deger
    const ses = kumeOku(govde.teknik.ses, SES_SINIRLARI)
    if (ses === undefined) return { ok: false, hata: 'teknik_gecersiz' }
    if (ses !== null) t.ses = ses
    teknik = Object.keys(t).length > 0 ? t : null
  }

  const urunler: UrunSatiri[] = []
  if (govde.urunler !== undefined && govde.urunler !== null) {
    if (!Array.isArray(govde.urunler) || govde.urunler.length > SINIR.kalem) return { ok: false, hata: 'urun_sayisi_gecersiz' }
    for (const ham of govde.urunler as unknown[]) {
      if (!nesneMi(ham)) return { ok: false, hata: 'urun_gecersiz' }
      const sku = typeof ham.sku === 'string' ? ham.sku.trim().toUpperCase() : ''
      if (!sku || sku.length > SINIR.sku || !SKU_DESENI.test(sku)) return { ok: false, hata: 'urun_sku_gecersiz' }
      const adet = ham.adet
      if (typeof adet !== 'number' || !Number.isInteger(adet) || adet < 1 || adet > SINIR.adetEn) return { ok: false, hata: 'urun_adet_gecersiz' }
      const kalemNot = metinOku(ham.not, SINIR.kalemNot, true)
      if (kalemNot.durum === 'gecersiz') return { ok: false, hata: 'urun_not_gecersiz' }
      // Tanısal alan: izin listesinden geçmeyen kısım DÜŞER, kalem ve talep düşmez (quote-standard §3.2.1 ile aynı ilke).
      const baglam = secimBaglamiSuz(ham.secimBaglami)
      urunler.push({ sku, adet, not: kalemNot.durum === 'ok' ? kalemNot.deger : null, secimBaglami: baglam })
    }
  }
  if (yol === 'a' && urunler.length < 1) return { ok: false, hata: 'urun_gerekli' }
  if (baytSayisi(JSON.stringify(urunler)) > SINIR.urunlerJson) return { ok: false, hata: 'urunler_cok_buyuk' }

  return {
    ok: true,
    veri: {
      tur,
      yol,
      ad: adOku.deger,
      eposta,
      telefon,
      firma,
      rol,
      donusKanallari: kanallar,
      il: ilAdi,
      sektorler,
      projeDurumu,
      zaman,
      projeAdi: projeAdiOku.durum === 'ok' ? projeAdiOku.deger : null,
      ekNot: notOku.durum === 'ok' ? notOku.deger : null,
      muadil,
      montaj,
      siklik,
      ihtiyac: ihtiyacOku.durum === 'ok' ? ihtiyacOku.deger : null,
      teknik,
      urunler,
      kvkkSurum: surum,
      ...pazarlama,
    },
  }
}

/** `satis_talep.urunler` jsonb dizisinin bir satırı (kalem adı katalogdan çözülmüş hâli). */
export interface KayitUrunu {
  sku: string
  adet: number
  not: string | null
  ad: string | null
  cozuldu: boolean
  secimBaglami?: Record<string, unknown>
}

/**
 * Postgres `jsonb::text` biçiminin bayt uzunluğu: nesne `{"a": 1, "b": 2}`, dizi `[1, 2]` (ayraçtan sonra BOŞLUK), metin UTF-8.
 * `satis_talep_urunler_ck` bu metin üzerinden `octet_length` ölçer; JSON.stringify bunu eksik sayar. ÖLÇÜLMEDİ: gerçek Postgres'e
 * karşı doğrulanmadı (Docker/gölge yok); biçim belgelidir ve `urunlerJson` payı tolerans bırakır.
 */
export function jsonbBayt(v: unknown): number {
  const metin = (d: unknown): string => {
    if (d === null || d === undefined) return 'null'
    if (Array.isArray(d)) return `[${d.map(metin).join(', ')}]`
    if (typeof d === 'object') {
      return `{${Object.entries(d as Record<string, unknown>)
        .filter(([, x]) => x !== undefined)
        .map(([k, x]) => `${JSON.stringify(k)}: ${metin(x)}`)
        .join(', ')}}`
    }
    return JSON.stringify(d)
  }
  return baytSayisi(metin(v))
}

/**
 * Ürün listesi tablo sınırına sığar mı: sığmıyorsa önce tanısal `secimBaglami` alanları atılır (talebi düşürmez), yine sığmıyorsa
 * null (uç 400 `urunler_cok_buyuk`). Sığan liste döndürülür.
 */
export function urunleriSigdir(urunler: readonly KayitUrunu[]): KayitUrunu[] | null {
  if (jsonbBayt(urunler) <= SINIR.urunlerJson) return [...urunler]
  const yalin = urunler.map((u) => ({ sku: u.sku, adet: u.adet, not: u.not, ad: u.ad, cozuldu: u.cozuldu }))
  return jsonbBayt(yalin) <= SINIR.urunlerJson ? yalin : null
}

/** Katalog adını `katalogAdi` kod noktasına kırpar. */
export function katalogAdiKirp(ad: string): string {
  return Array.from(ad).slice(0, SINIR.katalogAdi).join('')
}

/** Saklama ayı: tamsayı 1..120 (sayı ya da rakam dizgesi); aksi hâlde null → uç fail-closed 503. */
export function saklamaAyi(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,3}$/.test(v.trim()) ? Number(v.trim()) : NaN
  return Number.isInteger(n) && n >= 1 && n <= 120 ? n : null
}

/**
 * `tarih` + `ay` ay (UTC), ay sonuna TAŞMADAN: 31 Ocak + 1 ay = 28/29 Şubat (Postgres `+ interval 'N months'` böyle kırpar;
 * JS `setUTCMonth` Mart'a taşar ve tablo kısıtı `saklama_bitis <= onay + 120 months` 120 ayda aşılabilir).
 */
export function ayEkle(tarih: Date, ay: number): Date {
  const toplam = tarih.getUTCFullYear() * 12 + tarih.getUTCMonth() + ay
  const yil = Math.floor(toplam / 12)
  const hedefAy = toplam % 12
  const aySonu = new Date(Date.UTC(yil, hedefAy + 1, 0)).getUTCDate()
  const gun = Math.min(tarih.getUTCDate(), aySonu)
  return new Date(
    Date.UTC(yil, hedefAy, gun, tarih.getUTCHours(), tarih.getUTCMinutes(), tarih.getUTCSeconds(), tarih.getUTCMilliseconds()),
  )
}

/** Kısa görünen referans: kimliğin son 8 hanesi (büyük harf). Ardışık numara DEĞİL (document-numbering-standard §talep). */
export function referansOlustur(id: string): string {
  return id.replace(/-/g, '').slice(-8).toUpperCase()
}
