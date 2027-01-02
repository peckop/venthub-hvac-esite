import type { Dil } from '@/lib/dil'
import { BOLUMLER, ROTA_TABLOSU, rotaAdresi } from '@/lib/rota'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type {
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogMarka,
  KatalogMarkaSerisi,
  KatalogUygulamaAlani,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import { kategoriAdlari } from './anasayfa'
import { UYGULAMA_ALANLARI_BOLUMU } from './anasayfa-adres'
import { BINA_SIRASI, kategoriBilgileri } from './anasayfa-mahal'
import { markasizAd } from './grup-istemci'
import { dilAdi, urunlerAdresi } from './icerik'
import { bolumSeriKumeleri, parcalarMahalaGore, type MahalDunyasi } from './mahal'

/**
 * Uygulama alanları liste ve mahal sayfalarının VERİSİ (URN-233, URN-234; şartname UA-141…UA-149; prototip `UygulamaAlanlari.dc.html`, `UygulamaAlani.dc.html`,
 * `katalog.js` `alan`). SAF: DB satırlarını alır, düz veri verir; sorgu atmaz, çizmez. Çizim `app/.../_bilesen/uygulama-alanlari-govdesi.tsx` ve `uygulama-alani-govdesi.tsx`'tir.
 *
 * TOPLU OKUMA: sayfa başına bir kez ve mekân sayısından bağımsız (61 eşzamanlı sorgu DB'yi düşürmüştü, #3193 dersi): mahal, parça, bölüm, kalem, alan, seri etiketi,
 * kategori ağacı, marka adları ve model sayılı seriler (`markaSerileriYukle`: tek sorgu, gömülü model kimlikleri) okunur. Mekân başına ya da seri başına sorgu YOKTUR.
 * Hepsi önbellekli ve etiketlidir; hata YUTULMAZ (yükleyici düşerse sayfa düşer, ISR son iyi sayfayı korur).
 *
 * Bölümün serileri (prototip `KT.alan`, UA-105; ana sayfa ile AYNI kural: `mahal.ts` `bolumSeriKumeleri`): `kural_etiket` BOŞ ama `kural_tur` DOLUysa etiket şartı ARANMAZ,
 * türün yayındaki TÜM serileri girer; ikisi de doluysa kesişim; kalem ekler ya da çıkarır; modeli olmayan seri çizilmez. Sıra: model sayısına göre çoktan aza (kararlı).
 * Tür tekrarı süzmesi (ana sayfa `turGor`) bu sayfalarda YOKTUR: aynı seri iki bölümde tekrar edebilir (Otopark), SAYIM tekildir (UA-106).
 *
 * Adres: yalnız rota tablosundan (`rotaAdresi`); kodda elle yol yok. Sığınak ayrı sayfa değildir (`yonlenir`), bağlantısı doğrudan ürün grubuna gider (UA-148).
 */

/** Uygulama alanları kökünün bu dildeki bölüm adı mı? Bölüm adı dize olarak yazılmaz (kaynak bekçisi): kimlik `bolum.ts` listesinden gelir. */
export function uygulamaAlanlariKokuMu(dil: Dil, bolum: string): boolean {
  return BOLUMLER[UYGULAMA_ALANLARI_BOLUMU][dil] === bolum
}

/** Liste sayfasının karo sırası: önce binalar, sonra mekânlar (prototip `uygulama-alani.json` mahaller dizisi; tabloda `sira` kolonu yoktur, UA-29). Listede olmayan mahal sona, koda göre. */
export const MEKAN_SIRASI = [
  'banyo-tuvalet',
  'mutfak',
  'yasam-calisma-alani',
  'kapali-havuz-spa',
  'laboratuvar',
  'proses-alani',
  'kaplama-hatti',
  'atex',
  'bina-girisi',
  'siginak',
  'otopark',
] as const

const TUM_SIRA: readonly string[] = [...BINA_SIRASI, ...MEKAN_SIRASI]

function mahalSirasi(a: KatalogMahal, b: KatalogMahal): number {
  const i = TUM_SIRA.indexOf(a.kod)
  const j = TUM_SIRA.indexOf(b.kod)
  return (i < 0 ? TUM_SIRA.length : i) - (j < 0 ? TUM_SIRA.length : j) || a.kod.localeCompare(b.kod)
}

/** Sayfanın DB'den okuduğu yükleyiciler (DI; gerçek bağlama `uygulama-alanlari-yukleyiciler.ts`). Hepsi hatayı aynen yükseltir. */
export interface UygulamaAlanlariYukleyicileri {
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  mahalListesi(): Promise<readonly KatalogMahal[]>
  mahalParcalari(): Promise<readonly KatalogMahalParcasi[]>
  uygulamaBolumleri(): Promise<readonly KatalogUygulamaBolumu[]>
  bolumKalemleri(): Promise<readonly KatalogBolumKalemi[]>
  uygulamaAlanlari(): Promise<readonly KatalogUygulamaAlani[]>
  aileUygulamaEtiketleri(): Promise<readonly KatalogAileUygulama[]>
  /** Yayındaki, yayında modeli olan seriler ve model sayıları (tek sorgu). */
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
  markaListesi(): Promise<readonly KatalogMarka[]>
}

export interface UygulamaListeKaro {
  /** Mahal kodu. */
  kimlik: string
  ad: string
  /** Mekânın bölüm adları, parça sırasıyla ve tekrarsız; serisi olmayan ve bu dilde adı olmayan bölüm düşer. */
  bolumler: string[]
  /** Tekil seri sayısı ve o serilerin model toplamı. Serisi olmayan mahalde 0 ve 0 (çizen sayı satırını çizmez). */
  seriSayisi: number
  modelSayisi: number
  /** Alan simgesi kimliği: mahalin ilk parçasının alanının kodu (`alanSimgesi`); parçası yoksa `null`. */
  simgeKimligi: string | null
  href: string
}

export interface UygulamaHikayesi {
  ust?: string
  baslik: string
  metin?: string
  gorsel: string | null
  tam: boolean
}

export interface UygulamaMekanKarti {
  kimlik: string
  ad: string
  alt?: string
  href: string
}

export interface UygulamaSeriKarti {
  slug: string
  ad: string
  marka?: string
  modelSayisi: number
  foto?: string
  /** Seri sayfası (rota tablosundan); tabloda çözülmüyorsa yok. */
  href?: string
}

export interface UygulamaBolumVerisi {
  /** `<alan kodu>-<bölüm kodu>` (UA-99): bağlantıyla kaydırma hedefi. */
  id: string
  baslik: string
  /** Bölümün serilerinin ürün türü (kategori) adları, tekil ve seri sırasıyla. */
  turler: string[]
  seriler: UygulamaSeriKarti[]
}

export interface UygulamaSayfaVerisi {
  tur: 'bina' | 'mekan'
  kimlik: string
  ad: string
  hikaye: UygulamaHikayesi | null
  /** Yalnız bina: `mekanlar` sırasıyla, bu dilde adı ve adresi olanlar. */
  mekanKartlari: UygulamaMekanKarti[]
  /** Yalnız mekân: parça sırasıyla, serisi olmayan bölüm yoktur. */
  bolumler: UygulamaBolumVerisi[]
}

const boslukTemiz = (yol: string | null): string | null => {
  const temiz = yol?.trim() ?? ''
  return temiz === '' ? null : temiz
}

/**
 * Mahal sayfasının bağlantı adresi: rota tablosundan, bu dilde yoksa öbür dildeki adresi (ana sayfa ile aynı yedek kuralı DEĞİL: sayfa o dilde yoksa bağlantı verilmez, 404'e gitmez).
 * Sığınak gibi ayrı sayfası olmayan kayıt (`yonlenir`) doğrudan hedef sayfanın adresine gider (301 sıçraması yok, UA-148); hedef de çözülemezse `null`.
 */
export function uygulamaAdresi(kod: string, dil: Dil): string | null {
  const kayit = ROTA_TABLOSU.find((k) => k.tur === 'uygulama' && k.kimlik === kod)
  if (kayit?.yonlenir !== undefined) return rotaAdresi(kayit.yonlenir.tur, kayit.yonlenir.kimlik, dil)
  return rotaAdresi('uygulama', kod, dil)
}

interface BolumCikisi {
  bolumId: string
  alanKod: string
  kod: string
  ad: string | null
  /** Modeli olan, bu dilde adı olan seriler; model sayısına göre çoktan aza (kararlı: bölümün kural sırası korunur). */
  seriler: KatalogMarkaSerisi[]
}

interface Dunya {
  mahaller: KatalogMahal[]
  /** mahal kimliği -> parça sırasıyla bölümler. */
  bolumleri: Map<string, BolumCikisi[]>
  /** mahal kimliği -> ilk parçanın alan kodu (simge kimliği; serisi olmayan ilk parça da sayılır, prototip `m.parca[0][0]`). */
  ilkAlan: Map<string, string>
  kategoriAdi: ReadonlyMap<string, string>
  markaAdi: ReadonlyMap<string, string>
}

/** Tüm mahallerin bölümleri ve serileri TEK geçişte kurulur (sayfa başına bir kez). */
async function dunyaKur(dil: Dil, y: UygulamaAlanlariYukleyicileri): Promise<Dunya> {
  const [agac, mahaller, parcalar, bolumler, kalemler, alanlar, etiketler, seriler, markalar] = await Promise.all([
    y.kategoriAgaci(),
    y.mahalListesi(),
    y.mahalParcalari(),
    y.uygulamaBolumleri(),
    y.bolumKalemleri(),
    y.uygulamaAlanlari(),
    y.aileUygulamaEtiketleri(),
    y.seriler(),
    y.markaListesi(),
  ])
  const adli = mahaller.filter((m) => dilAdi(m.ad_tr, m.ad_en, dil) !== null).sort(mahalSirasi)
  const dunya: MahalDunyasi = { mahaller: adli, parcalar, bolumler, kalemler, alanlar, etiketler, aileler: seriler, kategoriler: kategoriBilgileri(agac) }
  const kumeler = bolumSeriKumeleri(dunya)
  const modelSayisi = new Map(seriler.map((s) => [s.id, s.model_sayisi] as const))
  const parcaSirasi = parcalarMahalaGore(dunya)
  const bolumleri = new Map<string, BolumCikisi[]>()
  const ilkAlan = new Map<string, string>()
  for (const mahal of adli) {
    const cikis: BolumCikisi[] = []
    for (const bolumId of parcaSirasi.get(mahal.id) ?? []) {
      const kume = kumeler.get(bolumId)
      if (kume === undefined) continue
      if (!ilkAlan.has(mahal.id)) ilkAlan.set(mahal.id, kume.alanKod)
      const secili = kume.aileler
        .filter((a) => (modelSayisi.get(a.id) ?? 0) > 0 && dilAdi(a.ad_tr, a.ad_en, dil) !== null)
        .map((a) => ({ ...a, model_sayisi: modelSayisi.get(a.id) ?? 0 }))
        .sort((p, q) => q.model_sayisi - p.model_sayisi)
      if (secili.length === 0) continue
      cikis.push({ bolumId, alanKod: kume.alanKod, kod: kume.bolum.kod, ad: dilAdi(kume.bolum.ad_tr, kume.bolum.ad_en, dil), seriler: secili })
    }
    bolumleri.set(mahal.id, cikis)
  }
  return {
    mahaller: adli,
    bolumleri,
    ilkAlan,
    kategoriAdi: kategoriAdlari(agac, dil),
    markaAdi: new Map(markalar.map((m) => [m.id, m.ad.trim()] as const)),
  }
}

/** Liste sayfası: bina ve mekân karoları (UA-29, UA-44…UA-59). */
export async function uygulamaListeVerisi(dil: Dil, y: UygulamaAlanlariYukleyicileri): Promise<UygulamaListeKaro[]> {
  const d = await dunyaKur(dil, y)
  const karolar: UygulamaListeKaro[] = []
  for (const mahal of d.mahaller) {
    const ad = dilAdi(mahal.ad_tr, mahal.ad_en, dil)
    const href = uygulamaAdresi(mahal.kod, dil)
    // Adresi olmayan mahal listede çizilmez: bağlantısız karo "tıklanmaz kart" olurdu (ödünç adres yok).
    if (ad === null || href === null) continue
    const bolumleri = d.bolumleri.get(mahal.id) ?? []
    const tekil = new Map<string, number>()
    for (const b of bolumleri) for (const s of b.seriler) tekil.set(s.id, s.model_sayisi)
    const adlar: string[] = []
    for (const b of bolumleri) if (b.ad !== null && !adlar.includes(b.ad)) adlar.push(b.ad)
    karolar.push({
      kimlik: mahal.kod,
      ad,
      bolumler: adlar,
      seriSayisi: tekil.size,
      modelSayisi: [...tekil.values()].reduce((toplam, n) => toplam + n, 0),
      simgeKimligi: d.ilkAlan.get(mahal.id) ?? null,
      href,
    })
  }
  return karolar
}

/** Mahal sayfası (bina türü ya da mekân). Kod mahal listesinde yoksa ya da adı bu dilde boşsa `null` (404). */
export async function uygulamaSayfaVerisi(dil: Dil, kod: string, y: UygulamaAlanlariYukleyicileri): Promise<UygulamaSayfaVerisi | null> {
  const d = await dunyaKur(dil, y)
  const mahal = d.mahaller.find((m) => m.kod === kod)
  if (mahal === undefined) return null
  const ad = dilAdi(mahal.ad_tr, mahal.ad_en, dil)
  if (ad === null) return null
  const bina = mahal.tip !== 'mekan'

  // Hikâye: başlık ve metin birlikte dolu ya da birlikte boştur (tablo kısıtı); başlık bu dilde yoksa hikâye yoktur (ödünç yok).
  const hikayeBaslik = dilAdi(mahal.hikaye_baslik_tr, mahal.hikaye_baslik_en, dil)
  let hikaye: UygulamaHikayesi | null = null
  if (hikayeBaslik !== null) {
    hikaye = { baslik: hikayeBaslik, gorsel: boslukTemiz(mahal.hikaye_gorsel), tam: mahal.hikaye_tam }
    const ust = dilAdi(mahal.hikaye_ust_tr, mahal.hikaye_ust_en, dil)
    if (ust !== null) hikaye.ust = ust
    const metin = dilAdi(mahal.hikaye_metin_tr, mahal.hikaye_metin_en, dil)
    if (metin !== null) hikaye.metin = metin
  }

  const mekanKartlari: UygulamaMekanKarti[] = []
  if (bina) {
    for (const mekanKod of mahal.mekanlar) {
      const m = d.mahaller.find((x) => x.kod === mekanKod)
      const mekanAd = m === undefined ? null : dilAdi(m.ad_tr, m.ad_en, dil)
      const href = uygulamaAdresi(mekanKod, dil)
      if (m === undefined || mekanAd === null || href === null) continue
      const kart: UygulamaMekanKarti = { kimlik: m.kod, ad: mekanAd, href }
      const alt = dilAdi(m.baslik_tr, m.baslik_en, dil)
      if (alt !== null) kart.alt = alt
      mekanKartlari.push(kart)
    }
  }

  const bolumler: UygulamaBolumVerisi[] = []
  if (!bina) {
    for (const b of d.bolumleri.get(mahal.id) ?? []) {
      // Bölüm adı bu dilde yoksa bölüm çizilmez (ödünç yok; ana sayfa ile aynı).
      if (b.ad === null) continue
      const turler: string[] = []
      const seriler = b.seriler.map((a): UygulamaSeriKarti => {
        const tur = d.kategoriAdi.get(a.kategori_id)
        if (tur !== undefined && !turler.includes(tur)) turler.push(tur)
        const slug = (dil === 'tr' ? a.slug_tr : a.slug_en)?.trim() ?? ''
        const marka = a.marka_id === null ? undefined : d.markaAdi.get(a.marka_id)
        // DS kart başlığı markayı kendisi başa koyar; veritabanı adı markayla başlıyorsa önce atılır (URN-276: "Vortice Vortice Vort…").
        const kart: UygulamaSeriKarti = { slug: slug === '' ? a.kod : slug, ad: markasizAd(dilAdi(a.ad_tr, a.ad_en, dil) ?? a.kod, marka), modelSayisi: a.model_sayisi }
        if (marka !== undefined && marka !== '') kart.marka = marka
        const foto = boslukTemiz(a.kapak_gorsel_yol)
        if (foto !== null) kart.foto = foto
        // Seri sayfası adresi rota tablosundan: tabloda çözülmeyen slug için bağlantı verilmez (404'e götürmez).
        const href = urunlerAdresi(dil, slug, ['aile'])
        if (href !== undefined) kart.href = href
        return kart
      })
      bolumler.push({ id: `${b.alanKod}-${b.kod}`, baslik: b.ad, turler, seriler })
    }
  }
  return { tur: bina ? 'bina' : 'mekan', kimlik: mahal.kod, ad, hikaye, mekanKartlari, bolumler }
}
