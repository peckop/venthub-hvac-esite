import type { CSSProperties } from 'react'
import { ExpandRow } from '@/components/ds/button/ExpandRow'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageCover } from '@/components/ds/cover/PageCover'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { MobileTree, type MobileTreeDugum } from '@/components/ds/navigation/MobileTree'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { KokGrubu, KokTuru } from '@/lib/katalog/sayfa/icerik'
import { bulucuMetni, ustMetni } from '@/lib/katalog/sayfa/grup-metin'
import { turMetniDilden } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { BASLIK_ANAHTARLARI, kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { koleksiyonVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { SayfaKabi } from './liste-bolumleri'
import { YapisalVeri } from './yapisal-veri'
import { KokBulucu } from './kok-bulucu'
import { KokAltSatir, KokSayimSaglayici } from './kok-sayim'
import type { KokBulucuSayfaVerisi } from './kok-bulucu-veri'
import { UrunlerKokuSerit } from './urunler-koku-serit'

/**
 * Ürünler kökü gövdesi (URN-214): prototip `templates/urunler/Urunler.dc.html` ile aynı yapı. SUNUCU bileşenidir; istemci uçları
 * (`MobileTree`, `CategoryCard`, `ExpandRow`, `LinkRow`, `PageCover`) yalnız düz veri ve bağlantı alır (işlev prop'u yok).
 *
 * Masaüstü (md ve üstü): solda yan ağaç (`MobileTree yan ilkDar`, "Ürünler" kökü çizilmez), sağda h1 + "n ürün grubu · n model", "Ne
 * arıyorsunuz?" başlığı ve grup kartları (türler kartta liste). Telefon (md altı): kapak (`PageCover sade`), ağaç yok, grup kartı yerine
 * `ExpandRow` grup satırı, içinde `LinkRow` türler, açılışta hepsi kapalı (Recep 10-31). Kırılım prototipin `mobilMi` eşiğiyle (768 px) aynı
 * `md`dir ve CSS ile ayrılır; iki dal da sunucu HTML'indedir, görünmeyen dal `display: none` olur (JS ile ayırma yok).
 */

/** Yan ağacın sözlük parçası (`MobileTree` içindeki `M('...')` çağrıları); tam sözlük istemciye taşınmaz (kural 4). */
const AGAC_ANAHTARLARI = [
  'ds.kategoriler',
  'ds.agacta-ara',
  'ds.daralt',
  'ds.genislet',
  't.gizle',
  'ds.buradasiniz',
  'ds.tum-ad',
] as const satisfies readonly SozlukAnahtari[]

export function agacMetni(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(AGAC_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

const doldur = (sablon: string, degerler: Record<string, string>): string =>
  Object.entries(degerler).reduce((metin, [ad, deger]) => metin.split(`{${ad}}`).join(deger), sablon)

/** Yan ağaç düğümleri: Ürünler › grup › tür (menü ağacıyla aynı kural: modeli olmayan grup ve tür çizilmez; `components/kabuk/urun-agaci.ts`). */
export function agacDugumleri(gruplar: readonly KokGrubu[], kok: { ad: string; href: string | null }): MobileTreeDugum[] | null {
  const cocuklar = gruplar.flatMap((g): MobileTreeDugum[] => {
    if (g.modelSayisi <= 0) return []
    const turler = g.turler
      .filter((t) => t.modelSayisi > 0)
      .map((t): MobileTreeDugum => {
        // Seri kademesi yalnız 2+ seride açılır (menü ağacıyla aynı: tek serili tür açılmaz, `components/kabuk/urun-agaci.ts`).
        const seriler = t.seriler.map(
          (s): MobileTreeDugum => ({
            id: `s:${g.slug}:${t.slug}:${s.slug}`,
            ad: s.ad,
            seviye: 'seri',
            n: s.modelSayisi,
            ...(s.marka === undefined ? {} : { marka: s.marka }),
            ...(s.href === undefined ? {} : { href: s.href }),
            ...(s.foto === undefined ? {} : { foto: s.foto }),
          }),
        )
        return {
          id: `t:${g.slug}:${t.slug}`,
          ad: t.ad,
          seviye: 'urun-turu',
          n: t.modelSayisi,
          ...(t.href === undefined ? {} : { href: t.href }),
          ...(t.foto === undefined ? {} : { foto: t.foto }),
          ...(seriler.length > 1 ? { cocuklar: seriler } : {}),
        }
      })
    return [{ id: `g:${g.slug}`, ad: g.ad, seviye: 'urun-grubu', n: g.modelSayisi, ...(g.href === undefined ? {} : { href: g.href }), ...(turler.length === 0 ? {} : { cocuklar: turler }) }]
  })
  if (cocuklar.length === 0) return null
  return [{ id: 'urunler', ad: kok.ad, seviye: 'urunler', ...(kok.href === null ? {} : { href: kok.href }), cocuklar }]
}

/** Masaüstü kart ızgarası: en küçük kart 250 px (prototip `Urunler.dc.html` satır 21). `display` sınıftadır (`hidden md:grid`), satır içi değil. */
const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))',
  alignItems: 'stretch',
}
const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }
const TELEFON_LISTE: CSSProperties = { borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }
const TUMU_SATIRI: CSSProperties = { fontWeight: 600 }

