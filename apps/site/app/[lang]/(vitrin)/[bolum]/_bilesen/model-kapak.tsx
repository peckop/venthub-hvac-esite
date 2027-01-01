'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { ProductCover } from '@/components/ds/cover/ProductCover'
import { useSatinAl } from '@/components/kabuk/satin-al-kaydi'
import { KiyasBaglam, ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir, type SectionRailBolum } from '@/components/ds/shell/SectionRail'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import type { TrustLineOge } from '@/components/ds/surface/TrustLine'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'
import { mekanIziHam, mekanIziOku } from '@/lib/katalog/sayfa/mekan-izi'
import { seciciKur } from '@/lib/katalog/sayfa/model-secici'
import { markasizAd } from '@/lib/katalog/sayfa/grup-istemci'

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
  /** Kapakta "Seri görseli" etiketi ÇİZİLMEZ (URN-448, OPS hükmü: prototipte model sayfası kapağı etiketi çizmez; etiket kart ve satırlarda kalır). */
  gorseller: string[]
  /** `ek`: yalnız EN debi/basınç, ABD birimi parantezli ("(153 CFM)"; URN-396 (2), prototip Urun.dc.html `kapak.degerler` ekBirim). */
  degerler: Array<{ ad: string; v: string; birim: string; ek?: string }>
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
  guvenMetni: { garanti: string | null; stok: string; stokMesaji: string; /** WhatsApp numarası yokken stok sorusunun gideceği yer (iletişim sayfası konu formu, MD-22); numara uydurulmaz. */ stokYedekHref?: string }
  /** "Bize ulaşın" paneline giden hazır konu cümlesi (WhatsApp metni ve e-posta konusu; `ds.urun-hizli-iletisim`, sunucuda doldurulmuş). */
  urunKonusu: string
  /** Çap seçicisi etiketi ("Çap (mm)"). */
  capEtiketi: string
  /** İkinci eksen etiketi ("Motor"): çap + motor seçicisi (MD-16, MD-25). */
  motorEtiketi: string
  /** Masaüstü satır seçicinin sol etiketi ("Çap · Motor", prototip). */
  capMotorEtiketi: string
}

