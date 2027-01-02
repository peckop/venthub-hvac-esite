import { ACIK_DURUMLAR, CANLI_KARSILIGI_OLMAYAN, GECERLILIK_ISLEYEN, KAYBEDILEN, KAZANILAN, LISTE_DURUMLARI, type UiDurum } from './durum'
import { karOrani, type TeklifKaydi } from './okuma'

/**
 * Panel › Satış › Teklifler saf görünüm kuralları (STS-141; prototip teklifler-mantik.js 43-58, 100-139 ve belge.js:115, 282-291). DOM ve React yok.
 * Gün hesapları `bugun` (`YYYY-MM-DD`, işletme saati) parametresiyle yapılır: sunucu ve istemci aynı değeri görür (hidrasyon farkı yok), testler saatten bağımsızdır.
 */

/** Gönderilmiş teklifin cevapsız sayıldığı gün sınırı (belge.js `CEVAP_GUN`; ayar henüz yok). */
export const CEVAP_GUN = 7
/** "Süresi dolacak": geçerliliğe en çok bu kadar gün kalmış (prototip `<= 7`). */
export const DOLACAK_GUN = 7

/** Site kaynağı (OPS kararı 4): `source in (pdp, cart, project)`; tanınmayan kaynak girmez. */
export const SITE_KAYNAKLARI: readonly string[] = ['pdp', 'cart', 'project']
export const siteKaynagiMi = (kaynak: string): boolean => SITE_KAYNAKLARI.includes(kaynak)

const ISTANBUL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** İşletme gününün `YYYY-MM-DD` metni. */
export function bugunGunu(simdi: Date): string {
  return ISTANBUL.format(simdi)
}

const gunMs = (g: string): number => Date.UTC(Number(g.slice(0, 4)), Number(g.slice(5, 7)) - 1, Number(g.slice(8, 10)))

/** `gun` bugünden kaç gün sonra (geçmiş negatif). Geçersiz giriş `null`. */
export function gunFarki(gun: string | null, bugun: string): number | null {
  if (gun === null || !/^\d{4}-\d{2}-\d{2}/.test(gun)) return null
  return Math.round((gunMs(gun) - gunMs(bugun)) / 86_400_000)
}

/**
 * Teklifin bulunduğu durumda kaç gündür beklediği (prototip teklifler-mantik.js `bekle`: son durum değişikliğinden bugüne, `max(0, …)`; geçmiş yoksa oluşturma günü yedeği).
 * Canlıda durum geçmişi okunmuyor: son güncelleme (`updated_at`) kullanılır, yoksa oluşturma. KARAR NOTU: `updated_at` durum dışı değişiklikte de ilerlediği için sonuç
 * gerçek bekleme süresinin ALT sınırıdır. Tarih okunamıyorsa `null` (0 uydurulmaz).
 */
export function beklemeGunu(t: Pick<TeklifKaydi, 'guncelleme' | 'olusturma'>, bugun: string): number | null {
  const gun = gunuOku(t.guncelleme ?? null) ?? gunuOku(t.olusturma)
  const fark = gunFarki(gun, bugun)
  return fark === null ? null : Math.max(0, -fark)
}

/** Sütundaki kayıtların en uzun bekleme günü (prototip `Math.max(...es)`); okunabilen kayıt yoksa `null` (sütun başlığında "en eski" hiç yazılmaz). */
export function enEskiGun(liste: readonly Pick<TeklifKaydi, 'guncelleme' | 'olusturma'>[], bugun: string): number | null {
  const gunler = liste.map((t) => beklemeGunu(t, bugun)).filter((g): g is number => g !== null)
  return gunler.length === 0 ? null : Math.max(...gunler)
}

/** Tarih-saat metninin (işletme günü) `YYYY-MM-DD` karşılığı. */
export function gunuOku(iso: string | null): string | null {
  if (iso === null) return null
  const t = new Date(iso)
  return Number.isNaN(t.getTime()) ? null : ISTANBUL.format(t)
}

