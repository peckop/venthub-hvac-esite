import { adBicim } from '@/lib/katalog/ad-bicim'
import { seriSatiri } from '@/lib/katalog/tur-sozcukleri'
import { MEKAN_SERI_SIRASI, siraNo } from '@/lib/katalog/prototip-sira'
import { GRUP_KADEMELERI } from './grup-kademe-tohum'
import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategori, KatalogKategoriSayimi, KatalogKategoriSss, KatalogMarka, KatalogMarkaSerisi, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import type { Json } from '@db/database.types'
import { modelListeAdlari } from './marka-on-eki'
import { modelListeKodu } from './model-kodu'
import type { GrupBulucuVerisi } from './grup-bulucu-veri'
import { modelSatirAdi } from './grup-istemci'
import { ilgiliTurler, type GrupIlgiliTur } from './grup-ilgili'
import { dilAdi, kokGruplari, modelBaglantilari, modelSayisiHaritasi, seriKartlari } from './icerik'
import { kasaSerisiMi } from './kasa-iliskisi'
import { kartDegerleri, sutunSec, type SutunKodu } from './kart-ozellikleri'
import { egriNoktalari } from './model-sayfasi'
import { galerileriOku } from './galeri-oku'
import { modelKartFotosu } from './model-fotosu'
import { SES_ANAHTARLARI } from './ses-alani'
import { teknikSayi } from './tur-sayfasi'

/**
 * Ürün grubu sayfasının içeriği (TSR-150, şartname GR-25..28, 42..50, 57..70). SAF + DI: okumalar `GrupYukleyicileri` ile gelir (gerçek
 * bağlama `grup-yukleyiciler.ts`), kural burada. Yeni DB okuması YOKTUR: hepsi ürünler kökünün ve seri/model listelerinin önbellekli
 * yükleyicileridir. Okuma hatası fırlatılır (sayfa önbelleğe girmez); grup yoksa `null`.
 *
 * Model listesi KAYNAĞI (bilinen kod bulgusu "Jet Fanlar kartı 37 model, liste 0" ve "grup 203 / tür toplamı 193"): sayım tanımı
 * `dalToplami`dır (grubun KENDİNE bağlı serileri + türlerinin ve onların altlarının serileri). Liste de aynı kümeyi okur: türlerin
 * soyundaki seriler VE doğrudan gruba bağlı seriler. Önceki yol yalnız türlerin serilerini sayıp listelediği için doğrudan bağlı
 * seriler kartta sayılıp listede bulunmuyordu. Başlıktaki model sayısı listelenen satır sayısıdır (başlık ile liste ayrışamaz).
 */

export interface GrupYukleyicileri {
  kategori(slug: string, dil: Dil): Promise<KatalogKategori | null>
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  modelSayilari(): Promise<readonly KatalogKategoriSayimi[]>
  /** Yayındaki seriler (`kategori_id`, `marka_id`, `model_sayisi` ile). */
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
  markalar(): Promise<readonly KatalogMarka[]>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  sss(kategoriId: string): Promise<readonly KatalogKategoriSss[]>
  /** Ürün bulucu ve "Hangi tür nerede" düzenleme verisi (URN-258); veri yoksa `null` (bölümler çizilmez). Bugün taslak sabitleri. */
  bulucuVerisi(): Promise<GrupBulucuVerisi | null>
  /** Seri kimliği → bağlı uygulama alanı kodları (`katalog_aile_uygulama`, GR-41 Ev/Ofis süzgeci). Verilmezse ya da bağ yoksa alan süzgeçli iş çizilmez. */
  aileAlanKodlari?(): Promise<ReadonlyMap<string, ReadonlySet<string>>>
  /**
   * URN-449: model fotoğrafı (tek ortak kural, `model-fotosu.ts`; tür sayfasıyla AYNI okumalar). Hepsi verilirse satırın görseli modelin kendi
   * fotoğrafı, dosya adı SKU olan seri fotoğrafı (etiketsiz) ya da serinin kapağıdır (etiketli); verilmezse satır yalnız seri kapağını taşır (etiketli).
   */
  fotografliModeller?(): Promise<readonly string[]>
  seriGorselYollari?(): Promise<readonly { model_id: string; yol: string }[]>
  modelGorselleri?(modelId: string): Promise<readonly KatalogModelGorsel[]>
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
  /** Grup kodunun "ilgili ürün türleri" bağlantıları (başka grubun altındaki tür kodları, GR-52/53); bağlantısı yoksa boş. */
  baglantilar(grupKodu: string): Promise<readonly string[]>
}

