import type { CSSProperties } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { SeriesCard } from '@/components/ds/listing/SeriesCard'
import { Chip } from '@/components/ds/surface/Chip'
import { grupSimgesi } from '@/components/kabuk/grup-simge'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { SeriKarti } from '@/lib/katalog/sayfa/icerik'
import type { KunyeAlani, MarkaKarti, MarkaSayfasi } from '@/lib/katalog/sayfa/marka'
import { kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { MarkaKapagi } from './marka-kapak'
import { MarkaSirada } from './marka-sirada'
import { MarkaTanitimi } from './marka-tanitim'
import { MetinUst } from './metin-ust'

/**
 * Marka listesi ve marka sayfasının bölümleri (URN-202). SUNUCU bileşenleridir: logo kutusu (`BrandTile`) istemci ucudur ama yalnız düz
 * veri ve bağlantı alır; kapak, "Kimdir?" ve telefon bandı ölçü bağlamı için küçük istemci uçlarıdır (`marka-kapak`, `marka-tanitim`,
 * `marka-sirada`). Metinler sözlükten (kural 7), bağlantılar rota tablosundan.
 * Boş değer çizilmez: logosu olmayan marka ad bağlantısıyla, künyesi olmayan kapak künyesiz çizilir.
 */

/** Kart ızgarası (prototip Markalar.dc): 1366'da üç sütun (413 px), telefonda tek (MK-6); boşluk 16. Kart satırın en uzun kartına uzar. */
const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
  alignItems: 'stretch',
}
const KART: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  /* URN-410: prototipte kartın box-sizing'i yazılı değil (content-box): height 100% İÇERİK yüksekliğidir, 0,83 px'lik iki kenarlık üstüne biner (kart ızgara satırından 1,66 px uzun, ölçüm 1366 ve 375: Nicotra 357,5 ↔ 355,8). Tailwind ön ayarı border-box verdiğinden canlıda kart kısa kalıyordu. */
  boxSizing: 'content-box',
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
  /* MK-7a/8: prototipte box-sizing yazılı değil (content-box): 84 px İÇERİK + 1 px alt çizgi = 85. Tailwind ön ayarı border-box verdiğinden canlıda 84 çıkıyordu. */
  boxSizing: 'content-box',
  minHeight: '84px',
  padding: '0 var(--bosluk-22)',
  borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
}
const LOGO: CSSProperties = { display: 'block', width: '150px', height: '40px', objectFit: 'contain', objectPosition: 'left center' }
const MARKA_ADI: CSSProperties = { fontWeight: 600, fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))' }
const GORSEL_SERIDI: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 'var(--cizgi-ince)',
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
const CIP_SIMGESI: CSSProperties = { width: 'var(--simge-20, 20px)', height: 'var(--simge-20, 20px)' }
const URUNSUZ_METNI: CSSProperties = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }
const INCELE: CSSProperties = {
  marginTop: 'auto',
  alignSelf: 'flex-start',
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 'var(--hedef-min)',
  fontSize: 'var(--size-body)',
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
    <article aria-label={kart.ad} data-etkin="cerceve" style={KART}>
      <div style={LOGO_SERIDI}>
        {kart.logo === undefined ? (
          <span style={MARKA_ADI}>{kart.ad}</span>
        ) : kart.urunVar && kart.href !== undefined ? (
          /* MK-8: logo bağlantısı süs (aria-hidden, tabindex -1), CTA ile aynı hedef; klavye ve okuyucu için tek bağlantı CTA. */
          <a href={kart.href} aria-hidden="true" tabIndex={-1} style={{ display: 'flex' }}>
            <img src={kart.logo} alt={kart.ad} width={150} height={40} loading="lazy" style={LOGO} />
          </a>
        ) : (
          <img src={kart.logo} alt={kart.ad} width={150} height={40} loading="lazy" style={LOGO} />
        )}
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
                <Chip {...(k.href === undefined ? {} : { href: k.href })}>
                  {/* Prototip Markalar.dc: çipin simgesi grubun marka seti simgesidir (20 px img), grup başına ayrı. */}
                  <img src={grupSimgesi(k.kod)} alt="" aria-hidden="true" width={20} height={20} style={CIP_SIMGESI} />
                  {k.ad}
                </Chip>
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
            {teklifEtiketi}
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
    /* MK-6: prototip sayfa kökü boşluğu 22 px, iki genişlikte de (1366 ve 375'te ölçüldü: başlık bloğu ↔ ızgara 22; telefonda --space-block 18 −4 veriyordu). Kök yalnız bu sayfada sarılır. */
    <div className="flex flex-col gap-bosluk-22" data-marka-liste-kok="">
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
              <MarkaKartiGovdesi
                kart={kart}
                inceleEtiketi={s['t.markayi-incele']}
                urunsuzMetni={s['t.bu-markanin-sitede-kayitli-urunu-yok-ihtiyaciniz']}
                teklifEtiketi={s['t.bu-marka-icin-teklif-iste']}
                teklif={teklif}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Marka sayfası bölüm aralığı (MRK-22/36, kabul D3): sayfa kabı çocukları `--space-block` (30 / telefonda 18) ile ayırır, prototipte kapak, tanıtım,
 * Seriler ve "Sırada ne var?" arası `--sayfa-ara`'dır (56 / telefonda 24; ölçüm 22 Ara: 56 ↔ 30, 375'te 24 ↔ 18). Tek sütun kökü aralığı kökten kurar;
 * telefon bandının ayrı üst boşluğu (MRK-55/56) bu yüzden kalkar. Boş dönen bölüm (masaüstünde bant) DOM üretmez, ek aralık doğmaz.
 */