export const HIZLI_KIMLIKLERI = ['', 'acik', 'benim', 'suresi', 'onay', 'siparise', 'dolacak', 'cevapsiz', 'kazanilan', 'kaybedilen', 'musterisiz'] as const
export type HizliKimlik = (typeof HIZLI_KIMLIKLERI)[number]

/** `?hz=` değeri; tanınmayan ya da yok → `''` (tümü). */
export function hizliCoz(ham: string | string[] | undefined): HizliKimlik {
  const v = Array.isArray(ham) ? ham[0] : ham
  return HIZLI_KIMLIKLERI.find((k) => k === v) ?? ''
}

/** Canlıda veri kaynağı olmayan hızlı görünümler (gerçek veride "Henüz açık değil", sayı yok; `durum.ts` ile aynı kural): iç onay kaydı ve onay bekleyen durum canlıda yoktur. */
export const HIZLI_KAPALI: readonly HizliKimlik[] = ['onay']

type Kosul = (t: TeklifKaydi, bugun: string) => boolean

const KOSULLAR: Readonly<Record<Exclude<HizliKimlik, ''>, Kosul>> = {
  acik: (t) => ACIK_DURUMLAR.includes(t.durum),
  /** STS-154 "Benim": sorumlusu oturumdaki kullanıcı olan teklifler (`sorumlu.ben`, kimlik karşılaştırması okumada yapılır). Sorumlusuz kayıt hiçbir zaman uymaz. */
  benim: (t) => t.sorumlu?.ben === true,
  suresi: (t, bugun) => t.durum === 'suresi_doldu' || (GECERLILIK_ISLEYEN.includes(t.durum) && (gunFarki(t.gecerlilik, bugun) ?? 0) < 0),
  onay: (t) => t.durum === 'onay_bekliyor',
  siparise: (t) => t.durum === 'kabul' && !t.siparisBagli,
  dolacak: (t, bugun) => {
    const g = gunFarki(t.gecerlilik, bugun)
    return GECERLILIK_ISLEYEN.includes(t.durum) && g !== null && g >= 0 && g <= DOLACAK_GUN
  },
  cevapsiz: (t, bugun) => {
    const g = gunFarki(gunuOku(t.gonderim ?? t.olusturma), bugun)
    return t.durum === 'gonderildi' && g !== null && g < -CEVAP_GUN
  },
  kazanilan: (t) => KAZANILAN.includes(t.durum),
  kaybedilen: (t) => KAYBEDILEN.includes(t.durum),
  /** Prototip `musterisiz`: numarası, müşterisi ve bağlı siparişi/projesi olmayan taslak (biriken boş taslaklar). */
  musterisiz: (t) => t.no === null && t.musteri === '' && !t.siparisBagli && !t.projeBagli,
}

/** Tarih aralığı süzgeci (`''` sınır yok, `'7'`/`'30'` son N gün): oluşturma günü; ekran ve CSV aynı işlevi kullanır. */
export function tarihUyar(t: TeklifKaydi, tarih: '' | '7' | '30', bugun: string): boolean {
  return tarih === '' || (gunFarki(gunuOku(t.olusturma), bugun) ?? Number.NEGATIVE_INFINITY) >= -Number(tarih)
}

/** Hızlı görünümün süzgeci; `''` tümü. */
export function hizliUyar(kimlik: HizliKimlik, t: TeklifKaydi, bugun: string): boolean {
  return kimlik === '' || KOSULLAR[kimlik](t, bugun)
}

export function hizliSayilari(teklifler: readonly TeklifKaydi[], bugun: string): Record<HizliKimlik, number> {
  const sonuc = { '': teklifler.length } as Record<HizliKimlik, number>
  for (const k of HIZLI_KIMLIKLERI) if (k !== '') sonuc[k] = teklifler.filter((t) => KOSULLAR[k](t, bugun)).length
  return sonuc
}

