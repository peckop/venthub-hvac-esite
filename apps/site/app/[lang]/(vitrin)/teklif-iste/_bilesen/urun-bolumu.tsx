'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button/Button'
import { QuantityStepper } from '@/components/ds/data/QuantityStepper'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { TextField } from '@/components/ds/form/TextField'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import { ExpandCard } from '@/components/ds/surface/ExpandCard'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import type { ListeyeEklenecek, QuotePanelUrun } from '@/components/kabuk/liste-saglayici'
import type { FormYolu } from '@/lib/teklif/form/form-durumu'
import { TALEP_SINIRLARI } from '@/lib/teklif/misafir-talep'
import { SecimAlani, doldur, type BolumOrtak } from './ortak'
import { OneriBolumu } from './oneri-bolumu'
import { UrunArama } from './urun-arama'

export interface UrunBolumuGirdisi {
  o: BolumOrtak
  /** Etkin yol: liste doluysa her zaman a (seçim sorulmaz, prototip 11-23). */
  yol: FormYolu | null
  urunler: readonly QuotePanelUrun[]
  onAdet: (sku: string, adet: number) => void
  onSil: (sku: string) => void
  ekle: (urun: ListeyeEklenecek) => void
  yolSec: (yol: FormYolu | null) => void
  /** Sayfa adresleri (sunucuda çözülmüş); yoksa ilgili düğme çizilmez. */
  adresler: { urunler: string | null; secici: string | null }
  yolSimgeleri: { a: string | null; b: string | null }
  metin: Record<string, string>
  git: (adres: string) => void
  /** Satış kipi: ürün ekleri içinde "Sipariş sıklığı" seçimi çizilir (prototip `{{ satis }}`); teklif kipinde çizilmez. */
  satis?: boolean
  /** Kalem notu sınırı aşıldığında katlı "ürün ekleri" bölümü açılır; kullanıcı hatalı notu görür. */
  notAcZorla?: boolean
}

