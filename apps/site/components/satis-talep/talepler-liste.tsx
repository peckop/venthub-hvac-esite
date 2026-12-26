'use client'

import { type ReactNode, useContext, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ds/button/Button'
import { IstemciListe, type ListeSutunu } from '@/components/panel/liste'
import { DepoKapsamiBaglam, kapsamliAnahtar } from '@/components/ds/listing/DepoKapsami'
import { saklananOku, tarayiciDeposu } from '@/lib/panel/liste/tercih'
import { panelTarih } from '@/lib/panel/tarih'
import {
  DURUM_ANAHTARLARI,
  KANAL_ANAHTARLARI,
  KAYNAK_ANAHTARLARI,
  PROJE_DURUMU_ANAHTARLARI,
  RED_ANAHTARLARI,
  ROL_ANAHTARLARI,
  SES_ANAHTARLARI,
  TALEP_DURUMLARI,
  TALEP_KAYNAKLARI,
  TALEP_TURLERI,
  TUR_ANAHTARLARI,
  VARSAYILAN_DURUM,
  durumTohumla,
  ZAMAN_ANAHTARLARI,
  firmaVeyaProje,
  type TalepKaydi,
} from '@/lib/satis-talep/liste'
import type { TalepMetni } from './metin'

/**
 * Talepler listesi (STS-47, TSR-258): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle çizilir (`components/panel/liste`);
 * süzgeç, arama, sıralama, sayfalama ve satır çekmecesi istemcidedir, veri sunucudan dar kayıt olarak gelir. Hiçbir düğme veri yazmaz:
 * arkasında işlem olmayan düğmeler (Teklife çevir, Reddet) devre dışıdır ve nedeni başlıkta yazar.
 * STS-125 (prototip PanelTalepler.dc.html): satır onay kutusu ve "⋯" menüsü ("Talebi aç") çizilir, araç satırında Bölüm ▾ ve Tür ▾ açılırları vardır. Onay kutusu yalnız
 * ekran içi seçimdir: seçili satırlarla yapılabilecek işlem (dışa aktarma, toplu eylem) SUNULMAZ.
 * KVKK: dışa aktarma (CSV/Excel), gruplama, özet tablo ve Kart görünümü bu listede KAPALIDIR (kalıbın `kapat` seçeneği, gerekçeleri aşağıda);
 * kişisel veri dosyaya, log'a ya da depoya yazılmaz. Tarayıcıda yalnız durum süzgecinin KODU saklanır.
 * Arama metni hiçbir kalıcı kayda girmez (ALT-476, TSR-299): DS araç çubuğunun "Görünümü kaydet" düğmesi yalnız süzgeç ve sütun düzenini adla saklar,
 * adresteki arama parametresini (`lk-q`) kayda yazmaz. Kalıp ayrıca süzülmüş KİMLİK listesini (kişisel veri değil) kullanıcı+kiracı kapsamı varken
 * oturum deposuna yazar (LK-13 sıra kaydı).
 */

/** Bölüm süzgecinin tek değeri: bu tablo (`satis_talep`) Satış bölümünün kuyruğudur. */
const BOLUM_SATIS = 'satis'

const KAPAT_GEREKCESI = 'Talepler ziyaretçi kişisel verisi taşır; bugünkü liste salt okunur ve yalnız tablodur (STS-47), şartname bu özelliği istemiyor.'

const tarihMs = (iso: string): number => {
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? 0 : ms
}

const durumSinifi = (durum: string): 'hukum' | 'soluk' | 'nesnel' => (durum === 'alindi' ? 'hukum' : durum === 'reddedildi' ? 'soluk' : 'nesnel')

/** Aranabilir metin: talep no, ad, e-posta, firma, proje adı, ürün adları ve SKU'lar (eski `aramaMetni` ile aynı küme). */
const aramaMetni = (k: TalepKaydi): string =>
  [k.no, k.ad, k.eposta, k.firma, k.projeAdi, ...k.urunler.flatMap((u) => [u.ad, u.sku])].filter((p): p is string => p !== null && p !== '').join(' ')

export interface TaleplerListeProps {
  kayitlar: readonly TalepKaydi[]
  dil: 'tr' | 'en'
  metin: TalepMetni
  /** Sınırın ötesinde daha eski kayıt var: `sinir` satır gösteriliyor ve bunu söyleyen satır çizilir. */
  kesildi?: boolean
  sinir?: number
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu (LK-5). */
  sorgu?: string
}

/** Durum süzgecinin tarayıcıda saklanan KODU (yalnız kod; kişisel veri değil). */
const DURUM_TERCIHI = { sutun: 'durum', anahtar: 'vh-talep-durum' } as const

const sabitAbone = (): (() => void) => () => undefined

/**
 * Açılış görünümü (STS-128, OPS kararı: varsayılan "Yeni"): durum süzgeci ÖNCELİĞİ adres > kayıtlı tercih > "Yeni" (alindi). Adreste durum varsa sorgu aynen gider.
 * Kayıtlı tercih yalnız tarayıcıda bilinir: sunucu ve ilk istemci çizimi (hidrasyon) "Yeni" ile açılır, hidrasyondan SONRA kayıtlı tercih TEK KEZ okunur ve liste o durumla
 * yeniden kurulur (key). Okunan değer DONDURULUR: kullanıcı sonradan "Hepsi"ne geçip tercihi silse de görünüm başa dönmez (takılma yok); yeniden yüklemede tercih
 * silinmiş olduğundan "Yeni" açılır, başka bir durum seçilmişse o durum açılır.
 */
export function TaleplerListe(p: TaleplerListeProps) {
  // Tercih, listenin yazdığı anahtarla okunur: `IstemciListe` süzgeç tercihini kullanıcı+kiracı kapsamına bağlı anahtara yazar (ALT-476, TSR-299).
  const kapsam = useContext(DepoKapsamiBaglam)
  const sakli = useSyncExternalStore(sabitAbone, () => saklananOku(tarayiciDeposu('local'), kapsamliAnahtar(DURUM_TERCIHI.anahtar, kapsam), TALEP_DURUMLARI), () => null)
  const istemci = useSyncExternalStore(sabitAbone, () => true, () => false)
  const [tohum, setTohum] = useState<string | null | undefined>(undefined)
  // Render sırasında kendi durumunu uyarlama kalıbı (efekt yok): hidrasyon bitince ilk istemci çiziminde kayıtlı tercih bir kez alınır.
  if (istemci && tohum === undefined) setTohum(sakli)
  return <TaleplerTablosu key={tohum ?? '-'} {...p} sorgu={durumTohumla(p.sorgu ?? '', tohum ?? VARSAYILAN_DURUM)} />
}

function TaleplerTablosu({ kayitlar, dil, metin, kesildi = false, sinir = 0, sorgu }: TaleplerListeProps) {
  const M = (anahtar: string): string => metin[anahtar] ?? ''
  const etiket = (harita: Readonly<Record<string, string>>, kod: string): string => {
    // Bilinmeyen kod (ya da "constructor" gibi prototip adı) ham değer olarak görünür; boş çizilmez.
    return Object.hasOwn(harita, kod) ? M(harita[kod]!) : kod
  }

  const doldur = (sablon: string, n: number): string => sablon.split('{n}').join(String(n))

  const sutunlar: ListeSutunu<TalepKaydi>[] = [
    {
      id: 'kim',
      ad: M('tl.c-kim'),
      esnek: true,
      siralanir: false,
      metin: (k) => k.ad,
      hucre: (k) => {
        const alt = firmaVeyaProje(k)
        return { ana: k.ad, alt: alt === null ? k.no : `${k.no} · ${alt}` }
      },
    },
    {
      id: 'kaynak',
      ad: M('tl.c-kaynak'),
      siralanir: false,
      metin: (k) => etiket(KAYNAK_ANAHTARLARI, k.kaynak),
      suzgecDeger: (k) => k.kaynak,
      suzgec: { baslik: M('tl.c-kaynak'), etiket: (kod) => etiket(KAYNAK_ANAHTARLARI, kod), degerler: TALEP_KAYNAKLARI },
      hucre: (k) => etiket(KAYNAK_ANAHTARLARI, k.kaynak),
    },
    {
      id: 'urun',
      ad: M('tl.c-urun'),
      hiza: 'sag',
      siralanir: true,
      metin: (k) => String(k.urunler.length),
      siraAnahtar: (k) => k.urunler.length,
      hucre: (k) => k.urunler.length,
    },
    {
      id: 'durum',
      ad: M('tl.c-durum'),
      siralanir: false,
      metin: (k) => etiket(DURUM_ANAHTARLARI, k.durum),
      suzgecDeger: (k) => k.durum,
      suzgec: { baslik: M('tl.durum'), etiket: (kod) => etiket(DURUM_ANAHTARLARI, kod), degerler: TALEP_DURUMLARI },
      hucre: (k) => ({ rozetler: [{ ad: etiket(DURUM_ANAHTARLARI, k.durum), sinif: durumSinifi(k.durum) }] }),
    },
    {
      id: 'tarih',
      ad: M('tl.c-tarih'),
      siralanir: true,
      metin: (k) => panelTarih(k.olusturma),
      siraAnahtar: (k) => tarihMs(k.olusturma),
      hucre: (k) => panelTarih(k.olusturma),
    },
    {
      // Bölüm (prototip :91 `(t.bolum || 'satis')`): `satis_talep` Satış'ın tablosudur ve bölüm kolonu yoktur; her talep Satış bölümündedir. Servis ve Müşteri hizmetleri
      // seçenekleri prototipte yalnız sayısı sıfırdan büyükse çizilir; bu tabloda onlar hiç olmadığı için çizilmez (sayı uydurulmaz).
      id: 'bolum',
      ad: M('tl.o-bolum'),
      yalnizSuzgec: true,
      metin: () => BOLUM_SATIS,
      suzgecDeger: () => BOLUM_SATIS,
      suzgec: { baslik: M('tl.o-bolum'), etiket: () => M('pn.g-satis'), degerler: [BOLUM_SATIS] },
      hucre: () => M('pn.g-satis'),
    },
    {
      id: 'tur',
      ad: M('tl.o-tur'),
      yalnizSuzgec: true,
      metin: (k) => etiket(TUR_ANAHTARLARI, k.tur),
      suzgecDeger: (k) => k.tur,
      suzgec: { baslik: M('tl.o-tur'), etiket: (kod) => etiket(TUR_ANAHTARLARI, kod), degerler: TALEP_TURLERI },
      hucre: (k) => etiket(TUR_ANAHTARLARI, k.tur),
    },
  ]

  return (
    <IstemciListe<TalepKaydi>
      ad="talepler"
      etiket={M('pn.talepler')}
      sutunAnahtar="vh-talepler"
      sutunlar={sutunlar}
      kayitlar={kayitlar}
      kimlik={(k) => k.id}
      metin={metin}
      dil={dil}
      sorgu={sorgu}
      varsayilanSira={{ id: 'tarih', yon: 'azalan' }}
      ilkYon="azalan"
      suzgecSutunlari={['kaynak', 'tur']}
      aracSuzgecAyarlari={[
        // Durum (prototip :97 durumSec): sayılarıyla araç satırında; sol sütunda yalnız Kaynak ve Tür kalır. "Hepsi" prototipteki gibi SONDA (`hepsiYeri: 'son'`, PanelTalepler.dc.html:84 `.concat([{ id: '*' }])`).
        { sutun: 'durum', baslik: M('tl.durum'), hepsi: () => M('pf.g-hepsi'), hepsiYeri: 'son', oge: (ad, n) => `${ad} ${n}` },
        { sutun: 'bolum', baslik: M('tl.o-bolum'), hepsi: (n) => doldur(M('tkp.hepsi'), n), oge: (ad, n) => `${ad} ${n}` },
        // Prototip :93 "toplam sayı yalnız ilk satırda": Tür'ün "Hepsi" seçeneğinde sayı yok.
        { sutun: 'tur', baslik: M('tl.o-tur'), hepsi: () => M('pf.g-hepsi'), oge: (ad, n) => `${ad} ${n}` },
      ]}
      satirEylemleri={() => [{ ad: M('tl.e-ac'), bakisAc: true }]}
      suzgecTercihi={DURUM_TERCIHI}
      aramaMetni={aramaMetni}
      aramaAdreste={false}
      aramaVurgusu={false}
      // Boş metin seçili durum süzgecine göre (prototip PanelTalepler.dc.html:91): "Yeni" (alindi) iken tl.bos-yeni, başka durumda tl.bos.
      // Arama ya da başka süzgeç (Kaynak, Tür, Bölüm) varsa "Süzgece uyan kayıt yok." kalır; durum süzgeci yoksa ("Hepsi") tl.bos.
      bos={M('tl.bos')}
      bosSuzgec={M('talep.suzgec-bos')}
      bosSecimli={({ suzgec, arama }) => {
        if (arama !== '' || Object.keys(suzgec).some((k) => k !== 'durum') || suzgec.durum === undefined) return undefined
        return suzgec.durum === 'alindi' ? M('tl.bos-yeni') : M('tl.bos')
      }}
      satirDurumu={(k) => ({ soluk: k.durum === 'reddedildi' })}
      kapat={{ disaAktar: KAPAT_GEREKCESI, gruplama: KAPAT_GEREKCESI, ozet: KAPAT_GEREKCESI, gorunum: KAPAT_GEREKCESI }}
      ust={kesildi ? <p role="status">{M('talep.kesildi').split('{n}').join(String(sinir))}</p> : undefined}
      bakis={(k) => ({
        baslik: M('tl.baslik-talep').split('{no}').join(k.no),
        ozet: ozetSatirlari(k, M, etiket),
        govde: <Ayrinti kayit={k} M={M} />,
      })}
    />
  )
}

/** Çekmece alanları (§3, `satis_talep`'te karşılığı olanlar). Boş alan RecordPeek'te yazılmaz. */
function ozetSatirlari(k: TalepKaydi, M: (a: string) => string, etiket: (h: Readonly<Record<string, string>>, kod: string) => string): Array<[string, ReactNode]> {
  const birles = (...parcalar: Array<string | null>): string => parcalar.filter((p): p is string => p !== null && p !== '').join(' · ')
  const teknik = k.teknik === null ? '' : birles(k.teknik.debi === null ? null : `${k.teknik.debi} m³/h`, k.teknik.basinc === null ? null : `${k.teknik.basinc} Pa`, k.teknik.ses === null ? null : etiket(SES_ANAHTARLARI, k.teknik.ses))
  return [
    [M('tl.o-tur'), etiket(TUR_ANAHTARLARI, k.tur)],
    [M('tl.o-kaynak'), etiket(KAYNAK_ANAHTARLARI, k.kaynak)],
    [M('tl.o-tarih'), panelTarih(k.olusturma)],
    [M('tl.o-kisi'), birles(k.ad, k.firma, k.rol === null ? null : etiket(ROL_ANAHTARLARI, k.rol))],
    [M('tl.o-iletisim'), birles(k.eposta, k.telefon)],
    [M('tl.o-proje'), birles(k.firma, k.projeAdi, k.il)],
    [M('tl.o-prj-durum'), k.projeDurumu === null ? '' : etiket(PROJE_DURUMU_ANAHTARLARI, k.projeDurumu)],
    [M('tl.o-kanal'), k.kanallar.map((c) => etiket(KANAL_ANAHTARLARI, c)).join(', ')],
    [M('tl.o-zaman'), k.zaman === null ? '' : etiket(ZAMAN_ANAHTARLARI, k.zaman)],
    [M('tl.o-uygulama'), k.ihtiyac ?? ''],
    [M('tl.o-ihtiyac'), teknik],
    [M('tl.o-not'), k.not ?? ''],
    [M('tl.o-red'), k.redNedeni === null ? '' : etiket(RED_ANAHTARLARI, k.redNedeni)],
  ]
}

/** Çekmece gövdesi: istenen ürünler ve DEVRE DIŞI işlem düğmeleri. */
function Ayrinti({ kayit, M }: { kayit: TalepKaydi; M: (a: string) => string }) {
  const ceviriyor = kayit.durum === 'alindi' && kayit.tur === 'teklif'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <section aria-label={M('tl.urunler')}>
        <h3 style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, margin: 0 }}>{M('tl.urunler')}</h3>
        {kayit.urunler.length === 0 ? (
          <p>{M('tl.urun-yok')}</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {kayit.urunler.map((u, i) => (
              <li key={`${u.sku}:${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
                <span>{u.sku === '' || u.sku === u.ad ? u.ad : `${u.ad} · ${u.sku}`}</span>
                <span>×{u.adet}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {ceviriyor ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Button tur="ana" disabled aria-disabled="true" title={M('pu.henuz-acik-degil')}>{M('tl.cevir')}</Button>
          <Button tur="sade" disabled aria-disabled="true" title={M('pu.henuz-acik-degil')}>{M('tl.reddet')}</Button>
        </div>
      ) : null}
    </div>
  )
}