export function ModelKapagi({ dil, sku, ad, seriAdi, marka, gorseller, degerler, adlar, adresler, komsular, capCipi, egriBolumu, wa, konum, geri, bolumler, metin, guvenMetni, urunKonusu, capEtiketi, motorEtiketi, capMotorEtiketi }: ModelKapagiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  const router = useRouter()
  // EN model adı UnoPIM'den markayla gelir ("Vortice MPC ..."); kapak markayı (logo, ekran okuyucu metni, görsel alt metni) ayrıca başa koyar: iki kez yazılmasın.
  const kapakAdi = markasizAd(ad, marka?.ad)
  // Mekân izi (MD-4; prototip `KT.mekanIz`): ana sayfadan bir mekân seçilerek gelindiyse konumda "‹ mekân" (ana sayfaya, o mekân seçili). Sunucu çıktısında yok:
  // iz tarayıcı oturumundadır, hidrasyondan sonra okunur.
  const mekanHam = React.useSyncExternalStore(
    () => () => undefined,
    mekanIziHam,
    () => null,
  )
  const mekan = mekanHam === null ? null : mekanIziOku(dil)
  const konumMekanli = mekan === null || konum[0] === undefined ? konum : [konum[0], { ad: `\u2039 ${mekan.ad}`, href: `/${dil}?mekan=${encodeURIComponent(mekan.id)}` }, ...konum.slice(1)]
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

  // Çap + motor seçicisi (MD-16, MD-25): seri modelleri çap × motor bileşimleridir; motor bilgisi yoksa tek eksen (seçenek başına bir model).
  const secici = seciciKur(komsular, sku, { cap: capEtiketi, motor: motorEtiketi, capMotor: capMotorEtiketi })
  const eksen = secici === null ? null : secici.eksenler
  const secim = secici === null ? undefined : secici.secim
  const onSecim = (s: Record<string, string>, degisen: string) => {
    const hedefSku = secici?.hedef(s, degisen)
    const hedef = komsular.find((k) => k.sku === hedefSku)
    if (hedef?.href !== undefined && hedef.sku !== sku) router.push(hedef.href)
  }

  const guven: TrustLineOge[] = []
  if (wa !== undefined && wa !== '') guven.push({ tur: 'stok', metin: guvenMetni.stok, href: `https://wa.me/${wa}?text=${encodeURIComponent(guvenMetni.stokMesaji)}` })
  else if (guvenMetni.stokYedekHref !== undefined) guven.push({ tur: 'stok', metin: guvenMetni.stok, href: guvenMetni.stokYedekHref })
  if (guvenMetni.garanti !== null) guven.push({ tur: 'garanti', metin: guvenMetni.garanti })

  const secimEtiketi = secici?.etiket
  /* Telefon satın alma çubuğunu kabuk çizer (TSR-105, #3177): sayfa yalnız ayarını kaydeder; kabuk alt sekmeyi kaldırır, alt bilgi
   * payını ve kıyas tepsisini çubuğun ölçülen yüksekliğine göre ayarlar. Masaüstünde kayıt yok. Her çizimde güncel ayar yazılır. */
  useSatinAl(
    mobil
      ? {
          kip: 'teklif',
          yerel: dil === 'tr' ? 'tr-TR' : 'en-GB',
          ...(eksen === null || secimEtiketi === undefined || secimEtiketi === '' ? {} : { secimEtiketi, eksenler: eksen, secim, onSecim }),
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
        konum={konumMekanli}
        geri={geri}
        sayfaAdi={ad}
        bolumler={bolumler}
        style={{ marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: `calc(var(${mobil ? '--bosluk-10' : '--bosluk-20'}) - var(--sayfa-ara))` /* telefonda şerit→kapak 10 (prototip 375 ölçümü: şerit 84–129, kapak 139) */ /* kabuk --kapak-ust boşluğu şeridin altına düşer (GrupSerit/MetinUst kalıbı); kabul ölçümü 23 Aralık 1366: şerit y 176→156 (prototip 157), şerit→"MODEL" 116→122 */ }}
      />
      <ProductCover
        dil={dil === 'tr' ? 'TR' : 'EN'}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
        mobil={mobil}
        metin={metin}
        kip="teklif"
        ad={kapakAdi}
        kod={sku}
        {...(seriAdi === undefined ? {} : { altSatir: `${seriAdi} · ${sku}` })}
        {...(marka === undefined ? {} : { marka: marka.ad })}
        {...(marka?.logo === undefined ? {} : { markaLogo: marka.logo })}
        {...(marka?.href === undefined ? {} : { markaHref: marka.href })}
        gorseller={gorseller}
        degerler={degerler.map((d) => ({ ad: d.ad, v: d.v, birim: d.birim, ...(d.ek === undefined ? {} : { ek: d.ek }) }))}
        {...(capCipi === undefined ? {} : { ozellikler: [capCipi] })}
        {...(egriBolumu === undefined ? {} : { onSecimKarsiliyor: () => bolumeKaydir(egriBolumu) })}
        {...(eksen === null ? {} : { eksenler: eksen, secim, onSecim })}
        {...(secici?.satirEtiketi === undefined ? {} : { secimEtiketi: secici.satirEtiketi })}
        adet={adet}
        onAdet={setAdet}
        listede={listede}
        onEkle={onEkle}
        {...(kiyas === null ? {} : { onKarsilastir: () => kiyas.cevir(sku, bilgi), karsilastirmada: kiyas.skular.includes(sku) })}
        {...(guven.length === 0 ? {} : { guven })}
        iletisim={{ metin: urunKonusu }}
      />
    </>
  )
}