const modelYazisi = (s: Record<SozlukAnahtari, string>, n: number, yerel: string): string =>
  doldur(n === 1 ? s['ds.n-model-1'] : s['ds.n-model'], { n: n.toLocaleString(yerel) })

/**
 * Modeli olmasa da kartta ve telefon listesinde çizilen tür adresleri: prototip `Urunler.dc.html` Aksesuarlar kartında "Sensörler ve Koruma" bağlantısını çizer ve önizlemede
 * prototipin çizdiği bağlantı görünür kalır (OPS, 24 Aralık; URN-251'in "modeli olmayan tür çizilmez" kuralı bunu kapsamaz). Yan ağaç ve menü kuralı aynı kalır.
 */
const PROTOTIPTE_CIZILEN_BOS_TURLER: ReadonlySet<string> = new Set(['sensorler-ve-koruma', 'sensors-and-protection'])
export const kartTuruGorunur = (t: Pick<KokTuru, 'slug' | 'modelSayisi'>): boolean => t.modelSayisi > 0 || PROTOTIPTE_CIZILEN_BOS_TURLER.has(t.slug)

/** Tek türlü grupta liste yok: kart doğrudan o türün sayfasını açar (prototip: "kısalma"). */
function grupKarti(grup: KokGrubu, dil: Dil, metin: Record<string, string>) {
  // Modeli olmayan tür kartta da yok (ağaç ve telefon listesiyle aynı kural).
  const turler = grup.turler.filter(kartTuruGorunur)
  const tek = turler.length === 1 ? turler[0] : undefined
  const href = tek === undefined ? grup.href : tek.href
  const altlar = turler.length > 1 ? turler.map((t) => turSatiri(t)) : undefined
  return (
    <CategoryCard
      kategori={{ slug: grup.slug, ad: grup.ad, foto: grup.foto ?? null, modelSayisi: grup.modelSayisi }}
      {...(altlar === undefined ? {} : { altlar })}
      {...(href === undefined ? {} : { href })}
      metin={metin}
      yerel={yerelAd(dil)}
    />
  )
}

const turSatiri = (t: KokTuru) => ({
  ad: t.ad,
  n: t.modelSayisi,
  ...(t.foto === undefined ? {} : { foto: t.foto }),
  ...(t.href === undefined ? {} : { href: t.href }),
})

