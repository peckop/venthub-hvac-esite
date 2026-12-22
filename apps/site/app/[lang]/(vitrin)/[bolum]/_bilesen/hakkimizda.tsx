import type { CSSProperties } from 'react'
import { BrandTile } from '@/components/ds/home/BrandTile'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { MARKALAR_ALT } from '@/lib/hakkimizda/metin'
import { hakkimizdaVerisi, type KatalogSayiTuru } from '@/lib/hakkimizda/veri'
import { rotaAdresi } from '@/lib/rota'
import { HakkimizdaSonraki } from './hakkimizda-sonraki'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/**
 * Hakkımızda (URN-208): `/tr/hakkimizda`, `/en/about`. Prototip `templates/metin/Metin.dc.html` (`sayfa=hakkimizda`); metinler
 * sözlükten, sayılar ve markalar katalog kaydından. SUNUCU bileşenidir.
 */

const UST_ETIKET: CSSProperties = {
  margin: 0,
  fontSize: 'var(--size-overline)',
  fontWeight: 600,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'hsl(var(--brand-cyan-ink))',
}
const KUTU: CSSProperties = {
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderTop: 'var(--cizgi-orta) solid hsl(var(--primary-navy))',
  borderRadius: 'var(--bosluk-16)',
}
const izgara = (sutun: string): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${sutun}, 1fr))`,
  gap: 'var(--bosluk-12)',
})

const ADIMLAR: ReadonlyArray<{ no: string; baslik: SozlukAnahtari; metin: SozlukAnahtari }> = [
  { no: '01', baslik: 'tx.hak1b', metin: 'tx.hak1m' },
  { no: '02', baslik: 'tx.hak2b', metin: 'tx.hak2m' },
  { no: '03', baslik: 'tx.hak3b', metin: 'tx.hak3m' },
]

const SAYI_ADLARI: Readonly<Record<KatalogSayiTuru, SozlukAnahtari>> = {
  model: 't.model',
  seri: 'ds.teklif-tur-seri',
  grup: 'ds.teklif-tur-urun-grubu',
  tur: 'ds.teklif-tur-urun-turu',
}

/** Sözlükteki sondaki ok düşer: oku kart kendisi çizer. */
const okSuz = (ad: string): string => ad.replace(/\s*→\s*$/, '')

/** Binlik ayırıcı ince boşluk (prototiple aynı). */
const sayiYaz = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009')

export async function hakkimizdaGovdesi(dil: Dil) {
  const s = sozluk(dil)
  const veri = await hakkimizdaVerisi(dil)
  const yollar = [
    { ad: okSuz(s['ss.urunler']), alt: s['ss.alt-urunler'], href: rotaAdresi('kok', 'urunler', dil) },
    { ad: okSuz(s['ss.markalar']), alt: MARKALAR_ALT[dil], href: rotaAdresi('kok', 'markalar', dil) },
    { ad: okSuz(s['ss.iletisim']), alt: s['ss.alt-iletisim'], href: rotaAdresi('sabit', 'iletisim', dil) },
  ].flatMap((yol) => (yol.href === null ? [] : [{ ...yol, href: yol.href }]))
  return (
    <main id="icerik" data-tur="hakkimizda" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-26)', color: 'hsl(var(--text-strong))' }}>
        <MetinUst
          baslik={s['tx.hakB']}
          alt={s['tx.hakLead']}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['tx.hakB'] }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        <section className="flex flex-col gap-bosluk-14">
          <h2 style={UST_ETIKET}>{s['tx.hakNasilB']}</h2>
          <ol data-hak="adim" className="m-0 list-none p-0" style={{ ...izgara('auto-fit, minmax(240px'), maxWidth: 980 }}>
            {ADIMLAR.map((adim) => (
              <li key={adim.no} className="flex flex-col gap-bosluk-8" style={{ ...KUTU, padding: 'var(--bosluk-18)' }}>
                <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>
                  {adim.no}
                </span>
                <span style={{ fontSize: 'var(--size-h3)', fontWeight: 600 }}>{s[adim.baslik]}</span>
                <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>{s[adim.metin]}</span>
              </li>
            ))}
          </ol>
        </section>
        {veri.sayilar.length === 0 ? null : (
          <section className="flex flex-col gap-bosluk-14">
            <h2 style={UST_ETIKET}>{s['t.katalog-kaydi']}</h2>
            <ul data-hak="veri" className="m-0 list-none p-0" style={izgara('auto-fit, minmax(150px')}>
              {veri.sayilar.map((sayi) => (
                <li key={sayi.id} className="flex flex-col gap-bosluk-4" style={{ ...KUTU, padding: 'var(--bosluk-16) var(--bosluk-18)' }}>
                  <span style={{ fontSize: 'var(--size-h1-mobil)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{sayiYaz(sayi.n)}</span>
                  <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{s[SAYI_ADLARI[sayi.id]]}</span>
                </li>
              ))}
            </ul>
            <p style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', maxWidth: '66ch' }}>
              {s['t.sayilar-katalog-kaydindan-okunur-kayitta-olmayan']}
            </p>
          </section>
        )}
        {veri.markalar.length === 0 ? null : (
          <section className="flex flex-col gap-bosluk-14">
            <h2 style={UST_ETIKET}>{s['tx.markalarB']}</h2>
            <ul data-hak="marka" className="m-0 list-none p-0" style={izgara('auto-fill, minmax(140px')}>
              {veri.markalar.map((marka) => (
                <li key={marka.slug}>
                  <BrandTile ad={marka.ad} logo={marka.logo} href={marka.href} mobil />
                </li>
              ))}
            </ul>
          </section>
        )}
        <HakkimizdaSonraki baslik={s['ss.sirada']} basaDon={s['ss.basa-don']} yollar={yollar} />
      </div>
    </main>
  )
}