const SAYFA_ARALIGI: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }

/** Seri kartı ızgarası (MRK-49): 1366'da dört sütun (kart 312,5), telefonda iki sütun; boşluk 12 / 10. */
const SERI_ZEMIN_SINIFI = 'grid list-none grid-cols-2 gap-bosluk-10 p-0 m-0 md:grid-cols-4 md:gap-bosluk-12'

/** Sayfa içi bağlantı hedefi: yapışkan şeridin altında kalmasın. */
const BASLIK_PAYI: CSSProperties = { scrollMarginTop: 'var(--bosluk-96)' }

/** Serinin kartı: ad TAM addır (prototip Marka kartı tam ad gösterir, MRK-50…53; kısa ad yalnız prototipte kısa olan yüzeylerde); model sayısı yayındaki sayıdır (`model_sayisi`); sayı yoksa kart sayı yazmaz. */
function SeriKartlari({ kartlar, dil }: { kartlar: readonly SeriKarti[]; dil: Dil }) {
  const metin = kartMetniDilden(dil)
  return (
    <ul className={SERI_ZEMIN_SINIFI}>
      {kartlar.map((kart) => (
        <li key={kart.slug}>
          <SeriesCard
            seri={{ slug: kart.slug, ad: kart.ad, foto: kart.foto ?? null, ...(kart.modelSayisi === undefined ? {} : { modelSayisi: kart.modelSayisi }) }}
            href={kart.href}
            metin={metin}
            dil={dil === 'tr' ? 'TR' : 'EN'}
            yerel={yerelAd(dil)}
          />
        </li>
      ))}
    </ul>
  )
}

/** "{g} grupta {n} seri. Gruba basınca oraya geçer." (`ds.marka-seri-alt`); sayılar veriden, koda sabit yazılmaz. */
function seriAlti(sablon: string, grupSayisi: number, seriSayisi: number): string {
  return sablon.split('{g}').join(String(grupSayisi)).split('{n}').join(String(seriSayisi))
}

/**
 * Seriler bölümü (MRK-36..50): "Seriler" başlığı, alt satır ve ürün grubuna göre gruplanmış seri kartları. Grup başlığı h3 (kapak dalı buraya bağlanır,
 * kimlik `mrk-g-<kök>`); başlıkta seri sayısı YAZILMAZ (şartname çürütmesi 1). Hiçbir gruba bağlanamayan seri başlıksız ızgarada kalır. Seri yoksa bölüm çizilmez.
 */
