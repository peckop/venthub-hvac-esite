import type { CSSProperties } from 'react'
import { BrandCover } from '@/components/ds/cover/BrandCover'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { KunyeAlani, MarkaKarti, MarkaSayfasi } from '@/lib/katalog/sayfa/marka'
import { kartMetniDilden } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { SeriIzgarasi } from './liste-bolumleri'

/**
 * Marka listesi ve marka sayfasının bölümleri (URN-202). SUNUCU bileşenleridir: logo kutusu (`BrandTile`) istemci ucudur ama yalnız düz
 * veri ve bağlantı alır; kapak (`BrandCover`) sunucu bileşenidir. Metinler sözlükten (kural 7), bağlantılar rota tablosundan.
 * Boş değer çizilmez: logosu olmayan marka ad bağlantısıyla, künyesi olmayan kapak künyesiz çizilir.
 */

/** Kart ızgarası (prototip Markalar.dc): 1366'da üç sütun (413 px), 1024'te iki, telefonda tek; boşluk 16. Kart satırın en uzun kartına uzar. */
const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))',
  alignItems: 'stretch',
}
const KART: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--bosluk-16)',
  overflow: 'hidden',
  color: 'hsl(var(--text-strong))',
}
const LOGO_SERIDI: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  minHeight: '84px',
  padding: '0 var(--bosluk-22)',
  borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
}
const LOGO: CSSProperties = { display: 'block', width: '150px', height: '40px', objectFit: 'contain', objectPosition: 'left center' }
const MARKA_ADI: CSSProperties = { fontWeight: 600, fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))' }
const GORSEL_SERIDI: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: '1px',
  background: 'hsl(var(--border-hairline))',
  borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
}
const GORSEL_HUCRESI: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  aspectRatio: '1 / 1',
  background: 'hsl(var(--surface-subtle))',
}
const GORSEL: CSSProperties = { width: '78%', height: '78%', objectFit: 'contain', mixBlendMode: 'multiply' }
const GOVDE: CSSProperties = {
  flex: '1 1 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-14)',
  padding: 'var(--bosluk-18) var(--bosluk-22) var(--bosluk-20)',
}
const CIPLER: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }
const CIP: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  height: 'var(--kontrol-36)',
  padding: '0 var(--bosluk-14)',
  boxSizing: 'border-box',
  borderRadius: 'var(--radius-dugme)',
  background: 'hsl(var(--p2-tint))',
  color: 'hsl(var(--primary-navy))',
  fontSize: 'var(--size-caption)',
  fontWeight: 600,
  lineHeight: 1.2,
  whiteSpace: 'nowrap',
  textDecoration: 'none',
}
const URUNSUZ_METNI: CSSProperties = { margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }
const INCELE: CSSProperties = {
  marginTop: 'auto',
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 'var(--hedef-min)',
  fontWeight: 600,
  color: 'hsl(var(--brand-cyan-ink))',
  textDecoration: 'none',
}

const KUNYE_ETIKETI = {
  mensei: 'ds.marka-mensei',
  kurulus: 'ds.marka-kurulus',
  merkez: 'ds.marka-merkez',
  grup: 'ds.marka-grup',
} as const satisfies Record<KunyeAlani, SozlukAnahtari>

/** Marka kartı (prototip Markalar.dc): logo şeridi, üçlü ürün görseli (yalnız görseli olan markada), kategori çipleri ve "Markayı incele →". */
function MarkaKartiGovdesi({ kart, inceleEtiketi, urunsuzMetni, teklifEtiketi, teklif }: { kart: MarkaKarti; inceleEtiketi: string; urunsuzMetni: string; teklifEtiketi: string; teklif: string | null }) {
  return (
    <article aria-label={kart.ad} style={KART}>
      <div style={LOGO_SERIDI}>
        {kart.logo === undefined ? <span style={MARKA_ADI}>{kart.ad}</span> : <img src={kart.logo} alt="" width={150} height={40} loading="lazy" style={LOGO} />}
      </div>
      {kart.gorseller.length === 0 ? null : (
        <div style={GORSEL_SERIDI}>
          {kart.gorseller.map((g) => (
            <span key={g.src} style={GORSEL_HUCRESI}>
              <img src={g.src} alt={g.ad} title={g.ad} width={120} height={120} loading="lazy" style={GORSEL} />
            </span>
          ))}
        </div>
      )}
      <div style={GOVDE}>
        {kart.urunVar ? null : <p style={URUNSUZ_METNI}>{urunsuzMetni}</p>}
        {kart.kategoriler.length === 0 ? null : (
          <ul style={CIPLER}>
            {kart.kategoriler.map((k) => (
              <li key={k.ad}>
                {k.href === undefined ? (
                  <span style={CIP}>{k.ad}</span>
                ) : (
                  <a href={k.href} style={CIP}>
                    {k.ad}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        {kart.urunVar ? (
          kart.href === undefined ? null : (
            <a href={kart.href} style={INCELE}>
              {inceleEtiketi}
            </a>
          )
        ) : teklif === null ? null : (
          <a href={teklif} style={INCELE}>
            {`${teklifEtiketi} →`}
          </a>
        )}
      </div>
    </article>
  )
}

/** Marka listesi: başlık, tek paragraf açıklama ve marka kartları (yayındaki tüm markalar; boşsa ızgara çizilmez, başlık kalır). */
export function MarkaListesi({ dil, kartlar }: { dil: Dil; kartlar: readonly MarkaKarti[] }) {
  const s = sozluk(dil)
  const teklif = rotaAdresi('sabit', 'teklif-iste', dil)
  return (
    <>
      <PageTitle baslik={s['tx.markalarB']} alt={s['tx.markalarA']} />
      {kartlar.length === 0 ? null : (
        <ul data-liste="marka" style={IZGARA}>
          {kartlar.map((kart) => (
            <li key={kart.slug}>
              <MarkaKartiGovdesi
                kart={kart}
                inceleEtiketi={s['t.markayi-incele']}
                urunsuzMetni={s['t.bu-markanin-sitede-kayitli-urunu-yok-ihtiyaciniz']}
                teklifEtiketi={s['tx.markaTeklif']}
                teklif={teklif}
              />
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
