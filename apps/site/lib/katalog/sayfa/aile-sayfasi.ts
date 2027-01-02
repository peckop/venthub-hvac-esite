import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogMarka, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { katalogDosyasiAdi, type AileIcerik } from './aile-icerik'
import { markasizAd } from './grup-istemci'
import { dilAdi, urunlerAdresi } from './icerik'
import { ozetiYaz, type SeriOzeti, type SeriOzetiSayi, type SeriSayfasi } from './seri-sayfasi'

/**
 * Seri ailesi (üst aile) sayfasının okuyucusu (URN: "Seri ailesi sayfası (tam)", prototip `Aile.dc.html` aile kipi: kapak 21, 157-159).
 * SAF + DI: okumalar `AileYukleyicileri` ile gelir (gerçek bağlama `aile-sayfasi-yukleyiciler.ts`), kural burada. Yeni DB okuması YOKTUR:
 * alt serilerin sayıları, fotoğrafı ve açıklaması seri sayfasıyla AYNI okuyucudan (`seriSayfasi`) alınır, böylece aile ile seri aynı sayıyı gösterir.
 * Okuma hatası fırlatılır (sayfa önbelleğe girmez); üst aile yoksa ya da bu dilde adı boşsa `null`.
 *
 * Kapak kuralı (prototip `heroV`): ana fotoğraf ailenin en sessiz serisinin fotoğrafı (hiçbirinde ses yoksa fotoğrafı olan ilk seri); küçük
 * resimler fotoğrafı olan her alt seri, seri sırasıyla (üst sınır yok); iki ve daha çok fotoğraf yoksa küçük resim satırı çizilmez (`PageCover`).
 * Aile cümlesi: içerik dosyası bu depoda yok; prototipin yedeği "ilk serinin açıklaması" uygulanır, yoksa `null` (çağıran "—" çizer).
 * Veri olmayan alan uydurulmaz: sayı `null`, fotoğraf yok, açıklama `null`; `bos` listesi canlıda neyin boş olduğunu söyler.
 */

export interface AileYukleyicileri {
  /** Üst aile satırı (adres dilinin slug'ıyla); yoksa `null`. */
  ustAile(slug: string, dil: Dil): Promise<KatalogUstAile | null>
  /** Üst ailenin yayındaki serileri (katalog sırasıyla). */
  ustAileSerileri(ustAileId: string): Promise<readonly KatalogAile[]>
  markalar(): Promise<readonly KatalogMarka[]>
  /** Alt serinin sayfa verisi (`seriSayfasi`); seri bulunamazsa ya da bu dilde adı boşsa `null`. */
  seri(slug: string, adres: string, dil: Dil): Promise<SeriSayfasi | null>
  /**
   * Ailenin editoryal içeriği (`katalog_ust_aile.icerik`, çözülmüş); içerik yoksa `null`. Gerçek bağlama kolon migration'la gelene kadar
   * HER ZAMAN `null` döner (OPS-825): içeriğe bağlı bölümler çizilmez.
   */
  icerik(ustAileId: string): Promise<AileIcerik | null>
}

export interface AileSerisi {
  /** Seri kodu (`katalog_aile.kod`): `AileIcerik.ozet` ve `katalogModu.sayfa` anahtarı. */
  kod: string
  slug: string
  ad: string
  kisaAd?: string
  adres: string
  /** Seri açıklaması (blok metni); yoksa `null`. */
  tanim: string | null
  /** Kapak fotoğrafı (serinin kapağı, yoksa ilk modelin fotoğrafı); yoksa alan yok. */
  foto?: string
  /** Fotoğrafın alt metni: marka · seri · tür. */
  fotoAlt: string
  modelSayisi: number
  ozet: SeriOzeti
  /** Serinin en düşük ses değeri (dB(A), en sessiz seriyi seçmek için); verisi yoksa `null`. */
  sesMin: number | null
}

export interface AileKucukResim {
  src: string
  ad: string
  alt: string
}

export interface AileSayfasi {
  ad: string
  adres: string
  marka?: { ad: string; logo?: string }
  /** Üst etiket ("marka · tür"): tür adı ilk serinin kategorisi; ikisi de yoksa boş. */
  etiket: string
  /** Aile cümlesi (ilk dolu seri açıklaması); yoksa `null`. */
  tanim: string | null
  seriler: AileSerisi[]
  modelSayisi: number
  /** Aile sayıları: en düşük ses, çap aralığı, en yüksek debi, en yüksek basınç (alt serilerin birleşimi). */
  ozet: SeriOzeti
  kapak: {
    /** Ana fotoğraf; hiçbir alt seride yoksa alan yok. */
    foto?: string
    alt: string
    /** Fotoğrafı olan her alt seri (seri sırasıyla); çizen taraf en az iki olunca küçük resim satırını açar. */
    kucukler: AileKucukResim[]
  }
  /** Editoryal içerik; `null` iken içeriğe bağlı bölümler çizilmez. */
  icerik: AileIcerik | null
  /** Katalog modu veri dosyası adı (`katalogDosyasiAdi`); katalog modu yoksa ya da ad çözülemezse alan yok (düğme çizilmez). */
  katalogDosyasi?: string
  /** Seri sayfası verileri (`seriler` ile aynı sırada): model listesi, fark, ses, ölçü, aksesuar ve SSS bölümleri bunlardan kurulur. */
  detay: SeriSayfasi[]
  /** Canlıda boş olan alanların kısa listesi (örn. "seri:lineo-es:foto"): bakım ve Katalog'a veri isteği için; çizimi etkilemez. */
  bos: string[]
}

const slugKolonu = (satir: { slug_tr: string | null; slug_en: string | null }, dil: Dil): string | null => (dil === 'tr' ? satir.slug_tr : satir.slug_en)

