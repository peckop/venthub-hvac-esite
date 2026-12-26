'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Segmented } from '@/components/ds/form/Segmented'
import { PanoOzet } from '@/components/ds/data/PanoOzet'
import { Chip } from '@/components/ds/surface/Chip'
import { IstemciListe } from '@/components/panel/liste'
import { durumAnahtari } from '@/lib/panel/teklifler/durum'
import { acikSayisi, durumPayi, gunFarki, gunuOku, HIZLI_KAPALI, type HizliKimlik, hizliSayilari, hizliUyar, panoSutunlari, paraToplami, siteKaynagiMi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { aramaMetni, gecikmeYazisi, satirEylemleri, teklifBakisi, teklifSutunlari } from './tablo'
import { TeklifPanosu } from './teklif-panosu'

/**
 * Teklifler listesi (STS-141): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle (`IstemciListe`: arama, durum süzgeci, sıralama, sayfalama, satır
 * önizleme) çizilir; üstüne Teklifler'e özgü parçalar eklenir: özet satırı, sayaç kartları, hızlı görünümler, tarih aralığı, Liste/Pano anahtarı ve kaynak çipi.
 * Durum adreste durur (`?hz=`, `?tarih=`, `?kaynak=site`, `?g=pano`; yazım `history.replaceState`, geri tuşu kirlenmez).
 *
 * Yazan HİÇBİR işlem yoktur: Gönder, Kabul, Siparişe, Revize, Kayıp, İptal, Sil ve Yeni teklif prototipteki yerinde, KAPALI çizilir ("Henüz açık değil").
 * KVKK: arama metni adrese yazılmaz (müşteri adı URL'e sızmaz); kalıbın tarayıcıda dosya üreten dışa aktarma menüsü KAPALIDIR (denetim izini atlatırdı):
 * CSV yalnız sayfa başlığındaki düğmeden, sunucu eylemiyle gelir (önce iz, iz yoksa dosya yok).
 */
export type TarihAraligi = '' | '7' | '30'
export type Gorunum = 'liste' | 'pano'

export interface TeklifListesiProps {
  teklifler: readonly TeklifKaydi[]
  /** İşletme günü (`YYYY-MM-DD`), sunucudan: sunucu ve istemci aynı değeri görür. */
  bugun: string
  dil: 'tr' | 'en'
  metin: Readonly<Record<string, string>>
  kesildi: boolean
  sinir: number
  ilk: { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean; gor: Gorunum }
  /** Sayfanın `searchParams`'ından üretilmiş `lk-` sorgusu. */
  sorgu?: string
}

const KAPAT_GEREKCESI = 'Teklif listesi müşteri adı taşır; dışa aktarma yalnız sayfa başlığındaki sunucu eyleminden gelir (önce denetim izi yazılır), kalıbın tarayıcı menüsü izi atlatırdı.'
const KAPAT_OZET = 'Özet tablosu bu dilimde istenmedi; gruplama sol sütundaki Grupla bloğundan açılır.'

/** Sayaç kartları (prototip `KART0.teklif`): işi bekleyen en çok dört hızlı görünüm. */
const SAYACLAR = ['onay', 'cevapsiz', 'dolacak', 'siparise'] as const satisfies readonly HizliKimlik[]

/** Hızlı görünüm çiplerinin sırası (prototip 128). */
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

export function TeklifListesi({ teklifler, bugun, dil, metin, kesildi, sinir, ilk, sorgu }: TeklifListesiProps) {
  const M = (a: string): string => metin[a] ?? ''
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [hizli, setHizli] = useState<HizliKimlik>(ilk.hizli)
  const [tarih, setTarih] = useState<TarihAraligi>(ilk.tarih)
  const [site, setSite] = useState(ilk.site)
  const [gor, setGor] = useState<Gorunum>(ilk.gor)
  const baglam = { M, dil, bugun } as const
  const acikDegil = M('pu.henuz-acik-degil')

  const tarihUyar = (t: TeklifKaydi): boolean => tarih === '' || (gunFarki(gunuOku(t.olusturma), bugun) ?? Number.NEGATIVE_INFINITY) >= -Number(tarih)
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
  const gorSec = (g: Gorunum): void => {
    setGor(g)
    adresYaz({ g: g === 'pano' ? 'pano' : '' })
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
  const takvimAd = `${M('tkl.gor-takvim')} · ${acikDegil}`

  const bosMetin = teklifler.length === 0 ? M('tkl.bos') : M('tk.liste-bos-suzgec')

  // Durum payı çubuğu (prototip html 18): görünen listenin açık durumlarının tutar payı; Liste ve Pano'da aynı parça.
  const pay = durumPayi(liste, panoSutunlari(liste).acik).map((p) => ({ id: p.durum, oran: p.oran, ipucu: `${M(durumAnahtari(p.durum))} ${tutarYazisi(p.toplam, p.para, yerel)}` }))
  // Gruplama varsayılan olarak duruma göredir (prototip `vh-tk-grup` varsayılan açık); adreste `lk-g` varsa kullanıcının seçimi geçerlidir.
  const grupluSorgu = (sorgu ?? '').split('&').some((p) => p.startsWith('lk-g=')) ? sorgu : ['lk-g=durum', ...(sorgu === undefined || sorgu === '' ? [] : [sorgu])].join('&')

  return (
    <div data-teklif-listesi="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
      <p role="status" data-teklif-ozet="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums' }}>
        {doldur(M('tk.ozet'), { n: teklifler.length, a: acikSayisi(teklifler), b: liste.length })}
      </p>
      {kesildi ? <p role="status">{doldur(M('tkl.kesildi'), { n: sinir })}</p> : null}

      {site ? (
        <div data-liste-cipler="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Chip secili onClick={siteKaldir} aria-label={`${M('tkl.cip-kaldir')}: ${M('tkl.kaynak')} ${M('tkl.kaynak-site')}`}>
            {`${M('tkl.kaynak')}: ${M('tkl.kaynak-site')} ×`}
          </Chip>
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

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
        <div role="group" aria-label={M('tk.hz-baslik')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Chip secili={hizli === ''} onClick={() => hizliSec('')}>{`${M('tk.hz-tumu')} · ${taban.length}`}</Chip>
          {HIZLI_SIRA.filter((id) => id !== 'musterisiz' || sayilar.musterisiz > 0 || hizli === 'musterisiz').map((id) =>
            HIZLI_KAPALI.includes(id) ? (
              <Chip key={id} disabled title={acikDegil}>{`${hizliAd(id)} · ${acikDegil}`}</Chip>
            ) : (
              <Chip key={id} secili={hizli === id} onClick={() => hizliSec(id)}>{`${hizliAd(id)} · ${sayilar[id]}`}</Chip>
            ),
          )}
        </div>
        <div role="group" aria-label={M('tk.tt-tarih')} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Chip secili={tarih === ''} onClick={() => tarihSec('')}>{M('tk.tt-ttum') || M('tk.tt-tumu')}</Chip>
          <Chip secili={tarih === '7'} onClick={() => tarihSec('7')}>{doldur(M('tk.tt-c-tarih'), { n: 7 })}</Chip>
          <Chip secili={tarih === '30'} onClick={() => tarihSec('30')}>{doldur(M('tk.tt-c-tarih'), { n: 30 })}</Chip>
        </div>
        <div style={{ marginInlineStart: 'auto' }}>
          <Segmented
            tur="kip"
            etiket={M('tk.gor-etiket')}
            secenekler={[
              { id: 'liste', ad: M('t.liste') },
              { id: 'pano', ad: M('tk.gor-pano') },
              { id: 'takvim', ad: takvimAd },
            ]}
            secili={gor}
            onSec={(id) => {
              // Takvim görünümü canlı veriyle henüz kurulmadı: seçenek prototipteki yerinde durur, basınca bir şey değişmez.
              if (id === 'liste' || id === 'pano') gorSec(id)
            }}
          />
        </div>
        <Button tur="sade" disabled aria-disabled="true" title={acikDegil}>
          {`${M('lt.gorunum-kaydet')} · ${acikDegil}`}
        </Button>
        {suzgecVar ? (
          <Button tur="baglanti" onClick={temizle}>
            {M('bl.suzgec-temizle')}
          </Button>
        ) : null}
      </div>

      {gor === 'pano' ? (
        <TeklifPanosu {...baglam} metin={metin} teklifler={liste} hizli={hizli} onHizli={hizliSec} bos={bosMetin} />
      ) : (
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
          aramaAdreste={false}
          bos={M('tkl.bos')}
          bosSuzgec={M('tk.liste-bos-suzgec')}
          bosSecimli={() => (teklifler.length > 0 ? M('tk.liste-bos-suzgec') : undefined)}
          bosEylem={suzgecVar ? { ad: M('bl.suzgec-temizle'), onClick: temizle, tur: 'cerceveli' } : undefined}
          satirEylemleri={(t) => satirEylemleri(t, M)}
          satirDurumu={(t) => ({ soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu' || t.durum === 'iptal', vurgu: gecikmeYazisi(t, baglam) === null ? undefined : 'gecikti' })}
          topluEylemler={[{ ad: M('tk.sil'), disabled: true, tehlike: true }]}
          kapat={{ disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET }}
          bakis={(t) => teklifBakisi(t, baglam)}
        />
      )}
    </div>
  )
}