export function urunlerKokuGovdesi(dil: Dil, tumGruplar: readonly KokGrubu[], bulucuVeri: KokBulucuSayfaVerisi | null = null) {
  // Modeli olmayan grup üç yerde de (ağaç, masaüstü kart, telefon satırı) ve başlık sayımında yok (URN-251, OPS kararı: tek kural).
  // Hiç sayım yoksa (tüm gruplar 0) süzülmez: sayım eksikliği "boş grup" değildir, kartlar yine çizilir.
  const gruplar = tumGruplar.some((g) => g.modelSayisi > 0) ? tumGruplar.filter((g) => g.modelSayisi > 0) : tumGruplar
  const s = sozluk(dil)
  const yerel = yerelAd(dil)
  const baslik = s[BASLIK_ANAHTARLARI.urunler]
  const toplam = gruplar.reduce((t, g) => t + g.modelSayisi, 0)
  const altSatirMetni = doldur(s['ds.n-grup-model'], { g: gruplar.length.toLocaleString(yerel), n: toplam.toLocaleString(yerel) })
  // URN-317: `#marka=` süzgecinde başlık altı sayım istemcide yeniden hesaplanır (varsayılan sunucu metni; süzgeç yokken aynı).
  const altSatir = <KokAltSatir varsayilan={altSatirMetni} sablon={s['ds.n-grup-model'] ?? ''} yerel={yerel} />
  const kokAdresi = rotaAdresi('kok', 'urunler', dil)
  const agac = agacDugumleri(gruplar, { ad: baslik, href: kokAdresi })
  const kartMetni = kartMetniDilden(dil)
  const grupBolumu =
    gruplar.length === 0 ? null : (
          <section aria-label={s['ds.ne-ariyorsunuz']} style={BOLUM}>
            <SectionHeading baslik={s['ds.ne-ariyorsunuz']} />
            <ul data-vh-dal="masaustu" className="hidden md:grid" style={IZGARA}>
              {gruplar.map((grup) => (
                <li key={grup.slug}>{grupKarti(grup, dil, kartMetni)}</li>
              ))}
            </ul>
            <div data-vh-dal="telefon" className="md:hidden" style={TELEFON_LISTE}>
              {gruplar.map((grup) => {
                const turler = grup.turler.filter(kartTuruGorunur)
                // Prototip Urunler.dc.html: alt satır her grupta "N model · N tür" (tek türlü grupta da "1 tür"; URN-372).
                const alt = `${modelYazisi(s, grup.modelSayisi, yerel)} · ${doldur(s['ds.n-tur'], { n: turler.length.toLocaleString(yerel) })}`
                return (
                  <ExpandRow key={grup.slug} tur="liste" baslik={grup.ad} alt={alt} gorsel={grup.foto ?? null} baslikSeviye={3}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {turler.map((t) => (
                        <LinkRow key={t.slug} ad={t.ad} alt={modelYazisi(s, t.modelSayisi, yerel)} foto={t.foto ?? null} fotoBoy="orta" ok cizgi="alt" {...(t.href === undefined ? {} : { href: t.href })} />
                      ))}
                      {grup.href === undefined ? null : <LinkRow ad={`${s['tx.e_tumu']} →`} cizgi="yok" style={TUMU_SATIRI} href={grup.href} />}
                    </div>
                  </ExpandRow>
                )
              })}
            </div>
          </section>
    )
  return (
    <SayfaKabi tur="kok">
      {/* URN-349: yapısal veri (cetvel §3.2): ürünler kökü = CollectionPage + ItemList (gruplar); konum yolu yok (tek halka). Adres yoksa basılmaz. */}
      <YapisalVeri
        dugumler={[
          kokAdresi === null
            ? null
            : koleksiyonVerisi({
                ad: baslik,
                adres: kokAdresi,
                ogeler: gruplar.map((g) => ({ ad: g.ad, ...(g.href === undefined ? {} : { adres: g.href }) })),
              }),
        ]}
      />
      {/* UK-4 (TSR-204): prototipteki "Anasayfa › Ürünler" konum şeridi ağacın ve başlığın üstünde (masaüstü); önceden yoktu (h1 48 px yukarıda). */}
      <UrunlerKokuSerit ad={baslik} konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: baslik }]} geri={{ ad: s['tx.e_anasayfa'], href: `/${dil}` }} metin={ustMetni(dil)} />
      <div data-vh-urunler="" className="flex flex-col md:flex-row md:items-start md:gap-bosluk-32">
        {agac === null ? null : (
          <div data-vh-agac="" className="hidden md:block md:flex-none">
            {/* UK-5 (TSR-204): prototip Urunler.dc ilk-dar=true: kayıtsız (ilk kez gelen) ziyaretçide ağaç DAR başlar (içerik x116, 4 sütun); açık hâl yalnız vh-agac-dar kaydıyla gelir. */}
            <MobileTree yan ilkDar dugumler={agac} bulunulan="urunler" metin={agacMetni(dil)} />
          </div>
        )}
        {/* UK-3 (TSR-154): prototip içerik sütunu boşluğu `--sayfa-ara` (56; telefon 36), `--space-block` (30/18) değil */}
        <KokSayimSaglayici>
        <div className="flex min-w-0 flex-col md:flex-1" style={{ gap: 'var(--sayfa-ara)' }}>
          {/* URN-356: sunucu HTML'inde TEK h1 (telefon ve masaüstü kolu CSS ile birlikte çizilir; ikisi de görsel başlık, aria-hidden). Okuyucu ve arama motoru bu h1'i görür; görünüm değişmez (sr-only konum dışı, akışta yer tutmaz). */}
          <h1 className="sr-only">{baslik}</h1>
          <div data-vh-dal="telefon" className="md:hidden">
            <PageCover sade seviye="urunler" baslik={baslik} altSatir={altSatir} mobil gorselBaslik dil={dil === 'tr' ? 'TR' : 'EN'} />
          </div>
          <div data-vh-dal="masaustu" className="hidden md:flex md:flex-col md:gap-bosluk-8">
            <PageTitle baslik={baslik} alt={altSatir} gorsel />
          </div>
          {bulucuVeri === null ? (
            grupBolumu
          ) : (
            <KokBulucu veri={bulucuVeri} bulucuMetin={bulucuMetni(dil)} kartMetin={{ ...kartMetni, ...turMetniDilden(dil) }} yerel={yerel} markaMetin={{ 'ds.marka-suz': s['ds.marka-suz'], 'ds.marka-suz-kaldir': s['ds.marka-suz-kaldir'] }} durumMetin={{ yukleniyor: s['js.Yükleniyor'], hata: s['hp.oner-veri'], yeniden: s['ck.r-yeniden'] }} varsayilan={grupBolumu} />
          )}
        </div>
        </KokSayimSaglayici>
      </div>
    </SayfaKabi>
  )
}
