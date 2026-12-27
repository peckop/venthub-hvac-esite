import type { ReactElement, ReactNode } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { TermText } from '@/components/ds/content/TermText'
import { SeriesArticle } from '@/components/ds/family/SeriesArticle'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { SoundCompare } from '@/components/ds/product/SoundCompare'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { aileFarkSatirlari, aileKiyasSatirlari, aileModelleri, aileSesKartlari, aileVarsayilanEgri, seriKartiKisaMetni, seriMakaleSayilari } from '@/lib/katalog/sayfa/aile-gorunum'
import { aileMetni, ilkCumle } from '@/lib/katalog/sayfa/aile-icerik'
import { sesKartAltyazisi } from '@/lib/katalog/sayfa/aile-ses-altyazi'
import { alanAdi } from '@/lib/katalog/sayfa/teknik-gruplari'
import { aileSayfasi, type AileSayfasi } from '@/lib/katalog/sayfa/aile-sayfasi'
import { AILE_YUKLEYICILERI } from '@/lib/katalog/sayfa/aile-sayfasi-yukleyiciler'
import { seriEgriMetni, seriListeMetni, seriMetniDoldur, seriSayfaMetni, seriUstMetni } from '@/lib/katalog/sayfa/seri-sayfasi-metin'
import { turBulucuMetni } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { terimListesi } from '@/lib/katalog/sayfa/terimler'
import { rotaAdresi } from '@/lib/rota'
import { AileSecimBolumu, AileSecimSaglayici, AileSerit, AileTablosu } from './aile-secim'
import { AileUst, type AileUstSeri } from './aile-ust'
import { BolumSutunu } from './bolum-sutunu'
import { agacVerisi, KategoriAgacli, type KategoriAgacVerisi } from './kategori-agacli'
import { SayfaKabi } from './liste-bolumleri'
import { belgeDizini, seriKatalogu } from '@/lib/belgeler/veri'
import { katalogAdimi } from '@/lib/katalog/sayfa/katalog-adimi'
import { katalogKipiModelleri, katalogSeriSayfalari } from '@/lib/katalog/sayfa/katalog-kipi'
import { katalogKipiHazirla, katalogKipiHazirMi, KatalogKipiSar } from './katalog-kipi-yuva'
import { YapisalVeri } from './yapisal-veri'
import { koleksiyonVerisi, konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { markasizAd } from './seri-govdesi'
import { SeriEgri, SeriEgriEtiketi, SeriIhtiyacSaglayici } from './seri-ihtiyac'
import { SeriAksesuarlari, SeriSss } from './seri-kayit-bolumleri'
import { SeriModelListesi } from './seri-model-listesi'
import { SeriOlcu } from './seri-olcu'
import { SeriSirada } from './seri-sirada'

/**
 * Seri ailesi (üst aile) sayfası gövdesi (TSR-203, şartname AL-1…AL-52, URN-312; prototip `templates/aile/Aile.dc.html` aile kipi). `aileSayfa` rota türü
 * (`katalog_ust_aile`, en az iki serili aile) bu gövdeyi çizer; sayfa dosyası tek çağrıyla alır (`aileGovdesiVarsa`): tür aile değilse ya da aile okunamıyorsa
 * `null`, çağıran genel gövdeye düşer.
 *
 * Sıra (prototip, ölçüyle doğrulandı, B-7): konum + bölüm şeridi · kapak · Modeller · Ürünler (seri makaleleri) · Fark · Ses · Fan performansı · Ölçüler ·
 * Aksesuarlar · Serileri kıyasla · SSS · Sırada ne var? (en sonda "Kanal Tipi Fanlar: öteki seriler"). Seri sayfasıyla ortak bölümler seri
 * sayfasının bileşenleridir (yeniden yazılmadı). KURAL: verisi olmayan bölüm HİÇ çizilmez (seri sayfasındaki "—" yer tutucu aile sayfasında yoktur): ailenin
 * `icerik`i (`katalog_ust_aile.icerik`) yoksa iddia, seri makaleleri, kaynak, SSS, fan performansı ve katalog modu çıkmaz. Okuma hatası fırlatılır (sayfa
 * önbelleğe girmez).
 */

export interface AileGovdesiGirdisi {
  dil: Dil
  slug: string
  adres: string
  /** Sayfa çözümünün türü (`cozum.tur`); yalnız `aileSayfa` bu gövdeyi çizer. */
  tur: string
}

export async function aileGovdesiVarsa({ dil, slug, adres, tur }: AileGovdesiGirdisi): Promise<ReactElement | null> {
  if (tur !== 'aileSayfa') return null
  const [veri, agac] = await Promise.all([aileSayfasi(slug, adres, dil, AILE_YUKLEYICILERI), agacVerisi(dil, adres)])
  // Aile kipi en az iki seri ister (tek serili aile seri kipine düşer, SR-31); okunamayan aile genel gövdede kalır.
  if (veri === null || veri.seriler.length < 2) return null
  // Katalog modu (URN-324, KM-1): zemin görselleri hazır değilse düğme çizilmez.
  const katalogHazir = veri.icerik?.katalogModu != null && veri.katalogDosyasi !== undefined && (await katalogKipiHazirMi(veri.katalogDosyasi, dil))
  return <AileGovdesi dil={dil} veri={veri} agac={agac} katalogHazir={katalogHazir} />
}

/** Bölüm kabı: verisi olan bölümün başlığı ve gövdesi; veri yoksa çağıran bu kabı hiç çağırmaz. */
function Bolum({ id, baslik, etiket, alt, children, baslikGovdede = false }: { id: string; baslik: string; etiket?: string; alt?: ReactNode; children: ReactNode; baslikGovdede?: boolean }) {
  return (
    <section id={id} data-bolum="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', scrollMarginTop: 'var(--capa-pay)' }}>
      {baslikGovdede ? null : <SectionHeading baslik={baslik} {...(etiket === undefined ? {} : { etiket })} {...(alt === undefined ? {} : { alt })} />}
      {children}
    </section>
  )
}

export function AileGovdesi({ dil, veri, agac = null, katalogHazir = false }: { dil: Dil; veri: AileSayfasi; agac?: KategoriAgacVerisi | null; katalogHazir?: boolean }) {
  const m = seriSayfaMetni(dil)
  const s = sozluk(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const terimler = terimListesi(dil, s['ds.rehberde-oku'])
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const icerik = veri.icerik
  const markaAdi = veri.marka?.ad
  const doldur = seriMetniDoldur
  const detay = veri.detay
  const seriAdlari = veri.seriler.map((x) => markasizAd(x.kisaAd ?? x.ad, markaAdi))

  // ---- kırıntı, şerit ----
  const kategoriKonum = detay[0]?.kategoriler ?? []
  const konum = [{ ad: m.anasayfa, href: `/${dil}` }, { ad: m.urunler, ...urunlerBag }, ...kategoriKonum, { ad: veri.ad }]
  const geriKategori = [...kategoriKonum].reverse().find((o) => o.href !== undefined)
  const geri = geriKategori === undefined ? { ad: m.urunler, ...urunlerBag } : geriKategori

  // ---- veri kapıları ----
  // URN-377/A2: fan eğrisi kademe adı veriden değil sıradan ("1. hız"; prototip Aile.dc.html:114).
  const hizAdi = (n: number): string => doldur(s['ds.n-hiz'], { n: String(n) })
  const { modeller, sutunlar, suzgecler } = aileModelleri(detay, { hiz: hizAdi, seri: s['t.seri'], cap: `${alanAdi('cap', dil) ?? s['t.cap']} (mm)` /* prototip: "Kanal çapı / ağız (mm)" (URN-370) */, koruma: s['js.Koruma sınıfı'], motor: s['t.motor-3'] }, seriAdlari)
  // URN-357: bölüm yalnız en az bir serinin özet METNİ varken çizilir (eleme sonrası yalnız `sinir` kalan aile, örn. MPC, başlık altında boş kart dizisi vermez).
  const ozetVar = icerik !== null && Object.values(icerik.ozet).some((o) => o.metin !== null && o.metin !== undefined)
  const farkSatirlari = aileFarkSatirlari(detay, { cap: s['kol.cap'], debi: s['ds.en-cok-debi'], ses: s['t.ses'], motor: s['t.motor-3'] }, dil)
  const kiyasSatirlari = aileKiyasSatirlari(detay, { modeller: s['t.modeller'], sutun: (kod) => s[`kol.${kod}`] }, dil)
  // Kart başlığındaki ölçüm mesafesi kademe satırından gelir (URN-341); mesafe bilinmiyorsa yalnız çap yazılır. "3 m, serbest alan" yalnız katalog kaynağı doğrulanmış serilerden oluşan 3 m kartta yazılır.
  const sesKartlari = aileSesKartlari(detay, seriAdlari, dil, (cap, mesafe, siralar) => sesKartAltyazisi(s, dil, cap, mesafe, siralar.map((i) => veri.seriler[i]?.kod ?? '')))
  const egri = icerik === null ? null : aileVarsayilanEgri(detay, hizAdi)
  const sesDizin = veri.seriler.map((x) => x.sesMin)
  // Ölçüler ve Aksesuarlar varsayılan serisi (AL-42): ölçü verisi olan en sessiz seri; yoksa ilk.
  const varsayilanSeri = (() => {
    const adaylar = detay.map((d, i) => ({ i, olcu: d.olcu !== null || d.kayit?.aksesuar != null, ses: sesDizin[i] ?? null })).filter((x) => x.olcu)
    if (adaylar.length === 0) return 0
    return adaylar.reduce((en, x) => ((x.ses ?? Infinity) < (en.ses ?? Infinity) ? x : en)).i
  })()
  const olcuYoksa = detay.flatMap((d, i) => (d.olcu === null ? [i] : []))
  const aksesuarYoksa = detay.flatMap((d, i) => (d.kayit?.aksesuar == null ? [i] : []))
  const olcuVar = detay.some((d) => d.olcu !== null)
  const aksesuarVar = detay.some((d) => d.kayit?.aksesuar != null)
  const sssVar = icerik !== null && icerik.sss.length > 0
  const katalogVar = icerik?.katalogModu != null
  // Katalog modu (URN-324): düğme yalnız içerikte katalog modu varken ve zemin hazırken çizilir; havuz tüm alt serilerin modelleridir.
  const katalogYuvasi = katalogKipiHazirla({ dil, katalog: veri.katalogDosyasi ?? '', hazir: katalogHazir && katalogVar, baslik: aileMetni(icerik?.katalogModu?.baslik, dil) ?? undefined, modeller: katalogKipiModelleri(modeller, sutunlar), seriSecimi: katalogSeriSayfalari(icerik?.katalogModu, veri.seriler.map((x) => x.kod)) })
  // Sayfa sonu katalog adımı (URN-352): mod varsa modu açar; yoksa alt serilerden ilkinin katalog PDF'ini indirir; ikisi de yoksa adım çizilmez.
  const aileKatalogu = veri.seriler.map((x) => seriKatalogu(belgeDizini(), x.kod)).find((k) => k !== null) ?? null
  const katalogAdimiKarti = katalogAdimi(katalogYuvasi !== null, aileKatalogu, { ac: m.siradaKatalogAc, indir: m.siradaKatalogIndir, alt: m.siradaAltKatalog })

  // ---- kapak ----
  const kapakEtiketi = doldur(s['ds.aile-etiket'], { ad: veri.ad, n: String(veri.seriler.length) })
  const fotolar = veri.kapak.kucukler.map((k) => ({ src: k.src, ad: k.ad, alt: k.alt }))
  const anaIndis = veri.kapak.foto === undefined ? -1 : fotolar.findIndex((f) => f.src === veri.kapak.foto)
  const hucre = (e: string, v: string | null, birim: string): Array<{ e: string; v: string }> => (v === null ? [] : [{ e, v: `${v}${birim}` }])
  const sayaclar = [
    ...hucre(m.enDusukSes, veri.ozet.ses, ' dB(A)'),
    ...(veri.ozet.cap === null ? [] : [{ e: m.capAdi, v: veri.ozet.cap }]),
    ...hucre(m.enYuksekDebi, veri.ozet.debi, ' m³/h'),
    ...hucre(m.enYuksekBasinc, veri.ozet.basinc, ' Pa'),
  ]
  // B-8: kapak seri kartı makale varsa `#seri-<kod>` çapasına, yoksa doğrudan seri sayfasına gider (ölü çapa yok).
  const kapakSeriler: AileUstSeri[] = veri.seriler.map((x, i) => {
    const d = detay[i]
    return { ad: seriAdlari[i] ?? x.ad, kisa: d === undefined ? null : seriKartiKisaMetni(d, dil), href: ozetVar ? `#seri-${x.kod}` : x.adres, ...(x.foto === undefined ? {} : { foto: { src: x.foto } }) }
  })

  const bolumler = [
    { id: 'k-modeller', ad: m.modeller },
    ...(olcuVar ? [{ id: 'k-olculer', ad: m.olculer }] : []),
    ...(aksesuarVar ? [{ id: 'k-aksesuar', ad: m.aksesuarlar }] : []),
    { id: 'k-serikiyas', ad: s['ds.seri-kiyas'] },
    ...(ozetVar ? [{ id: 'k-ozet', ad: s['t.seriler'] }] : []),
    ...(farkSatirlari.length > 0 ? [{ id: 'k-fark', ad: s['t.seriler-arasindaki-fark'] }] : []),
    ...(sesKartlari.length > 0 ? [{ id: 'k-ses', ad: m.ses }] : []),
    ...(egri === null ? [] : [{ id: 'k-performans', ad: m.performans }]),
    ...(sssVar ? [{ id: 'k-sss', ad: s['t.sss'] }] : []),
  ]

  // ---- seri kolonları (iki tablo) ----
  const kolonlar = veri.seriler.map((x, i) => ({ ...(markaAdi === undefined ? {} : { marka: markaAdi }), kisa: seriAdlari[i] ?? x.ad, tam: x.ad, href: x.adres }))

  // Kıyas tablosunun başlığı tek satır: marka üst satırı yok (prototip `serikiyas` kolonları yalnız `kisa` taşır; fark tablosu marka satırını korur).
  const kiyasKolonlari = kolonlar.map((k) => ({ kisa: k.kisa, tam: k.tam, href: k.href }))

  // ---- sırada ne var: türün öteki serileri (ailenin kendi serileri hariç) ----
  const aileAdresleri = new Set(veri.seriler.map((x) => x.adres))
  const tur = detay[0]?.tur ?? null
  const otekiSeriler = (tur?.otekiler ?? []).filter((o) => o.href === undefined || !aileAdresleri.has(o.href)).slice(0, 4)
  const turTum = tur === null ? null : doldur(m.siradaTurTum, { tur: tur.ad, n: tur.seriSayisi.toLocaleString(yerel) }).replace(/\s*[→↑]\s*$/, '')

  const olcuDugumleri = detay.map((d, i) =>
    d.olcu === null ? null : (
      <SeriOlcu
        key={veri.seriler[i]?.kod ?? i}
        olcu={d.olcu}
        dil={dil}
        adlar={Object.fromEntries(d.modeller.map((x) => [x.sku, x.ad]))}
        metin={{
          ipucu: s['ds.olcu-ipucu'] ?? '',
          harfSec: s['ds.olcu-harf-sec'] ?? '',
          harfler: s['ds.harfler'] ?? '',
          not: doldur(s['ds.olcu-birim'] ?? '', { b: d.olcu.birim }),
          veriYok: s['ds.veri-yok'] ?? '',
          secili: s['ds.secili'] ?? '',
          cizimAlt: m.olculer,
          konumYok: s['ds.olcu-konum-yok-2'] ?? '',
          cizimdeYok: s['ds.olcu-cizimde-yok'] ?? '',
        }}
      />
    ),
  )
  const aksesuarDugumleri = detay.map((d, i) => (d.kayit?.aksesuar == null ? null : <SeriAksesuarlari key={veri.seriler[i]?.kod ?? i} aksesuar={d.kayit.aksesuar} />))

  return (
    <SayfaKabi tur="aileSayfa" telefonBitisik>
      {/* URN-349: yapısal veri (cetvel §3.2, §4a): seri ailesi = CollectionPage + ItemList (seriler) + BreadcrumbList. */}
      <YapisalVeri
        dugumler={[
          koleksiyonVerisi({
            ad: veri.ad,
            adres: veri.adres,
            ...(veri.tanim === null ? {} : { aciklama: veri.tanim }),
            ...(markaAdi === undefined ? {} : { marka: markaAdi }),
            ogeler: veri.seriler.map((x) => ({ ad: x.ad, adres: x.adres })),
          }),
          konumYoluVerisi(konum, veri.adres),
        ]}
      />
      <AileSecimSaglayici varsayilan={varsayilanSeri}>
      <KatalogKipiSar yuva={katalogYuvasi}>
      <AileSerit ad={veri.ad} konum={konum} geri={geri} bolumler={bolumler} metin={seriUstMetni(dil)} yoksa={{ 'k-olculer': olcuYoksa, 'k-aksesuar': aksesuarYoksa }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
        <KategoriAgacli dil={dil} veri={agac}>
          <SeriIhtiyacSaglayici>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
              <AileUst
                dil={dil}
                etiket={markaAdi === undefined ? kapakEtiketi : `${markaAdi} · ${kapakEtiketi}`}
                ad={veri.ad}
                iddia={aileMetni(icerik?.iddia, dil)}
                tanim={veri.tanim}
                fotolar={fotolar}
                anaIndis={anaIndis}
                sayaclar={sayaclar}
                seriler={kapakSeriler}
                modellerDugmesi={`${m.modeller} ↓`}
                performansDugmesi={egri === null ? null : `${s['ds.fan-performansi']} ↓`}
                katalogDugmesi={katalogVar ? s['ds.katalog-modu'] : null}
                katalogKipi={katalogYuvasi?.dugme ?? null}
                terimler={terimler}
                metin={seriUstMetni(dil)}
              />
              <BolumSutunu>
                  <SeriModelListesi dil={dil} baslik={doldur(m.aileModelleri, { ad: veri.ad })} modeller={modeller} sutunlar={sutunlar.map((k) => s[`kol.${k}`])} suzgecler={suzgecler} metin={seriListeMetni(dil)} bulucuMetin={turBulucuMetni(dil)} donAdresi={urunler} />
                  {ozetVar ? (
                    <Bolum id="k-ozet" baslik={doldur(s['ds.aile-serileri'], { ad: veri.ad })}>
                      <div data-aile-seri-makaleleri="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-28)' /* prototip Aile.dc.html:24 gap:var(--bosluk-28); 24 idi, 1366'da kartlar arası −4 (URN-410) */ }}>
                        {veri.seriler.map((x, i) => {
                          const d = detay[i]
                          const o = icerik?.ozet[x.kod]
                          const tam = aileMetni(o?.metin, dil)
                          const metin = tam === null ? null : ilkCumle(tam)
                          return (
                            <SeriesArticle
                              key={x.kod}
                              id={`seri-${x.kod}`}
                              no={`${String(i + 1).padStart(2, '0')} / ${String(veri.seriler.length).padStart(2, '0')}`}
                              ad={seriAdlari[i] ?? x.ad}
                              {...(metin === null ? {} : { ozet: <TermText metin={metin} terimler={terimler} dil={dil === 'tr' ? 'TR' : 'EN'} as="span" /> })}
                              sayilar={d === undefined ? [] : seriMakaleSayilari(d, dil, { debi: s['kol.debi'], basinc: s['ds.basinc'], ses: s['t.ses'] })}
                              {...(x.foto === undefined ? {} : { foto: <MedyaImg src={x.foto} alt={x.fotoAlt} style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain', mixBlendMode: 'multiply' }} /> })}
                              ters={i % 2 === 1}
                              incele={{ etiket: doldur(s['ds.seri-incele'], { ad: seriAdlari[i] ?? x.ad }), href: x.adres }}
                            />
                          )
                        })}
                        {icerik?.kaynak == null ? null : <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{aileMetni(icerik.kaynak, dil)}</p>}
                      </div>
                    </Bolum>
                  ) : null}
                  {farkSatirlari.length === 0 ? null : (
                    <Bolum id="k-fark" baslik={doldur(s['ds.aile-fark'], { ad: veri.ad })} baslikGovdede>
                      {/* URN-410: prototip `fark` tablosu açılır satırın içinde (64 px "… ürünleri arasındaki fark · n ürün yan yana", açık gelir); başlığı tablo çizer, bölüm ikinci kez çizmez. */}
                      <AileTablosu
                        davranis={olcuVar || aksesuarVar ? 'sec' : 'ac'}
                        kolonlar={kolonlar}
                        satirlar={farkSatirlari}
                        baslik={doldur(s['ds.aile-fark'], { ad: veri.ad })}
                        altBaslik={doldur(s['ds.n-seri-yan-yana'], { n: String(veri.seriler.length) })}
                        {...(olcuVar || aksesuarVar ? { seciliEtiket: s['ds.secili'] } : {})}
                        dil={dil}
                      />
                    </Bolum>
                  )}
                  {sesKartlari.length === 0 ? null : (
                    <Bolum id="k-ses" etiket={m.ses} baslik={m.sesBaslik}>
                      {/* Prototip Aile.dc.html:29 `data-al-sesfark` margin-bottom:var(--bosluk-24): ses tablosu aile kipinde yok, boşluk bölümün altında kalır (URN-410, +24). */}
                      <SoundCompare kartlar={sesKartlari} style={{ marginBottom: 'var(--bosluk-24)' }} />
                    </Bolum>
                  )}
                  {egri === null ? null : (
                    <Bolum id="k-performans" baslik={m.performans} alt={<SeriEgriEtiketi varsayilanAd={egri.ad} />}>
                      <SeriEgri dil={dil} {...(egri.cap === undefined ? {} : { cap: egri.cap })} kademeler={egri.kademeler} metin={seriEgriMetni(dil)} gorunenSku={egri.sku} />
                    </Bolum>
                  )}
                  {/* URN-410: prototipte (Aile.dc.html:33) Ölçüler başlığı altında katalog kaynak satırı yok ("… kataloğu … s.19", 375'te +41,7); satır kaldırıldı. */}
                  {olcuVar ? <AileSecimBolumu id="k-olculer" baslik={m.olculer} dugumler={olcuDugumleri} /> : null}
                  {aksesuarVar ? <AileSecimBolumu id="k-aksesuar" baslik={m.aksesuarlar} dugumler={aksesuarDugumleri} alt={detay.map((d) => d.kayit?.aksesuar?.kaynak)} /> : null}
                  {kiyasSatirlari.length === 0 ? null : (
                    <Bolum id="k-serikiyas" baslik={s['ds.seri-kiyas']} alt={s['ds.seri-kiyas-not']}>
                      <AileTablosu davranis="sec" seciliEtiket={s['ds.secili']} kolonlar={kiyasKolonlari} satirlar={kiyasSatirlari} not={s['ds.seri-kiyas-not']} kartIci dil={dil} />
                    </Bolum>
                  )}
                  {sssVar && icerik !== null ? (
                    <Bolum id="k-sss" baslik={doldur(m.aileSss, { ad: veri.ad })} baslikGovdede>
                      <SeriSss baslik={doldur(m.aileSss, { ad: veri.ad })} sorular={icerik.sss.map((q) => ({ soru: dil === 'tr' ? q.s.tr : q.s.en, cevap: dil === 'tr' ? q.c.tr : q.c.en }))} dil={dil} />
                    </Bolum>
                  ) : null}
              </BolumSutunu>
            </div>
          </SeriIhtiyacSaglayici>
        </KategoriAgacli>
        {/* AL-46: "Sırada ne var?" (aile kipinde kartlar yok); en sonda "{tur}: öteki seriler". AL-50 "Seri · öteki ürünler" kartı yalnız seri kipindedir: burada çizilmez. */}
        <SeriSirada
          baslik={m.siradaBaslik}
          durum={doldur(m.siradaDurum, { ad: veri.ad })}
          basaDon={m.siradaBasaDon}
          satirBaslik={tur === null ? '' : doldur(m.siradaOteki, { tur: tur.ad })}
          satirlar={otekiSeriler
            .map((o) => ({
              ad: markasizAd(o.kisaAd ?? o.ad, markaAdi),
              alt: doldur(m.siradaNModel, { n: o.modelSayisi.toLocaleString(yerel) }),
              ...(o.foto === undefined ? {} : { foto: o.foto }),
              ...(o.href === undefined ? {} : { href: o.href }),
            }))
            .filter((o): o is typeof o & { href: string } => o.href !== undefined)}
          liste={{ ad: m.siradaListeyeGit, alt: m.siradaAltTeklif, bosGizle: true }}
          {...(katalogAdimiKarti === null ? {} : { katalog: katalogAdimiKarti })}
          eylemler={[
            { ad: m.siradaModelSec.replace(/\s*[→↑]\s*$/, ''), alt: m.siradaAltModeller, hedef: 'k-modeller' },
            ...(tur === null || tur.href === undefined || turTum === null || tur.seriSayisi - veri.seriler.length <= otekiSeriler.length ? [] : [{ ad: turTum, alt: m.siradaAltTur, href: tur.href }]),
          ]}
        />
      </div>
      </KatalogKipiSar>
      </AileSecimSaglayici>
    </SayfaKabi>
  )
}

