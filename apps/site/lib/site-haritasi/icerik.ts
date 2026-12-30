import { sozluk, type SozlukAnahtari } from '@/i18n'
import { ACIK_ARACLAR } from '@/lib/hesaplayici/araclar'
import type { Dil } from '@/lib/dil'
import { GRUP_KADEMELERI } from '@/lib/katalog/sayfa/grup-kademe-tohum'
import { MEKAN_SERI_SIRASI, siraNo } from '@/lib/katalog/prototip-sira'
import { dilAdi, seriGorunenAdi, urunlerAdresi } from '@/lib/katalog/sayfa/icerik'
import { rotaAdresi, type RotaTuru } from '@/lib/rota'
import adresTohumu from '@/lib/rota/tohum/adres.json'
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

/**
 * Kategoriye göre seri bağlantıları. Sıra prototipin ağaç sırasıdır (`katalog.js` `agac` -> `tur(t).seri` = `dal.<tür>.aile`, model sayısına göre SIRALANMAZ):
 * `MEKAN_SERI_SIRASI` (URN-410; DB `sira` bu sırayı bozuyordu: Punto Evo ES / Gold / Evo ↔ Notus / Vort Press / Quadro). Listede olmayan seri sonda, kendi
 * aralarında verilen (sira, kod) sırasıyla (kararlı sıralama).
 */
function seriHaritasi(seriler: readonly SiteHaritasiSerisi[], dil: Dil): Map<string, HaritaBaglantisi[]> {
  const harita = new Map<string, HaritaBaglantisi[]>()
  const sirali = [...seriler].sort((p, q) => siraNo(MEKAN_SERI_SIRASI, p.kod) - siraNo(MEKAN_SERI_SIRASI, q.kod))
  for (const s of sirali) {
    if (s.katalog_model.length === 0) continue
    const ad = seriGorunenAdi(s, s.kisa_ad_kayit, dil)
    if (ad === null) continue
    const bag = baglanti(s.id, ad, urunlerAdresi(dil, dil === 'tr' ? s.slug_tr : s.slug_en, ['aile']))
    const liste = harita.get(s.kategori_id)
    if (liste === undefined) harita.set(s.kategori_id, [bag])
    else liste.push(bag)
  }
  return harita
}

/**
 * Adres kaydındaki ara başlık (`tohum/adres.json` `kategori.<kod>.baslik`, prototip kademe adı: "Elektrik Aksesuarları"): kategori ADINDAN değil, adres kaydından okunur
 * (URN-406 madde 8). Kayıtta yalnız Türkçe metin vardır: TR'de o metin, EN'de aynı türü içeren prototip kademesinin EN adı (`GRUP_KADEMELERI`; kaynak prototip
 * `katalog.js` AD6.kok.kontrol = ['Elektrik Aksesuarları', 'Electrical Accessories']; OPS 26 Aralık, tohuma dokunulmaz). Kayıt, alan ya da metin yoksa `null`.
 */
function adresBasligi(kod: string, dil: Dil): string | null {
  const kayit: unknown = Reflect.get(adresTohumu.kategori, kod)
  if (typeof kayit !== 'object' || kayit === null) return null
  const baslik: unknown = Reflect.get(kayit, 'baslik')
  if (typeof baslik !== 'string' || baslik.trim() === '') return null
  if (dil === 'tr') return baslik.trim()
  for (const kademeler of Object.values(GRUP_KADEMELERI)) {
    const kademe = kademeler.find((k) => k.turKodlari.includes(kod) && k.ad.tr === baslik.trim())
    if (kademe !== undefined) return kademe.ad.en
  }
  return null
}

/**
 * Prototip `agac()` ara kademesi (`kademe[]`): aynı adres başlığını taşıyan, en az İKİ görünen (yayında modeli olan) üst düzey tür bir ara başlık altına girer
 * (tek görünen tür varsa başlık yazılmaz: prototip `T.length === 1`). Başlık bağlantısızdır; üyeler bir kademe girintilenir. Kademe blokları, üyeleriyle birlikte
 * (alt türleri yanlarında kalır) önce, kalan türler sonra gelir (prototip: kademe ögeleri, sonra kademede olmayan türler). Girdiyi değiştirmez.
 */
function araBaslikla(turler: readonly HaritaTuru[], dil: Dil): HaritaTuru[] {
  const parcalar: HaritaTuru[][] = []
  for (const t of turler) {
    const son = parcalar[parcalar.length - 1]
    if (t.derinlik === 0 || son === undefined) parcalar.push([t])
    else son.push(t)
  }
  const kademeler = new Map<string, HaritaTuru[][]>()
  for (const p of parcalar) {
    const ilk = p[0]
    if (ilk === undefined || ilk.derinlik !== 0) continue
    const baslik = adresBasligi(ilk.id, dil)
    if (baslik === null) continue
    kademeler.set(baslik, [...(kademeler.get(baslik) ?? []), p])
  }
  const gecerli = [...kademeler.entries()].filter(([, uyeler]) => uyeler.length >= 2)
  if (gecerli.length === 0) return [...turler]
  const uyeParcalar = new Set(gecerli.flatMap(([, uyeler]) => uyeler))
  const sonuc: HaritaTuru[] = []
  for (const [baslik, uyeler] of gecerli) {
    sonuc.push({ id: `k:${baslik}`, ad: baslik, derinlik: 0, seriler: [] })
    for (const p of uyeler) for (const t of p) sonuc.push({ ...t, derinlik: Math.min(t.derinlik + 1, EN_DERIN) })
  }
  for (const p of parcalar) if (!uyeParcalar.has(p)) sonuc.push(...p)
  return sonuc
}

export function siteHaritasiGruplari(agac: readonly HaritaDugumu[], seriler: readonly SiteHaritasiSerisi[], dil: Dil): HaritaGrubu[] {
  const harita = seriHaritasi(seriler, dil)
  const gruplar: HaritaGrubu[] = []
  for (const kok of agac) {
    const d = kur(kok, dil, harita)
    if (d === null) continue
    const turlerHam: HaritaTuru[] = []
    for (const alt of d.alt) turleriYaz(alt, 0, turlerHam)
    const turler = araBaslikla(turlerHam, dil)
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
      // TSR-331 (HS3-16, HS3-27): giriş + AÇIK araçlar, araç kaydından; kapalı araç satır olmaz.
      ...ACIK_ARACLAR.map((a): Satir => ({ anahtar: a.ad as SozlukAnahtari, tur: 'sabit', kimlik: a.adresKimligi })),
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