/** Liste süzgeçleri (yalnız ekranın taşıdıkları): hızlı görünüm ve kaynak çipi. */
export function suzgeceUyanlar(teklifler: readonly TeklifKaydi[], hizli: HizliKimlik, site: boolean, bugun: string): TeklifKaydi[] {
  return teklifler.filter((t) => (!site || siteKaynagiMi(t.kaynak)) && hizliUyar(hizli, t, bugun))
}

/** Özet satırındaki "açık" sayısı: taslak, gönderildi, kabul (canlıda onay bekleyen yok). */
export function acikSayisi(teklifler: readonly TeklifKaydi[]): number {
  return teklifler.filter((t) => ACIK_DURUMLAR.includes(t.durum)).length
}

/**
 * Tek para biriminde toplam: teklif sayısı sıfır ya da para birimleri karışıksa `null` ("toplanmaz"). Bir teklifin tutarı yoksa o teklif toplamdan DÜŞMEZ ama
 * toplam "eksik" sayılır: sayaç alt satırı yalnız bütün tutarlar biliniyorsa yazılır (`eksik` işareti, uydurma toplam yok).
 */
export function paraToplami(teklifler: readonly TeklifKaydi[]): { para: string; toplam: number } | null {
  if (teklifler.length === 0) return null
  const paralar = new Set(teklifler.map((t) => t.para ?? ''))
  const [para] = [...paralar]
  if (paralar.size !== 1 || para === undefined || para === '') return null
  let toplam = 0
  for (const t of teklifler) {
    if (t.genel === null) return null
    toplam += t.genel
  }
  return { para, toplam }
}

/**
 * Durum payı çubuğu (prototip `anaT`, 106): her açık durumun tutarının toplam açık tutar içindeki payı, yüzde tek ondalık. Pay YALNIZ tutarı bilinen tekliflerden
 * hesaplanır (prototip bilinen tutarları toplar): tutarı olmayan teklif toplama 0 gibi katılmaz ve payı bozmaz; sayısı ayrıca yazılmaz (prototip ek satır çizmez).
 * Para birimleri karışıksa ya da toplam sıfırsa çubuk çizilmez (boş dizi); uydurma pay yok. Yalnız payı sıfırdan büyük durumlar gelir.
 */
export function durumPayi(teklifler: readonly TeklifKaydi[], durumlar: readonly UiDurum[]): Array<{ durum: UiDurum; para: string; toplam: number; oran: number }> {
  const bilinen = teklifler.filter((t) => t.genel !== null)
  const hepsi = paraToplami(bilinen.filter((t) => durumlar.includes(t.durum)))
  if (hepsi === null || hepsi.toplam <= 0) return []
  const sonuc: Array<{ durum: UiDurum; para: string; toplam: number; oran: number }> = []
  for (const d of durumlar) {
    const t = paraToplami(bilinen.filter((x) => x.durum === d))
    if (t !== null && t.toplam > 0) sonuc.push({ durum: d, para: t.para, toplam: t.toplam, oran: Math.round((t.toplam / hepsi.toplam) * 1000) / 10 })
  }
  return sonuc
}

/**
 * Kazanma oranı (belge.js:282-291; kod kazanır): kazanılan ÷ (kazanılan + kaybedilen), yüzde, tek ondalık (`round(x × 1000) ÷ 10`). Kaybedilen
 * süresi dolanı da içerir. Payda 0 ise `null` ("—"). Eski sürümler listede zaten yoktur.
 */
export function kazanmaOrani(teklifler: readonly TeklifKaydi[]): number | null {
  const kaz = teklifler.filter((t) => KAZANILAN.includes(t.durum)).length
  const kay = teklifler.filter((t) => KAYBEDILEN.includes(t.durum)).length
  const payda = kaz + kay
  return payda === 0 ? null : Math.round((kaz / payda) * 1000) / 10
}

