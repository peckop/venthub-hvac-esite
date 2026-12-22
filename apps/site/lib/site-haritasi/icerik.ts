import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { dilAdi, urunlerAdresi } from '@/lib/katalog/sayfa/icerik'
import { rotaAdresi, type RotaTuru } from '@/lib/rota'
import type { SiteHaritasiSerisi } from './veri'

/**
 * Site haritası sayfasının içeriği (URN-242). SAF ve SUNUCU tarafı. Prototip `templates/site-haritasi/SiteHaritasi.dc.html`
 * ve `_kart/katalog.js` `agac()`: ürün grubu › tür (ara kademe girintili) › seri; altında Kaynaklar, Şirket, Yasal.
 *
 * Ağaç kuralları (prototiple aynı):
 *  - Yalnız yayında modeli olan seri, tür ve grup girer; adı o dilde boş olan girmez.
 *  - Seri adı kısa addır, yoksa adıdır. Türün tek serisi varsa seri satırı yazılmaz.
 *  - Ara kademenin görünen tek alt türü varsa ara kademe atlanır.
 *  - Kökün kendi serileri, grup adıyla bir tür olur (menüdeki kuralla aynı: `lib/katalog/menu/menu.ts`).
 * Adres kuralı `lib/katalog/sayfa/icerik.ts`: rota tablosu çözmüyorsa bağlantı yok, ad düz metin kalır.
 */

/** Ağaç düğümü: `KategoriDugumu`nun bu kurucunun okuduğu kısmı. */
export interface HaritaDugumu {
  id: string
  kod: string
  ad_tr: string | null
  ad_en: string | null
  slug_tr: string | null
  slug_en: string | null
  cocuklar: HaritaDugumu[]
}

export interface HaritaBaglantisi {
  id: string
  ad: string
  href?: string
}

export interface HaritaTuru extends HaritaBaglantisi {
  derinlik: number
  seriler: HaritaBaglantisi[]
}

export interface HaritaGrubu extends HaritaBaglantisi {
  turler: HaritaTuru[]
}

export interface HaritaBolumu {
  id: string
  ad: string
  baglantilar: HaritaBaglantisi[]
}

const EN_DERIN = 3

const baglanti = (id: string, ad: string, href: string | undefined): HaritaBaglantisi =>
  href === undefined ? { id, ad } : { id, ad, href }

/** Görünen düğüm: `kendi` doğrudan serileri, `alt` görünen alt düğümler. İkisi de boş düğüm kurulmaz. */
interface Dugum {
  bag: HaritaBaglantisi
  kendi: HaritaBaglantisi[]
  alt: Dugum[]
}

function kur(dugum: HaritaDugumu, dil: Dil, seriler: ReadonlyMap<string, HaritaBaglantisi[]>): Dugum | null {
  const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
  if (ad === null) return null
  const kendi = seriler.get(dugum.id) ?? []
  const alt = dugum.cocuklar.map((c) => kur(c, dil, seriler)).filter((c): c is Dugum => c !== null)
  if (kendi.length === 0 && alt.length === 0) return null
  const slug = dil === 'tr' ? dugum.slug_tr : dugum.slug_en
  return { bag: baglanti(dugum.kod, ad, urunlerAdresi(dil, slug, ['kategori'])), kendi, alt }
}

const tur = (bag: HaritaBaglantisi, derinlik: number, kendi: HaritaBaglantisi[]): HaritaTuru => ({
  ...bag,
  derinlik: Math.min(derinlik, EN_DERIN),
  seriler: kendi.length < 2 ? [] : kendi,
})

function turleriYaz(dugum: Dugum, derinlik: number, cikti: HaritaTuru[]): void {
  const tek = dugum.alt[0]
  if (dugum.kendi.length === 0 && dugum.alt.length === 1 && tek !== undefined) {
    turleriYaz(tek, derinlik, cikti)
    return
  }
  cikti.push(tur(dugum.bag, derinlik, dugum.kendi))
  for (const alt of dugum.alt) turleriYaz(alt, derinlik + 1, cikti)
}

