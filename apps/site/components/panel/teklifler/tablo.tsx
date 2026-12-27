import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Badge } from '@/components/ds/surface/Badge'
import type { ListeBakisi, ListeEylemi, ListeSutunu } from '@/components/panel/liste'
import { durumAnahtari, durumSinifi, GECERLILIK_ISLEYEN, LISTE_DURUMLARI } from '@/lib/panel/teklifler/durum'
import { ISLEM_ANAHTARI, satirIslemleri } from '@/lib/panel/teklifler/eylem'
import { doldur } from '@/lib/panel/teklifler/doldur'
import { CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, paraToplami, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { aramaMetni as teklifAramaMetni } from '@/lib/panel/teklifler/suzgec'
import { panelTarih } from '@/lib/panel/tarih'

/**
 * Teklifler listesi sütun, hızlı bakış ve satır işlemi tanımları (STS-141; prototip teklifler-mantik.js 118-147, 140). Saf: veriyi çekmez, yazmaz.
 * Veri olmayan sütunlar (Kâr, Sorumlu, Teslim, Müşteri referansı) prototipteki yerinde çizilir, hücreleri "—" (tanımsız) olur; yazma işlemleri kapalı çizilir.
 */
export interface TabloBaglami {
  readonly M: (anahtar: string) => string
  readonly dil: 'tr' | 'en'
  readonly bugun: string
}

const yerelDil = (dil: 'tr' | 'en'): string => (dil === 'en' ? 'en-GB' : 'tr-TR')
const ms = (iso: string): number => {
  const n = Date.parse(iso)
  return Number.isNaN(n) ? 0 : n
}
const TANIMSIZ = { tanimsiz: true } as const

/** Geçerlilik altyazısı (prototip 146): süresi dolduysa "Doldu", işleyen durumda kalan gün; yedi gün ve altı uyarı rengi. */
export function gecerlilikAltyazisi(t: TeklifKaydi, { M, bugun }: Pick<TabloBaglami, 'M' | 'bugun'>): { alt?: string; altTon?: 'tehlike' | 'uyari' } {
  if (t.durum === 'suresi_doldu') return { alt: M('tk.tt-doldu'), altTon: 'tehlike' }
  if (!GECERLILIK_ISLEYEN.includes(t.durum)) return {}
  const g = gunFarki(t.gecerlilik, bugun)
  if (g === null) return {}
  if (g < 0) return { alt: M('tk.tt-doldu'), altTon: 'tehlike' }
  return { alt: doldur(M('tk.pano-gun'), { n: g }), ...(g <= DOLACAK_GUN ? { altTon: 'uyari' as const } : {}) }
}

/** KDV tutarı: ikisi de biliniyorsa genel − vergisiz; yoksa `null`. */
export const kdvTutari = (t: TeklifKaydi): number | null => (t.genel === null || t.vergisiz === null ? null : Math.round((t.genel - t.vergisiz) * 100) / 100)

/** Aranabilir metin: numara, müşteri, durum adı, kalem adları, tutar (ayraçsız tam sayı da), tarih (prototip ALAN, 38). */
export function aramaMetni(t: TeklifKaydi, M: (a: string) => string): string {
  // Tek tanım `lib/panel/teklifler/suzgec.ts`'tedir: CSV dışa aktarımı sunucuda aynı metinle arar (ekran = dosya).
  return teklifAramaMetni(t, (d) => M(durumAnahtari(d)))
}

export function teklifSutunlari({ M, dil, bugun }: TabloBaglami): ListeSutunu<TeklifKaydi>[] {
  const yerel = yerelDil(dil)
  const tutar = (n: number | null, para: string | null): string => tutarYazisi(n, para, yerel)
  return [
    {
      id: 'no',
      ad: M('pj.t-no'),
      genislik: 'var(--kolon-mini)',
      metin: (t) => t.no ?? M('bl.d-taslak'),
      hucre: (t) => ({ iki: true, ana: t.no ?? M('bl.d-taslak'), alt: revizyonEtiketi(t.revizyon) }),
    },
    {
      id: 'cari',
      ad: M('pj.t-cari'),
      esnek: true,
      metin: (t) => t.musteri,
      // Prototip 145 (`belgeSatir`): alt satır kalem sayısı; proje adı bu dilimde okunmuyor.
      hucre: (t) => (t.musteri === '' ? TANIMSIZ : { iki: true, ana: t.musteri, ...(t.kalemler.length === 0 ? {} : { alt: doldur(M('tk.pano-kalem'), { n: t.kalemler.length }) }) }),
    },
    {
      id: 'durum',
      ad: M('pj.t-durum'),
      oncelik: 0.8,
      metin: (t) => M(durumAnahtari(t.durum)),
      suzgecDeger: (t) => t.durum,
      suzgec: { baslik: M('tk.tt-durumlar'), etiket: (kod) => M(kod === 'is_emrine_dondu' ? durumAnahtari('is_emrine_dondu') : `bl.d-${kod}`), degerler: LISTE_DURUMLARI },
      // Prototip 120/146: gecikmiş teklifte rozetin altında kırmızı "Gecikti".
      hucre: (t) => ({ rozetler: [{ ad: M(durumAnahtari(t.durum)), sinif: durumSinifi(t.durum) }], ...(gecikmeNedeni(t, bugun) === null ? {} : { alt: M('tk.pano-gecikti'), altTon: 'tehlike' as const }) }),
    },
    {
      id: 'tutar',
      ad: M('pj.t-tutar'),
      hiza: 'sag',
      // Tutarı bilinmeyen teklifte düz metin sayı değildir: grup toplamı eksik tutarı sessizce atlayıp yanıltmasın, o grupta toplam yazılmaz.
      metin: (t) => (t.genel === null ? M('pu.henuz-acik-degil') : tutar(t.genel, t.para)),
      siraAnahtar: (t) => t.genel,
      // Grup toplamı (prototip PANO sütun toplamı): kuruşlu, para birimli; para birimleri karışıksa ya da bir tutar eksikse yazılmaz ('' = kalıbın kuralı, eksik tutarda toplam yok).
      toplamlayici: (kayitlar) => {
        const t = paraToplami(kayitlar)
        return t === null ? '' : tutar(t.toplam, t.para)
      },
      hucre: (t) => (t.genel === null ? TANIMSIZ : { iki: true, ana: tutar(t.genel, t.para), ...gecerlilikAltyazisi(t, { M, bugun }) }),
    },
    { id: 'kar', ad: M('tk.tt-kar'), hiza: 'sag', oncelik: 9, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
    { id: 'sorumlu', ad: M('pj.t-sorumlu'), oncelik: 10, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
    { id: 'tarih', ad: M('pj.t-tarih'), oncelik: 8, metin: (t) => panelTarih(t.olusturma), siraAnahtar: (t) => ms(t.olusturma), hucre: (t) => panelTarih(t.olusturma) },
    {
      id: 'gecerlilik',
      ad: M('ta.gecerlilik_t'),
      varsayilanGizli: true,
      oncelik: 11,
      metin: (t) => (t.gecerlilik === null ? '' : panelTarih(t.gecerlilik)),
      siraAnahtar: (t) => t.gecerlilik,
      hucre: (t) => (t.gecerlilik === null ? TANIMSIZ : panelTarih(t.gecerlilik)),
    },
    { id: 'revizyon', ad: M('pj.t-revizyon'), hiza: 'sag', varsayilanGizli: true, oncelik: 11, metin: (t) => revizyonEtiketi(t.revizyon), siraAnahtar: (t) => t.revizyon, hucre: (t) => revizyonEtiketi(t.revizyon) },
    { id: 'proje', ad: M('pj.proje'), varsayilanGizli: true, oncelik: 11, siralanir: false, metin: () => '', hucre: (t) => (t.projeBagli ? M('pu.henuz-acik-degil') : TANIMSIZ) },
    {
      id: 'vergisiz',
      ad: M('pj.t-vergisiz'),
      hiza: 'sag',
      varsayilanGizli: true,
      oncelik: 11,
      metin: (t) => (t.vergisiz === null ? '' : tutar(t.vergisiz, t.para)),
      siraAnahtar: (t) => t.vergisiz,
      hucre: (t) => (t.vergisiz === null ? TANIMSIZ : tutar(t.vergisiz, t.para)),
    },
    {
      id: 'kdv',
      ad: M('lc.kdv'),
      hiza: 'sag',
      varsayilanGizli: true,
      oncelik: 11,
      metin: (t) => (kdvTutari(t) === null ? '' : tutar(kdvTutari(t), t.para)),
      siraAnahtar: (t) => kdvTutari(t),
      hucre: (t) => (kdvTutari(t) === null ? TANIMSIZ : tutar(kdvTutari(t), t.para)),
    },
    { id: 'teslim', ad: M('pj.t-teslim'), varsayilanGizli: true, oncelik: 11, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
    { id: 'musteriRef', ad: M('lc.musteri-ref'), varsayilanGizli: true, oncelik: 11, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
  ]
}

/** Yazan işlemler kapalı çizilir (disabled): menüde etiket görünür, basılmaz. */
export function satirEylemleri(t: TeklifKaydi, M: (a: string) => string): ListeEylemi[] {
  return [{ ad: M('pn.ac'), bakisAc: true }, ...satirIslemleri(t).map((i) => ({ ad: M(ISLEM_ANAHTARI[i]), disabled: true, tehlike: i === 'sil' || i === 'iptal' }))]
}

export function gecikmeYazisi(t: TeklifKaydi, { M, bugun }: Pick<TabloBaglami, 'M' | 'bugun'>): string | null {
  const neden = gecikmeNedeni(t, bugun)
  return neden === null ? null : doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN })
}

/** Hızlı bakış (prototip 122-124): proje, genel toplam, geçerlilik, satır sayısı; ilk dört kalem; yazan işlemler kapalı. Maliyet, kâr ve görüşme veri olmadığından "Henüz açık değil". */
export function teklifBakisi(t: TeklifKaydi, { M, dil, bugun }: TabloBaglami): ListeBakisi {
  const yerel = yerelDil(dil)
  const acikDegil = M('pu.henuz-acik-degil')
  const gec = gecikmeYazisi(t, { M, bugun })
  const kalemler: ReactNode =
    t.kalemler.length === 0 ? null : (
      <section aria-label={M('tk.tt-kalemler')}>
        <h3 style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, margin: 0 }}>{M('tk.tt-kalemler')}</h3>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {t.kalemler.slice(0, 4).map((k, i) => (
            <li key={`${i}:${k.ad}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
              <span>{k.ad}</span>
              <span>{k.tutar === null ? '—' : tutarYazisi(k.tutar, t.para, yerel)}</span>
            </li>
          ))}
        </ul>
      </section>
    )
  return {
    baslik: t.no ?? M('bl.d-taslak'),
    alt: [t.musteri, M(durumAnahtari(t.durum))].filter((p) => p !== '').join(' · '),
    rozet: <Badge sinif={durumSinifi(t.durum)}>{M(durumAnahtari(t.durum))}</Badge>,
    uyari: gec,
    ozet: [
      [M('pj.proje'), t.projeBagli ? acikDegil : '—'],
      [M('tk.genel'), tutarYazisi(t.genel, t.para, yerel)],
      [M('pj.t-vergisiz'), tutarYazisi(t.vergisiz, t.para, yerel)],
      [M('ta.gecerlilik_t'), t.gecerlilik === null ? '—' : panelTarih(t.gecerlilik)],
      [M('pj.t-revizyon'), revizyonEtiketi(t.revizyon)],
      [M('tk.satirlar'), String(t.kalemler.length)],
    ],
    eylemler: [{ ad: M('pn.ac'), ana: true, disabled: true }],
    govde: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        {kalemler}
        {satirIslemleri(t).length === 0 ? null : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            {satirIslemleri(t).map((i) => (
              <Button key={i} tur="sade" disabled aria-disabled="true" title={acikDegil}>
                {M(ISLEM_ANAHTARI[i])}
              </Button>
            ))}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{M('tkl.acik-degil-not')}</p>
      </div>
    ),
  }
}
