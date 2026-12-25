'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Segmented } from '@/components/ds/form/Segmented'
import type { VhPencere } from '@/components/ds/shell/vh-global'
import type { Dil } from '@/lib/dil'
import { panelAdresi, urunKartiAdresi } from '@/lib/panel/adres'
import { degistiMi, eklemeHesabi, type FormDegeri, guncellemeHesabi, type Hatalar, tabanDegeri } from '@/lib/panel/urunler/kart-form'
import { KART_SEKMELERI, type KartSekmesi, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { EkleEylemi, KaydetEylemi, YazmaHatasi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'

import { GenelFormu, TeknikFormu } from './kart-form-sekmeleri'
import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı kabuğu (TSR-260 PR1 + PR2; UK-1, UK-2, UK-4, UK-5, HL-5..HL-12): kırıntı, başlık, üst eylemler, kayıt çubuğu, sekme şeridi ve FORM DURUMU.
 * İki katman: dıştaki `KartKabugu` sekmeyi ve "Değişikliklerimi göster" kaydını tutar (yenilemede iç katman yeniden kurulur, bunlar kaybolmaz);
 * içteki `KartKabuguGovdesi` form durumunu tutar ve `key={kart.guncelleme}` ile kurulur: sunucudan yeni sürüm gelince (Yenile) form güncel kayda döner.
 * Sunucu eylemleri prop olarak gelir (testte sahtesi verilir). Kaydet yalnız DEĞİŞEN alanları gönderir; sonuçta gelen yeni `updated_at` bir sonraki
 * kaydın beklenen damgası olur (HL-12). Sessiz üzerine yazma YOK: VH409'da kullanıcının girdileri korunur (HL-8).
 */

export interface KartKonumOgesi {
  ad: string
  href?: string
}

export interface KartFormBaglantisi {
  /** null = yeni ürün (HL-5). */
  kart: UrunKarti | null
  kaynak: UrunKaynagi
  dil: Dil
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  kaydet: KaydetEylemi
  ekle: EkleEylemi
}

type FormsuzSekme = Exclude<KartSekmesi, 'genel' | 'teknik'>

export interface KartKabuguProps {
  baslik: string
  alt: string
  konum: readonly KartKonumOgesi[]
  yeni: boolean
  /** UK-5: kaynağı elle eklenen kayıtlı üründe Föyden doldur, kayıtlıda Sitede gör ve Stok hareketi ekle yerinde (devre dışı) çizilir. */
  eylemler: readonly ('foyden' | 'sitede-gor' | 'stok-hareket')[]
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  /** Özet bandı (UK-3), sekme şeridinin üstünde; yeni üründe yok. */
  ozet?: ReactNode
  bant?: ReactNode
  form: KartFormBaglantisi
  /** Formsuz sekmeler ("Henüz açık değil" gövdeleri). Genel ve Teknik form olarak kabuğun içinde çizilir. */
  paneller: Readonly<Record<FormsuzSekme, ReactNode>>
}

interface KayipGirdi {
  ad: string
  deger: string
}

const SEKME_ANAHTARI: Readonly<Record<KartSekmesi, string>> = {
  genel: 'pk.s-genel',
  teknik: 'pk.s-teknik',
  gorsel: 'pk.s-gorsel',
  satis: 'pk.s-satis',
  tedarik: 'pk.s-tedarik',
  iliski: 'pk.s-iliski',
  agac: 'pk.s-agac',
  gecmis: 'se.gecmis',
}

const EYLEM_ANAHTARI = { foyden: 'pk.foyden', 'sitede-gor': 'pk.sitede-gor', 'stok-hareket': 'pk.stok-hareket' } as const

type GenelHata = 'dogrulama' | 'eski' | 'yok' | 'yetkisiz' | 'kayit-yapilamadi' | 'ag'

export function KartKabugu(p: KartKabuguProps) {
  const router = useRouter()
  const [sekme, setSekme] = useState<KartSekmesi>(p.ilkSekme)
  const [kayip, setKayip] = useState<readonly KayipGirdi[] | null>(null)
  // "Kaydedildi" durumu dış katmanda tutulur: kayıttan sonra kart prop'u tazelenince (router.refresh) iç katman yeniden kurulur, ileti kaybolmaz.
  const [kaydedildi, setKaydedildi] = useState(false)
  return (
    <KartKabuguGovdesi
      key={p.form.kart?.guncelleme ?? 'yeni'}
      {...p}
      sekme={sekme}
      onSekme={setSekme}
      kayip={kayip}
      ilkKaydedildi={kaydedildi}
      onKaydedildi={setKaydedildi}
      onYenile={(liste) => {
        setKayip(liste)
        router.refresh()
      }}
    />
  )
}

interface GovdeProps extends KartKabuguProps {
  sekme: KartSekmesi
  onSekme: (s: KartSekmesi) => void
  kayip: readonly KayipGirdi[] | null
  onYenile: (liste: readonly KayipGirdi[]) => void
  ilkKaydedildi: boolean
  onKaydedildi: (b: boolean) => void
}

const hataAnahtari = (h: GenelHata): string => {
  switch (h) {
    case 'dogrulama':
      return 'pk.h-genel'
    case 'eski':
      return 'pk.eski-surum'
    case 'yok':
      return 'pk.yok-artik'
    case 'yetkisiz':
      return 'hb.h-yetki'
    case 'ag':
      return 'pk.kayit-ag'
    case 'kayit-yapilamadi':
      return 'pk.kayit-yapilamadi'
  }
}

function KartKabuguGovdesi(p: GovdeProps) {
  const router = useRouter()
  const { form, metin } = p
  const { kart, dil } = form
  const yeni = kart === null
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')

  const [taban, setTaban] = useState<FormDegeri>(() => tabanDegeri(kart, dil))
  const [deger, setDeger] = useState<FormDegeri>(taban)
  const [beklenen, setBeklenen] = useState(kart?.guncelleme ?? '')
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [kaydedildi, setKaydedildi] = useState(p.ilkKaydedildi)
  // Yeni ürün eklendi, yönlendirme sürüyor: Kaydet bu sayfada bir daha AÇILMAZ (çift ekleme ve yanıltıcı "kod var" hatası olmaz).
  const [yonleniyor, setYonleniyor] = useState(false)
  const [yerel, setYerel] = useState<Hatalar>({})
  const [sunucu, setSunucu] = useState<Hatalar>({})
  const [genel, setGenel] = useState<GenelHata | null>(null)

  const hatalar: Hatalar = { ...yerel, ...sunucu }
  const hataVar = Object.keys(hatalar).length > 0
  const kirli = degistiMi(taban, deger)
  const kilit = kaydediliyor || yonleniyor || genel === 'yetkisiz' || genel === 'yok'
  const seriVar = form.seriDurumu === 'tamam' && form.seriler.length > 0

  // HL-11: değişiklik varken çıkış uyarısı (kabuğun kendi penceresi `__vhDegisti` + `__vhSor` ile, tarayıcı kapatma/yenileme `beforeunload` ile).
  useEffect(() => {
    const w = window as VhPencere
    w.__vhDegisti = kirli
    return () => {
      w.__vhDegisti = false
    }
  }, [kirli])
  useEffect(() => {
    if (!kirli) return
    const uyar = (e: BeforeUnloadEvent): void => e.preventDefault()
    window.addEventListener('beforeunload', uyar)
    return () => window.removeEventListener('beforeunload', uyar)
  }, [kirli])
  // HL-11 (uygulama içi çıkış): kabuk `__vhDegisti` bayrağını okumuyor; kirliyken aynı-origin bağlantı tıklaması onay sorar (menü, kırıntı, "Ürünler").
  const cikisSorusu = metin['pn.degisti-cik'] ?? ''
  useEffect(() => {
    if (!kirli) return
    const tikla = (e: MouseEvent): void => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const hedef = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!hedef || hedef.getAttribute('target') === '_blank' || hedef.hasAttribute('download')) return
      const adres = new URL((hedef as HTMLAnchorElement).href, window.location.href)
      if (adres.origin !== window.location.origin) return
      if (adres.pathname === window.location.pathname && adres.search === window.location.search) return
      if (!window.confirm(cikisSorusu)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('click', tikla, true)
    return () => document.removeEventListener('click', tikla, true)
  }, [kirli, cikisSorusu])

  const isaretle = (b: boolean): void => {
    setKaydedildi(b)
    p.onKaydedildi(b)
  }

  const degistir = (parca: Partial<FormDegeri>): void => {
    setDeger((onceki) => ({ ...onceki, ...parca }))
    setYerel({})
    setSunucu({})
    setGenel((g) => (g === 'dogrulama' || g === 'kayit-yapilamadi' || g === 'ag' ? null : g))
    isaretle(false)
  }

  const vazgec = (): void => {
    setDeger(taban)
    setYerel({})
    setSunucu({})
    setGenel(null)
    isaretle(false)
  }

  const hataIsle = (h: YazmaHatasi): void => {
    if (h.kod === 'dogrulama') {
      if (Object.keys(h.alanlar).length > 0) setSunucu({ ...h.alanlar })
      else setGenel('dogrulama')
    } else setGenel(h.kod)
  }

  const kaydet = async (): Promise<void> => {
    if (kilit) return
    const hesap = kart === null ? eklemeHesabi(deger) : guncellemeHesabi(kart, taban, deger)
    setGenel(null)
    isaretle(false)
    if (Object.keys(hesap.hatalar).length > 0) {
      setYerel(hesap.hatalar)
      setSunucu({})
      return
    }
    setYerel({})
    setSunucu({})
    // Değişen alan yoksa sunucuya gidilmez (gereksiz çağrı yok).
    if (kart !== null && Object.keys(hesap.alanlar).length === 0) return
    setKaydediliyor(true)
    let sonuc: YazmaSonucu
    try {
      sonuc = kart === null ? await form.ekle(hesap.alanlar) : await form.kaydet(kart.sku, beklenen, hesap.alanlar)
    } catch {
      // Ağ kopması ya da sunucu eylemi hatası: girdi korunur, aynı beklenen damgayla yeniden denenir (HL-10).
      sonuc = { ok: false, hata: { kod: 'ag' } }
    }
    setKaydediliyor(false)
    if (!sonuc.ok) {
      hataIsle(sonuc.hata)
      return
    }
    setTaban(deger)
    setBeklenen(sonuc.guncelleme)
    isaretle(sonuc.islem !== 'degismez')
    if (kart === null) {
      setYonleniyor(true)
      router.replace(urunKartiAdresi(dil, sonuc.sku))
    } else router.refresh() // kart prop'u taze gelsin (ör. silinen teknik anahtar)
  }

  const yenile = (): void => {
    p.onYenile(degisenler(taban, deger, metin))
  }

  const durumYazisi = kaydediliyor
    ? 'pk.kaydediliyor'
    : hataVar
      ? 'pk.eksik'
      : kaydedildi
        ? 'ma.kaydedildi-kisa'
        : yeni
          ? 'ma.yeni-kayitsiz'
          : kirli
            ? 'ma.degisti'
            : 'ma.kayitli'

  const ad = yeni ? '' : dil === 'en' && taban.adEn !== '' ? taban.adEn : taban.adTr
  const baslik = yeni ? p.baslik : ad
  const konum = yeni ? p.konum : p.konum.map((o, i, tum) => (i === tum.length - 1 ? { ...o, ad } : o))

  const hataTeknik = Object.keys(hatalar).some((k) => k.startsWith('teknik'))
  const hataGenel = Object.keys(hatalar).some((k) => !k.startsWith('teknik'))
  const sekmeler = KART_SEKMELERI.map((id) => ({ id, ad: M(SEKME_ANAHTARI[id]), uyari: (id === 'genel' && hataGenel) || (id === 'teknik' && hataTeknik) }))

  const formProps = { kart, kaynak: form.kaynak, dil, metin, deger, onDeger: degistir, hatalar, kilit }
  const panel =
    p.sekme === 'genel' ? (
      <GenelFormu {...formProps} seriler={form.seriler} seriDurumu={form.seriDurumu} />
    ) : p.sekme === 'teknik' ? (
      <TeknikFormu {...formProps} />
    ) : (
      p.paneller[p.sekme]
    )

  return (
    <main id="icerik" data-sayfa="urun-karti" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <nav aria-label={M('pn.konum')}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          {konum.map((o, i) => (
            <li key={`${i}-${o.ad}`} aria-current={o.href === undefined ? 'page' : undefined}>
              {i > 0 ? <span aria-hidden="true">{'› '}</span> : null}
              {o.href === undefined ? o.ad : <Link href={o.href}>{o.ad}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{baslik}</h1>
          <p style={{ margin: 0 }}>{p.alt}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* Arka ucu olmayan düğme gizlenmez, yerinde devre dışıdır (D-4, D-7). */}
          {p.eylemler.map((e) => (
            <Button key={e} tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {M(EYLEM_ANAHTARI[e])}
            </Button>
          ))}
          <span role="status" data-durum-satiri={durumYazisi}>
            {M(durumYazisi)}
          </span>
          {/* K5: sayfada tek dolu düğme, sayfanın işini bitiren eylem = Kaydet. */}
          <Button tur="ana" onClick={() => void kaydet()} disabled={kilit || (yeni ? !seriVar : !kirli)}>
            {M('ma.kaydet')}
          </Button>
          <Button tur="cerceveli" onClick={vazgec} disabled={kaydediliyor || (!kirli && !hataVar && genel === null)}>
            {M('tm.vazgec')}
          </Button>
        </div>
      </header>
      {genel === null ? null : (
        <div role="alert" data-hata={genel}>
          <p style={{ margin: 0, fontWeight: 600 }}>{M(hataAnahtari(genel))}</p>
          {genel === 'eski' ? (
            <Button tur="cerceveli" onClick={yenile}>
              {M('pn.sag-yenile')}
            </Button>
          ) : null}
          {genel === 'yok' ? <Link href={panelAdresi(dil, 'urunler')}>{M('pk.urunlere')}</Link> : null}
          {genel === 'ag' ? (
            <Button tur="cerceveli" onClick={() => void kaydet()}>
              {M('tx.tekrar')}
            </Button>
          ) : null}
        </div>
      )}
      {p.kayip === null || p.kayip.length === 0 ? null : (
        <details data-kayip="">
          <summary>{M('pk.degisikliklerim')}</summary>
          <p style={{ margin: 0 }}>{M('pk.degisikliklerim-not')}</p>
          <ul>
            {p.kayip.map((k, i) => (
              <li key={`${i}-${k.ad}`}>
                <strong>{k.ad}</strong>
                {': '}
                <span style={{ whiteSpace: 'pre-wrap' }}>{k.deger}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {p.bant}
      {p.ozet}
      <Segmented
        tur="sekme"
        etiket={M('ks.sekme')}
        digerAd={M('pk.b-diger')}
        secenekler={sekmeler}
        secili={p.sekme}
        onSec={(id) => {
          const bulunan = KART_SEKMELERI.find((k) => k === id)
          if (bulunan !== undefined) p.onSekme(bulunan)
        }}
      />
      <div role="tabpanel" aria-label={M(SEKME_ANAHTARI[p.sekme])} data-sekme={p.sekme}>
        {panel}
      </div>
    </main>
  )
}

/** "Değişikliklerimi göster" için: kullanıcının girdiği ama kaydedilemeyen değerler (alan adı + değer). */
function degisenler(taban: FormDegeri, deger: FormDegeri, metin: UrunKartiMetni): KayipGirdi[] {
  const M = (k: string): string => metin[k] ?? ''
  const liste: KayipGirdi[] = []
  const ekle = (ad: string, a: string, b: string): void => {
    if (a.trim() !== b.trim()) liste.push({ ad, deger: b })
  }
  ekle(`${M('pu.ek-ad')} · ${M('ma.dil-vars-TR')}`, taban.adTr, deger.adTr)
  ekle(`${M('pu.ek-ad')} · ${M('ma.dil-vars-EN')}`, taban.adEn, deger.adEn)
  ekle(`${M('pk.kisa')} · ${M('ma.dil-vars-TR')}`, taban.kisaTr, deger.kisaTr)
  ekle(`${M('pk.kisa')} · ${M('ma.dil-vars-EN')}`, taban.kisaEn, deger.kisaEn)
  ekle(M('pk.madde'), taban.maddeler, deger.maddeler)
  ekle(M('pu.durum'), taban.durum, deger.durum)
  ekle(M('t.yalniz-teklif'), String(taban.teklifModu), String(deger.teklifModu))
  ekle(M('pf.kdv-oran'), taban.kdv, deger.kdv)
  for (const anahtar of Object.keys(deger.teknik)) ekle(anahtar, taban.teknik[anahtar] ?? '', deger.teknik[anahtar] ?? '')
  return liste
}