/** Kategoriye göre seri bağlantıları, verilen (kategori sayfasındaki) sırayla. */
function seriHaritasi(seriler: readonly SiteHaritasiSerisi[], dil: Dil): Map<string, HaritaBaglantisi[]> {
  const harita = new Map<string, HaritaBaglantisi[]>()
  for (const s of seriler) {
    if (s.katalog_model.length === 0) continue
    const ad = dilAdi(s.kisa_ad_tr, s.kisa_ad_en, dil) ?? dilAdi(s.ad_tr, s.ad_en, dil)
    if (ad === null) continue
    const bag = baglanti(s.id, ad, urunlerAdresi(dil, dil === 'tr' ? s.slug_tr : s.slug_en, ['aile']))
    const liste = harita.get(s.kategori_id)
    if (liste === undefined) harita.set(s.kategori_id, [bag])
    else liste.push(bag)
  }
  return harita
}

export function siteHaritasiGruplari(agac: readonly HaritaDugumu[], seriler: readonly SiteHaritasiSerisi[], dil: Dil): HaritaGrubu[] {
  const harita = seriHaritasi(seriler, dil)
  const gruplar: HaritaGrubu[] = []
  for (const kok of agac) {
    const d = kur(kok, dil, harita)
    if (d === null) continue
    const turler: HaritaTuru[] = []
    for (const alt of d.alt) turleriYaz(alt, 0, turler)
    if (d.kendi.length > 0) turler.push(tur(d.bag, 0, d.kendi))
    gruplar.push({ ...d.bag, turler })
  }
  return gruplar
}

interface Satir {
  anahtar: SozlukAnahtari
  tur: RotaTuru
  kimlik: string
}

/** Prototipin `bolumler` dizisi: aynı sıra, anahtar ve hedef (satış kipi satırları yeni sitede yok). */
const BOLUM_SATIRLARI: ReadonlyArray<{ id: string; baslik: SozlukAnahtari; satirlar: readonly Satir[] }> = [
  {
    id: 'kesfet',
    baslik: 'ds.kaynaklar',
    satirlar: [
      { anahtar: 'ds.uygulama-alanlari', tur: 'kok', kimlik: 'uygulama-alanlari' },
      { anahtar: 'f.markalar', tur: 'kok', kimlik: 'markalar' },
      { anahtar: 'ds.rehberler', tur: 'kok', kimlik: 'bilgi-merkezi' },
      { anahtar: 't.hesapla', tur: 'sabit', kimlik: 'hesapla' },
      { anahtar: 'ds.belgeler', tur: 'sabit', kimlik: 'belgeler' },
    ],
  },
  {
    id: 'kurumsal',
    baslik: 'f.sirket',
    satirlar: [
      { anahtar: 'f.hak', tur: 'sabit', kimlik: 'hakkimizda' },
      { anahtar: 'f.iletisim', tur: 'sabit', kimlik: 'iletisim' },
      { anahtar: 'f.soru', tur: 'sabit', kimlik: 'iletisim' },
      { anahtar: 'f.sss', tur: 'sabit', kimlik: 'destek' },
    ],
  },
  {
    id: 'yasal',
    baslik: 'ds.yasal',
    satirlar: [
      { anahtar: 'f.kvkk', tur: 'sabit', kimlik: 'yasal-kvkk' },
      { anahtar: 'f.gizlilik', tur: 'sabit', kimlik: 'yasal-gizlilik' },
      { anahtar: 'f.cerez', tur: 'sabit', kimlik: 'yasal-cerez' },
      { anahtar: 'f.kullanim', tur: 'sabit', kimlik: 'yasal-kullanim' },
    ],
  },
]

export function siteHaritasiBolumleri(dil: Dil): HaritaBolumu[] {
  const s = sozluk(dil)
  return BOLUM_SATIRLARI.map((bolum) => ({
    id: bolum.id,
    ad: s[bolum.baslik],
    baglantilar: bolum.satirlar.map((x) =>
      baglanti(x.anahtar, s[x.anahtar].replace(/\s*→\s*$/, ''), rotaAdresi(x.tur, x.kimlik, dil) ?? undefined),
    ),
  }))
}
