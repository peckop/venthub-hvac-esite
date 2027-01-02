'use client'

import { type ReactNode, useState } from 'react'

import { Segmented } from '@/components/ds/form/Segmented'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { type AlanHatasi, type EkranBasligi, gecerlilikGunu, kurBul } from '@/lib/panel/teklifler/belge-taslagi'
import { GECERLILIK_CIPLERI, gunEkle, tarihGoster } from '@/lib/panel/teklifler/belge-tarih'
import type { CariOzeti, KurTablosu, Okuma, ProjeOzeti, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { SorumluAday } from '@/lib/panel/teklifler/sorumlu-yazma'
import { TASLAK_PARALARI, TEKLIF_TURLERI } from '@/lib/panel/teklifler/taslak-yazma'

import { doldur, type Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › Genel alanları (şartname STS-130 TB-6; prototip `PanelTeklif.dc.html` `[data-teklif-baslik]`). İşaretleme prototipin DOM'unu izler (`vh-belge-alanlar`, `vh-belge-a[data-kol]`,
 * `vh-belge-gec`): yerleşim `styles/tokens/belge.css` ve `panel.css`'in prototip kurallarıdır, burada ikinci bir yerleşim yazılmaz.
 * Müşteri KAYITLI CARİDİR (serbest ad/e-posta/telefon yok). Yetkili, Proje ve Yer cari seçilene kadar "— önce müşteri seçin" der; yetkili seçilen cariye, yer seçilen projeye bağlıdır
 * (canlı veri, RLS). "+" yeni cari: kayıt işlevi YOK, basınca nedenini yazar (karta "veri tarafı eksik" olarak yazılır). Teklif tarihi salt okunur yazıdır (işlev tarihi kendisi koyar).
 */

export type BagliListe<T> = { readonly durum: 'bekliyor' } | { readonly durum: 'yukleniyor' } | { readonly durum: 'tamam'; readonly veri: readonly T[] } | { readonly durum: 'hata' } | { readonly durum: 'yetkisiz' }

export function bagliListeyeCevir<T>(o: Okuma<readonly T[]>): BagliListe<T> {
  return o.durum === 'tamam' ? { durum: 'tamam', veri: o.veri } : o.durum === 'yetkisiz' ? { durum: 'yetkisiz' } : { durum: 'hata' }
}

export interface AlanlarProps {
  readonly metin: Metinler
  readonly baslik: EkranBasligi
  readonly bugun: string
  readonly yerel: string
  readonly cariler: Okuma<readonly CariOzeti[]>
  readonly projeler: Okuma<readonly ProjeOzeti[]>
  readonly yetkililer: BagliListe<YetkiliOzeti>
  readonly yerler: BagliListe<YerOzeti>
  readonly kurlar: Okuma<KurTablosu>
  readonly sorumlular: readonly SorumluAday[]
  readonly sorumluOkundu: boolean
  readonly hatalar: Readonly<Partial<Record<'cari' | 'gecerlilik' | 'para' | 'sorumlu' | 'teslim', AlanHatasi>>>
  readonly denendi: boolean
  readonly onYeniCari: () => void
  readonly onYeniYetkili: () => void
  /** Cari ya da yetkili yazması sürerken: cari seçici, yetkili seçici ve ikisinin "+" düğmesi pasif (bekleyen çağrı yanlış cariye bağlanamaz). */
  readonly yazimBekliyor: boolean
  readonly onDegis: <A extends keyof EkranBasligi>(alan: A, deger: EkranBasligi[A]) => void
  readonly onCari: (id: string) => void
  readonly onProje: (id: string) => void
  readonly onPara: (para: string) => void
}

/** Prototip `paraSel`: "TL (₺) · Kur …" (para adı, simge parantezde, kur). Simgeler evrensel para işaretleridir, metin değil. */
const PARA_SIMGESI: Readonly<Record<string, string>> = { TRY: '₺', USD: '$', EUR: '€' }

function kurYazisi(kur: number | null, M: (a: string) => string, yerel: string): string {
  return kur === null ? '' : ` · ${doldur(M('tk.kur-n'), { k: new Intl.NumberFormat(yerel, { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(kur) })}`
}

export function YeniTeklifAlanlari(p: AlanlarProps): ReactNode {
  const { metin, baslik, bugun, yerel, hatalar, denendi } = p
  // Sorumlu yanındaki "+ Davet et": davet işlevi bu ekranda yok; basınca nedenini yazar (yeni cari "+" gibi).
  const [davetNotu, setDavetNotu] = useState(false)
  // Proje ve Yer yanındaki "+": yeni proje/yer ekleme bu ekranda yok (prototip düğmeyi çizer); basınca nedenini yazar.
  const [yeniNotu, setYeniNotu] = useState(false)
  const M = (a: string): string => metin[a] ?? ''
  const hata = (alan: 'cari' | 'gecerlilik' | 'para' | 'sorumlu' | 'teslim'): string | false => {
    const h = hatalar[alan]
    if (h === undefined || !denendi) return false
    if (alan === 'cari') return M('tk.kt-cari')
    if (alan === 'teslim') return M('yen.teslim-hata')
    if (alan === 'gecerlilik' && h === 'gecersiz') return M('yen.gecerlilik-hata')
    return h === 'zorunlu' ? M('yen.zorunlu') : M('yen.gecersiz')
  }
  const cariVar = baslik.cariId !== ''
  const cariler = p.cariler.durum === 'tamam' ? p.cariler.veri : []
  const kurlar: KurTablosu = p.kurlar.durum === 'tamam' ? p.kurlar.veri : { USD: null, EUR: null }
  const paraSecenekleri = TASLAK_PARALARI.filter((x) => kurBul(x, kurlar) !== null).map((x) => ({ deger: x, ad: `${M(`pf.p-${x}`)}${PARA_SIMGESI[x] === undefined ? '' : ` (${PARA_SIMGESI[x]})`}${kurYazisi(kurBul(x, kurlar), M, yerel)}` }))
  const kalan = gecerlilikGunu(baslik.gecerlilik, bugun).gun
  const cipSecili = GECERLILIK_CIPLERI.find((n) => gunEkle(bugun, n) !== null && tarihGoster(gunEkle(bugun, n) ?? '') === baslik.gecerlilik.trim())
  const bagliSecenek = <T extends { id: string }>(l: BagliListe<T>, ad: (x: T) => string) => (l.durum === 'tamam' ? l.veri.map((x) => ({ deger: x.id, ad: ad(x) })) : [])
  const bagliAciklama = (l: BagliListe<unknown>, yok: string, hataAnahtari: string): string | undefined => (l.durum === 'hata' ? M(hataAnahtari) : l.durum === 'yetkisiz' ? M('yen.cari-yetkisiz') : l.durum === 'tamam' && l.veri.length === 0 ? yok : undefined)
  const projeler = p.projeler.durum === 'tamam' ? p.projeler.veri : []
  const projeAciklama = p.projeler.durum === 'tamam' ? (projeler.length === 0 ? M('yen.proje-yok') : undefined) : p.projeler.durum === 'yetkisiz' ? M('yen.cari-yetkisiz') : M('yen.proje-hata')

  return (
    // Prototip 1366 ölçümü: iki sütun arası 32 px (kalıp CSS'i 24 verir; satır içi değer kalıbı geçer, kalıp dosyasına dokunulmaz).
    <div data-teklif-baslik="" data-cari={cariVar ? 'var' : 'yok'} className="vh-belge-alanlar" style={{ columnGap: 'var(--bosluk-32)' }}>
      <div data-tk-tur="" style={{ maxWidth: 'var(--ayar-kontrol)' }}>
        <SelectField baslik={M('ttr.baslik')} secenekler={TEKLIF_TURLERI.map((t) => ({ deger: t, ad: M(`ttr.${t}`) }))} secili={baslik.tur} onSec={(v) => p.onDegis('tur', v as EkranBasligi['tur'])} />
      </div>
      <div className="vh-belge-a" data-kol="sol">
        <SelectField
          baslik={M('tk.ad-musteri')}
          zorunlu
          aranir
          ek={cariler.length === 0 && p.cariler.durum === 'tamam' ? M('tk.musteri-yok') : undefined}
          yerTutucu={M('pj.cari-sec')}
          secenekler={cariler.map((c) => ({ deger: c.id, ad: c.unvan, ara: c.kod }))}
          secili={baslik.cariId === '' ? null : baslik.cariId}
          onSec={p.onCari}
          disabled={p.yazimBekliyor}
          hata={hata('cari')}
          yeni={{ ad: M('yen.yeni-cari'), onClick: p.onYeniCari, ipucu: M('yen.yeni-cari-ipucu') }}
        />
        {p.cariler.durum !== 'tamam' ? (
          <p role="alert" data-cari-hata="" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--status-danger))' }}>
            {p.cariler.durum === 'yetkisiz' ? M('yen.cari-yetkisiz') : M('yen.cari-hata')}
          </p>
        ) : null}
      </div>
      <div className="vh-belge-a" data-kol="sag">
        {/* Prototip: tarih alan kutusudur (etiket + normal ağırlıklı değer). İşlev tarihi kendisi koyar: kutu PASİF çizilir, değer bugündür. */}
        <div data-teklif-tarihi="">
          <TextField etiket={M('tk.tarih')} deger={tarihGoster(bugun)} disabled />
        </div>
      </div>
      {/* Prototip `[data-teslim-tarihi]`: Genel bölümünde teklif tarihinin altında, sağ sütun. Boş = belirtilmedi; kayıtta `teslim_tarihi` başlık anahtarıdır (STS-174). */}
      <div className="vh-belge-a" data-kol="sag" data-teslim-tarihi="">
        <TextField etiket={M('tk.teslim-tarihi')} deger={baslik.teslim} onDeger={(v) => p.onDegis('teslim', v)} yerTutucu="GG.AA.YYYY" hata={hata('teslim')} />
      </div>
      <div className="vh-belge-a" data-kol="sol">
        <SelectField
          baslik={M('tk.a-yetkili')}
          bekle={cariVar ? undefined : M('tk.once-musteri')}
          yerTutucu={M('yen.sec')}
          secenekler={bagliSecenek(p.yetkililer, (x) => (x.unvan === '' ? x.ad : `${x.ad} · ${x.unvan}`))}
          secili={baslik.yetkiliId === '' ? null : baslik.yetkiliId}
          onSec={(v) => p.onDegis('yetkiliId', v)}
          disabled={p.yetkililer.durum === 'yukleniyor' || p.yazimBekliyor}
          {...(cariVar ? { yeni: { ad: M('yen.yeni-cari'), onClick: p.onYeniYetkili, ipucu: M('yen.yeni-yetkili-ipucu') } } : {})}
        />
        {cariVar && bagliAciklama(p.yetkililer, M('yen.yetkili-yok'), 'yen.yetkili-hata') !== undefined ? (
          <p role="status" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {bagliAciklama(p.yetkililer, M('yen.yetkili-yok'), 'yen.yetkili-hata')}
          </p>
        ) : null}
      </div>
      <div className="vh-belge-a" data-kol="sag" data-ust-kap="sag">
        <div className="vh-belge-gec">
          <div data-gec-tarih="" data-ozel={cipSecili === undefined ? '1' : '0'}>
            <TextField etiket={M('ta.gecerlilik')} deger={baslik.gecerlilik} onDeger={(v) => p.onDegis('gecerlilik', v)} yerTutucu="GG.AA.YYYY" hata={hata('gecerlilik')} />
          </div>
          <span className="vh-belge-gec-kalan" data-gecti={kalan !== null && kalan < 0 ? 'evet' : ''}>
            {kalan === null ? '' : `(${doldur(M('tk.gun-kaldi'), { n: kalan })})`}
          </span>
          <div className="vh-belge-gec-hizli" data-gec-hizli="">
            <Segmented
              tur="kip"
              etiket={M('yen.gecerlilik-hizli')}
              secili={cipSecili === undefined ? '' : String(cipSecili)}
              secenekler={GECERLILIK_CIPLERI.map((n) => ({ id: String(n), ad: String(n) }))}
              onSec={(id) => {
                const iso = id === '' ? null : gunEkle(bugun, Number(id))
                if (iso !== null) p.onDegis('gecerlilik', tarihGoster(iso))
              }}
            />
          </div>
        </div>
      </div>
      <div className="vh-belge-a" data-kol="sol" data-ust-kap="sol">
        <SelectField
          baslik={M('tk.a-proje')}
          bekle={cariVar ? undefined : M('tk.once-musteri')}
          aranir
          yerTutucu={M('yen.sec')}
          secenekler={projeler.map((x) => ({ deger: x.id, ad: x.kod === '' ? x.ad : `${x.kod} · ${x.ad}`, ara: x.kod }))}
          secili={baslik.projeId === '' ? null : baslik.projeId}
          onSec={p.onProje}
          {...(cariVar ? { yeni: { ad: M('yen.yeni-cari'), onClick: () => setYeniNotu(true), ipucu: M('yen.yeni-proje-ipucu') } } : {})}
        />
        {cariVar && projeAciklama !== undefined ? (
          <p role="status" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {projeAciklama}
          </p>
        ) : null}
      </div>
      <div className="vh-belge-a" data-kol="sag">
        <div data-belge-para="">
          <SelectField baslik={M('tk.a-para')} secenekler={paraSecenekleri} secili={baslik.para} onSec={p.onPara} hata={hata('para')} />
          {p.kurlar.durum !== 'tamam' || (kurlar.USD === null && kurlar.EUR === null) ? (
            <p role="status" data-kur-yok="" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
              {M('yen.kur-yok')}
            </p>
          ) : null}
        </div>
      </div>
      <div className="vh-belge-a" data-kol="sol">
        <SelectField
          baslik={M('tk.a-yerler')}
          bekle={cariVar ? undefined : M('tk.once-musteri')}
          aranir
          yerTutucu={M('yen.sec')}
          secenekler={bagliSecenek(p.yerler, (x) => (x.kod === '' ? x.ad : `${x.kod} · ${x.ad}`))}
          secili={baslik.yerId === '' ? null : baslik.yerId}
          onSec={(v) => p.onDegis('yerId', v)}
          disabled={p.yerler.durum === 'yukleniyor'}
          {...(cariVar ? { yeni: { ad: M('yen.yeni-cari'), onClick: () => setYeniNotu(true), ipucu: M('yen.yeni-yer-ipucu') } } : {})}
        />
        {yeniNotu && cariVar ? (
          <p role="status" data-yeni-notu="" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {M('yen.yeni-ekran-yok')}
          </p>
        ) : null}
        {cariVar && bagliAciklama(p.yerler, M('yen.yer-yok'), 'yen.yer-hata') !== undefined ? (
          <p role="status" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {bagliAciklama(p.yerler, M('yen.yer-yok'), 'yen.yer-hata')}
          </p>
        ) : null}
      </div>
      <div className="vh-belge-a" data-kol="sag" data-alan-sorumlu="">
        <SelectField baslik={M('pj.sorumlu')} aranir={p.sorumlular.length > 8} secenekler={p.sorumlular.map((s) => ({ deger: s.id, ad: s.ad }))} secili={baslik.sorumluId === '' ? null : baslik.sorumluId} onSec={(v) => p.onDegis('sorumluId', v)} hata={hata('sorumlu')} yeni={{ ad: M('tk.yeni-davet'), onClick: () => setDavetNotu(true), ipucu: M('tk.yeni-davet') }} />
        {davetNotu ? (
          <p role="status" data-davet-notu="" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {M('yen.davet-yok')}
          </p>
        ) : null}
        {!p.sorumluOkundu ? (
          <p role="status" style={{ margin: 'var(--bosluk-4) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {M('yen.sorumlu-hata')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
