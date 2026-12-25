import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { katalogIcerigiMetniDilden } from '../metin-dilden'
import { Bolum, SayfaBasligi, SayfaKabi } from '../ortak'
import { BolumlerBolumu, DuyuruBolumu, OneCikanBolumu, SekmeVerisi } from './bolumler'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog içeriği › Ana sayfa (URN-379; şartname sartname-panelkatalogicerik KI-1, KI-3..KI-6; prototip KatalogIcerik.dc.html 14, 18-23): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS, yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Yalnız Sekmeler gerçek okumadır (`uygulama_mahal`); Bölümler repo kaynağıdır (sitenin bölümleri), Duyuru ve açılış ile Öne çıkan seriler için canlıda tablo yoktur ve boş çizilir.
 * Anahtarlar, ↑ ↓ ve seçiciler devre dışıdır; durum satırı ("Kayıtlı" / "Kaydedilmemiş") yoktur. Suspense yalnız veri bölümünü sarar (kural 5).
 */
export default async function AnaSayfaIcerigiSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const metin = katalogIcerigiMetniDilden(lang)

  return (
    <SayfaKabi>
      <SayfaBasligi baslik={metin['pn.anasayfa'] ?? ''} alt={metin['kt.alt-anasayfa'] ?? ''} metin={metin} />
      <BolumlerBolumu metin={metin} />
      <DuyuruBolumu metin={metin} />
      <OneCikanBolumu metin={metin} />
      <Bolum kimlik="sekmeler" baslik={metin['kt.sekmeler'] ?? ''} alt={metin['kt.sekmeler-alt']}>
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={5} etiket={metin['pu.yukleniyor']} />}>
          <SekmeVerisi supabase={supabase} dil={lang} metin={metin} />
        </Suspense>
      </Bolum>
    </SayfaKabi>
  )
}
