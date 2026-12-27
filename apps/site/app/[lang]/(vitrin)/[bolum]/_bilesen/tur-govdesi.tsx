import type { CSSProperties, ReactElement } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { FAQ } from '@/components/ds/content/FAQ'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import type { Dil } from '@/lib/dil'
import { kokGruplari, modelSayisiHaritasi, type KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { ustMetni } from '@/lib/katalog/sayfa/grup-metin'
import { kategoriSeviyesi, yaprakKokMu } from '@/lib/katalog/sayfa/kategori-seviye'
import { kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { suzgecGruplari, turKartlari, type TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { turBulucuMetni, turMetniDilden, turSayfaMetni } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { turSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi-yukle'
import { koleksiyonVerisi, konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { TUR_YUKLEYICILERI } from '@/lib/katalog/sayfa/tur-sayfasi-yukleyiciler'
import { LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { sozluk } from '@/i18n'
import { rotaAdresi } from '@/lib/rota'
import { agacVerisi, KategoriAgacli, type KategoriAgacVerisi } from './kategori-agacli'
import { SayfaKabi } from './liste-bolumleri'
import { YapisalVeri } from './yapisal-veri'
import { TurKapak, TurSerit } from './tur-serit'
import { TurEtkilesim, TurFark, TurSirada } from './tur-istemci'

/**
 * Ürün türü sayfası gövdesi (alt kategori; TR şartnamesi TR-1…TR-109, URN-220). Prototip `templates/urun-turu/UrunTuru.dc.html`.
 * Masaüstü: solda "Kategoriler" ağacı (`KategoriAgacli`), sağda başlık ("203 model · 19 ürün"), Seriler kartları, Seriler arasındaki fark,
 * Modeller (katlı, Liste/Kart, süzgeç çipleri, 24/sayfa), SSS; altta "Sırada ne var?". Telefon: kapak (`PageCover`), seri kartları, Modeller.
 * İki dal da sunucu HTML'indedir (CSS ile ayrılır); etkileşimli uçlar `tur-istemci.tsx`te.
 *
 * Sayfa dosyası bu gövdeyi tek çağrıyla alır (`turGovdesiVarsa`): adres bir ürün türüne ait değilse `null` döner ve çağıran genel
 * kategori gövdesine düşer. Okuma hatası fırlatılır (sayfa önbelleğe girmez); tür bulunamazsa (çözümden sonra kalkmış) `null`.
 */

const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  alignItems: 'stretch',
}
/** Satır içi display, Tailwind görünürlük sınıfını (md:hidden) ezer: gizlenen dalda display sınıftan gelir (flex md:hidden) ve BOLUM_ICI kullanılır (TSR-196). */
const BOLUM_ICI: CSSProperties = { flexDirection: 'column', gap: 'var(--bosluk-14)', scrollMarginTop: 'var(--capa-pay)' }
const BOLUM: CSSProperties = { display: 'flex', ...BOLUM_ICI }

const doldur = (sablon: string, degerler: Record<string, string>): string =>
  Object.entries(degerler).reduce((metin, [ad, deger]) => metin.split(`{${ad}}`).join(deger), sablon)

const dsDil = (dil: Dil): 'TR' | 'EN' => (dil === 'tr' ? 'TR' : 'EN')

/** Ürünler kökünün grupları (ağaç ve "öteki türler" için): `agacVerisi` ile aynı önbellekli okumalar. */
async function gruplariOku(dil: Dil): Promise<KokGrubu[]> {
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    MARKA_YUKLEYICILERI.seriler(),
    MARKA_YUKLEYICILERI.markalar(),
  ])
  return kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
}

export interface TurGovdesiGirdisi {
  dil: Dil
  slug: string
  adres: string
  ad: string
  /** Sayfa çözümünün türü (`cozum.tur`); yalnız kategori ürün türü olabilir. */
  tur: string
}

/** Adres bir ürün türüne aitse sayfanın gövdesi, değilse `null`. */
export async function turGovdesiVarsa({ dil, slug, adres, ad, tur }: TurGovdesiGirdisi): Promise<ReactElement | null> {
  if (tur !== 'kategori') return null
  const gruplar = await gruplariOku(dil)
  if (kategoriSeviyesi(gruplar, adres) !== 'tur') return null
  const [veri, agac] = await Promise.all([turSayfasi(slug, adres, ad, dil, TUR_YUKLEYICILERI), agacVerisi(dil, adres)])
  // Tür çözümden sonra kalkmışsa sessiz boş sayfa yerine bilgi durumu + çıkış (EK-1d: prototipte tür ve grupta yoktu, Aile/Urun kalıbı).
  if (veri === null) return <TurBulunamadi dil={dil} agac={agac} />
  return <TurGovdesi dil={dil} veri={veri} gruplar={gruplar} agac={agac} />
}

/** Tür verisi okunamadığında: başlık (h1) + "Ürünler" çıkış düğmesi; ağaç yerinde kalır. */
export function TurBulunamadi({ dil, agac }: { dil: Dil; agac: KategoriAgacVerisi | null }) {
  const m = turSayfaMetni(dil)
  const cikis = rotaAdresi('kok', 'urunler', dil)
  return (
    <SayfaKabi tur="kategori">
      <KategoriAgacli dil={dil} veri={agac} ilkDar={false} bolumAraligi="dar">
        <PageTitle baslik={m.bulunamadi}>{cikis === null ? null : <Button tur="cerceveli" href={cikis}>{m.urunlerAdi}</Button>}</PageTitle>
      </KategoriAgacli>
    </SayfaKabi>
  )
}

export function TurGovdesi({ dil, veri, gruplar, agac }: { dil: Dil; veri: TurSayfasi; gruplar: readonly KokGrubu[]; agac: KategoriAgacVerisi | null }) {
  const m = turSayfaMetni(dil)
  const metin = turMetniDilden(dil)
  const kartMetni = kartMetniDilden(dil)
  const yerel = yerelAd(dil)
  const sayi = (n: number): string => n.toLocaleString(yerel)
  const nModel = (n: number): string => doldur(n === 1 ? m.nModelTek : m.nModel, { n: sayi(n) })
  const nUrun = veri.seriler.length === 1 ? m.nUrunTek : doldur(m.nUrun, { n: sayi(veri.seriler.length) })
  const altSatir = `${nModel(veri.modelSayisi)} · ${nUrun}`
  const seriAlt = `${nUrun} · ${nModel(veri.modelSayisi)}`

  const seriler = veri.seriler.map((s) => ({ slug: s.slug, ad: s.ad, kisaAd: s.kisaAd ?? s.ad, modelSayisi: s.modelSayisi, ...(s.href === undefined ? {} : { href: s.href }), ...(s.foto === undefined ? {} : { foto: s.foto }) }))
  const gruplarSuzgec = suzgecGruplari(veri.modeller, seriler, {
    seri: m.supSeri,
    marka: m.supMarka,
    motor: m.supMotor,
    cap: `${m.supCap} (mm)`,
    koruma: m.supKoruma,
    belirtilmemis: m.belirtilmedi,
  })

  // TR-49/52/53: ÜST AİLE GRUPLAMASI yalnız masaüstündedir. Prototip `UrunTuru.dc.html` mobil dalı (satır 125-128) her seriyi AYRI kart çizer
  // (telefonda 18 kart: Quadro 11 + 9, Vario 10 + 6 ayrı; veri sırası, `konumAd`), gruplama ve model sayısı sırası masaüstü dalındadır (satır 138-143).
  // İki genişlik TEK işlevden (`turKartlari`) gelir (URN-410).
  const kartlar = (mobil: boolean) =>
    turKartlari(veri, mobil).map((s) => (
      <li key={s.anahtar}>
        <CategoryCard
          kategori={{ slug: s.anahtar, ad: s.ad, foto: s.foto ?? null, modelSayisi: s.modelSayisi }}
          {...(s.seriSayisi > 1 ? { ozellik: [doldur(m.nUrun, { n: sayi(s.seriSayisi) })] } : {})}
          {...(s.href === undefined ? {} : { href: s.href })}
          {...(mobil ? { mobil: true } : {})}
          metin={kartMetni}
          yerel={yerel}
          data-etkin="cerceve"
        />
      </li>
    ))

  const satirAdi = { seri: m.urunler, model: m.modeller, debi: m.debi, basinc: m.basinc, ses: m.ses, cap: m.cap } as const
  const satirBirimi = { debi: 'm³/h', basinc: 'Pa', ses: 'dB(A)', cap: 'mm' } as const
  const fark =
    veri.fark === null ? null : (
      <section id="k-fark" data-bolum="" style={BOLUM}>
        <SectionHeading baslik={m.fark} />
        <TurFark
          dil={dsDil(dil)}
          kolonlar={veri.fark.kolonlar}
          satirlar={veri.fark.satirlar.map((s) => ({
            ad: satirAdi[s.tur],
            ...(s.tur === 'model' || s.tur === 'seri' ? {} : { birim: satirBirimi[s.tur] }),
            degerler: s.degerler,
          }))}
        />
      </section>
    )

  const ustBolumler = (
    <div data-vh-dal="masaustu" className="hidden md:flex md:flex-col md:gap-bosluk-20">
      {veri.seriler.length === 0 ? null : (
        <section id="k-seriler" data-bolum="" style={BOLUM}>
          <SectionHeading baslik={m.seriler} alt={seriAlt} />
          <ul style={{ ...IZGARA, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))' }}>{kartlar(false)}</ul>
        </section>
      )}
      {fark}
    </div>
  )

  const ozet = [
    // TR-109: prototip özeti "Çap Ø80–150 mm" (birim yazılır; debi ve basınç gibi).
    { ad: m.cap, v: veri.ozet.cap === null ? null : `${veri.ozet.cap} ${satirBirimi.cap}` },
    { ad: m.debi, v: veri.ozet.debi === null ? null : `${veri.ozet.debi} ${satirBirimi.debi}` },
    { ad: m.basinc, v: veri.ozet.basinc === null ? null : `${veri.ozet.basinc} ${satirBirimi.basinc}` },
    { ad: m.supMotor, v: veri.ozet.motor },
  ].flatMap((o) => (o.v === null ? [] : [{ ad: o.ad, v: o.v }]))

  // Grubun öteki türleri ("Sırada ne var?"): bu adresi taşıyan türün grubu; modeli olmayan tür yok (ağaçla aynı kural).
  const sz = sozluk(dil)
  // TR-109: telefon kapağının etiketi ("ÜRÜN TÜRÜ") ve fotoğraf yazıları bu sözlükten; kapak sözlük almaz (istemci ucu).
  const kapakMetin = Object.fromEntries((['ds.urun-turu-ust', 'ds.n-fotograf', 'ds.tam-ekran-ac'] as const).map((a) => [a, sz[a] ?? '']))
  const urunlerAdi = sz['tx.e_urunler'] ?? ''
  const urunlerAdresi = rotaAdresi('kok', 'urunler', dil)
  const urunlerBag = urunlerAdresi === null ? {} : { href: urunlerAdresi }
  const grup = gruplar.find((g) => g.turler.some((t) => t.href === veri.adres)) ?? null
  const oteki = (grup?.turler ?? []).filter((t) => t.href !== veri.adres && t.modelSayisi > 0 && t.href !== undefined).slice(0, 6)
  // URN-339: yaprak kökte grup ile tür AYNI sayfadır; kırıntıda ad iki kez yazılmaz, "geri" Ürünler köküne gider, "grup" kartı kendine dönmez.
  const yaprak = grup !== null && yaprakKokMu(grup)
  const grupHalkasi = grup === null || yaprak ? [] : [{ ad: grup.ad, ...(grup.href === undefined ? {} : { href: grup.href }) }]

  const konum = [{ ad: sz['tx.e_anasayfa'] ?? '', href: `/${dil}` }, { ad: urunlerAdi, ...urunlerBag }, ...grupHalkasi, { ad: veri.ad }].filter((k) => k.ad !== '')

  return (
    <SayfaKabi tur="kategori" telefonBitisik>
      <YapisalVeri
        dugumler={[
          koleksiyonVerisi({ ad: veri.ad, adres: veri.adres, ogeler: veri.seriler.map((s) => ({ ad: s.ad, ...(s.href === undefined ? {} : { adres: s.href }) })) }),
          konumYoluVerisi(konum, veri.adres),
        ]}
      />
      {/* TR-17…20 (kabul turu A): kırıntı satırı ağacın ÜSTÜNDE ve sayfa içeriği kadar geniştir (prototip x=40); önceden içerik sütununun içindeydi (x=332).
          Yapışkan şeridin üst kutusu sayfa sütunudur (TSR-182). */}
      <TurSerit
        ad={veri.ad}
        konum={konum}
        geri={grup === null || yaprak ? { ad: urunlerAdi, ...urunlerBag } : { ad: grup.ad, ...(grup.href === undefined ? {} : { href: grup.href }) }}
        urunlerAdi={m.urunler}
        modellerAdi={m.modeller}
        metin={ustMetni(dil)}
      />
      {/* TR-21…29 (TSR-179): ürün türünde ağaç kayıtsız ziyaretçide AÇIK başlar (prototip `MobileTree yan` ilkDar vermez); grup sayfasıyla aynı kural (GR-20). */}
      {/* A6 (Tasarım 24 Aralık): SSS ile "Sırada ne var?" arası prototipte sayfa aralığı (--sayfa-ara); seri sayfasındaki gibi ağaç ve sıradaki adım tek sütunda. */}
      {/* URN-410 (TSR-204): prototipte ağaç ile içerik sütunu satırı 4 px üst dolgulu; ağaç da başlıkla aynı y'de (1366: 228,8). Dolgu yalnız masaüstünde. */}
      <div className="md:pt-bosluk-4" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
      <KategoriAgacli dil={dil} veri={agac} ilkDar={false} bolumAraligi="dar">
        <TurKapak ad={veri.ad} altSatir={altSatir} seriAlt={seriAlt} ozet={ozet} kapakFoto={veri.kapakFoto} dil={dsDil(dil)} metin={kapakMetin} />
        {veri.seriler.length === 0 ? null : (
          <section id="tur-seriler-bolum" data-vh-dal="telefon" className="flex md:hidden" aria-labelledby="tur-seriler-telefon" style={BOLUM_ICI}>
            <SectionHeading id="tur-seriler-telefon" baslik={m.urunler} mobil />
            {/* TR-49 (kabul turu A): telefon kart aralığı 10 px (prototip: kart 166,5); 16 px kartı 163,5 yapıyordu. */}
            <ul style={{ ...IZGARA, gap: 'var(--bosluk-10)', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>{kartlar(true)}</ul>
          </section>
        )}
        <TurEtkilesim
          modeller={veri.modeller}
          {...(veri.isSkular === undefined ? {} : { isSkular: veri.isSkular })}
          seriler={seriler}
          gruplar={gruplarSuzgec}
          sutunlar={veri.sutunlar.map((k) => metin[`kol.${k}`] ?? k)}
          metin={metin}
          bulucuMetin={turBulucuMetni(dil)}
          donAdresi={rotaAdresi('kok', 'urunler', dil)}
          etiket={{ modeller: m.modeller, nModel: m.nModel, nModelTek: m.nModelTek, seriGrubu: m.urunler, tumu: metin['t.tumu'] ?? '', seriSayfasi: m.seriSayfasi }}
          dil={dsDil(dil)}
          yerel={yerel}
          toplam={veri.modelSayisi}
          ustBolumler={ustBolumler}
        />
        {veri.sss.length === 0 ? null : (
          <section id="k-sss" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
            <FAQ
              baslik={m.sss}
              sorular={veri.sss}
              tekAcik
              dil={dsDil(dil)}
              baglantilar={veri.seriler.flatMap((s) => (s.href === undefined ? [] : [{ id: s.slug, ad: s.ad, href: s.href }]))}
            />
          </section>
        )}
      </KategoriAgacli>
      {grup !== null && (oteki.length > 0 || grup.href !== undefined) ? (
        /* URN-410: 1366'da SSS ↔ "Sırada ne var?" prototipte 64 (56 sayfa aralığı + 8); telefonda 56 (ölçüm 26 Aralık: 2556 ↔ 2570). */
        <div className="md:mt-bosluk-8">
        <TurSirada
          baslik={m.siradaBaslik}
          durum={doldur(m.siradaDurum, { ad: veri.ad })}
          basaDon={m.siradaBasaDon}
          satirBaslik={doldur(m.siradaOteki, { grup: grup.ad })}
          liste={{ ad: sozluk(dil)['ss.listeye-git'] ?? '', alt: sozluk(dil)['ss.alt-teklif'] ?? '', bosGizle: true }}
          satirlar={oteki.flatMap((t) => (t.href === undefined ? [] : [{ ad: t.ad, alt: nModel(t.modelSayisi), href: t.href }]))}
          eylemler={grup.href === undefined || yaprak ? [] : [{ ad: doldur(m.siradaGrup, { grup: grup.ad }).replace(/\s*[→↑]\s*$/, ''), alt: m.siradaGrupAlt, href: grup.href }]}
        />
        </div>
      ) : null}
      </div>
    </SayfaKabi>
  )
}
