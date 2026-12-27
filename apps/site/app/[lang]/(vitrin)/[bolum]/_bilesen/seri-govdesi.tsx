import type { ReactElement } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { seriSayfasi, seriSesGruplari, type SeriSayfasi } from '@/lib/katalog/sayfa/seri-sayfasi'
import { seriEgriMetni, seriKartMetni, seriListeMetni, seriKesitMetni, seriMetniDoldur, seriSayfaMetni, seriSuzgecEtiketleri, seriSesMetni, seriUstMetni } from '@/lib/katalog/sayfa/seri-sayfasi-metin'
import { turBulucuMetni } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { SERI_YUKLEYICILERI } from '@/lib/katalog/sayfa/seri-sayfasi-yukleyiciler'
import { koleksiyonVerisi, konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { terimListesi } from '@/lib/katalog/sayfa/terimler'
import { rotaAdresi } from '@/lib/rota'
import { bosBolumleriSuz } from './bos-bolum-gizle'
import { BolumYerTutucu } from './bolum-yer-tutucu'
import { SayfaKabi } from './liste-bolumleri'
import { SeriEgri, SeriEgriEtiketi, SeriIhtiyacSaglayici } from './seri-ihtiyac'
import { SeriAksesuarlari, SeriAyrintilari, SeriHangisi, SeriKesit, SeriSss } from './seri-kayit-bolumleri'
import { SeriOlcu } from './seri-olcu'
import { SeriOteki } from './seri-oteki'
import { SeriModelListesi } from './seri-model-listesi'
import { SeriSes } from './seri-ses'
import { SeriSirada } from './seri-sirada'
import { SeriSerit, SeriUst } from './seri-ust'
import { BolumSutunu } from './bolum-sutunu'
import { belgeDizini, seriKatalogu } from '@/lib/belgeler/veri'
import { katalogAdimi } from '@/lib/katalog/sayfa/katalog-adimi'
import type { KatalogKipiModeli } from '@/lib/katalog/sayfa/katalog-kipi'
import { katalogKipiHazirla, katalogKipiHazirMi, KatalogKipiSar, katalogSeriHavuzu } from './katalog-kipi-yuva'
import { YapisalVeri } from './yapisal-veri'
import { agacVerisi, KategoriAgacli, type KategoriAgacVerisi } from './kategori-agacli'
import { grubunOtekiTurleri } from '@/lib/katalog/sayfa/tur-ozeti'
import { gruplariOku } from './grup-okuma'

type GrupOtekiTurleri = NonNullable<ReturnType<typeof grubunOtekiTurleri>>

/**
 * "Sırada ne var?" satırı: türde öteki seri varsa "<Tür>: öteki seriler" (en çok 4, adresi olmayan düşer); yoksa grubun öteki türleri (prototip `katalog.js`
 * `sonraki('seri')`: `ss.length ? ss : tl`, "<Grup> grubundaki öteki türler"); ikisi de yoksa boş (boş başlık çizilmez). Model sayfasıyla aynı koşul.
 */
export function seriSiradaSatiri(
  dil: Dil,
  veri: SeriSayfasi,
  marka: string | undefined,
  grupOtekiTurleri: GrupOtekiTurleri | null,
): { baslik: string; satirlar: Array<{ ad: string; alt: string; foto?: string; href: string }> } {
  if (veri.tur === null) return { baslik: '', satirlar: [] }
  const m = seriSayfaMetni(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const seriler = veri.tur.otekiler
    .slice(0, 4)
    .map((o) => ({
      ad: markasizAd(o.kisaAd ?? o.ad, marka),
      alt: seriMetniDoldur(m.siradaNModel, { n: o.modelSayisi.toLocaleString(yerel) }),
      ...(o.foto === undefined ? {} : { foto: o.foto }),
      ...(o.href === undefined ? {} : { href: o.href }),
    }))
    .filter((o): o is typeof o & { href: string } => o.href !== undefined)
  if (seriler.length === 0 && grupOtekiTurleri !== null) {
    const turler = grupOtekiTurleri.turler
      .map((t) => ({ ad: t.ad, alt: seriMetniDoldur(m.siradaNModel, { n: t.modelSayisi.toLocaleString(yerel) }), ...(t.foto === undefined ? {} : { foto: t.foto }), ...(t.href === undefined ? {} : { href: t.href }) }))
      .filter((o): o is typeof o & { href: string } => o.href !== undefined)
    if (turler.length > 0) return { baslik: seriMetniDoldur(sozluk(dil)['ss.oteki-turler'], { grup: grupOtekiTurleri.grup }), satirlar: turler }
  }
  return { baslik: seriMetniDoldur(m.siradaOteki, { tur: veri.tur.ad }), satirlar: seriler }
}

/**
 * Seri sayfası gövdesi (TSR-150, şartname SR-1…SR-104'ün URUN payı, URN-221; prototip `templates/aile/Aile.dc.html` seri kipi). `aile` rota
 * türü (`katalog_aile`) bu gövdeyi çizer; sayfa dosyası tek çağrıyla alır (`seriGovdesiVarsa`): tür seri değilse `null`, çağıran genel gövdeye düşer.
 *
 * Sıra (prototip, SR-16): konum + bölüm şeridi · kapak (marka logosu, ad, açıklama, 4 değer hücresi, "Modeller ↓") · Modeller (açık, süzgeç,
 * teklif/kıyas) · Hangisi bana göre? · Yapısı ve parçaları · Ses · Fan performansı · Ölçüler · Aksesuarlar · Ayrıntılar · SSS · [Bu ürün X
 * serisinden] · Sırada ne var? (URN-260: prototipteki her bölüm yerinde ve başlığıyla çizilir). Katalogda karşılığı olmayan bölümün gövdesi
 * yer tutucudur ("—", `ds.veri-yok`), sayı ya da metin uydurulmaz ve süzgeci, sonucu, teklifi etkilemez; veri sahibi KATALOG (rapor). 3 hızlı ses
 * tablosu kademe verisi gelince kendiliğinden dolar. Okuma hatası fırlatılır (sayfa önbelleğe girmez); seri çözümden sonra okunamazsa sessiz
 * boş sayfa yerine başlık + "Ürünler" çıkışı (EK-1d).
 */

export interface SeriGovdesiGirdisi {
  dil: Dil
  slug: string
  adres: string
  /** Sayfa çözümünün türü (`cozum.tur`); yalnız `aile` (seri) bu gövdeyi çizer. */
  tur: string
}

/** Adres bir seriye aitse sayfanın gövdesi, değilse `null`. */
export async function seriGovdesiVarsa({ dil, slug, adres, tur }: SeriGovdesiGirdisi): Promise<ReactElement | null> {
  if (tur !== 'aile') return null
  // SR-17: sol "Kategoriler" ağacı (1180 altında dar "Aç: Kategoriler" düğmesi); veri ürünler kökünün önbellekli okumalarıdır, hata yutulmaz.
  const [veri, agac] = await Promise.all([
    seriSayfasi(slug, adres, dil, SERI_YUKLEYICILERI, seriSuzgecEtiketleri(dil)),
    agacVerisi(dil, adres),
  ])
  if (veri === null) return <SeriBulunamadi dil={dil} />
  // Katalog modu (URN-324, KM-1): düğme yalnız serinin katalog sayfası varken VE her katalog sayfasında zemin görseli hazırken çizilir.
  const katalogHazir = veri.katalogSayfasiVar === true && veri.katalogDosyasi !== undefined && (await katalogKipiHazirMi(veri.katalogDosyasi, dil))
  const katalogHavuzu = katalogHazir ? await katalogSeriHavuzu(dil, veri) : undefined
  // Türde öteki seri yoksa "Sırada ne var?" grubun öteki türlerini gösterir (prototip); grup okuması yalnız bu durumda yapılır (model sayfasıyla aynı koşul).
  const serilerBos = veri.tur !== null && veri.tur.href !== undefined && !veri.tur.otekiler.slice(0, 4).some((o) => o.href !== undefined)
  const grupOtekiTurleri = serilerBos && veri.tur?.href !== undefined ? grubunOtekiTurleri(await gruplariOku(dil), veri.tur.href) : null
  return <SeriGovdesi dil={dil} veri={veri} agac={agac} katalogHazir={katalogHazir} grupOtekiTurleri={grupOtekiTurleri} {...(katalogHavuzu === undefined ? {} : { katalogHavuzu })} />
}

/** Seri okunamadığında: başlık (h1) + açıklama + "Ürünler" çıkış düğmesi. */
export function SeriBulunamadi({ dil }: { dil: Dil }) {
  const m = seriSayfaMetni(dil)
  const cikis = rotaAdresi('kok', 'urunler', dil)
  // SR-103 (prototip `Aile.dc.html` `yokVar`, satır 16): PageTitle (h1) + VerdictBox hal="bilgi" (etiket `ds.sayfa-yok-b`, gövde `ds.seri-yok`) + "Ürünler" çerçeveli düğme, 14 px aralıkla sola yaslı.
  return (
    <SayfaKabi tur="aile">
      <div data-sayfa-yok="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', alignItems: 'flex-start' }}>
        <PageTitle baslik={m.bulunamadiBaslik} style={{ width: '100%' }} />
        <VerdictBox hal="bilgi" etiket={sozluk(dil)['ds.sayfa-yok-b'] ?? ''} dil={dil === 'tr' ? 'TR' : 'EN'}>
          <span>{m.bulunamadi}</span>
        </VerdictBox>
        {cikis === null ? null : (
          <Button tur="cerceveli" href={cikis}>
            {m.urunler}
          </Button>
        )}
      </div>
    </SayfaKabi>
  )
}

/** Marka adı adın başındaysa çıkarılır (kapak marka logosunu ayrıca çizer; "Vortice Vortice Lineo ..." olmasın). */
/** Telefondaki Geri (SR-12): prototipte "Geri · Lineo serisi" üst aile sayfasına gider; üst aile yoksa en yakın kategoriye. */
export function seriGeriOgesi<T extends { href?: string }>(ustAile: readonly T[], kategoriler: readonly T[]): T | undefined {
  return ustAile.find((o) => o.href !== undefined) ?? [...kategoriler].reverse().find((o) => o.href !== undefined)
}

export function markasizAd(ad: string, marka: string | undefined): string {
  if (marka === undefined) return ad
  const onek = `${marka} `
  return ad.toLocaleLowerCase('en-US').startsWith(onek.toLocaleLowerCase('en-US')) ? ad.slice(onek.length).trimStart() : ad
}

/**
 * Seri sayfasının görünen adı (başlık, kırıntı, "… modelleri", SSS). Prototip: ailede başka seri varsa kısa ad; yoksa markasız tam ad. Tam ad boşsa ya da
 * yalnız markadan ibaretse (SEAT) kısa ada, o da yoksa tam ada düşer; kısa ad tanımsızken tam ad kalır.
 */
export function seriBaslikAdi(g: { ad: string; kisaAd?: string; marka?: string; ailedeSeriVar: boolean }): string {
  const tam = markasizAd(g.ad, g.marka).trim()
  const kisa = g.kisaAd === undefined ? '' : markasizAd(g.kisaAd, g.marka).trim()
  if (g.ailedeSeriVar && kisa !== '') return kisa
  const yalnizMarka = g.marka !== undefined && tam.toLocaleLowerCase('en-US') === g.marka.trim().toLocaleLowerCase('en-US')
  if (tam === '' || yalnizMarka) return kisa !== '' ? kisa : tam === '' ? g.ad : tam
  return tam
}

export function SeriGovdesi({ dil, veri, agac = null, katalogHazir = false, katalogHavuzu, grupOtekiTurleri = null }: { dil: Dil; veri: SeriSayfasi; agac?: KategoriAgacVerisi | null; katalogHazir?: boolean; katalogHavuzu?: readonly KatalogKipiModeli[]; grupOtekiTurleri?: GrupOtekiTurleri | null }) {
  const m = seriSayfaMetni(dil)
  const s = sozluk(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const marka = veri.marka?.ad
  // Başlık, kırıntı, "… modelleri" ve SSS başlığı prototipin o seride yazdığı adla (OPS 24 Aralık, URN-372; `Aile.dc.html` ölçümü): birden çok serili ailenin
  // içindeki seri kısa adla ("Lineo ES", "PUNTO EVO", SR-14/20/32/83), tek başına duran seri markasız tam adla ("VLT HVAC Drive FC 102", "RDH Seyrek Kanatlı Radyal Fanlar").
  const gorunenAd = seriBaslikAdi({ ad: veri.ad, ...(veri.kisaAd === undefined ? {} : { kisaAd: veri.kisaAd }), ...(marka === undefined ? {} : { marka }), ailedeSeriVar: veri.ustAile !== null && veri.ailedekiler.length > 0 })

  const kategoriKonum = veri.kategoriler
  // Kırıntıdaki üst aile katı "Lineo serisi" (SR-14): üst ailenin kayıtlı adı hat adıdır ("Lineo"); "serisi" eki sözlükten.
  const ustAileKonum = veri.ustAile === null ? [] : [{ ...veri.ustAile, ad: seriMetniDoldur(m.seriKutuAd, { ad: veri.ustAile.ad }) }]
  const konum = [
    { ad: m.anasayfa, href: `/${dil}` },
    { ad: m.urunler, ...urunlerBag },
    ...kategoriKonum,
    ...ustAileKonum,
    { ad: gorunenAd },
  ]
  const ustOge = seriGeriOgesi(ustAileKonum, kategoriKonum)
  const geri = ustOge === undefined ? { ad: m.urunler, ...urunlerBag } : ustOge

  const hucre = (e: string, v: string | null, birim: string): { e: string; v: string | null } => ({ e, v: v === null ? null : `${v}${birim}` })
  const degerler = [
    hucre(m.enDusukSes, veri.ozet.ses, ' dB(A)'),
    { e: m.capAdi, v: veri.ozet.cap },
    hucre(m.enYuksekDebi, veri.ozet.debi, ' m³/h'),
    hucre(m.enYuksekBasinc, veri.ozet.basinc, ' Pa'),
  ]

  const ailedekiler = veri.ustAile === null || veri.ailedekiler.length === 0 ? null : veri.ailedekiler
  // Kapak üst etiketi (SR-19; prototip `Aile.dc.html` 159: yalnız ailede birden çok seri varken): "Lineo serisi · 4 ürün"; sayı = bu seri + ailedeki öteki seriler (veriden, uydurma yok).
  const ustAileEtiketi =
    ailedekiler === null || veri.ustAile === null
      ? null
      : { ad: seriMetniDoldur(s['ds.aile-etiket'], { ad: veri.ustAile.ad, n: String(ailedekiler.length + 1) }), ...(veri.ustAile.href === undefined ? {} : { href: veri.ustAile.href }) }
  // Bölüm şeridi prototipin sırasıyla (SR-15): şerit sırası sayfa sırasından farklıdır (SR-16); bölümlerin hepsi sayfada durur, çip yalnız var olan bölüm içindir.
  // URN-313: bölümün verisi var mı; gövde koşulu ve şerit süzgeci aynı değerden okur (canlıda veri yoksa bölüm de bağlantısı da çıkmaz).
  const hangisiVar = veri.kayit !== null && veri.kayit.hangisi.length > 0
  const kesitVar = veri.kayit?.kesit != null
  const sesVar = veri.sesTablosuVar
  const egriVar = veri.egri !== null
  const olcuVar = veri.olcu !== null
  const aksesuarVar = veri.kayit?.aksesuar != null
  // Prototip `Aile.dc.html:144`: kesit çiziliyorsa "Yapı…" bloğu Ayrıntılar'da tekrarlanmaz.
  const ayrintilar = (veri.kayit?.bloklar ?? []).filter((b) => !(b.yapi === true && kesitVar))
  const ayrintiVar = ayrintilar.length > 0
  const sssVar = veri.kayit !== null && veri.kayit.sss.length > 0
  const verisiYok = new Set(
    [
      hangisiVar ? '' : 'k-hangisi',
      kesitVar ? '' : 'k-kesit',
      sesVar ? '' : 'k-ses',
      egriVar ? '' : 'k-performans',
      olcuVar ? '' : 'k-olculer',
      aksesuarVar ? '' : 'k-aksesuar',
      ayrintiVar ? '' : 'k-ayrinti',
      sssVar ? '' : 'k-sss',
    ].filter((id) => id !== ''),
  )
  const bolumler = bosBolumleriSuz(
    [
      { id: 'k-modeller', ad: m.modeller },
      ...veri.kasalar.map((k) => ({ id: `k-${k.id}`, ad: k.baslik })),
      { id: 'k-olculer', ad: m.olculer },
      { id: 'k-aksesuar', ad: m.aksesuarlar },
      { id: 'k-hangisi', ad: m.hangisi },
      { id: 'k-kesit', ad: m.yapi },
      { id: 'k-ses', ad: m.ses },
      { id: 'k-performans', ad: m.performans },
      { id: 'k-ayrinti', ad: m.ayrintilar },
      { id: 'k-sss', ad: s['t.sss'] },
    ],
    verisiYok,
    true, // OPS 24 Aralık: prototipte verisi olmayan bölüm ve çip hiç çizilmez (önizlemede de)
    // SR-28: eğri yoksa "Fan performansı" çipi şalterden BAĞIMSIZ düşer (kapak düğmesiyle aynı veri koşulu; gizlenen bölüme giden bağlantı kalmaz).
    // Bölümün gövdesi ("—" yer tutucusu) şalter davranışında kalır.
  ).filter((b) => (egriVar || b.id !== 'k-performans') && (kesitVar || b.id !== 'k-kesit')) // OPS 24 Aralık: kesit kaydı olmayan seride "Yapısı ve parçaları" prototipte hiç çizilmez (V.kesit = L.kesit), önizlemede de yer tutucu ve çip yok
  const yerTutucu = { veriYok: m.veriYok } as const

  const sutunlar = veri.sutunlar.map((kod) => s[`kol.${kod}`])
  const otekiSeriler = (veri.tur?.otekiler ?? []).slice(0, 4)
  const siradaOteki = seriSiradaSatiri(dil, veri, marka, grupOtekiTurleri)
  const turTum = veri.tur === null ? null : seriMetniDoldur(m.siradaTurTum, { tur: veri.tur.ad, n: veri.tur.seriSayisi.toLocaleString(yerel) }).replace(/\s*[→↑]\s*$/, '')

  // Katalog modu (URN-324): düğme yalnız serinin katalog sayfası varken ve zemin hazırken çizilir; eşleme havuzu ailenin bütün serileridir.
  const katalogYuvasi = katalogKipiHazirla({
    dil,
    katalog: veri.katalogDosyasi ?? '',
    // Havuz (ailenin bütün serileri) okunamadıysa düğme ÇİZİLMEZ: serinin kendi modellerine düşmek yanlış kartı (m100 → Lineo 100 ES) geri getirir ve sayfa önbelleğe girer.
    hazir: katalogHazir && veri.katalogSayfasiVar === true && katalogHavuzu !== undefined,
    baslik: veri.katalogBasligi,
    modeller: katalogHavuzu ?? [],
    ...(veri.katalogSayfalari === undefined ? {} : { seriSayfalari: veri.katalogSayfalari }),
  })
  // Sayfa sonu katalog adımı (URN-352): mod varsa modu açar; yoksa serinin katalog PDF'ini indirir; ikisi de yoksa adım çizilmez.
  const katalogAdimiKarti = katalogAdimi(katalogYuvasi !== null, seriKatalogu(belgeDizini(), veri.kod), { ac: m.siradaKatalogAc, indir: m.siradaKatalogIndir, alt: m.siradaAltKatalog })

  return (
    <SayfaKabi tur="aile" telefonBitisik>
      {/* URN-349: yapısal veri (cetvel §3.2, §4a): seri = CollectionPage + ItemList (modeller) + BreadcrumbList; teklif alanı ve Product yok. */}
      <YapisalVeri
        dugumler={[
          koleksiyonVerisi({
            ad: gorunenAd,
            adres: veri.adres,
            ...(veri.tanim === null ? {} : { aciklama: veri.tanim }),
            ...(marka === undefined ? {} : { marka }),
            ogeler: veri.modeller.map((md) => ({ ad: md.ad, ...(md.href === undefined ? {} : { adres: md.href }) })),
          }),
          konumYoluVerisi(konum, veri.adres),
        ]}
      />
      <KatalogKipiSar yuva={katalogYuvasi}>
      {/* SR-14, SR-15, SR-17: şerit (kırıntı + bölüm çipleri) ağaçlı yerleşimin dışında, sayfa genişliğindedir (prototip `SiteShell serit`); kırıntı x=40'ta başlar. */}
      <SeriSerit ad={gorunenAd} konum={konum} geri={geri} bolumler={bolumler} metin={seriUstMetni(dil)} />
      {/* Ağaç yalnız kapak ve bölüm sütununu sarar; kasa, öteki ürünler ve "Sırada ne var?" sayfa genişliğindedir (SR-87, 88, 89, 92; prototip Aile.dc.html:18-43). */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
      <KategoriAgacli dil={dil} veri={agac}>
      {/* Ortak çalışma noktası (URN-278, SR-37): "Fan performansı" girişi ile "Modeller" listesinin ihtiyaç süzmesi aynı durumu paylaşır; sağlayıcı DOM üretmez. */}
      <SeriIhtiyacSaglayici>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
        <SeriUst
          dil={dil}
          ad={gorunenAd}
          {...(marka === undefined ? {} : { marka })}
          {...(ustAileEtiketi === null ? {} : { ustAile: ustAileEtiketi })}
          iddia={veri.iddia ?? null}
          tanim={veri.tanim}
          {...(veri.kapakFoto === undefined ? {} : { kapakFoto: veri.kapakFoto })}
          kapakAlt={veri.ad}
          degerler={degerler}
          perfDugmesi={egriVar && veri.ustIcerikVar === true ? `${s['ds.fan-performansi']} ↓` : null}
          perfHedefi="k-performans"
          modellerDugmesi={`${m.modeller} ↓`}
          modellerHedefi="k-modeller"
          katalogDugmesi={katalogYuvasi === null ? null : s['ds.katalog-modu']}
          katalogKipi={katalogYuvasi?.dugme ?? null}
          terimler={terimListesi(dil, s['ds.rehberde-oku'])}
          metin={seriUstMetni(dil)}
        />
        {/* SR-32 / G-1: kapaktan sonraki bölümler 960 px'lik bölüm sütununda (1280 px ve üstü); prototip `data-bolum-sutun`. */}
        <BolumSutunu>
        <SeriModelListesi
          dil={dil}
          baslik={seriMetniDoldur(m.aileModelleri, { ad: gorunenAd })}
          modeller={veri.modeller}
          sutunlar={sutunlar}
          suzgecler={veri.suzgecler}
          metin={seriListeMetni(dil)}
          seriAdi={gorunenAd}
          bulucuMetin={turBulucuMetni(dil)}
          donAdresi={urunler}
        />
        {/* Prototipin sayfa sırası (SR-16): Modeller, Hangisi, Kesit, Ses, Fan performansı, Ölçüler, Aksesuar, Ayrıntılar, SSS. Veri yoksa yer tutucu. */}
        <BolumYerTutucu bosGizle id="k-hangisi" baslik={m.hangisi} {...yerTutucu}>
          {!hangisiVar || veri.kayit === null ? null : <SeriHangisi secimler={veri.kayit.hangisi} />}
        </BolumYerTutucu>
        <BolumYerTutucu bosGizle id="k-kesit" baslik={m.yapi} baslikGovdede {...yerTutucu}>
          {!kesitVar || veri.kayit?.kesit == null ? null : <SeriKesit kesit={veri.kayit.kesit} metin={seriKesitMetni(dil)} baslikYedek={m.yapi} />}
        </BolumYerTutucu>
        <BolumYerTutucu bosGizle id="k-ses" etiket={m.ses} baslik={m.sesBaslik} {...yerTutucu}>
          {sesVar ? <SeriSes dil={dil} gruplar={seriSesGruplari(veri.ses).map((g) => ({ ...g, metin: seriSesMetni(dil, g.mesafe) }))} modeller={veri.modeller} /> : null}
        </BolumYerTutucu>
        {/* Fan performansı (SR-65..70): seri kipinde model seçici yok; varsayılan model sıralı listedeki eğrisi olan ilk modeldir ve adı başlığın altında durur. Eğri yoksa yer tutucu. */}
        <BolumYerTutucu bosGizle id="k-performans" baslik={m.performans} {...(veri.egri === null ? {} : { alt: <SeriEgriEtiketi varsayilanAd={veri.egri.ad} /> })} {...yerTutucu}>
          {veri.egri === null ? null : (
            <SeriEgri
              dil={dil}
              {...(veri.egri.cap === undefined ? {} : { cap: veri.egri.cap })}
              kademeler={veri.egri.kademeler}
              metin={seriEgriMetni(dil)}
              gorunenSku={veri.egri.sku}
            />
          )}
        </BolumYerTutucu>
        <BolumYerTutucu bosGizle id="k-olculer" baslik={m.olculer} {...(veri.olcu?.kaynak === undefined ? {} : { alt: veri.olcu.kaynak })} {...yerTutucu}>
          {veri.olcu === null ? null : (
            <SeriOlcu
              olcu={veri.olcu}
              dil={dil}
              adlar={{ ...veri.olcuAdlari, ...Object.fromEntries(veri.modeller.map((x) => [x.sku, x.ad])) }}
              metin={{
                ipucu: s['ds.olcu-ipucu'] ?? '',
                harfSec: s['ds.olcu-harf-sec'] ?? '',
                harfler: s['ds.harfler'] ?? '',
                not: seriMetniDoldur(s['ds.olcu-birim'] ?? '', { b: veri.olcu.birim }),
                veriYok: s['ds.veri-yok'] ?? '',
                secili: s['ds.secili'] ?? '',
                cizimAlt: m.olculer,
                konumYok: s['ds.olcu-konum-yok-2'] ?? '',
                cizimdeYok: s['ds.olcu-cizimde-yok'] ?? '',
              }}
            />
          )}
        </BolumYerTutucu>
        <BolumYerTutucu bosGizle id="k-aksesuar" baslik={m.aksesuarlar} {...(veri.kayit?.aksesuar?.kaynak === undefined ? {} : { alt: veri.kayit.aksesuar.kaynak })} {...yerTutucu}>
          {veri.kayit?.aksesuar == null ? null : <SeriAksesuarlari aksesuar={veri.kayit.aksesuar} />}
        </BolumYerTutucu>
        <BolumYerTutucu bosGizle id="k-ayrinti" baslik={m.ayrintilar} {...yerTutucu}>
          {!ayrintiVar ? null : <SeriAyrintilari bloklar={ayrintilar} />}
        </BolumYerTutucu>
        {/* SR-83: bölüm başlığı SSS bileşeninin kendisindedir (prototip `Aile.dc.html:37`: kapta yalnız `FAQ`); ikinci "Sık sorulan sorular" başlığı çizilmez. */}
        <BolumYerTutucu bosGizle id="k-sss" baslik={seriMetniDoldur(m.aileSss, { ad: gorunenAd })} baslikGovdede {...yerTutucu}>
          {!sssVar || veri.kayit === null ? null : <SeriSss baslik={seriMetniDoldur(m.aileSss, { ad: gorunenAd })} sorular={veri.kayit.sss} dil={dil} />}
        </BolumYerTutucu>
        </BolumSutunu>
      </div>
      </SeriIhtiyacSaglayici>
      </KategoriAgacli>
      {/* SR-101: üst serinin sayfasında bağlı kasa serisinin ürünleri (kendi model kartlarından; kart etiketi bölüm adı, başlık seri adı değil bölüm adı). */}
      {veri.kasalar.map((k) => (
        <SeriOteki key={k.id} id={`k-${k.id}`} kartlar={k.urunler} etiket="" baslik={k.baslik} alt={k.alt} />
      ))}
      {ailedekiler === null ? null : (
        <SeriOteki
          kartlar={ailedekiler}
          etiket={seriMetniDoldur(m.ailedenBaslik, { ad: veri.ustAile?.ad ?? '' })}
          baslik={seriMetniDoldur(m.oteki, { ad: veri.ustAile?.ad ?? '' })}
          dil={dil}
          metin={seriKartMetni(dil)}
        />
      )}
      <SeriSirada
        baslik={m.siradaBaslik}
        // URN-377 A4: prototip `V.seri(f).ad` = katalogdaki TAM (markasız) seri adı; kısa ad yalnız başlık ve kırıntıdadır (aile kipiyle aynı).
        durum={seriMetniDoldur(m.siradaDurum, { ad: markasizAd(veri.ad, marka) })}
        basaDon={m.siradaBasaDon}
        satirBaslik={siradaOteki.baslik}
        satirlar={siradaOteki.satirlar}
        liste={{ ad: m.siradaListeyeGit, alt: m.siradaAltTeklif, bosGizle: true }}
        {...(katalogAdimiKarti === null ? {} : { katalog: katalogAdimiKarti })}
        eylemler={[
          { ad: m.siradaModelSec.replace(/\s*[→↑]\s*$/, ''), alt: m.siradaAltModeller, hedef: 'k-modeller' },
          ...(veri.tur === null || veri.tur.href === undefined || turTum === null || veri.tur.seriSayisi - 1 <= otekiSeriler.length ? [] : [{ ad: turTum, alt: m.siradaAltTur, href: veri.tur.href }]),
        ]}
      />
      </div>
      </KatalogKipiSar>
    </SayfaKabi>
  )
}
