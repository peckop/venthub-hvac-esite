import type { CSSProperties } from 'react'
import { BrandCover } from '@/components/ds/cover/BrandCover'
import { BrandTile } from '@/components/ds/home/BrandTile'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { KunyeAlani, MarkaKarti, MarkaSayfasi } from '@/lib/katalog/sayfa/marka'
import { kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { SeriIzgarasi } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/**
 * Marka listesi ve marka sayfasının bölümleri (URN-202). SUNUCU bileşenleridir: logo kutusu (`BrandTile`) istemci ucudur ama yalnız düz
 * veri ve bağlantı alır; kapak (`BrandCover`) sunucu bileşenidir. Metinler sözlükten (kural 7), bağlantılar rota tablosundan.
 * Boş değer çizilmez: logosu olmayan marka ad bağlantısıyla, künyesi olmayan kapak künyesiz çizilir.
 */

const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))',
  alignItems: 'stretch',
}
const KART: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', height: '100%' }
const ALT_SATIR: CSSProperties = { margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', textAlign: 'center' }
const ADSIZ_KUTU: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '96px',
  padding: 'var(--bosluk-12) var(--bosluk-16)',
  boxSizing: 'border-box',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
  fontWeight: 600,
  color: 'hsl(var(--text-strong))',
  textDecoration: 'none',
  textAlign: 'center',
}

const KUNYE_ETIKETI = {
  mensei: 'ds.marka-mensei',
  kurulus: 'ds.marka-kurulus',
  merkez: 'ds.marka-merkez',
  grup: 'ds.marka-grup',
} as const satisfies Record<KunyeAlani, SozlukAnahtari>

/** Marka listesi: başlık, tek paragraf açıklama ve marka kartları (yalnız ürünü olan markalar; boşsa ızgara çizilmez, başlık kalır). */
export function MarkaListesi({ dil, kartlar }: { dil: Dil; kartlar: readonly MarkaKarti[] }) {
  const s = sozluk(dil)
  return (
    <>
      <MetinUst
        baslik={s['tx.markalarB']}
        alt={s['tx.markalarA']}
        konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['t.markalar'] }]}
        metin={{
          'tx.e_konumN': s['tx.e_konumN'],
          'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
          'ds.bolumler': s['ds.bolumler'],
          'ds.diger-n': s['ds.diger-n'],
        }}
      />
      {kartlar.length === 0 ? null : (
        <ul data-liste="marka" style={IZGARA}>
          {kartlar.map((kart) => (
            <li key={kart.slug}>
              <div style={KART}>
                {kart.logo === undefined ? (
                  kart.href === undefined ? (
                    <span style={ADSIZ_KUTU}>{kart.ad}</span>
                  ) : (
                    <a href={kart.href} style={ADSIZ_KUTU}>
                      {kart.ad}
                    </a>
                  )
                ) : (
                  <BrandTile ad={kart.ad} logo={kart.logo} href={kart.href} />
                )}
                <p style={ALT_SATIR}>{s['ds.marka-n-seri'].split('{n}').join(kart.seriSayisi.toLocaleString(yerelAd(dil)))}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * Marka sayfası: kapak (logo başlık yerinde, künye, resmî site, seri dalları) ve seri kartları. Ürünü olmayan markada seri bölümü yerine
 * bilgi cümlesi ve teklif bağlantısı çizilir (prototip: ürünsüz marka bilgi kutusu + teklif; sayfa `noindex`tir).
 */
export function MarkaSayfasiGovdesi({ dil, sayfa }: { dil: Dil; sayfa: MarkaSayfasi }) {
  const s = sozluk(dil)
  const teklif = rotaAdresi('sabit', 'teklif-iste', dil)
  return (
    <>
      <BrandCover
        ad={sayfa.ad}
        logo={sayfa.logo}
        kunye={sayfa.kunye.map((satir) => ({ k: s[KUNYE_ETIKETI[satir.alan]], v: satir.deger }))}
        web={sayfa.web === undefined ? undefined : { href: sayfa.web }}
        dallar={sayfa.dallar}
      />
      {sayfa.urunVar ? (
        <SeriIzgarasi kartlar={sayfa.seriler} baslik={s['ds.marka-seriler']} dil={dil} metin={kartMetniDilden(dil)} />
      ) : (
        <section aria-label={sayfa.ad} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', maxWidth: '68ch' }} data-marka="urunsuz">
          <p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>
            {s['t.bu-markanin-sitede-kayitli-urunu-yok-ihtiyaciniz']}
          </p>
          {teklif === null ? null : (
            <a href={teklif} style={{ fontWeight: 600, color: 'hsl(var(--brand-cyan-ink))', minHeight: 'var(--hedef-min)', display: 'inline-flex', alignItems: 'center' }}>
              {s['tx.markaTeklif']}
            </a>
          )}
        </section>
      )}
    </>
  )
}
