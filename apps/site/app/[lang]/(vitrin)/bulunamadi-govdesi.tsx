'use client'

import { useParams, usePathname, useRouter } from 'next/navigation'
import { dilCoz } from '@/lib/dil'
import { useContext, useEffect } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Chip } from '@/components/ds/surface/Chip'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { BOLUMLER } from '@/lib/rota/kural'

/**
 * 404 sayfasının gövdesi. Genel hâl prototip Durum.dc.html `404` hâlidir (şartname ALT-370 DR-4..DR-10): "404 · {istenen adres}" satırı,
 * `tx.e_nf1`/`tx.e_nf2` başlık ve açıklama, üç çıkış (Aramayı kullanın · Ürün gruplarından gidin + grup çipleri · Teklif iste) tek kartta.
 * Prototipte olmayan dolu "Ana sayfaya dön" düğmesi çizilmez (OPS kararı, ALT-370: prototip esas; ana sayfaya üst çubuktaki logo götürür).
 * Model biçimli adres (`<slug>-p-<sku>`) dalı (prototip Urun.dc.html `sayfaYokM`, URN-303) AYNEN kalır.
 *
 * `not-found` dosyası parametre almaz; dil adresten (`useParams`) okunur, iki dilin kısa metin tablosu, bağlantı adresleri ve grup çipleri sunucuda
 * (`not-found.tsx`) seçilip geçirilir (tam sözlük istemciye gitmez, INV-YENI-SITE-SOZLUK-3). HTTP durumu 404 kalır (sayfa katmanı `notFound()`).
 */
export type BulunamadiMetin = Record<'tr' | 'en', Record<string, string>>
export interface BulunamadiGrup {
  id: string
  ad: string
  href: string
}
/** Dil başına çıkış adresleri ve modeli olan ürün grupları (sunucuda rota tablosundan ve menü verisinden). */
export interface BulunamadiYonler {
  urunler: string
  teklifIste: string
  gruplar: readonly BulunamadiGrup[]
}
export type BulunamadiYonleri = Record<'tr' | 'en', BulunamadiYonler>

