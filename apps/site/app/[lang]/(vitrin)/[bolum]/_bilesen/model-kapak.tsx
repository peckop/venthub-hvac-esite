'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { CompareButton } from '@/components/ds/button/CompareButton'
import { ProductCover } from '@/components/ds/cover/ProductCover'
import type { VariantPickerEksen } from '@/components/ds/product/VariantPicker'
import { useSatinAl } from '@/components/kabuk/satin-al-kaydi'
import { KiyasBaglam, ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { SectionRailBolum } from '@/components/ds/shell/SectionRail'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import type { TrustLineOge } from '@/components/ds/surface/TrustLine'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'

/**
 * Model sayfasının üst bölümü (TSR-150, MD-2..25): konum + bölüm sekmeleri (`SectionRail`) ve ürün kapağı (`ProductCover`). İstemci ucu:
 * ölçü (telefon / masaüstü), adet, çap seçimi ve kabuk bağlamları (teklif listesi, kıyas) istemci durumudur; veri sunucudan düz gelir.
 *
 * Satış bağlamı (SATIS, STS-43): "Teklif listesine ekle" kabuktaki liste bağlamına yazar (`ListeBaglam.ekle`: iki dilin adı ve adresi + foto),
 * listedeyken ikinci basış çıkarır (MD-18); adet ekleme anında listeye taşınır (MD-17). Kıyas kabuk bağlamından (`KiyasBaglam`, MD-20).
 * Satış kipi (fiyat, sepet, toplu alım) bu dilimde YOKTUR: sayfa teklif kipindedir (`kip="teklif"`).
 * WhatsApp numarası kiracı bilgisinden gelir (`wa`, yoksa güven satırında stok bağlantısı çizilmez; numara uydurulmaz, MD-22).
 */

export interface ModelKapagiProps {
  dil: 'tr' | 'en'
  sku: string
  ad: string
  seriAdi?: string
  marka?: { ad: string; logo?: string; href?: string }
  gorseller: string[]
  seriGorseli: boolean
  degerler: Array<{ ad: string; v: string; birim: string }>
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  /** Seri içi modeller (çap seçici). */
  komsular: ModelKomsusu[]
  cap?: number
  /** Kapaktaki çap çipi ("Ø 100 mm", MD-14); modelin çapı yoksa verilmez ve çip çizilmez. */
  capCipi?: string
  /** "Seçiminiz karşılıyor mu? ↓" bağlantısının kaydıracağı bölüm kimliği (MD-21, fan eğrisi); eğri yoksa verilmez ve düğme çizilmez. */
  egriBolumu?: string
  /** WhatsApp numarası (yalnız rakam); yoksa stok bağlantısı yok. */
  wa?: string
  konum: Array<{ ad: string; href?: string }>
  geri: { ad: string; href?: string }
  bolumler: SectionRailBolum[]
  metin: Record<string, string>
  /** Güven satırı sözcükleri (sözlükten, sunucuda doldurulmuş). `garanti`: süre doğrulanmadıysa "Garanti süresi: —" (MD-22). */
  guvenMetni: { garanti: string | null; stok: string; stokMesaji: string }
  urunKonusu: string
  /** Çap seçicisi etiketi ("Çap (mm)"). */
  capEtiketi: string
}

function eksenOlustur(komsular: ModelKomsusu[], capEtiketi: string): VariantPickerEksen | null {
  const capli = komsular.filter((k) => k.cap !== undefined)
  if (capli.length < 2) return null
  const sayac = new Map<number, number>()
  for (const k of capli) sayac.set(k.cap ?? 0, (sayac.get(k.cap ?? 0) ?? 0) + 1)
  return {
    id: 'cap',
    ad: capEtiketi,
    secenekler: capli.map((k) => {
      const cap = k.cap ?? 0
      // Aynı çapta birden çok model (125 ve 125 T) ayrışsın: kod yazılır.
      const ayni = (sayac.get(cap) ?? 0) > 1
      const ad = ayni ? `Ø${cap} · ${k.sku}` : `Ø${cap}`
      // Birim çapın hemen arkasında: "Ø100 mm · VRT-17143" (URN-288; eskiden "Ø100 · VRT-17143 mm", mm kodun arkasına düşüyordu).
      const liste = ayni ? `Ø${cap} mm · ${k.sku}` : `Ø${cap} mm`
      return { deger: k.sku, ad, liste, ...(k.debi === undefined ? {} : { ek: `${k.debi} m³/h` }) }
    }),
  }
}

export function ModelKapagi({ dil, sku, ad, seriAdi, marka, gorseller, seriGorseli, degerler, adlar, adresler, komsular, capCipi, egriBolumu, wa, konum, geri, bolumler, metin, guvenMetni, urunKonusu, capEtiketi }: ModelKapagiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  const router = useRouter()
  const [adet, setAdet] = React.useState(1)
  const listede = (liste?.adet(sku) ?? 0) > 0
  const foto = gorseller[0]
  const bilgi = { adlar, adresler, ...(foto === undefined ? {} : { foto }) }

  const onEkle = (n: number) => {
    if (liste === null) return
    if (listede) {
      liste.onSil?.(sku)
      return
    }
    liste.ekle?.({ sku, ...bilgi })
    if (n > 1) liste.onAdet(sku, n)
  }

  const eksen = eksenOlustur(komsular, capEtiketi)
  const secim = eksen === null ? undefined : { cap: sku }
  const onSecim = (s: Record<string, string>) => {
    const hedef = komsular.find((k) => k.sku === s['cap'])
    if (hedef?.href !== undefined && hedef.sku !== sku) router.push(hedef.href)
  }

  const guven: TrustLineOge[] = []
  if (wa !== undefined && wa !== '') guven.push({ tur: 'stok', metin: guvenMetni.stok, href: `https://wa.me/${wa}?text=${encodeURIComponent(guvenMetni.stokMesaji)}` })
  if (guvenMetni.garanti !== null) guven.push({ tur: 'garanti', metin: guvenMetni.garanti })

  const secimEtiketi = eksen?.secenekler.find((o) => o.deger === sku)?.ad
  /* Telefon satın alma çubuğunu kabuk çizer (TSR-105, #3177): sayfa yalnız ayarını kaydeder; kabuk alt sekmeyi kaldırır, alt bilgi
   * payını ve kıyas tepsisini çubuğun ölçülen yüksekliğine göre ayarlar. Masaüstünde kayıt yok. Her çizimde güncel ayar yazılır. */
  useSatinAl(
    mobil
      ? {
          kip: 'teklif',
          yerel: dil === 'tr' ? 'tr-TR' : 'en-GB',
          ...(eksen === null || secimEtiketi === undefined ? {} : { secimEtiketi, eksenler: [eksen], secim, onSecim }),
          degerler: degerler.map((d) => ({ e: d.ad, v: `${d.v} ${d.birim}`.trim() })),
          adet,
          onAdet: setAdet,
          listede,
          onEkle,
        }
      : null,
  )

  return (
    <>
      {/* MD-5 (prototip Urun.dc.html:23-24, SectionRail.tsx:42 "başka bir kutuya sarmaz"): yapışkan şerit kapağın değil sayfa sütununun kardeşi;
          kapsayıcısı sayfa kadar uzun olduğundan kapak geçilince de yerinde kalır (SR-15 / TSR-182 kalıbı). Şerit ile kapak arası eskisi gibi 14. */}
      <KabukSerit
        mobil={mobil}
        metin={metin}
        konum={konum}
        geri={geri}
        sayfaAdi={ad}
        bolumler={bolumler}
        style={{ marginBottom: 'calc(var(--bosluk-14) - var(--sayfa-ara))' }}
      />
      <ProductCover
        dil={dil === 'tr' ? 'TR' : 'EN'}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
        mobil={mobil}
        metin={metin}
        kip="teklif"
        ad={ad}
        kod={sku}
        {...(seriAdi === undefined ? {} : { altSatir: `${seriAdi} · ${sku}` })}
        {...(marka === undefined ? {} : { marka: marka.ad })}
        {...(marka?.logo === undefined ? {} : { markaLogo: marka.logo })}
        {...(marka?.href === undefined ? {} : { markaHref: marka.href })}
        gorseller={gorseller}
        seriGorseli={seriGorseli}
        degerler={degerler.map((d) => ({ ad: d.ad, v: d.v, birim: d.birim }))}
        {...(capCipi === undefined ? {} : { ozellikler: [capCipi] })}
        {...(egriBolumu === undefined ? {} : { onSecimKarsiliyor: () => document.getElementById(egriBolumu)?.scrollIntoView({ block: 'start' }) })}
        {...(eksen === null ? {} : { eksenler: [eksen], secim, onSecim })}
        adet={adet}
        onAdet={setAdet}
        listede={listede}
        onEkle={onEkle}
        {...(kiyas === null ? {} : { onKarsilastir: () => kiyas.cevir(sku, bilgi), karsilastirmada: kiyas.skular.includes(sku) })}
        {...(guven.length === 0 ? {} : { guven })}
        {...(wa === undefined || wa === '' ? {} : { iletisim: { metin: urunKonusu } })}
      />
      {mobil ? (
        <>
          {/* Telefonda kapak adet, ekle, çap ve kıyas yüzeylerini çizmez (ProductCover `!mobil`): çap, adet ve ekle alt çubukta, kıyas burada (MD-16/17/18/20/25). MD-20 (düğmenin kaldırılması) Ürün'ün PR'ında. */}
          {kiyas === null ? null : (
            <div style={{ display: 'flex', marginTop: 'var(--bosluk-14)' }}>
              <CompareButton boyut="etiket" yazili secili={kiyas.skular.includes(sku)} onClick={() => kiyas.cevir(sku, bilgi)} metin={metin} urunAd={ad} />
            </div>
          )}
        </>
      ) : null}
    </>
  )
}