export interface GrupSerisi {
  slug: string
  ad: string
  kisaAd?: string
  marka?: string
  href?: string
  foto?: string
  modelSayisi: number
}

export interface GrupTuru {
  /** Kategori kimliği (süzgeçte tür değeri). */
  id: string
  /** Kategori kodu ("duct-fans"): ürün bulucunun tür eşlemesi (URN-258) bu koda dayanır. */
  kod: string
  slug: string
  ad: string
  href?: string
  foto?: string
  modelSayisi: number
  /** Serilerin benzersiz marka adları, "Vortice · AVenS" (liste satırı alt yazısı). */
  markalar: string
  seriler: GrupSerisi[]
  /** Ara kademe (URN-372/G3, prototip "11-17b"): türün bağlı olduğu kademenin adı ve model toplamı; kademesiz türde yok. */
  kademe?: { ad: string; modelSayisi: number }
}

/** Model satırı (GR-65): istemci ucuna düz veri olarak gider. `degerler` sütun sırasıyla; değeri olmayan sütunun `v`si `null`. */
export interface GrupModeli {
  sku: string
  ad: string
  /** Görsel serinin fotoğrafıdır (modelin kendi fotoğrafı yok): satır "Seri görseli" etiketini çizer (URN-449). Verilmemişse `gorsel` etiketli sayılır. */
  seriGorseli?: boolean
  href?: string
  marka?: string
  /** Markanın adres anahtarları (kod ve slug, küçük harf): `#marka=<kod>` süzgeci ad yerine koduyla da eşleşir (UK-26). */
  markaKodlari?: string[]
  kod?: string
  /** Seri adı, markasız ("CA ES"); model satırı ikinci satırında SKU ve motorun yanında yazar. */
  seri: string
  /** Motor tipi ("EC"), kanal çapı (mm) ve koruma sınıfı: `teknik` alanından, değeri olan modelde (süzgeç ve ikinci satır). */
  motor?: string
  cap?: number
  koruma?: string
  /** Ürün bulucu ön süzgeçleri (URN-258): `teknik` ATEX bölgesi/işareti ya da seri adı/adresi "atex" / "radon" içeriyorsa `true`; yoksa alan yoktur. */
  atex?: true
  radon?: true
  /** Serinin kanonik adres parçası (GR-41: "Sessiz çalışması gereken yer" gibi seri süzgeçli iş); seri kartı yoksa alan yoktur. */
  seriKimlik?: string
  /** Serisinin bağlı olduğu uygulama alanı kodları (GR-41: "Ev ve daire", "Ofis ve mağaza" işleri); bağ yoksa alan yoktur. */
  alanKodlari?: string[]
  /** Bulucu teknik tercihleri (URN-258), `teknik` alanından, değeri olan modelde: besleme fazı, ses (dB(A)), en yüksek sıcaklık (°C), kontrol. */
  faz?: 1 | 3
  /** En yüksek debi (m³/h, `teknik.max_delivery_m3h`): "debi ≥ q" koşulu (prototip `debiUyar`); alan yoksa model koşulu karşılamaz. */
  debi?: number
  ses?: number
  sicak?: number
  /** Kontrol: nemölçer, zaman rölesi ya da ikisi de yoksa "sade" (alanı olmayan model de sensörsüz sayılır). */
  kontrol?: 'nem' | 'zaman' | 'sade'
  /** En yüksek hız fan eğrisi (`teknik.pq_curve`, [debi m³/h, basınç Pa]); `?ihtD&ihtP` ihtiyaç süzmesi bununla çalışır (HS-143). Geçerli eğrisi (≥2 nokta) olmayan modelde yoktur. */
  egri?: Array<[number, number]>
  /** Süzgeç değerleri: tür kimliği ve marka adı. */
  tur: string
  marka_suz: string
  gorsel?: string
  degerler: { v: string | null; birim?: string }[]
  /** Teklif listesine ekleme (GR-68): iki dilin adı ve adresi (kabuk listesi dili sonradan seçer). */
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
}

export interface GrupSorusu {
  soru: string
  cevap: string
}

