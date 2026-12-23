import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Chip } from '@/components/ds/surface/Chip'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil, dilParams } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { yasalIcerigi, type YasalBlok, type YasalParca, type YasalSayfa } from '@/lib/yasal/metin'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from '../../[bolum]/_bilesen/liste-bolumleri'
import { MetinUst } from '../../[bolum]/_bilesen/metin-ust'

/**
 * Yasal sayfalar (URN-208): `/tr/yasal/<ad>`, `/en/legal/<İngilizce ad>`. Prototip `templates/metin/Metin.dc.html`. Klasör
 * `hesap` gibi TR adıyla durur (`yasal/<ad>`); EN adresi rota tablosundan iç yazımla buraya gelir (`lib/rota/ic-yazim`).
 * `[bolum]` altında DURMAZ: eski `/tr/legal/*` adresleri yönlendirme anahtarıdır, `[bolum]` deseni onları yutar.
 * SUNUCU tarafı; veritabanı okuması yok (metin `lib/yasal/prototip.ts`). Dil parametresini `[lang]` düzeni üretir.
 */

export type YasalParametreleri = { params: Promise<{ lang: string }> }

export async function yasalUstVerisi(sayfa: YasalSayfa, { params }: YasalParametreleri): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('sabit', `yasal-${sayfa}`, dil)
    if (adres !== null) languages[dil] = adres
  }
  return { title: yasalIcerigi(sayfa, lang).baslik, alternates: { canonical: languages[lang], languages } }
}

const METIN: CSSProperties = { margin: 0, color: 'hsl(var(--text-body))' }
const PARAGRAF: CSSProperties = { ...METIN, fontSize: 'var(--size-editorial)', lineHeight: 1.6, textWrap: 'pretty' }
const KUCUK: CSSProperties = { ...METIN, fontSize: 'var(--size-body-small)', lineHeight: 1.55 }
const BOS_ALAN: CSSProperties = {
  fontSize: 'var(--size-caption)',
  fontVariantNumeric: 'tabular-nums',
  padding: '1px var(--bosluk-6)',
  whiteSpace: 'nowrap',
  border: 'var(--cizgi-ince) solid hsl(var(--border-control))',
  background: 'hsl(var(--surface-card))',
  color: 'hsl(var(--brand-cyan-ink))',
  borderRadius: 'var(--radius-kart)',
}

function Parcalar({ parcalar }: { parcalar: readonly YasalParca[] }) {
  return parcalar.map((p, i) => {
    if (p.tur === 'kalin') {
      return (
        <strong key={i} style={{ fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {p.metin}
        </strong>
      )
    }
    if (p.tur === 'etiket') {
      return (
        <span key={i} data-bos-alan="" style={BOS_ALAN}>
          {p.metin}
        </span>
      )
    }
    return <span key={i}>{p.metin}</span>
  })
}

function Blok({ blok }: { blok: YasalBlok }) {
  if (blok.tur === 'liste') {
    return (
      <ul className="m-0 flex list-disc flex-col gap-bosluk-6" style={{ ...PARAGRAF, paddingLeft: 'var(--bosluk-22)' }}>
        {blok.maddeler.map((madde, i) => (
          <li key={i}>
            <Parcalar parcalar={madde} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <p style={blok.tur === 'kucuk' ? KUCUK : PARAGRAF}>
      <Parcalar parcalar={blok.parcalar} />
    </p>
  )
}

function yasalGovdesi(sayfa: YasalSayfa, dil: Dil) {
  const s = sozluk(dil)
  const icerik = yasalIcerigi(sayfa, dil)
  return (
    <main id="icerik" data-tur="yasal" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-20)', color: 'hsl(var(--text-strong))' }}>
        <MetinUst
          baslik={icerik.baslik}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, icerik.grup, { ad: icerik.baslik }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        >
          <nav data-yasal-sekme="" aria-label={s['t.yasal']} className="flex flex-wrap gap-bosluk-6">
            {icerik.sekmeler.map((sekme) => (
              <Chip key={sekme.id} href={sekme.href} secili={sekme.secili}>
                {sekme.ad}
              </Chip>
            ))}
          </nav>
        </MetinUst>
        {icerik.durum === undefined ? null : (
          <div style={{ maxWidth: '66ch' }}>
            <VerdictBox hal="bilgi" etiket={icerik.durum.etiket} dil={dil === 'tr' ? 'TR' : 'EN'}>
              {icerik.durum.metin}
            </VerdictBox>
          </div>
        )}
        {/* Bölüm yokken de çizilir: prototip 66ch sarmalayıcıyı koşulsuz çizer, boş kalsa da flex aralığı (20) CTA'yı aşağı iter (YS-15/16). */}
        <div data-yasal-govde="" className="flex flex-col" style={{ maxWidth: '66ch' }}>
          {icerik.bolumler.map((bolum, i) => (
            <div
              key={bolum.baslik ?? i}
              className="flex flex-col gap-bosluk-10"
              style={{ padding: 'var(--bosluk-14) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}
            >
              {bolum.baslik === undefined ? null : <SectionHeading baslik={bolum.baslik} />}
              {bolum.bloklar.map((blok, j) => (
                <Blok key={j} blok={blok} />
              ))}
            </div>
          ))}
        </div>
        {icerik.cta === undefined ? null : (
          <div>
            <Button tur="cerceveli" href={icerik.cta.href}>
              <span>{icerik.cta.ad}</span>
              <span aria-hidden="true">→</span>
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}

export async function yasalSayfasi(sayfa: YasalSayfa, { params }: YasalParametreleri) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return yasalGovdesi(sayfa, lang)
}
