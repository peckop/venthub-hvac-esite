'use client'

import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { DataTable, type DataTableSatir } from '@/components/ds/data'
import { Button } from '@/components/ds/button/Button'
import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { FilterRail } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Pagination } from '@/components/ds/listing/Pagination'
import {
  BOS_SUZGEC,
  DURUM_ANAHTARLARI,
  KANAL_ANAHTARLARI,
  KAYNAK_ANAHTARLARI,
  PROJE_DURUMU_ANAHTARLARI,
  RED_ANAHTARLARI,
  ROL_ANAHTARLARI,
  SAYFA_BOYUTU,
  SES_ANAHTARLARI,
  TALEP_DURUMLARI,
  TALEP_KAYNAKLARI,
  TALEP_TURLERI,
  TUR_ANAHTARLARI,
  VARSAYILAN_SIRA,
  ZAMAN_ANAHTARLARI,
  firmaVeyaProje,
  sayfala,
  sayilar,
  siraDegistir,
  sirala,
  suz,
  type SiraAlani,
  type TalepKaydi,
  type TalepSuzgeci,
} from '@/lib/satis-talep/liste'
import type { TalepMetni } from './metin'

/**
 * Talepler listesi (STS-47): SALT OKUNUR. Süzgeç, arama, sıralama, sayfalama ve satır çekmecesi istemcidedir; veri sunucudan
 * dar kayıt olarak gelir. Hiçbir düğme veri yazmaz: arkasında işlem olmayan düğmeler (Teklife çevir, Reddet) devre dışıdır ve
 * nedeni başlıkta yazar. Bu bileşen kişisel veriyi log'a, adrese ya da depoya yazmaz; yalnız durum süzgecinin KODU tarayıcıda saklanır.
 * SINIR: DS araç çubuğunun "Görünümü kaydet" düğmesi (ListToolbar) kullanıcı isterse o anki arama metnini adla tarayıcı depolamasına
 * yazar; bu düğmeyi kapatan bir prop DS'te yok. Arama kutusuna kişisel veri yazılırsa görünüm adıyla saklanabilir.
 */

/** Prototipteki 'vh-talep-durum' kaydı: yalnız durum KODU (kişisel veri yok), geçerli küme dışı değer yok sayılır. */
const DURUM_ANAHTARI = 'vh-talep-durum'
const sabitAbone = (): (() => void) => () => undefined
const saklidanOku = (): string | null => {
  try {
    const v = localStorage.getItem(DURUM_ANAHTARI)
    return v !== null && (TALEP_DURUMLARI as readonly string[]).includes(v) ? v : null
  } catch {
    return null
  }
}
const saklayaYaz = (durum: string | null): void => {
  try {
    if (durum === null) localStorage.removeItem(DURUM_ANAHTARI)
    else localStorage.setItem(DURUM_ANAHTARI, durum)
  } catch {
    // Depolama kapalı: seçim yalnız oturumda kalır.
  }
}

/** Tarih: sunucu ve tarayıcı aynı çıktıyı versin diye saat dilimi sabit (hidrasyon uyuşmazlığı olmaz). */
function tarihYaz(iso: string, dil: 'tr' | 'en'): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Intl.DateTimeFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { dateStyle: 'short', timeZone: 'Europe/Istanbul' }).format(ms)
}

const durumSinifi = (durum: string): 'hukum' | 'soluk' | 'nesnel' => (durum === 'alindi' ? 'hukum' : durum === 'reddedildi' ? 'soluk' : 'nesnel')

export interface TaleplerListeProps {
  kayitlar: readonly TalepKaydi[]
  dil: 'tr' | 'en'
  metin: TalepMetni
  /** Sınırın ötesinde daha eski kayıt var: `sinir` satır gösteriliyor ve bunu söyleyen satır çizilir. */
  kesildi?: boolean
  sinir?: number
}