export interface GrupIcerigi {
  id: string
  /** Kategori kodu ("ticari-fan"). */
  kod: string
  ad: string
  /** Tanım paragrafı (GR-27): boşsa yok. */
  tanim: string | null
  /** Telefon kapağı fotoğrafı (GR-28): ilk türün temsil fotoğrafı, yoksa grubun. */
  kapakFoto?: string
  turSayisi: number
  modelSayisi: number
  turler: GrupTuru[]
  /** "İlgili ürün türleri" (GR-52/53): başka grupların altında duran bağlantılı türler; bağlantı yoksa boş (bölüm çizilmez). */
  ilgili: GrupIlgiliTur[]
  modeller: GrupModeli[]
  /** Liste sütunları (`kol.<kod>` sözlük anahtarı). */
  sutunlar: readonly SutunKodu[]
  /** Tür kimliği → görünen ad (süzgeç seçenekleri). */
  turAdlari: Record<string, string>
  sss: GrupSorusu[]
}

/**
 * Modelin `teknik` alanındaki dolu metin (kırpılmış); yoksa `null`. Anahtarlar ürün türü sayfasındakilerle aynıdır (`tur-sayfasi.ts`
 * `TEKNIK`: motor_type, ip_rating): iki sayfa aynı alanı aynı süzgeç değeri sayar.
 */