export function BulunamadiGovdesi({ metin, yonler }: { metin: BulunamadiMetin; yonler: BulunamadiYonleri }) {
  const { lang } = useParams<{ lang?: string }>()
  const dil = dilCoz(lang ?? '')?.dil ?? 'tr'
  const m = metin[dil]
  const y = yonler[dil]
  const yol = usePathname()
  const yonlendirici = useRouter()
  // Sekme başlığı (prototip: "Bu adreste bir sayfa yok. | VentHub"). `not-found` dosyası parametre almaz, dil adresten okunur; bu yüzden başlık burada atanır
  // (sunucudaki varsayılan "VentHub" yalnız ilk HTML'de kalır; sayfa noindex, arama motoru başlığı kullanmaz).
  // URN-303 (prototip Urun.dc.html `sayfaYokM`): adres model biçimindeyse (`<slug>-p-<sku>`) ama model yoksa modele özel gövde. HTTP durumu 404 kalır:
  // gövdeyi değiştiren yalnız bu dosyadır, durumu `notFound()` verir (sayfa katmanı). Adres modelden ayrışmıyorsa genel 404.
  const sonParca = (yol ?? '').split('/').filter((p) => p !== '').pop() ?? ''
  const modelAdresi = modelAdresiniAyir(sonParca) !== null
  // Model adresinde başlık prototipteki gibi "Model bulunamadı | VentHub" (URN-303, Tasarım ölçümü 23 Aralık); öteki adreste genel başlık.
  const baslikBasi = (modelAdresi ? m['ds.model-yok-h1'] : m['tx.e_nf1']) ?? ''
  const marka = m['ds.genel-kapak-ust'] ?? 'VentHub'
  useEffect(() => {
    if (baslikBasi !== '') document.title = `${baslikBasi} | ${marka}`
  }, [baslikBasi, marka])
  const mobil = useContext(OlcuBaglam)
  const konum = [{ ad: m['tx.e_anasayfa'] ?? '', href: `/${dil}` }, { ad: m['ds.konum-404'] ?? '' }]
  const cikislar = [
    { no: '01', ad: m['js.Aramayı kullanın'], ne: m['ds.404-arama-ne'], ac: () => window.dispatchEvent(new Event('vh-arama-ac')) /* arama tek davranış: üst çubuk araması (SiteShell dinler) */ },
    { no: '02', ad: m['ds.404-gruplar-ad'], ne: m['ds.404-gruplar-ne'], ac: () => yonlendirici.push(y.urunler), cipler: y.gruplar },
    { no: '03', ad: m['t.teklif-iste'], ne: m['ds.404-teklif-ne'], ac: () => yonlendirici.push(y.teklifIste) },
  ]
  return (
    // Diğer metin sayfaları gibi sayfa kabında (yan boşluk, içerik genişliği sınırı, alt boşluk).
    // Kap, `liste-bolumleri.tsx` `SayfaKabi` ile aynıdır; o dosya sözlük/katalog metnine ulaştığı için bu istemci dosyasından içe alınmaz (INV-YENI-SITE-SOZLUK-3).
    // ALT-461: telefonda alt boşluk yok. Ölçü (next dev, 375): bölüm altı 575, ana alan altı 593 (= `--space-block` 18 px telefon değeri), altbilgi üstü 625;
    // kabul ölçümündeki "altbilgi üstü +18 px" bu 18 px'tir (altbilgi kendi 32 px üst boşluğunu zaten taşır). Masaüstü (md ve üstü) aynı kalır.
    <main id="icerik" data-tur="bulunamadi" className="w-full px-bosluk-16 pb-0 md:px-page md:pb-block" style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div data-sayfa="bulunamadi" lang={dil} className="mx-auto flex w-full max-w-icerik flex-col gap-bosluk-20">
        {modelAdresi ? (
          <>
            {/* URN-352 A26: prototip `Urun.dc.html` `sayfaYok`: kırıntı şeridi YOK, doğrudan PageTitle (h1 y177, sitede şerit yüzünden y225 idi). */}
            <PageTitle mobil={mobil} baslik={m['ds.model-yok-h1'] ?? ''} />
            <div data-sayfa-yok="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', alignItems: 'flex-start' }}>
              <VerdictBox hal="bilgi" etiket={m['ds.sayfa-yok-b'] ?? ''} dil={dil === 'tr' ? 'TR' : 'EN'}>
                <span>{m['ds.model-yok']}</span>
              </VerdictBox>
              <Button tur="cerceveli" href={`/${dil}/${BOLUMLER.urunler[dil]}`}>{m['t.urunler']}</Button>
            </div>
          </>
        ) : (
          <>
            {/* Kırıntı şeridi MetinUst ile aynı yerleşimde (kabuğun --kapak-ust boşluğu şeridin altına düşer); gövde prototipteki gibi ortalı dar sütun. */}
            {/* Telefonda şerit hiçbir şey çizmez (geri bağlantısı yok); boş kap kendi negatif boşluğu ve kabın 20 px aralığıyla "404 ·" satırını prototipten 9 px aşağı itiyordu (kabul ölçümü 375, 23 Aralık). */}
            {mobil ? null : (
              <div style={{ marginTop: 'calc(-1 * var(--kapak-ust))' }}>
                <SectionRail mobil={mobil} metin={m} konum={konum} bolumler={[]} />
              </div>
            )}
            <section data-sayfa-yok-genel="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', maxWidth: 'var(--sayfa-form)', margin: '0 auto', width: '100%' }}>
              <span data-adres="" style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.12em', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--brand-cyan-ink))', overflowWrap: 'anywhere' }}>
                404 · {yol !== null && yol !== '' ? yol : `/${dil}/…`}
              </span>
              <PageTitle mobil={mobil} baslik={m['tx.e_nf1'] ?? ''} alt={m['tx.e_nf2']} />
              <div data-cikislar="" style={{ display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--bosluk-16)', overflow: 'hidden' }}>
                {cikislar.map((c) => (
                  <div key={c.no} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-14) var(--bosluk-18)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                    <ChoiceRow tur="eylem" no={c.no} baslik={c.ad ?? ''} alt={c.ne} onClick={c.ac} /* 404 adım düğmesi: prototipte x-import style'ı uygulanmıyor (kenar, dolgu 8×14, kart zemini kalır): 60 px, 22 Aralık ölçümü */ />
                    {c.cipler !== undefined && c.cipler.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', paddingLeft: 'var(--bosluk-48)' }}>
                        {c.cipler.map((g) => (
                          <Chip key={g.id} href={g.href}>{g.ad}</Chip>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