function MarkaSerileri({ dil, sayfa }: { dil: Dil; sayfa: MarkaSayfasi }) {
  const s = sozluk(dil)
  if (sayfa.seriler.length === 0) return null
  return (
    <section id="mrk-seriler" aria-label={s['ds.marka-seriler']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }}>
      <SectionHeading baslik={s['ds.marka-seriler']} {...(sayfa.gruplar.length === 0 ? {} : { alt: seriAlti(s['ds.marka-seri-alt'], sayfa.gruplar.length, sayfa.seriler.length) })} />
      {sayfa.gruplar.map((grup) => (
        <div key={grup.id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', paddingTop: 'var(--bosluk-14)' }}>
          <SectionHeading seviye={3} baslik={grup.ad} id={grup.id} style={BASLIK_PAYI} baslikBoy="18px" /* prototip: marka grup başlığı iki kipte de 18; --size-h3 mobilde 16, --size-h2-mobil kökte 20 olduğundan jeton iki kipte 18 vermez */ />
          <SeriKartlari kartlar={grup.seriler} dil={dil} />
        </div>
      ))}
      {sayfa.grupsuz.length === 0 ? null : <SeriKartlari kartlar={sayfa.grupsuz} dil={dil} />}
    </section>
  )
}

/**
 * Marka sayfası (URN-202, şartname MRK): konum satırı ve kapak (logo başlık yerinde, tanıtım cümlesi, doğrulanmış künye, resmî site, ürün grubu dalları),
 * "Kimdir?" bölümü, gruplanmış seri kartları ve telefonda "Sırada ne var?". Veriye bağlı her öğe veri yoksa çizilmez (kaynaksız tanıtım yok, doğrulanmamış
 * künye yok). Ürünü olmayan markada seri bölümü yerine bilgi cümlesi ve teklif bağlantısı çizilir (prototip: ürünsüz marka bilgi kutusu + teklif;
 * sayfa `noindex`tir).
 */
export function MarkaSayfasiGovdesi({ dil, sayfa }: { dil: Dil; sayfa: MarkaSayfasi }) {
  const s = sozluk(dil)
  const teklif = rotaAdresi('sabit', 'teklif-iste', dil)
  const markalarAdresi = rotaAdresi('kok', 'markalar', dil)
  const kurulus = sayfa.kunye.find((satir) => satir.alan === 'kurulus')?.deger
  return (
    <div style={SAYFA_ARALIGI} data-marka-sayfa="">
      <MarkaKapagi
        konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['tx.markalarB'], ...(markalarAdresi === null ? {} : { href: markalarAdresi }) }, { ad: sayfa.ad }]}
        konumMetin={{
          'tx.e_konumN': s['tx.e_konumN'],
          'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
          'ds.bolumler': s['ds.bolumler'],
          'ds.diger-n': s['ds.diger-n'],
        }}
        ad={sayfa.ad}
        kunye={sayfa.kunye.map((satir) => ({ k: s[KUNYE_ETIKETI[satir.alan]], v: satir.deger }))}
        dallar={sayfa.dallar}
        {...(sayfa.logo === undefined ? {} : { logo: sayfa.logo })}
        {...(sayfa.cumle === undefined ? {} : { cumle: sayfa.cumle })}
        {...(sayfa.web === undefined ? {} : { web: sayfa.web })}
      />
      {sayfa.hikaye === undefined ? null : (
        <MarkaTanitimi
          baslik={sayfa.hikaye.baslik}
          ust={s['ds.marka-kimdir']}
          kaynakBaslik={s['ds.kaynaklar']}
          ad={sayfa.ad}
          paragraf={sayfa.hikaye.paragraf}
          kilometre={sayfa.hikaye.kilometre}
          {...(sayfa.web === undefined ? {} : { web: sayfa.web })}
          {...(kurulus === undefined ? {} : { kurulus })}
        />
      )}
      {sayfa.urunVar ? (
        <MarkaSerileri dil={dil} sayfa={sayfa} />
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
      <MarkaSirada
        baslik={s['ss.sirada']}
        basaDon={s['ss.basa-don']}
        markalarAd={s['ss.markalar'].replace(/\s*→\s*$/, '')}
        listeAd={s['ss.listeye-git']}
        listeAlt={s['ss.alt-teklif']}
        {...(markalarAdresi === null ? {} : { markalarHref: markalarAdresi })}
      />
    </div>
  )
}