export function teknikMetni(teknik: Json, anahtar: string): string | null {
  if (teknik === null || typeof teknik !== 'object' || Array.isArray(teknik)) return null
  const v = teknik[anahtar]
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

/** `teknik.pq_curve` geçerli bir eğriyse (≥2 sonlu nokta) noktaları; yoksa `null`. */
function teknikEgrisi(teknik: Json): Array<[number, number]> | null {
  if (teknik === null || typeof teknik !== 'object' || Array.isArray(teknik)) return null
  return egriNoktalari(teknik['pq_curve'])
}

/** `teknik` alanındaki mantıksal değer; alan yoksa ya da mantıksal değilse `null`. */
function teknikMantik(teknik: Json, anahtar: string): boolean | null {
  if (teknik === null || typeof teknik !== 'object' || Array.isArray(teknik)) return null
  const v = teknik[anahtar]
  return typeof v === 'boolean' ? v : null
}

const bul = (agac: readonly KategoriDugumu[], id: string): KategoriDugumu | null => {
  for (const d of agac) {
    if (d.id === id) return d
    const alt = bul(d.cocuklar, id)
    if (alt !== null) return alt
  }
  return null
}

/** Düğümün ve bu dilde adı dolu soyunun kimlikleri (`dalToplami` ile aynı kural: adı boş dal ve altı sayılmaz). */
export function soyKimlikleri(dugum: KategoriDugumu, dil: Dil): string[] {
  const kimlikler = [dugum.id]
  for (const cocuk of dugum.cocuklar) {
    if (dilAdi(cocuk.ad_tr, cocuk.ad_en, dil) === null) continue
    kimlikler.push(...soyKimlikleri(cocuk, dil))
  }
  return kimlikler
}

/** Modelleri küçük gruplar hâlinde okur (yüzlerce seri tek anda sorgulanmaz). Sıra korunur; hata fırlar. */
async function gruplaOku<T, R>(girdiler: readonly T[], boy: number, oku: (g: T) => Promise<R>): Promise<R[]> {
  const sonuc: R[] = []
  for (let i = 0; i < girdiler.length; i += boy) {
    sonuc.push(...(await Promise.all(girdiler.slice(i, i + boy).map(oku))))
  }
  return sonuc
}

const OKUMA_GRUBU = 8

export async function grupIcerigi(slug: string, dil: Dil, y: GrupYukleyicileri): Promise<GrupIcerigi | null> {
  const kategori = await y.kategori(slug, dil)
  if (kategori === null) return null
  const [agac, sayimlar, seriler, markalar, sorular] = await Promise.all([y.kategoriAgaci(), y.modelSayilari(), y.seriler(), y.markalar(), y.sss(kategori.id)])
  const dugum = bul(agac, kategori.id)
  if (dugum === null) return null
  const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
  if (ad === null) return null

  const [kok] = kokGruplari([dugum], dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
  if (kok === undefined) return null
  const markaAdi = new Map(markalar.map((m) => [m.id, m.ad.trim()]))
  const markaKodlari = new Map<string, string[]>(
    markalar.map((m): [string, string[]] => [m.id, [...new Set([m.kod, m.slug].flatMap((k) => (typeof k === 'string' && k.trim() !== '' ? [k.trim().toLocaleLowerCase('en-US')] : [])))]]),
  )
  const adli = dugum.cocuklar.filter((c) => dilAdi(c.ad_tr, c.ad_en, dil) !== null)

  // Her seri tek bir türe (grubun çocuğu ve altı) ya da doğrudan gruba aittir; sıra ağaçtaki sıradır, grubun kendi serileri sonda.
  const turKumeleri = adli.map((c) => ({ dugum: c, kimlikler: new Set(soyKimlikleri(c, dil)) }))
  const seriTuru = (kategoriId: string | null): string | null => {
    if (kategoriId === null) return null
    for (const k of turKumeleri) if (k.kimlikler.has(kategoriId)) return k.dugum.id
    return kategoriId === dugum.id ? dugum.id : null
  }
  const uyeler = seriler.filter((s) => s.model_sayisi > 0 && seriTuru(s.kategori_id) !== null)
  const sutunlar = sutunSec(dugum.kod, dugum.kod, dugum.kart_kolonlari)

  const turler: GrupTuru[] = []
  const turAdlari: Record<string, string> = {}
  const turunSerileri = (turId: string): GrupSerisi[] => {
    const liste: GrupSerisi[] = []
    // URN-339/5 (prototip UrunGrubu.dc.html:81-82, ölçüm 25 Aralık 375): türün serileri katalog `dal.<tür>.aile` (mekân) sırasıyla dizilir
    // (Kanal Tipi: CA ES, Quiet ES, ... Lineo, Radon, VORT, Dikdörtgen, CA WE D); aynı numarada veri sırası kalır (kararlı sıralama).
    const turunUyeleri = uyeler.filter((s) => seriTuru(s.kategori_id) === turId).sort((a, b) => siraNo(MEKAN_SERI_SIRASI, a.kod) - siraNo(MEKAN_SERI_SIRASI, b.kod))
    for (const aile of turunUyeleri) {
      if (kasaSerisiMi(aile.kod)) continue // prototip `kart:false`: kasa serisi tür kartı çizilmez
      const [kart] = seriKartlari([aile], dil, new Map([[aile.id, aile.model_sayisi]]))
      if (kart === undefined) continue
      const seri: GrupSerisi = { slug: kart.slug, ad: kart.ad, modelSayisi: aile.model_sayisi }
      const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id) // KTL-391: markasız seri (marka_id boş) kartta marka yazmaz, düşmez
      if (marka !== undefined && marka !== '') seri.marka = marka
      if (kart.kisaAd !== undefined) seri.kisaAd = kart.kisaAd
      if (kart.href !== undefined) seri.href = kart.href
      if (kart.foto !== undefined) seri.foto = kart.foto
      liste.push(seri)
    }
    return liste
  }
  adli.forEach((cocuk, i) => {
    const t = kok.turler[i]
    if (t === undefined || t.modelSayisi <= 0) return
    const turSerileri = turunSerileri(cocuk.id)
    const tur: GrupTuru = {
      id: cocuk.id,
      kod: cocuk.kod,
      slug: t.slug,
      ad: t.ad,
      modelSayisi: t.modelSayisi,
      markalar: [...new Set(turSerileri.map((s) => s.marka).filter((m): m is string => m !== undefined))].join(' · '),
      seriler: turSerileri,
    }
    if (t.href !== undefined) tur.href = t.href
    if (t.foto !== undefined) tur.foto = t.foto
    turler.push(tur)
    turAdlari[cocuk.id] = t.ad
  })
  // G3 (prototip UrunGrubu.dc.html:61): kademesi tanımlı grupta türler kademe sırasıyla dizilir, kademesizler sona; her türe kademesi eklenir (başlığı istemci çizer).
  const kademeler = GRUP_KADEMELERI[dugum.kod]
  if (kademeler !== undefined) {
    const sira: GrupTuru[] = []
    for (const k of kademeler) {
      const uyeleri = k.turKodlari.flatMap((kod) => turler.filter((t) => t.kod === kod))
      const toplam = uyeleri.reduce((a, t) => a + t.modelSayisi, 0)
      for (const t of uyeleri) sira.push({ ...t, kademe: { ad: dil === 'tr' ? k.ad.tr : k.ad.en, modelSayisi: toplam } })
    }
    const kalan = turler.filter((t) => !sira.some((s) => s.id === t.id))
    turler.splice(0, turler.length, ...sira, ...kalan)
  }
  turAdlari[dugum.id] = ad
  // GR-67 (prototip ölçümü, UrunGrubu "Jet Fanlar"): alt kategorisi olmayan grup (Jet, Duman Egzoz, Korozyon) kendi başına tek ürün türüdür;
  // prototip "1 ürün türü · 37 model" yazar ve "Ürün türleri" altında grubun adıyla tek kart çizer (kart serilerini açar). Kart kendi
  // sayfasına bağlanmaz (adres yok).
  if (dugum.cocuklar.length === 0) {
    const dogrudan = turunSerileri(dugum.id)
    if (dogrudan.length > 0) {
      const kendi: GrupTuru = {
        id: dugum.id,
        kod: dugum.kod,
        slug: kok.slug,
        ad,
        modelSayisi: dogrudan.reduce((t, s) => t + s.modelSayisi, 0),
        markalar: [...new Set(dogrudan.map((s) => s.marka).filter((m): m is string => m !== undefined))].join(' · '),
        seriler: dogrudan,
      }
      if (kok.foto !== undefined) kendi.foto = kok.foto
      turler.push(kendi)
    }
  }

  // Model listesi: türlerin ve doğrudan gruba bağlı serilerin modelleri, tür sırasıyla.
  const sirali = [...new Set([...turler.map((t) => t.id), dugum.id])].flatMap((turId) => uyeler.filter((s) => seriTuru(s.kategori_id) === turId).map((aile) => ({ aile, turId })))
  const okunan = await gruplaOku(sirali, OKUMA_GRUBU, (u) => y.aileModelleri(u.aile.id))
  const alanBaglari = y.aileAlanKodlari === undefined ? new Map<string, ReadonlySet<string>>() : await y.aileAlanKodlari()
  // URN-449: model fotoğrafı tür sayfasıyla aynı okumadan (yalnız kendi `model` fotoğrafı olan modelin galerisi okunur; kalanı tek taramalı seri galerisinden).
  const fotoOkumasi =
    y.fotografliModeller !== undefined && y.seriGorselYollari !== undefined && (y.modelGalerileri !== undefined || y.modelGorselleri !== undefined)
      ? { fotolu: new Set(await y.fotografliModeller()), seriGorselleri: await y.seriGorselYollari() }
      : null
  const galeriler =
    fotoOkumasi === null
      ? new Map<string, readonly KatalogModelGorsel[]>()
      : await galerileriOku(
          { modelGorselleri: y.modelGorselleri ?? (async () => []), ...(y.modelGalerileri === undefined ? {} : { modelGalerileri: y.modelGalerileri }) },
          okunan.flat().filter((m) => fotoOkumasi.fotolu.has(m.id)),
        )
  const seriYollari = new Map<string, string[]>()
  for (const g of fotoOkumasi?.seriGorselleri ?? []) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])
  const modeller: GrupModeli[] = []
  sirali.forEach(({ aile, turId }, i) => {
    const [seriKarti] = seriKartlari([aile], dil)
    const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id) // KTL-391: markasız seri
    // Seri satırı yalnız kısa seri adı (URN-426, OPS 29 Aralık: URN-403 tür eki geri alındı; prototip "kod · akım türü · kısa seri adı"): marka ayrı alanda yazılır (GR-65), seri adına girmez.
    const seriKisaAdi = seriKarti?.kisaAd ?? seriKarti?.ad ?? ''
    for (const model of okunan[i] ?? []) {
      const [b] = modelBaglantilari([model], dil)
      if (b === undefined) continue
      const degerler = sutunlar.map((k) => {
        const d = kartDegerleri(model.teknik, [k], dil)[0]
        return d === undefined ? { v: null } : d.birim === undefined ? { v: d.v } : { v: d.v, birim: d.birim }
      })
      const satirAdi = adBicim(modelSatirAdi(b.ad, marka), dil)
      const satir: GrupModeli = {
        sku: model.sku,
        ad: satirAdi,
        seri: seriSatiri({ seriAdi: seriKisaAdi, urunAdi: satirAdi, markaAdi: marka, markaAyri: true, dil }) ?? seriKisaAdi,
        tur: turId,
        marka_suz: marka ?? '',
        degerler,
        adlar: modelListeAdlari(model, marka === undefined || marka === '' ? undefined : marka, aile.kod),
        adresler: { tr: modelBaglantilari([model], 'tr')[0]?.href ?? null, en: modelBaglantilari([model], 'en')[0]?.href ?? null },
      }
      if (b.href !== undefined) satir.href = b.href
      if (marka !== undefined && marka !== '') satir.marka = marka
      const kodlar = (aile.marka_id === null ? undefined : markaKodlari.get(aile.marka_id)) ?? []
      if (kodlar.length > 0) satir.markaKodlari = kodlar
      // Satırın kodu model kodudur; yoksa SKU (prototip "VRT-16200 · EC · CA ES"; model kodu çoğu satırda boştur).
      satir.kod = modelListeKodu(model)
      const motor = teknikMetni(model.teknik, 'motor_type')
      if (motor !== null) satir.motor = motor
      const cap = teknikSayi(model.teknik, ['diameter_mm'])
      if (cap !== null) satir.cap = cap
      const koruma = teknikMetni(model.teknik, 'ip_rating')
      if (koruma !== null) satir.koruma = koruma
      if (fotoOkumasi === null) {
        if (seriKarti?.foto !== undefined) satir.gorsel = seriKarti.foto
      } else {
        const foto = modelKartFotosu(model.sku, galeriler.get(model.id) ?? [], seriYollari.get(model.id) ?? [], seriKarti?.foto ?? null, true)
        const ilk = foto.gorseller[0]
        if (ilk !== undefined) {
          satir.gorsel = ilk
          satir.seriGorseli = foto.seriGorseli
        }
      }
      const seriMetni = `${seriKarti?.slug ?? ''} ${seriKarti?.ad ?? ''}`.toLocaleLowerCase('en-US')
      if (teknikMetni(model.teknik, 'atex_zone') !== null || teknikMetni(model.teknik, 'atex_marking') !== null || seriMetni.includes('atex')) satir.atex = true
      if (seriMetni.includes('radon')) satir.radon = true
      // GR-41: dilden bağımsız kararlı kimlik (seri kodu); adres parçası (`slug_tr`/`slug_en`) dile göre değişir ve `seri:` hedefiyle eşleşmezdi.
      if (aile.kod !== '') satir.seriKimlik = aile.kod
      const alanlar = alanBaglari.get(aile.id)
      if (alanlar !== undefined && alanlar.size > 0) satir.alanKodlari = [...alanlar]
      // Canlı katalogda faz metin olarak da gelir ("1", "3"; GR-61): sayı ve sayı yazan metin okunur.
      const fazMetni = teknikMetni(model.teknik, 'phase')
      const faz = teknikSayi(model.teknik, ['phase']) ?? (fazMetni === null ? null : Number(fazMetni.trim()))
      if (faz === 1 || faz === 3) satir.faz = faz
      const debi = teknikSayi(model.teknik, ['max_delivery_m3h'])
      if (debi !== null && debi > 0) satir.debi = debi
      const ses = teknikSayi(model.teknik, SES_ANAHTARLARI)
      if (ses !== null) satir.ses = ses
      const sicak = teknikSayi(model.teknik, ['max_operating_temperature_c', 'max_ambient_temp_c'])
      if (sicak !== null) satir.sicak = sicak
      const nem = teknikMantik(model.teknik, 'has_humidistat')
      const zaman = teknikMantik(model.teknik, 'has_timer')
      // Alanı hiç olmayan model de "sensörsüz" (sade) sayılır: tür sayfasındaki `bulucuDegerleri` ve prototip (kosul.v2) aynı kural.
      satir.kontrol = nem === true ? 'nem' : zaman === true ? 'zaman' : 'sade'
      const egri = teknikEgrisi(model.teknik)
      if (egri !== null) satir.egri = egri
      modeller.push(satir)
    }
  })
  // Varsayılan sıra (prototip katalog.js modeller(), Recep 27 Ekim): değer sütunları tam olan modeller önce, eksikler sona; eşitte veri sırası korunur (Array.sort kararlı).
  const doluSayisi = (m: GrupModeli): number => m.degerler.filter((d) => d.v !== null && d.v !== undefined).length
  modeller.sort((a, b) => doluSayisi(b) - doluSayisi(a))

  const tanim = dilAdi(dugum.aciklama_tr, dugum.aciklama_en, dil)
  const sss = sorular.flatMap((q): GrupSorusu[] => {
    const soru = dilAdi(q.soru_tr, q.soru_en, dil)
    const cevap = dilAdi(q.cevap_tr, q.cevap_en, dil)
    return soru === null || cevap === null ? [] : [{ soru, cevap }]
  })
  const kapakFoto = turler[0]?.foto ?? kok.foto
  const ilgili = ilgiliTurler(await y.baglantilar(dugum.kod), agac, dugum.id, dil, sayimlar, seriler, markalar)
  const icerik: GrupIcerigi = { id: dugum.id, kod: dugum.kod, ad, tanim, turSayisi: turler.length, modelSayisi: modeller.length, turler, ilgili, modeller, sutunlar, turAdlari, sss }
  if (kapakFoto !== undefined) icerik.kapakFoto = kapakFoto
  return icerik
}
