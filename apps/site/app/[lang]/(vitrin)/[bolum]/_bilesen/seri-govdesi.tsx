import type { ReactElement } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { seriSayfasi, type SeriSayfasi } from '@/lib/katalog/sayfa/seri-sayfasi'
import { seriKartMetni, seriListeMetni, seriMetniDoldur, seriSayfaMetni, seriUstMetni } from '@/lib/katalog/sayfa/seri-sayfasi-metin'
import { SERI_YUKLEYICILERI } from '@/lib/katalog/sayfa/seri-sayfasi-yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { SayfaKabi } from './liste-bolumleri'
import { SeriOteki } from './seri-oteki'
import { SeriModelListesi } from './seri-model-listesi'
import { SeriSirada } from './seri-sirada'
import { SeriUst } from './seri-ust'

/**
 * Seri sayfası gövdesi (TSR-150, şartname SR-1…SR-104'ün URUN payı, URN-221; prototip `templates/aile/Aile.dc.html` seri kipi). `aile` rota
 * türü (`katalog_aile`) bu gövdeyi çizer; sayfa dosyası tek çağrıyla alır (`seriGovdesiVarsa`): tür seri değilse `null`, çağıran genel gövdeye düşer.
 *
 * Sıra: konum + bölüm şeridi · kapak (marka logosu, ad, açıklama, 4 değer hücresi, "Modeller ↓") · Modeller (açık, süzgeç, teklif/kıyas) ·
 * [Bu ürün X serisinden] · Sırada ne var?. Katalogda karşılığı olmayan bölümler çizilmez (kesit, "hangisi bana göre", ölçü tablosu, aksesuar,
 * ayrıntılar, SSS, 3 hızlı ses tablosu, fan performansı: veri sahibi KATALOG; rapor). Okuma hatası fırlatılır (sayfa önbelleğe girmez);
 * seri çözümden sonra okunamazsa sessiz boş sayfa yerine başlık + "Ürünler" çıkışı (EK-1d).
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
  const s = sozluk(dil)
  const veri = await seriSayfasi(slug, adres, dil, SERI_YUKLEYICILERI, { cap: `${s['ds.kanal-capi']} (mm)`, koruma: s['js.Koruma sınıfı'] })
  if (veri === null) return <SeriBulunamadi dil={dil} />
  return <SeriGovdesi dil={dil} veri={veri} />
}

/** Seri okunamadığında: başlık (h1) + açıklama + "Ürünler" çıkış düğmesi. */
export function SeriBulunamadi({ dil }: { dil: Dil }) {
  const m = seriSayfaMetni(dil)
  const cikis = rotaAdresi('kok', 'urunler', dil)
  return (
    <SayfaKabi tur="aile">
      <PageTitle baslik={m.bulunamadiBaslik} alt={m.bulunamadi}>
        {cikis === null ? null : (
          <Button tur="cerceveli" href={cikis}>
            {m.urunler}
          </Button>
        )}
      </PageTitle>
    </SayfaKabi>
  )
}

/** Marka adı adın başındaysa çıkarılır (kapak marka logosunu ayrıca çizer; "Vortice Vortice Lineo ..." olmasın). */
export function markasizAd(ad: string, marka: string | undefined): string {
  if (marka === undefined) return ad
  const onek = `${marka} `
  return ad.toLocaleLowerCase('en-US').startsWith(onek.toLocaleLowerCase('en-US')) ? ad.slice(onek.length).trimStart() : ad
}