/** Alt serilerin sayısal özetlerini tek aile özetine birleştirir (ses en küçük, çap alt-üst, debi ve basınç en büyük). */
export function aileOzetiSayi(parcalar: ReadonlyArray<SeriOzetiSayi | undefined>): SeriOzetiSayi {
  const dolu = parcalar.flatMap((p) => (p === undefined ? [] : [p]))
  const sec = (k: 'ses' | 'capAlt' | 'capUst' | 'debi' | 'basinc', f: (...n: number[]) => number): number | null => {
    const d = dolu.flatMap((p) => (p[k] === null ? [] : [p[k]]))
    return d.length === 0 ? null : f(...d)
  }
  return { ses: sec('ses', Math.min), capAlt: sec('capAlt', Math.min), capUst: sec('capUst', Math.max), debi: sec('debi', Math.max), basinc: sec('basinc', Math.max) }
}

export async function aileSayfasi(slug: string, adres: string, dil: Dil, y: AileYukleyicileri): Promise<AileSayfasi | null> {
  const ust = await y.ustAile(slug, dil)
  if (ust === null) return null
  const ad = ust.ad.trim()
  if (ad === '') return null
  const [satirlar, markalar, icerik] = await Promise.all([y.ustAileSerileri(ust.id), y.markalar(), y.icerik(ust.id)])

  const bos: string[] = []
  const seriler: AileSerisi[] = []
  const detay: SeriSayfasi[] = []
  const sayilar: Array<SeriOzetiSayi | undefined> = []
  let tur = ''
  // Seri sayfaları paralel okunur (sıra korunur); her okuma seri sayfasının önbellekli yükleyicileridir.
  const okunan = await Promise.all(
    satirlar.map(async (satir) => {
      const seriAdi = dilAdi(satir.ad_tr, satir.ad_en, dil)
      const seriSlug = slugKolonu(satir, dil)
      if (seriAdi === null || seriSlug === null) return null
      const seriAdresi = urunlerAdresi(dil, seriSlug, ['aile'])
      if (seriAdresi === undefined) return null
      return { satir, seriSlug, seriAdresi, s: await y.seri(seriSlug, seriAdresi, dil) }
    }),
  )
  for (const o of okunan) {
    if (o === null) continue
    const { satir, seriSlug, seriAdresi, s } = o
    if (s === null) {
      bos.push(`seri:${satir.kod}:sayfa`)
      continue
    }
    if (tur === '') tur = s.kategoriler[s.kategoriler.length - 1]?.ad ?? ''
    const marka = s.marka?.ad ?? ''
    const kayit: AileSerisi = {
      kod: satir.kod,
      slug: seriSlug,
      ad: s.kisaAd ?? s.ad,
      adres: seriAdresi,
      tanim: s.tanim,
      fotoAlt: [marka, markasizAd(s.ad, marka === '' ? undefined : marka), s.kategoriler[s.kategoriler.length - 1]?.ad ?? ''].filter((x) => x !== '').join(' · '),
      modelSayisi: s.modelSayisi,
      ozet: s.ozet,
      sesMin: s.ozetSayi?.ses ?? null,
    }
    if (s.kisaAd !== undefined) kayit.kisaAd = s.kisaAd
    if (s.kapakFoto !== undefined) kayit.foto = s.kapakFoto
    else bos.push(`seri:${satir.kod}:foto`)
    if (s.tanim === null) bos.push(`seri:${satir.kod}:tanim`)
    if (s.ozetSayi?.ses === undefined || s.ozetSayi.ses === null) bos.push(`seri:${satir.kod}:ses`)
    seriler.push(kayit)
    detay.push(s)
    sayilar.push(s.ozetSayi)
  }

  const ilkMarka = markalar.find((m) => m.id === ust.marka_id)
  const markaAdi = ilkMarka?.ad.trim() ?? ''
  const logo = ilkMarka?.logo_yol?.trim() ?? ''
  const fotolu = seriler.filter((s) => s.foto !== undefined)
  // Ana fotoğraf: en sessiz seri; sesi olan yoksa fotoğrafı olan ilk seri (prototip `sesMin` sıralaması, yoksa ilk fotolu).
  const sesliFotolu = fotolu.filter((s) => s.sesMin !== null).sort((a, b) => (a.sesMin ?? 0) - (b.sesMin ?? 0))
  const ana = sesliFotolu[0] ?? fotolu[0]
  const tanim = seriler.find((s) => s.tanim !== null)?.tanim ?? null
  if (tanim === null) bos.push('aile:tanim')
  if (ana === undefined) bos.push('aile:foto')
  if (markaAdi === '') bos.push('aile:marka')

  const sonuc: AileSayfasi = {
    ad,
    adres,
    etiket: [markaAdi, tur].filter((x) => x !== '').join(' · '),
    tanim,
    seriler,
    modelSayisi: seriler.reduce((t, s) => t + s.modelSayisi, 0),
    ozet: ozetiYaz(aileOzetiSayi(sayilar), dil),
    kapak: {
      alt: [markaAdi, ad, tur].filter((x) => x !== '').join(' · '),
      kucukler: fotolu.flatMap((s) => (s.foto === undefined ? [] : [{ src: s.foto, ad: s.ad, alt: s.fotoAlt }])),
    },
    icerik,
    detay,
    bos,
  }
  if (markaAdi !== '') sonuc.marka = logo === '' ? { ad: markaAdi } : { ad: markaAdi, logo }
  if (ana?.foto !== undefined) sonuc.kapak.foto = ana.foto
  const katalogAdi = icerik?.katalogModu == null ? null : katalogDosyasiAdi(icerik.katalogModu, ust.kod)
  if (katalogAdi !== null) sonuc.katalogDosyasi = katalogAdi
  return sonuc
}