/**
 * Pano sütunları (prototip `SA` ve `KAP`): açık sütunlar sırayla; "talep", "kısmen siparişte" ve "iş emrine döndü" yalnız içinde kayıt varsa çizilir,
 * "onay bekliyor" her zaman çizilir ve canlıda 0'dır. Sağda kapalı şerit: reddedilen (kayıp), iptal ve süresi dolan.
 */
export const PANO_KAPALI: readonly UiDurum[] = ['kayip', 'iptal', 'suresi_doldu']

export function panoSutunlari(teklifler: readonly TeklifKaydi[]): { acik: readonly UiDurum[]; kapali: readonly UiDurum[] } {
  const var_ = (d: UiDurum): boolean => teklifler.some((t) => t.durum === d)
  const acik: UiDurum[] = [
    ...(var_('talep') ? (['talep'] as const) : []),
    'taslak',
    'onay_bekliyor',
    'gonderildi',
    'kabul',
    ...(var_('kismi_siparis') ? (['kismi_siparis'] as const) : []),
    'siparise_dondu',
    ...(var_('is_emrine_dondu') ? (['is_emrine_dondu'] as const) : []),
  ]
  return { acik, kapali: PANO_KAPALI }
}

/**
 * Ortalama kâr marjı (prototip `ort`, 102): toplam kâr ÷ toplam net satış, yüzde, tek ondalık. Kârı bilinmeyen ya da net tutarı sıfır olan teklif girmez;
 * girecek teklif yoksa `null` (özet öğesi çizilmez). Kapalı sütunlar (kayıp, iptal, süresi doldu) hesaba katılmaz (prototip `!KAP.includes`). YALNIZ maliyet yetkisinde
 * çağrılır: yetkisiz rolde kâr zaten kayıtta yoktur (`yetkiyeGoreSuz`).
 * `kapaliDahil`: grup satırı (prototip sütun başı `ort(L1)`, 108) kendi kayıtlarının ortalamasıdır, kapalı gruplar (reddedildi, iptal, süresi doldu) da yazar.
 */
export function ortalamaKar(teklifler: readonly TeklifKaydi[], kapaliDahil = false): number | null {
  let kar = 0
  let net = 0
  for (const t of teklifler) {
    const oran = karOrani(t)
    if ((!kapaliDahil && PANO_KAPALI.includes(t.durum)) || oran === null || t.vergisiz === null || t.vergisiz <= 0) continue
    kar += (t.vergisiz * oran) / 100
    net += t.vergisiz
  }
  return net > 0 ? Math.round((kar / net) * 1000) / 10 : null
}

/** Gecikti (belge.js:115): geçerliliği dolmuş ya da gönderilip `CEVAP_GUN`'den uzun cevapsız; taslak, siparişe dönen, kayıp, iptal gecikmez. */
export function gecikmeNedeni(t: TeklifKaydi, bugun: string): 'gecerlilik' | 'cevapsiz' | 'surec' | null {
  if (['taslak', 'siparise_dondu', 'is_emrine_dondu', 'kayip', 'iptal', 'eski_surum'].includes(t.durum)) return null
  const g = gunFarki(t.gecerlilik, bugun)
  if (g !== null && g < 0) return t.durum === 'kabul' || t.durum === 'kismi_siparis' ? 'surec' : 'gecerlilik'
  return hizliUyar('cevapsiz', t, bugun) ? 'cevapsiz' : null
}

/** Süzgeç bloğundaki durum sayıları: her liste durumu (0 sayılı da) ve o durumdaki teklif sayısı. */
export function durumSayilari(teklifler: readonly TeklifKaydi[]): ReadonlyMap<UiDurum, number> {
  return new Map(LISTE_DURUMLARI.map((d): [UiDurum, number] => [d, teklifler.filter((t) => t.durum === d).length]))
}

