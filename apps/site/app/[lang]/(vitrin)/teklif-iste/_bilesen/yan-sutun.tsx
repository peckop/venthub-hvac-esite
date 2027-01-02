'use client'

import { Button } from '@/components/ds/button/Button'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { SummaryCard, type SummaryCardOzet } from '@/components/ds/form/SummaryCard'
import { StepCard } from '@/components/ds/home/StepCard'
import { Card } from '@/components/ds/surface/Card'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import type { QuotePanelUrun } from '@/components/kabuk/liste-saglayici'
import type { EksikAlan, FormYolu } from '@/lib/teklif/form/form-durumu'
import { SEKTORLER } from '@/lib/teklif/form/veri'
import { doldur, type BolumOrtak } from './ortak'

export interface YanSutunGirdisi {
  o: BolumOrtak
  yol: FormYolu | null
  urunler: readonly QuotePanelUrun[]
  kvkk: boolean
  kvkkDegis: (v: boolean) => void
  /** Ticari ileti izni (isteğe bağlı kutu). */
  izin: boolean
  izinDegis: (v: boolean) => void
  /** Görünür durum notları (role=status): 999 üstü adet, uca gitmeyen kalem, uca gitmeyen dosya. Boşsa çizilmez. */
  notlar: readonly string[]
  /** "Bu talebi az önce aldık" bilgisi (409): hata değil; yoksa null. */
  bilgi: string | null
  /** Gönder basıldıktan sonra eksik alanlar (boşsa hata kutusu çizilmez). */
  eksikler: readonly EksikAlan[]
  kalan: number
  gonder: () => void
  gonderiliyor: boolean
  /** Gönderim sürerken düğmenin metni ("Gönderiliyor…", `teklifIste.gonderiliyor`). */
  gonderiliyorMetni: string
  /** Gönderim hatası metni (çevrilmiş); yoksa null. */
  gonderimHatasi: string | null
  kvkkAdresi: string | null
  /** Taslak: "Baştan başla" (silme sorusu), "taslak geri yüklendi" bilgisi. */
  taslakVar: boolean
  taslakGeriYuklendi: boolean
  silSoruAcik: boolean
  silSoruAc: (acik: boolean) => void
  bastanBasla: () => void
}

/** Yan sütun özeti; "Talebiniz alındı" ekranı da aynı satırları kullanır (STS-54). */
export function ozetKur(o: BolumOrtak, yol: FormYolu | null, urunler: readonly QuotePanelUrun[]): SummaryCardOzet {
  const { f, m } = o
  if (yol === 'b') {
    const sektorler = f.sektor.flatMap((id) => {
      const s = SEKTORLER.find((x) => x.id === id)
      return s === undefined ? [] : [m(s.sozlukAnahtari as Parameters<typeof m>[0])]
    })
    const sade = (anahtar: Parameters<typeof m>[0]) => m(anahtar).replace(/[?:]\s*$/, '').trim()
    const sesAd = f.ses === null ? '' : m(({ 'cok-sessiz': 'ds.teklif-cok-sessiz-olmali', normal: 'ds.teklif-normal', onemsiz: 'ds.teklif-onemli-degil', bilmiyorum: 'ds.teklif-bilmiyorum' } as const)[f.ses])
    const satirlar = [
      { ad: sade('ds.teklif-sektor'), deger: sektorler.join(', ') },
      { ad: sade('ds.teklif-uygulama'), deger: f.uygulama },
      { ad: sade('ds.teklif-gereken-debi'), deger: f.debi === '' ? '' : `${f.debi} m³/h` },
      { ad: sade('ds.teklif-statik-basinc'), deger: f.basinc === '' ? '' : `${f.basinc} Pa` },
      { ad: sade('ds.teklif-ses-siniri'), deger: sesAd },
      { ad: sade('ds.teklif-sehir'), deger: f.sehir ?? '' },
    ].filter((s) => s.deger !== '')
    return { baslik: m('ds.teklif-ozet-ihtiyac'), satirlar, bosMetin: m('ds.teklif-ozet-bos') }
  }
  const adetToplam = urunler.reduce((t, u) => t + u.adet, 0)
  return {
    baslik: m('tx.e_talebeEklenecekN'),
    satirlar: urunler.map((u) => ({ ad: u.ad, alt: u.kod ?? u.sku, foto: u.foto, deger: `× ${u.adet}` })),
    bosMetin: m('tf.ozet-bos-a'),
    toplam: urunler.length > 0 ? doldur(m('ds.teklif-ozet-toplam'), { n: urunler.length, adet: adetToplam }) : '',
  }
}

