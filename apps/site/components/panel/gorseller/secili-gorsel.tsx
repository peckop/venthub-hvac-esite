import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { altMetniVarMi, tarihYaz } from '@/lib/panel/gorseller/bicim'
import { type GorselMetni, metinDoldur } from '@/lib/panel/gorseller/metin'
import { modelAdi } from '@/lib/panel/gorseller/sorgu'
import type { GorselSatiri } from '@/lib/panel/gorseller/tipler'

/**
 * `?gorsel=<kimlik>` ile açılan seçili görsel ayrıntısı (URN-386; şartname GK-6, GK-7, GK-8, kayıtta olan alanlarla sınırlı). Salt okunur: Değiştir, alt metin
 * düzenleme ve Sil çizilir ama devre dışıdır ("Henüz açık değil"). Kimlik kayıtta yoksa bu bileşen hiç çizilmez (hiçbir şey seçilmez).
 * Kullanım bugün model bağından türer: "model: <ad>" ve ürün kartı bağlantısı (yazı kapağı, yazı gövdesi, sayfa kullanımı kayıtta YOK, yazılmaz).
 */

const DURUM_ANAHTARI = { yayinda: 'ic.d-yayinda', taslak: 'ic.d-taslak', arsiv: 'pu.d-arsiv' } as const

export function SeciliGorsel({ satir, dil, metin }: { satir: GorselSatiri; dil: 'tr' | 'en'; metin: GorselMetni }): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const YOK = M('by.yok')
  const ad = modelAdi(satir, dil)
  const alanlar: Array<[string, ReactNode]> = [
    [M('gr.dosya-adi'), satir.dosyaAdi === '' ? YOK : satir.dosyaAdi],
    [M('pu.tur'), satir.fotoTuru === 'seri' ? M('pu.seri') : M('pu.model')],
    [M('gr.c-sira'), String(satir.sira)],
    [M('gk.alt-tr'), altMetniVarMi(satir.altTr) ? (satir.altTr ?? '') : YOK],
    [M('gk.alt-en'), altMetniVarMi(satir.altEn) ? (satir.altEn ?? '') : YOK],
    [M('pu.durum'), M(DURUM_ANAHTARI[satir.durum])],
    [M('gr.c-tarih'), tarihYaz(satir.olusturma, dil) ?? YOK],
  ]
  return (
    <section
      data-secili-gorsel={satir.id}
      aria-label={M('gr.secili')}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
    >
      <div style={{ flex: '1 1 16rem', minWidth: 0 }}>
        {satir.adres === null ? (
          <p data-gorsel-onizleme-yok="">{M('gr.onizleme-yok')}</p>
        ) : (
          <img src={satir.adres} alt={(dil === 'en' ? satir.altEn : satir.altTr) ?? ''} style={{ display: 'block', maxWidth: '100%', maxHeight: '16rem', objectFit: 'contain' }} />
        )}
      </div>
      <div style={{ flex: '2 1 20rem', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <h2 style={{ margin: 0 }}>{M('gr.secili')}</h2>
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 'var(--bosluk-4) var(--bosluk-12)' }}>
          {alanlar.map(([etiket, deger]) => (
            <div key={etiket} style={{ display: 'contents' }}>
              <dt>{etiket}</dt>
              <dd style={{ margin: 0, minWidth: 0 }}>{deger}</dd>
            </div>
          ))}
          <dt>{M('gk.kullanim')}</dt>
          <dd data-gorsel-kullanim="" style={{ margin: 0, minWidth: 0 }}>
            {ad === null ? (
              YOK
            ) : satir.kartAdresi === null ? (
              metinDoldur(M('gr.kullanim-model'), { ad })
            ) : (
              <>
                {metinDoldur(M('gr.kullanim-model'), { ad })}
                {' · '}
                <a href={satir.kartAdresi}>{M('gr.urun-karti')}</a>
              </>
            )}
          </dd>
        </dl>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('ak.h-degistir')}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('ma.duzenle')}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('gk.sil')}
          </Button>
        </div>
      </div>
    </section>
  )
}