export function SeriGovdesi({ dil, veri }: { dil: Dil; veri: SeriSayfasi }) {
  const m = seriSayfaMetni(dil)
  const s = sozluk(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const marka = veri.marka?.ad
  const gorunenAd = markasizAd(veri.ad, marka)

  const kategoriKonum = veri.kategoriler
  const konum = [
    { ad: m.anasayfa, href: `/${dil}` },
    { ad: m.urunler, ...urunlerBag },
    ...kategoriKonum,
    ...(veri.ustAile === null ? [] : [veri.ustAile]),
    { ad: gorunenAd },
  ]
  const ustOge = [...(veri.ustAile === null ? [] : [veri.ustAile]), ...kategoriKonum].reverse().find((o) => o.href !== undefined)
  const geri = ustOge === undefined ? { ad: m.urunler, ...urunlerBag } : ustOge

  const hucre = (e: string, v: string | null, birim: string): { e: string; v: string | null } => ({ e, v: v === null ? null : `${v}${birim}` })
  const degerler = [
    hucre(m.enDusukSes, veri.ozet.ses, ' dB(A)'),
    { e: m.capAdi, v: veri.ozet.cap },
    hucre(m.enYuksekDebi, veri.ozet.debi, ' m³/h'),
    hucre(m.enYuksekBasinc, veri.ozet.basinc, ' Pa'),
  ]

  const ailedekiler = veri.ustAile === null || veri.ailedekiler.length === 0 ? null : veri.ailedekiler
  const bolumler = [
    { id: 'k-modeller', ad: m.modeller },
    ...(ailedekiler === null ? [] : [{ id: 'k-oteki', ad: seriMetniDoldur(m.ailedenBaslik, { ad: veri.ustAile?.ad ?? '' }) }]),
  ]

  const sutunlar = veri.sutunlar.map((kod) => s[`kol.${kod}`])
  const otekiSeriler = (veri.tur?.otekiler ?? []).slice(0, 4)
  const turTum = veri.tur === null ? null : seriMetniDoldur(m.siradaTurTum, { tur: veri.tur.ad, n: veri.tur.seriSayisi.toLocaleString(yerel) }).replace(/\s*[→↑]\s*$/, '')

  return (
    <SayfaKabi tur="aile">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
        <SeriUst
          dil={dil}
          ad={gorunenAd}
          {...(marka === undefined ? {} : { marka })}
          {...(veri.marka?.logo === undefined ? {} : { markaLogo: veri.marka.logo })}
          tanim={veri.tanim}
          {...(veri.kapakFoto === undefined ? {} : { kapakFoto: veri.kapakFoto })}
          kapakAlt={veri.ad}
          degerler={degerler}
          konum={konum}
          geri={geri}
          bolumler={bolumler}
          modellerDugmesi={`${m.modeller} ↓`}
          modellerHedefi="k-modeller"
          metin={seriUstMetni(dil)}
        />
        <SeriModelListesi
          dil={dil}
          baslik={seriMetniDoldur(m.aileModelleri, { ad: gorunenAd })}
          modeller={veri.modeller}
          sutunlar={sutunlar}
          suzgecler={veri.suzgecler}
          metin={seriListeMetni(dil)}
        />
        {ailedekiler === null ? null : <SeriOteki kartlar={ailedekiler} baslik={seriMetniDoldur(m.ailedenBaslik, { ad: veri.ustAile?.ad ?? '' })} dil={dil} metin={seriKartMetni(dil)} />}
      </div>
      <SeriSirada
        baslik={m.siradaBaslik}
        durum={seriMetniDoldur(m.siradaDurum, { ad: gorunenAd })}
        basaDon={m.siradaBasaDon}
        satirBaslik={veri.tur === null ? '' : seriMetniDoldur(m.siradaOteki, { tur: veri.tur.ad })}
        satirlar={otekiSeriler.map((o) => ({
          ad: o.kisaAd ?? o.ad,
          alt: seriMetniDoldur(m.siradaNModel, { n: o.modelSayisi.toLocaleString(yerel) }),
          ...(o.foto === undefined ? {} : { foto: o.foto }),
          ...(o.href === undefined ? {} : { href: o.href }),
        })).filter((o): o is typeof o & { href: string } => o.href !== undefined)}
        eylemler={[
          { ad: m.siradaModelSec.replace(/\s*[→↑]\s*$/, ''), alt: m.siradaAltModeller, hedef: 'k-modeller' },
          ...(veri.tur === null || veri.tur.href === undefined || turTum === null ? [] : [{ ad: turTum, alt: m.siradaAltTur, href: veri.tur.href }]),
        ]}
      />
    </SayfaKabi>
  )
}