/** Yan sütun (şartname TK-28..34): özet, onaylar, eksik listesi, Gönder, "Sonra ne olur", taslak denetimleri. */
export function YanSutun(g: YanSutunGirdisi) {
  const { o, yol, urunler, eksikler } = g
  const { m, dil, hata } = o
  const hataGoster = hata !== null && eksikler.length > 0
  const kalanMetin = g.kalan > 0 ? (g.kalan === 1 ? m('ds.form-kalan-1') : doldur(m('ds.form-kalan'), { n: g.kalan })) : ''
  const kvkkMetni = m('tx.e_kvkkLink')
  return (
    <aside
      data-tf-yan=""
      style={{ flex: 'var(--teklif-yan)', maxWidth: 'var(--teklif-yan-max)', minWidth: 0, position: 'sticky', top: 'calc(var(--kabuk-ust, 0px) + var(--bosluk-20))', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}
    >
      {yol !== null ? <SummaryCard ozet={ozetKur(o, yol, urunler)} dil={dil} /> : null}
      <Card dolgu="var(--space-card-loose)">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
          <div data-form-alan="kvkk">
            <CheckboxField secili={g.kvkk} onDegis={g.kvkkDegis} zorunlu hata={hata?.has('kvkk') === true}>
              {g.kvkkAdresi === null ? (
                kvkkMetni
              ) : (
                <a href={g.kvkkAdresi} target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}>
                  {kvkkMetni}
                </a>
              )}{' '}
              {m('tx.e_kvkkSon')}
            </CheckboxField>
          </div>
          {/* Ticari ileti izni (prototip TeklifFormu.dc.html:132, :180): zorunlu değil, taslağa yazılmaz; her gönderimde yeniden verilir. */}
          <CheckboxField secili={g.izin} onDegis={g.izinDegis}>
            {m('tf.izin')}
          </CheckboxField>
          {g.notlar.map((not) => (
            <VerdictBox key={not} hal="bilgi" etiket={null} dil={o.dil}>
              {not}
            </VerdictBox>
          ))}
          {g.bilgi !== null ? (
            <VerdictBox hal="bilgi" etiket={null} dil={o.dil}>
              {g.bilgi}
            </VerdictBox>
          ) : null}
          {hataGoster ? (
            <VerdictBox hal="yetmez" etiket={m('ds.teklif-eksik-baslik')} dil={dil}>
              {doldur(m('tf.eksik-liste'), { eksik: eksikler.map((e) => m(e.sozlukAnahtari as Parameters<typeof m>[0]).replace(/[?:]\s*$/, '').trim()).join(', ') })}
            </VerdictBox>
          ) : null}
          {g.gonderimHatasi !== null ? (
            <VerdictBox hal="yetmez" etiket={null} dil={dil}>
              {g.gonderimHatasi}
            </VerdictBox>
          ) : null}
          <Button tur="ana" tam onClick={g.gonder} disabled={g.gonderiliyor}>
            {g.gonderiliyor && g.gonderiliyorMetni !== '' ? g.gonderiliyorMetni : m('tf.gonder')}
          </Button>
          <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textAlign: 'center' }}>{kalanMetin}</span>
        </div>
      </Card>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
        <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{m('tf.sonra')}</span>
        {(
          [
            ['1', 'ds.teklif-alindi-1-ad', 'ds.teklif-alindi-1-ne'],
            ['2', 'ds.teklif-alindi-2-ad', 'ds.teklif-alindi-2-ne'],
            ['3', 'ds.teklif-alindi-3-ad', 'ds.teklif-alindi-3-ne'],
          ] as const
        ).map(([no, ad, ne]) => (
          <StepCard key={no} no={no} baslik={m(ad)} metin={m(ne)} durum="sonra" />
        ))}
      </div>
      {g.taslakVar ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-8)', fontSize: 'var(--size-caption)' }}>
          {g.silSoruAcik ? (
            <>
              <span role="alert">{m('ds.form-bastan-soru')}</span>
              <Button tur="baglanti" onClick={g.bastanBasla}>
                {m('ds.form-bastan-evet')}
              </Button>
              <Button tur="baglanti" onClick={() => g.silSoruAc(false)}>
                {m('t.vazgec')}
              </Button>
            </>
          ) : (
            <>
              {g.taslakGeriYuklendi ? <span role="status">{m('ds.form-taslak-geri')}</span> : null}
              <Button tur="baglanti" onClick={() => g.silSoruAc(true)}>
                {m('ds.form-bastan')}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </aside>
  )
}