/** Kart 01 · Ürünler / İhtiyaç (şartname TK-8..15). */
export function UrunBolumu({ o, yol, urunler, onAdet, onSil, ekle, yolSec, adresler, yolSimgeleri, metin, git, satis = false, notAcZorla = false }: UrunBolumuGirdisi) {
  const { f, ayarla, m, hata, dil, mobil } = o
  const [ekAcik, setEkAcik] = useState(false)
  const baslikAnahtari = yol === 'a' ? 'ds.teklif-a-adim-1' : yol === 'b' ? 'ds.teklif-b-adim-1' : 'tf.b1'
  const listedekiler = new Set(urunler.map((u) => u.sku))
  const listeHata = hata?.has('liste') === true || hata?.has('yol') === true
  const istege = m('ds.teklif-istege-bagli')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
      <SectionHeading seviye={3} etiket="01" baslik={m(baslikAnahtari)} />

      {urunler.length === 0 ? (
        <div data-form-alan="yol" role="radiogroup" aria-label={m('ds.teklif-yol-soru')} data-hata={hata?.has('yol') === true ? '1' : '0'} style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-iletisim-kanal)', gap: 'var(--bosluk-10)', borderRadius: 'var(--radius-dugme)' }}>
          {(
            [
              ['a', m('ds.teklif-yol-a'), m('tf.yol-a-alt'), yolSimgeleri.a],
              ['b', m('ds.teklif-yol-b'), m('tf.yol-b-alt'), yolSimgeleri.b],
            ] as const
          ).map(([id, ad, alt, ikon]) => (
            <ChoiceRow key={id} tur="tek" boy="buyuk" ikon={ikon ?? undefined} baslik={ad} alt={alt} secili={yol === id} onClick={() => yolSec(yol === id ? null : id)} style={{ height: '100%' }} />
          ))}
        </div>
      ) : null}

      {yol === 'a' ? (
        <>
          {urunler.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
              {urunler.map((u) => (
                <div key={u.sku} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-10) var(--bosluk-14)', padding: 'var(--bosluk-12) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                  <PhotoStage src={u.foto} alt={u.ad} boy="satir" genislik="64px" yukseklik={56} />
                  <div style={{ flex: 'var(--yazi-esnek-dar)', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
                    <span style={{ fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3 }}>{u.ad}</span>
                    <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{u.kod ?? u.sku}</span>
                  </div>
                  <QuantityStepper deger={u.adet} min={1} ad={u.ad} etiket={m('ds.teklif-adet-et')} metin={{ 't.adedi-azalt': m('t.adedi-azalt'), 't.adedi-artir': m('t.adedi-artir') }} onDegisim={(n) => onAdet(u.sku, n)} />
                  <Button tur="sade" onClick={() => onSil(u.sku)}>
                    {m('ds.teklif-sil')}
                  </Button>
                </div>
              ))}
            </div>
          ) : null}

          <div data-form-alan="liste" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {urunler.length === 0 ? <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{m('ds.teklif-yol-a-bos')}</p> : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--bosluk-12)' }}>
              <UrunArama dil={dil} metin={metin} mobil={mobil} yerTutucu={m('ds.teklif-ara-ph')} listedekiler={listedekiler} ekle={ekle} hata={listeHata} />
              {urunler.length === 0 && adresler.urunler !== null ? (
                <Button tur="sade" onClick={() => git(adresler.urunler ?? '')}>
                  {m('ds.teklif-urunlere-goz')}
                </Button>
              ) : null}
            </div>
          </div>

          {urunler.length > 0 ? (
            <ExpandCard tur="cizgi" baslik={m('tf.urun-ek')} alt={istege} acik={ekAcik || notAcZorla === true} onAcik={setEkAcik}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', padding: 'var(--bosluk-8) 0 var(--form-aralik)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
                  <SecimAlani
                    baslik={m('ds.teklif-muadil-soru')}
                    secenekler={[['evet', m('ds.teklif-muadil-evet')], ['hayir', m('ds.teklif-muadil-hayir')]] as const}
                    deger={f.muadil}
                    onDeger={(v) => ayarla('muadil', v)}
                  />
                  <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{m('ds.teklif-muadil-not')}</span>
                </div>
                {satis ? (
                  <SecimAlani
                    baslik={m('ds.teklif-siklik')}
                    secenekler={[['tek', m('ds.teklif-siklik-tek')], ['duzenli', m('ds.teklif-siklik-duzenli')]] as const}
                    deger={f.siklik}
                    onDeger={(v) => ayarla('siklik', v)}
                  />
                ) : null}
                {urunler.map((u) => (
                  <TextField
                    key={u.sku}
                    etiket={doldur(m('ds.teklif-satir-not'), { ad: u.ad })}
                    deger={Object.hasOwn(f.satirNotlari, u.sku) ? (f.satirNotlari[u.sku] ?? '') : ''}
                    // Kalem notu uç sınırı (300 karakter): yazarken kesilir, gönderimde kesilen bir şey olmaz.
                    onDeger={(v) => ayarla('satirNotlari', { ...f.satirNotlari, [u.sku]: Array.from(v).slice(0, TALEP_SINIRLARI.kalemNotu).join('') })}
                    metin={metin}
                  />
                ))}
              </div>
            </ExpandCard>
          ) : null}
        </>
      ) : null}

      {yol === 'b' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
          <div data-form-alan="uygulama">
            <TextField etiket={m('tf.ihtiyac')} zorunlu cokSatir yerTutucu={m('tf.ihtiyac-ph')} hata={hata?.has('uygulama') === true} deger={f.uygulama} onDeger={(v) => ayarla('uygulama', v)} metin={metin} />
          </div>
          <SecimAlani
            baslik={m('ds.teklif-teknik-soru')}
            secenekler={[['evet', m('ds.teklif-teknik-evet')], ['hayir', m('ds.teklif-teknik-hayir')]] as const}
            deger={f.teknik}
            onDeger={(v) => ayarla('teknik', v)}
          />
          {f.teknik === 'evet' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)' }}>
                <TextField etiket={m('ds.teklif-gereken-debi')} birim="m³/h" sayisal aciklama={m('ds.teklif-terim-debi')} deger={f.debi} onDeger={(v) => ayarla('debi', v)} metin={metin} />
                <TextField etiket={m('ds.teklif-statik-basinc')} birim="Pa" sayisal aciklama={m('ds.teklif-terim-statik')} deger={f.basinc} onDeger={(v) => ayarla('basinc', v)} metin={metin} />
              </div>
              <SecimAlani
                baslik={m('ds.teklif-ses-siniri')}
                secenekler={[
                  ['cok-sessiz', m('ds.teklif-cok-sessiz-olmali')],
                  ['normal', m('ds.teklif-normal')],
                  ['onemsiz', m('ds.teklif-onemli-degil')],
                  ['bilmiyorum', m('ds.teklif-bilmiyorum')],
                ] as const}
                deger={f.ses}
                onDeger={(v) => ayarla('ses', v)}
              />
              {/* TK-14: B yolu model önerisi (debi → en çok 3 model, en sessizi önde); veri `/api/urun-bulucu`, hesap `lib/katalog/sayfa/oneri.ts`. */}
              <OneriBolumu dil={dil} debi={f.debi} basinc={f.basinc} listedekiler={listedekiler} ekle={ekle} m={m} metin={metin} mobil={mobil} />
            </div>
          ) : null}
          {f.teknik === 'hayir' && adresler.secici !== null ? (
            <VerdictBox hal="bilgi" etiket={m('ds.secici-baslik')} dil={dil}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
                <span style={{ flex: 'var(--yazi-esnek-dar)' }}>{m('ds.teklif-secici-not')}</span>
                <Button tur="cerceveli" onClick={() => git(adresler.secici ?? '')}>
                  {m('ds.teklif-secici-ac')}
                </Button>
              </div>
            </VerdictBox>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