/** Canlıda karşılığı olmayan durumlar her zaman 0'dır (test sabitler). */
export const HEP_SIFIR: readonly UiDurum[] = CANLI_KARSILIGI_OLMAYAN

/** Tutar yazısı: ISO para kodu varsa para birimli, yoksa yalnız sayı; sayı yoksa `—`. */
export function tutarYazisi(n: number | null, para: string | null, yerel: string): string {
  if (n === null || !Number.isFinite(n)) return '—'
  if (para !== null && /^[A-Z]{3}$/.test(para)) {
    try {
      return new Intl.NumberFormat(yerel, { style: 'currency', currency: para }).format(n)
    } catch {
      // Tanınmayan para kodu: kodla birlikte düz sayı.
    }
  }
  const sayi = new Intl.NumberFormat(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
  return para === null ? sayi : `${sayi} ${para}`
}

/** Revizyon etiketi (OPS kararı 2): `R{revision_no}`. */
export const revizyonEtiketi = (n: number): string => `R${n}`

/**
 * Önizleme ve hızlı bakışta kalem adı: "adet × ad" (prototip teklifler-mantik.js 163: `nf(miktar) × ad`). Adet yerel biçimdedir; sıfır ya da geçersiz adette
 * yalnız ad yazılır (uydurma "0 ×" yok).
 */
export function kalemAdi(k: { readonly ad: string; readonly adet: number }, yerel: string): string {
  return Number.isFinite(k.adet) && k.adet > 0 ? `${k.adet.toLocaleString(yerel)} × ${k.ad}` : k.ad
}

/**
 * GÖRÜNEN durum (STS-156; prototip belge.js `sureKontrol`: durum 'gonderildi' ve geçerlilik günü bugünden ÖNCEyse 'suresi_doldu'). Prototip bunu kayda YAZAR; sitede hiçbir şey yazılmaz:
 * kayıtlı durum (`venthub_quotes.status`) değişmez, yalnız ekranın ve CSV'nin gördüğü durum türetilir. Kabul kapısı DB'de ayrıdır (`teklif_suresi_doldu`), gösterim onu etkilemez.
 *  - Yalnız gönderildi (canlı `quoted`) türetilir; taslak, talep, kabul, kayıp, iptal, eski sürüm ve gerçek 'expired' olduğu gibi kalır. ("Süresi dolan" SÜZGECİNİN taslak ve onay
 *    bekleyeni de sayması `KOSULLAR.suresi` içindeki mevcut davranıştır, bu işle değişmez.)
 *  - Gün karşılaştırması gün dizgisiyle (`gunFarki < 0`): geçerlilik günü bugünse teklif SÜRESİ DOLMAMIŞTIR (gün dahil). `bugun` işletme günüdür (`bugunGunu`, Europe/Istanbul).
 *  - Geçerlilik yoksa ya da okunamıyorsa türetilmez.
 * Ekran ve CSV TEK noktadan (`gorunenTeklifler`) beslenir: rozet, hızlı görünüm ve sayaçlar, Pano sütunları, durum süzgeci ve ray sayıları, özet, ön izleme, CSV durum adı birlikte kayar.
 */
export function gorunenDurum(t: Pick<TeklifKaydi, 'durum' | 'gecerlilik'>, bugun: string): UiDurum {
  return t.durum === 'gonderildi' && (gunFarki(t.gecerlilik, bugun) ?? 0) < 0 ? 'suresi_doldu' : t.durum
}

/** Liste okumasının görünüm kopyası: durumu türeyen kayıt yeni durumla kopyalanır, öteki kayıtlar (ve sıra) aynen döner; girdi değişmez. */
export function gorunenTeklifler(teklifler: readonly TeklifKaydi[], bugun: string): TeklifKaydi[] {
  return teklifler.map((t) => {
    const durum = gorunenDurum(t, bugun)
    return durum === t.durum ? t : { ...t, durum }
  })
}
