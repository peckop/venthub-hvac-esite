import { Button } from '@/components/ds/button/Button'
import { SayfaListesi } from '@/components/panel/sayfalar/sayfa-listesi'
import type { Dil } from '@/lib/dil'
import { sabitSayfalar } from '@/lib/panel/sayfalar/okuma'
import { sayfaMetniDilden } from './metin-dilden'

/**
 * Panel › Mağaza › Sayfalar sayfa GÖVDESİ (TSR-261; şartname sartname-panelsayfa SY-1..SY-3, C bölümü): üretim sayfası (`page.tsx`) ve ölçüm yolu
 * (`(panel-olcum)`) AYNI gövdeyi çizer. Veri tabanı ve istemci yok (liste kodda sabit); bu dosya kapı çağırmaz ve ortam bayrağı okumaz.
 */
export function SayfalarGovdesi({ lang }: { lang: Dil }) {
  const M = sayfaMetniDilden(lang)
  const HAD = M['pu.henuz-acik-degil'] ?? ''
  const satirlar = sabitSayfalar(lang, M)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{M['pn.sayfalar']}</h1>
          <p style={{ margin: 0 }}>{M['sy.alt-liste']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['tm.vazgec']}
          </Button>
        </div>
      </header>
      <p data-kodda-not="">{M['sy.kodda-sayfalar']}</p>
      <SayfaListesi
        satirlar={satirlar}
        dil={lang}
        metin={{ ara: M['sy.ara'] ?? '', yeni: M['sy.yeni-sayfa'] ?? '', yayinda: M['ic.d-yayinda'] ?? '', bos: M['sy.bos'] ?? '', acikDegil: HAD, baslik: M['pn.sayfalar'] ?? '' }}
      />
    </main>
  )
}
