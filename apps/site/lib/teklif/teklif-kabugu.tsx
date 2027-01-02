'use client'

/**
 * Vitrin kabuğunu tarayıcıdaki teklif listesine bağlar (STS-40). Depo `lib/teklif/liste-deposu`, bağlanma noktası
 * `KabukListesiSaglayici`; burada yalnız ikisi birleştirilir. Talep panelde 3 adımda tamamlanır (STS-51, prototip 11-23);
 * gönderim kapalıyken (`lib/teklif/gonderim.ts`) panel Gönder'de uyarı verir ve talep gitmez.
 */
import { useEffect, useState, type ReactNode } from 'react'

import { KabukKiyasSaglayici, type KabukKiyasi } from '@/components/kabuk/kiyas-saglayici'
import { KabukListesiSaglayici, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import type { Dil } from '@/lib/dil'
import { ProjedenSilBaglam } from '@/lib/teklif/form/proje-sil-baglami'
import { ILLER } from '@/lib/teklif/form/veri'
import { adresiPaylas, listeAdresi } from '@/lib/teklif/paylasim'
import { kiyasDeposu, type KiyasKalemi } from '@/lib/teklif/kiyas-deposu'
import { kalemAdi, kalemAdresi, listeDeposu, type ListeKalemi, type Proje } from '@/lib/teklif/liste-deposu'

const sayfayaGit = (adres: string) => window.location.assign(adres)

/** O dilin sayfa adresleri; rota tablosu büyük olduğu için sunucuda çözülür, buraya düz metin gelir. */
export interface TeklifAdresleri {
  karsilastir: string
  /** Paylaşılan liste adresinin tabanı (`/tr/teklif-iste`); alıcı bu sayfada listeyi içe alır. Verilmezse "Listeyi paylaş" çizilmez. */
  teklifIste?: string
}

/** `gitAction` yalnız testte verilir (sunucu düzeni işlev geçiremez). */
export function TeklifKabugu({
  dil,
  adresler,
  children,
  gitAction = sayfayaGit,
}: {
  dil: Dil
  adresler: TeklifAdresleri
  children: ReactNode
  gitAction?: (adres: string) => void
}) {
  const [depo] = useState(() => listeDeposu())
  const [kiyasDepo] = useState(() => kiyasDeposu())
  /* Sunucu ve ilk istemci çizimi boş listedir; depo ancak tarayıcıda, bağlandıktan sonra okunur (hidrasyon). */
  const [kalemler, setKalemler] = useState<ListeKalemi[]>([])
  const [kiyasKalemleri, setKiyasKalemleri] = useState<KiyasKalemi[]>([])
  const [saklanan, setSaklanan] = useState<ListeKalemi[]>([])
  const [projeler, setProjeler] = useState<Proje[]>([])
  const [aktifProje, setAktifProje] = useState('')

  useEffect(() => {
    const oku = () => {
      setKalemler(depo.al())
      setSaklanan(depo.saklananlar())
      setProjeler(depo.projeler())
      setAktifProje(depo.aktifProje())
    }
    oku()
    return depo.abone(oku)
  }, [depo])

  useEffect(() => {
    const oku = () => setKiyasKalemleri(kiyasDepo.al())
    oku()
    return kiyasDepo.abone(oku)
  }, [kiyasDepo])

  const satira = (kalem: ListeKalemi) => ({
    sku: kalem.sku,
    ad: kalemAdi(kalem, dil),
    kod: kalem.sku,
    adet: kalem.adet,
    ...(kalem.foto ? { foto: kalem.foto } : {}),
  })

  /* Sepet sayfasında ürün adı gerçek ürün adresine bağlanır (STS-103); bilinmeyen kodun adresi yoktur. */
  const urunAdresi = (sku: string): string | undefined => {
    const kalem = kalemler.find((k) => k.sku === sku)
    return kalem ? kalemAdresi(kalem, dil) : undefined
  }

  const liste: KabukListesi = {
    urunler: kalemler.map(satira),
    saklananlar: saklanan.map(satira),
    onSakla: depo.sakla,
    onSaklaGeri: depo.saklaGeri,
    onSaklaSil: depo.saklaSil,
    iceAl: depo.iceAl,
    // Proje klasörleri (TL-18/19): her projenin ayrı listesi, "Genel liste" varsayılan.
    projeler,
    aktifProje,
    onProjeSec: depo.projeSec,
    onProjeEkle: (ad) => {
      depo.projeEkle(ad)
    },
    ...(adresler.teklifIste
      ? {
          onPaylas: async () => {
            const adres = listeAdresi(`${window.location.origin}${adresler.teklifIste}`, kalemler)
            if (!adres) return null
            return adresiPaylas(adres, {
              ...(typeof navigator.share === 'function' ? { share: (veri) => navigator.share(veri) } : {}),
              ...(navigator.clipboard ? { yaz: (metin) => navigator.clipboard.writeText(metin) } : {}),
            })
          },
        }
      : {}),
    /* Talep panelde 3 adımda tamamlanır (2. adım ve doğrulama çalışır); gönderim kapalıyken Gönder uyarı verir, `onGonder` çağrılmaz.
       GERÇEK UCA BAĞ (STS-79 PR-D) BEKLİYOR: istemci hazır (`lib/teklif/misafir-talep.ts`: `talepGonder` + `panelTalepGirdisi`) ama panelin
       `onGonder` sözleşmesi EŞZAMANLI (`string | null`); ağ cevabı beklenemez ve cevap gelmeden "Alındı + numara" göstermek yalan olur.
       Panel (QuotePanel.tsx, Tasarım) `Promise` dönüşünü desteklediğinde bu satır `talepGonder(supabaseTarayiciIstemcisi(), TALEP_GONDERIMI_ACIK, panelTalepGirdisi(bilgi, kalemler, kvkkOnay))`
       çağıran asenkron işleve çevrilir. Kapı iki yerde ayrıca denetlenir: burada (`gonderimKapali`) ve `talepGonder`in ilk satırında. */
    onGonder: () => null,
    /* SABİT true: panelin `onGonder`'i yukarıdaki nedenle hâlâ ölü (`() => null`). Şalter açılsa bile bu değer `!TALEP_GONDERIMI_ACIK`a bağlanmaz;
       yoksa panel "Gönder"e basılınca ne uyarı ne gönderim olur (ölü düğme). Panel bağı yapılınca bu satır `!TALEP_GONDERIMI_ACIK`a çevrilir. */
    gonderimKapali: true,
    ekle: depo.ekle,
    uzerineYaz: depo.uzerineYaz,
    onAdet: depo.adetYaz,
    onSil: depo.sil,
    onGeriKoy: depo.geriKoy,
    onTemizle: depo.temizle,
    onAc: (sku) => {
      const adres = urunAdresi(sku)
      if (adres) gitAction(adres)
    },
    urunAdresi,
    /* Şehir 2. adımda (Bilgiler) sorulur; liste teklif-iste sayfasıyla aynıdır (TL-41). */
    iller: [...ILLER],
  }

  /* Karşılaştır sayfası yayında (`/tr/karsilastir`, URN-270). `panelAdres` onun adresidir (sorgu "m=<sku>,<sku>"); yalnız sayfa sonu "Sırada ne var"
     bandının "Kıyasla (n)" eylemi bu adrese gider (model-sirada.tsx). Tepsideki "Kıyasla" sayfayı değiştirmez, kabuğun kıyas panelini açar (URN-327). */
  const kiyas: KabukKiyasi = {
    panelAdres: (skular) => `${adresler.karsilastir}?m=${skular.map(encodeURIComponent).join(',')}`,
    ogeler: kiyasKalemleri.map((kalem) => ({
      sku: kalem.sku,
      ad: kalemAdi(kalem, dil),
      ...(kalem.foto ? { foto: kalem.foto } : {}),
    })),
    cevir: kiyasDepo.cevir,
    temizle: kiyasDepo.temizle,
  }

  return (
    <KabukListesiSaglayici liste={liste}>
      <ProjedenSilBaglam.Provider value={depo.silProjede}>
        <KabukKiyasSaglayici kiyas={kiyas}>{children}</KabukKiyasSaglayici>
      </ProjedenSilBaglam.Provider>
    </KabukListesiSaglayici>
  )
}