export function TaleplerListe({ kayitlar, dil, metin, kesildi = false, sinir = 0 }: TaleplerListeProps) {
  const M = (anahtar: string): string => metin[anahtar] ?? ''
  const etiket = (harita: Readonly<Record<string, string>>, kod: string): string => {
    // Bilinmeyen kod (ya da "constructor" gibi prototip adı) ham değer olarak görünür; boş çizilmez.
    return Object.hasOwn(harita, kod) ? M(harita[kod]!) : kod
  }

  const sakliDurum = useSyncExternalStore(sabitAbone, saklidanOku, () => null)
  const [durumSecim, setDurumSecim] = useState<string | null | undefined>(undefined)
  const durum = durumSecim === undefined ? sakliDurum : durumSecim
  const [kaynak, setKaynak] = useState<string | null>(null)
  const [tur, setTur] = useState<string | null>(null)
  const [arama, setArama] = useState('')
  const [sira, setSira] = useState(VARSAYILAN_SIRA)
  const [sayfaNo, setSayfaNo] = useState(1)
  const [acikId, setAcikId] = useState<string | null>(null)
  /** Arama kutusu kendi yerel değerini tutar; temizlemede yeniden kurulsun diye anahtar artar. */
  const [temizSayac, setTemizSayac] = useState(0)

  const suzgec: TalepSuzgeci = { ...BOS_SUZGEC, durum, kaynak, tur, arama }
  const suzulen = sirala(suz(kayitlar, suzgec), sira)
  const sayim = sayilar(kayitlar, suzgec)
  const dilim = sayfala(suzulen, sayfaNo)
  const acik = kayitlar.find((k) => k.id === acikId) ?? null

  const durumSec = (yeni: string | null): void => {
    setDurumSecim(yeni)
    saklayaYaz(yeni)
    setSayfaNo(1)
  }

  const suzgecleriTemizle = (): void => {
    durumSec(null)
    setKaynak(null)
    setTur(null)
    setArama('')
    setTemizSayac((n) => n + 1)
  }

  const satirlar: DataTableSatir[] = dilim.satirlar.map((k) => {
    const alt = firmaVeyaProje(k)
    return {
      id: k.id,
      soluk: k.durum === 'reddedildi',
      hucreler: {
        kim: { ana: k.ad, alt: alt === null ? k.no : `${k.no} · ${alt}` },
        kaynak: etiket(KAYNAK_ANAHTARLARI, k.kaynak),
        urun: k.urunler.length,
        durum: { rozetler: [{ ad: etiket(DURUM_ANAHTARLARI, k.durum), sinif: durumSinifi(k.durum) }] },
        tarih: tarihYaz(k.olusturma, dil),
      },
    }
  })

  const bloklar = [
    {
      baslik: M('tl.durum'),
      ogeler: [
        { ad: M('isv.s-hepsi'), n: sayim.toplam, secili: durum === null, onClick: () => durumSec(null) },
        ...TALEP_DURUMLARI.map((d) => ({ ad: etiket(DURUM_ANAHTARLARI, d), n: sayim.durum[d] ?? 0, secili: durum === d, onClick: () => durumSec(d) })),
      ],
    },
    {
      baslik: M('tl.c-kaynak'),
      ogeler: [
        { ad: M('isv.s-hepsi'), secili: kaynak === null, onClick: () => { setKaynak(null); setSayfaNo(1) } },
        ...TALEP_KAYNAKLARI.map((s) => ({ ad: etiket(KAYNAK_ANAHTARLARI, s), n: sayim.kaynak[s] ?? 0, secili: kaynak === s, onClick: () => { setKaynak(s); setSayfaNo(1) } })),
      ],
    },
    {
      baslik: M('tl.o-tur'),
      ogeler: [
        { ad: M('isv.s-hepsi'), secili: tur === null, onClick: () => { setTur(null); setSayfaNo(1) } },
        ...TALEP_TURLERI.map((t) => ({ ad: etiket(TUR_ANAHTARLARI, t), n: sayim.tur[t] ?? 0, secili: tur === t, onClick: () => { setTur(t); setSayfaNo(1) } })),
      ],
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {kesildi ? <p role="status">{M('talep.kesildi').split('{n}').join(String(sinir))}</p> : null}
      <ListToolbar
        key={temizSayac}
        kip="panel"
        sayi={suzulen.length}
        sayiMetin={M('ms.p-kayit-n').split('{n}').join(String(suzulen.length))}
        gorunumYanda
        aramaKutu={{ deger: arama, onDeger: (v) => { setArama(v); setSayfaNo(1) }, yerTutucu: M('t.ara-2'), etiket: M('t.ara-2') }}
        metin={metin}
      />
      <DataTable
        etiket={M('pn.talepler')}
        sutunAnahtar="vh-talepler"
        sutunlar={[
          { id: 'kim', ad: M('tl.c-kim'), esnek: true },
          { id: 'kaynak', ad: M('tl.c-kaynak') },
          { id: 'urun', ad: M('tl.c-urun'), hiza: 'sag', siralanir: true },
          { id: 'durum', ad: M('tl.c-durum') },
          { id: 'tarih', ad: M('tl.c-tarih'), siralanir: true },
        ]}
        satirlar={satirlar}
        siralama={sira}
        onSirala={(id) => { if (id === 'tarih' || id === 'urun') { setSira((m) => siraDegistir(m, id as SiraAlani)); setSayfaNo(1) } }}
        onBak={(id) => setAcikId(id)}
        bakilan={acikId}
        bos={M('talep.suzgec-bos')}
        bosEylem={{ ad: M('bl.suzgec-temizle'), onClick: suzgecleriTemizle, tur: 'cerceveli' }}
        solPanel={<FilterRail bloklar={bloklar} etiket={M('lk.suzgec')} />}
        sayfaBoyutu={SAYFA_BOYUTU}
        metin={metin}
        dil={dil === 'en' ? 'EN' : 'TR'}
      />
      <Pagination toplam={suzulen.length} boyut={SAYFA_BOYUTU} sayfa={dilim.sayfa} onSayfa={setSayfaNo} metin={metin} />
      <RecordPeek
        acik={acik !== null}
        onKapat={() => setAcikId(null)}
        baslik={acik === null ? undefined : M('tl.baslik-talep').split('{no}').join(acik.no)}
        metin={metin}
        ozet={acik === null ? [] : ozetSatirlari(acik, M, etiket, dil)}
      >
        {acik === null ? null : <Ayrinti kayit={acik} M={M} />}
      </RecordPeek>
    </div>
  )
}

/** Çekmece alanları (§3, `satis_talep`'te karşılığı olanlar). Boş alan RecordPeek'te yazılmaz. */
function ozetSatirlari(k: TalepKaydi, M: (a: string) => string, etiket: (h: Readonly<Record<string, string>>, kod: string) => string, dil: 'tr' | 'en'): Array<[string, ReactNode]> {
  const birles = (...parcalar: Array<string | null>): string => parcalar.filter((p): p is string => p !== null && p !== '').join(' · ')
  const teknik = k.teknik === null ? '' : birles(k.teknik.debi === null ? null : `${k.teknik.debi} m³/h`, k.teknik.basinc === null ? null : `${k.teknik.basinc} Pa`, k.teknik.ses === null ? null : etiket(SES_ANAHTARLARI, k.teknik.ses))
  return [
    [M('tl.o-tur'), etiket(TUR_ANAHTARLARI, k.tur)],
    [M('tl.o-kaynak'), etiket(KAYNAK_ANAHTARLARI, k.kaynak)],
    [M('tl.o-tarih'), tarihYaz(k.olusturma, dil)],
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
          <Button tur="ana" disabled aria-disabled="true" title={M('talep.bagli-degil')}>{M('tl.cevir')}</Button>
          <Button tur="sade" disabled aria-disabled="true" title={M('talep.bagli-degil')}>{M('tl.reddet')}</Button>
        </div>
      ) : null}
    </div>
  )
}
