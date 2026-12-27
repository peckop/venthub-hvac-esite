'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PanoOzet } from '@/components/ds/data/PanoOzet'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Chip } from '@/components/ds/surface/Chip'
import { IstemciListe } from '@/components/panel/liste'
import { durumAnahtari, LISTE_DURUMLARI } from '@/lib/panel/teklifler/durum'
import type { ListeDurumu } from '@/lib/panel/liste/tipler'
import { acikSayisi, durumPayi, HIZLI_KAPALI, hizliCoz, type HizliKimlik, hizliSayilari, hizliUyar, panoSutunlari, paraToplami, siteKaynagiMi, tarihUyar as tarihUyarKaydi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import type { TarihAraligi } from '@/lib/panel/teklifler/suzgec'

import { useEkranSuzgeciYuvasi } from './ekran-suzgeci'
import { aramaMetni, gecikmeYazisi, satirEylemleri, teklifBakisi, teklifSutunlari } from './tablo'
import { TeklifPanosu } from './teklif-panosu'

/**
 * Teklifler listesi (STS-141): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle (`IstemciListe`) çizilir: arama, durum süzgeci, sıralama, sayfalama, satır önizleme,
 * numara menüsü, Tablo · Kart · Pano · Takvim TEK seçici (ek görünümler), durum şeridi (özet yazısı). Teklifler'e özgü parçalar: sayaç kartları, durum payı çubuğu ve sol rayın
 * "Görünümler" (hızlı görünümler + adla kaydedilenler) ile "Tarih" blokları (prototip FilterRail). Durum adreste durur (`?hz=`, `?tarih=`, `?kaynak=site`; yazım
 * `history.replaceState`, geri tuşu ve kayıtlı görünüm açılışı `popstate` ile okunur).
 *
 * Yazan HİÇBİR işlem yoktur: Gönder, Kabul, Siparişe, Revize, Kayıp, İptal, Sil ve Yeni teklif prototipteki yerinde, KAPALI çizilir ("Henüz açık değil"); Takvim görünümü de.
 * KVKK: arama metni adrese yazılmaz (müşteri adı URL'e sızmaz) ve kayıtlı görünüme girmez; kalıbın tarayıcıda dosya üreten dışa aktarma menüsü KAPALIDIR (denetim izini atlatırdı):
 * CSV yalnız sayfa başlığındaki düğmeden, sunucu eylemiyle gelir (önce iz, iz yoksa dosya yok).
 */
export type { TarihAraligi }

export interface TeklifListesiProps {
  teklifler: readonly TeklifKaydi[]
  /** İşletme günü (`YYYY-MM-DD`), sunucudan: sunucu ve istemci aynı değeri görür. */
  bugun: string
  dil: 'tr' | 'en'
  metin: Readonly<Record<string, string>>
  kesildi: boolean
  sinir: number
  ilk: { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean }
  /** Sayfanın `searchParams`'ından üretilmiş `lk-` sorgusu. */
  sorgu?: string
}

const KAPAT_GEREKCESI = 'Teklif listesi müşteri adı taşır; dışa aktarma yalnız sayfa başlığındaki sunucu eyleminden gelir (önce denetim izi yazılır), kalıbın tarayıcı menüsü izi atlatırdı.'
const KAPAT_OZET = 'Özet tablosu bu dilimde istenmedi; gruplama sol sütundaki Grupla bloğundan açılır.'

/** Sayaç kartları (prototip `KART0.teklif`): işi bekleyen en çok dört hızlı görünüm. */
const SAYACLAR = ['onay', 'cevapsiz', 'dolacak', 'siparise'] as const satisfies readonly HizliKimlik[]

/** Hızlı görünümlerin sırası (prototip 128). */
const HIZLI_SIRA = ['acik', 'suresi', 'onay', 'siparise', 'dolacak', 'cevapsiz', 'kazanilan', 'kaybedilen', 'musterisiz'] as const satisfies readonly HizliKimlik[]

function adresYaz(ek: Readonly<Record<string, string>>): void {
  try {
    const p = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(ek)) {
      if (v === '') p.delete(k)
      else p.set(k, v)
    }
    const qs = p.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs === '' ? '' : `?${qs}`}${window.location.hash}`)
  } catch {
    // Adres yazılamıyorsa durum yalnız bellekte kalır.
  }
}

/** Adresteki Teklifler parametreleri (geri tuşu ve kayıtlı görünüm açılışı). */
function adrestenOku(): { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean } {
  const p = new URLSearchParams(window.location.search)
  const t = p.get('tarih')
  return { hizli: hizliCoz(p.get('hz') ?? undefined), tarih: t === '7' || t === '30' ? t : '', site: p.get('kaynak') === 'site' }
}

/** Kayıtlı görünüm deposu (DS `ListToolbar.gorunumKayit`): aynı depoyu araç çubuğundaki "Görünümü kaydet" yazar; değişince `vh-gorunum` olayı gelir. */
const kayitliAbone = (f: () => void): (() => void) => {
  window.addEventListener('vh-gorunum', f)
  return () => window.removeEventListener('vh-gorunum', f)
}

export function TeklifListesi({ teklifler, bugun, dil, metin, kesildi, sinir, ilk, sorgu }: TeklifListesiProps) {
  const M = (a: string): string => metin[a] ?? ''
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [hizli, setHizli] = useState<HizliKimlik>(ilk.hizli)
  const [tarih, setTarih] = useState<TarihAraligi>(ilk.tarih)
  const [site, setSite] = useState(ilk.site)
  const baglam = { M, dil, bugun } as const
  const acikDegil = M('pu.henuz-acik-degil')

  useEffect(() => {
    const f = (): void => {
      const a = adrestenOku()
      setHizli(a.hizli)
      setTarih(a.tarih)
      setSite(a.site)
    }
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const hamKayitli = useSyncExternalStore(kayitliAbone, () => ListToolbar.gorunumKayit.ham(null), () => '[]')
  const kayitli = ListToolbar.gorunumKayit.coz(hamKayitli)

  // CSV düğmesi (sayfa başlığında) tıklanırken bu durumu okur: dosya ekranda süzülen kümeyi taşır. Arama metni yalnız bellekte kalır (adrese yazılmaz).
  const yuva = useEkranSuzgeciYuvasi()
  useEffect(() => {
    yuva?.yazGorunum({ hizli, tarih, site })
  }, [yuva, hizli, tarih, site])
  const listeIzle = useCallback((d: Pick<ListeDurumu, 'arama' | 'suzgec'>): void => yuva?.yazListe({ suzgec: d.suzgec, q: d.arama }), [yuva])

  const tarihUyar = (t: TeklifKaydi): boolean => tarihUyarKaydi(t, tarih, bugun)
  // Hızlı görünüm sayıları seçili süzgeçlere (tarih, kaynak) uyar; sayı = o görünüme basınca çıkacak satır (prototip `taban`).
  const taban = teklifler.filter((t) => (!site || siteKaynagiMi(t.kaynak)) && tarihUyar(t))
  const sayilar = hizliSayilari(taban, bugun)
  const liste = taban.filter((t) => hizliUyar(hizli, t, bugun))
  const suzgecVar = hizli !== '' || tarih !== '' || site

  const hizliSec = (k: HizliKimlik): void => {
    const yeni = hizli === k ? '' : k
    setHizli(yeni)
    adresYaz({ hz: yeni })
  }
  const tarihSec = (t: TarihAraligi): void => {
    setTarih(t)
    adresYaz({ tarih: t })
  }
  const siteKaldir = (): void => {
    setSite(false)
    adresYaz({ kaynak: '' })
  }
  const temizle = (): void => {
    setHizli('')
    setTarih('')
    setSite(false)
    adresYaz({ hz: '', tarih: '', kaynak: '' })
  }

  const tamToplam = (kimlik: HizliKimlik): string | null => {
    const t = paraToplami(taban.filter((x) => hizliUyar(kimlik, x, bugun)))
    return t === null ? null : tutarYazisi(t.toplam, t.para, yerel)
  }
  const hizliAd = (id: Exclude<HizliKimlik, ''>): string => M(`tk.hz-${id}`)

  const bosMetin = teklifler.length === 0 ? M('tkl.bos') : M('tk.liste-bos-suzgec')

  // Durum payı çubuğu (prototip html 18): görünen listenin açık durumlarının tutar payı.
  const pay = durumPayi(liste, panoSutunlari(liste).acik).map((p) => ({ id: p.durum, oran: p.oran, ipucu: `${M(durumAnahtari(p.durum))} ${tutarYazisi(p.toplam, p.para, yerel)}` }))
  // Gruplama varsayılan olarak duruma göredir (prototip `vh-tk-grup` varsayılan açık); adreste `lk-g` varsa kullanıcının seçimi geçerlidir.
  const grupluSorgu = (sorgu ?? '').split('&').some((p) => p.startsWith('lk-g=')) ? sorgu : ['lk-g=durum', ...(sorgu === undefined || sorgu === '' ? [] : [sorgu])].join('&')

  /**
   * Sol ray (prototip teklifler-mantik.js 150-156): Görünümler (hızlı görünümler + ★ kayıtlı), Durumlar (renk noktalı, "Bütün durumlar"), Tarih (7 · 30 · Tümü haplar); kalıbın
   * öteki blokları (Grupla) sonra gelir. Arka ucu olmayan hızlı görünüm kapalı düğmedir ("Henüz açık değil").
   */
  const rayDuzeni = (varsayilan: FilterRailBlok[]): FilterRailBlok[] => {
    const durum = varsayilan.find((b) => b.id === 'durum')
    const oteki = varsayilan.filter((b) => b.id !== 'durum')
    const gorunumler: FilterRailBlok = {
      id: 'gorunum',
      baslik: M('tk.tt-gorunumler'),
      ogeler: [
        { id: 'tum', ad: M('tk.hz-tumu'), n: taban.length, secili: hizli === '', onClick: () => hizliSec('') },
        ...HIZLI_SIRA.filter((id) => id !== 'musterisiz' || sayilar.musterisiz > 0 || hizli === 'musterisiz').map((id) =>
          HIZLI_KAPALI.includes(id) ? { id, ad: hizliAd(id), disabled: true, ipucu: acikDegil } : { id, ad: hizliAd(id), n: sayilar[id], secili: hizli === id, onClick: () => hizliSec(id) },
        ),
        ...kayitli.map((g) => ({
          id: `k:${g.id}`,
          ad: `★ ${g.ad}`,
          secili: ListToolbar.gorunumKayit.sorgu() === g.q,
          onClick: () => ListToolbar.gorunumKayit.ac(g),
          sil: { etiket: `${M('lt.gorunum-sil')}: ${g.ad}`, onClick: () => ListToolbar.gorunumKayit.sil(g.id) },
        })),
      ],
    }
    // Kalıp durum bloğu "Hepsi" + LISTE_DURUMLARI sırasıyla gelir; sayı uyuşursa her duruma renk noktası verilir (prototip `nokta: d`).
    const durumBlogu: FilterRailBlok[] =
      durum === undefined || durum.ogeler === undefined
        ? []
        : [
            {
              ...durum,
              ogeler: durum.ogeler.map((o, i) => {
                if (i === 0) return { ...o, ad: M('pj.tum-durumlar') }
                const kod = durum.ogeler?.length === LISTE_DURUMLARI.length + 1 ? LISTE_DURUMLARI[i - 1] : undefined
                return kod === undefined ? o : { ...o, nokta: kod }
              }),
            },
          ]
    const tarihBlogu: FilterRailBlok = {
      id: 'tarih',
      baslik: M('tk.tt-tarih'),
      haplar: [
        { id: '7', ad: M('tk.tt-t7'), secili: tarih === '7', onClick: () => tarihSec('7') },
        { id: '30', ad: M('tk.tt-t30'), secili: tarih === '30', onClick: () => tarihSec('30') },
        { id: 'tum', ad: M('tk.tt-ttum'), secili: tarih === '', onClick: () => tarihSec('') },
      ],
    }
    return [gorunumler, ...durumBlogu, tarihBlogu, ...oteki]
  }

  return (
    <div data-teklif-listesi="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
      {kesildi ? <p role="status">{doldur(M('tkl.kesildi'), { n: sinir })}</p> : null}

      {suzgecVar ? (
        <div data-liste-cipler="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {site ? (
            <Chip secili onClick={siteKaldir} aria-label={`${M('tkl.cip-kaldir')}: ${M('tkl.kaynak')} ${M('tkl.kaynak-site')}`}>
              {`${M('tkl.kaynak')}: ${M('tkl.kaynak-site')} ×`}
            </Chip>
          ) : null}
          <Button tur="baglanti" onClick={temizle}>
            {M('bl.suzgec-temizle')}
          </Button>
        </div>
      ) : null}

      {pay.length > 0 ? <PanoOzet pay={pay} payAd={M('tk.pano-pay')} /> : null}

      <div data-liste-sayac="" role="group" aria-label={M('tkl.sayac-grup')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-mini)), 1fr))', gap: 'var(--bosluk-12)' }}>
        {SAYACLAR.map((id) => {
          const kapali = HIZLI_KAPALI.includes(id)
          const toplam = kapali ? null : tamToplam(id)
          const alt = kapali ? acikDegil : sayilar[id] === 0 ? M('tkl.sayac-yok') : toplam === null ? '' : doldur(M('tkl.sayac-toplam'), { t: toplam })
          return (
            <button
              key={id}
              type="button"
              data-sayac={id}
              aria-pressed={kapali ? undefined : hizli === id}
              disabled={kapali}
              title={kapali ? acikDegil : undefined}
              onClick={kapali ? undefined : () => hizliSec(id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 'var(--bosluk-2)',
                minHeight: 'var(--hedef-min)',
                padding: 'var(--bosluk-12) var(--bosluk-16)',
                border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
                borderRadius: 'var(--radius-kart)',
                background: 'hsl(var(--surface-card))',
                font: 'inherit',
                color: kapali ? 'hsl(var(--text-muted))' : 'inherit',
                textAlign: 'left',
                cursor: kapali ? 'default' : 'pointer',
                boxShadow: hizli === id ? 'inset 0 0 0 1px hsl(var(--primary-navy))' : undefined,
              }}
            >
              <b style={{ fontSize: 'var(--size-h2)', fontVariantNumeric: 'tabular-nums' }}>{kapali ? '—' : sayilar[id]}</b>
              <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{hizliAd(id)}</span>
              <span style={{ fontSize: 'var(--size-caption)' }}>{alt}</span>
            </button>
          )
        })}
      </div>

      <IstemciListe<TeklifKaydi>
        ad="teklifler"
        etiket={M('pn.teklifler')}
        sutunAnahtar="vh-teklifler"
        sutunlar={teklifSutunlari(baglam)}
        kayitlar={liste}
        kimlik={(t) => t.id}
        metin={metin}
        dil={dil}
        sorgu={grupluSorgu}
        varsayilanSira={{ id: 'tarih', yon: 'azalan' }}
        ilkYon="azalan"
        suzgecSutunlari={['durum']}
        aramaMetni={(t) => aramaMetni(t, M)}
        aramaYerTutucu={M('tkl.ara')}
        // Araç satırındaki "Durum ▾" açılırı (prototip `suzgecler: [durumSec]`): sol rayın Durumlar bloğuyla AYNI süzgeç durumu; ilk seçenek "Bütün durumlar", sayısız.
        aracSuzgecAyarlari={[{ sutun: 'durum', baslik: M('pj.durum'), hepsi: () => M('pj.tum-durumlar'), oge: (ad) => ad }]}
        aramaAdreste={false}
        durumIzle={listeIzle}
        bos={M('tkl.bos')}
        bosSuzgec={M('tk.liste-bos-suzgec')}
        bosSecimli={() => (teklifler.length > 0 ? M('tk.liste-bos-suzgec') : undefined)}
        bosEylem={suzgecVar ? { ad: M('bl.suzgec-temizle'), onClick: temizle, tur: 'cerceveli' } : undefined}
        satirEylemleri={(t) => satirEylemleri(t, M)}
        numaraMenusu
        satirDurumu={(t) => ({ soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu' || t.durum === 'iptal', vurgu: gecikmeYazisi(t, baglam) === null ? undefined : 'gecikti' })}
        topluEylemler={[{ ad: M('tk.sil'), onClick: () => undefined, disabled: true, tehlike: true }]}
        kapat={{ disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET }}
        bakis={(t) => teklifBakisi(t, baglam)}
        suzgecBlokDuzeni={rayDuzeni}
        // Özet yazısı durum şeridindedir (prototip `sayi-metin`: PanelShell durum çubuğu); telefonda sayfa başlığının altında (prototip PanelShell `durum`).
        durumMetni={doldur(M('tk.ozet'), { n: teklifler.length, a: acikSayisi(teklifler), b: liste.length })}
        durumYeri="baslik"
        // Liste · Pano · Takvim, Tablo · Kart ile AYNI seçicide (prototip tek görünüm anahtarı). Takvim canlı veriyle kurulmadı: yerinde durur, seçilemez.
        ekGorunumler={[
          { id: 'pano', ad: M('tk.gor-pano') },
          { id: 'takvim', ad: `${M('tkl.gor-takvim')} · ${acikDegil}`, kapali: true },
        ]}
        govdeYerine={(kip) => (kip === 'pano' ? <TeklifPanosu {...baglam} metin={metin} teklifler={liste} hizli={hizli} onHizli={hizliSec} bos={bosMetin} /> : null)}
      />
    </div>
  )
}
