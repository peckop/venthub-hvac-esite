import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { katalogIcerigiMetniDilden } from '../metin-dilden'
import { Bolum, SayfaBasligi, SayfaKabi } from '../ortak'
import { YaziVerisi } from './yazilar'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog içeriği › Bilgi Merkezi (URN-379; şartname sartname-panelkatalogicerik KI-1, KI-7; prototip KatalogIcerik.dc.html 14, 24): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS, yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Yazının "Göster" kutusu devre dışıdır ("Henüz açık değil"): görünürlüğü yazan kayıt yoktur. Durum satırı ("Kayıtlı" / "Kaydedilmemiş") yoktur.
 * Yazma ve düzenleme bu ekranda değildir (Yazı ekranı). Suspense yalnız veri bölümünü sarar (kural 5).
 */
export default async function BilgiMerkeziIcerigiSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const metin = katalogIcerigiMetniDilden(lang)

  return (
    <SayfaKabi>
      <SayfaBasligi baslik={metin['pn.rehberler'] ?? ''} alt={metin['kt.alt-rehberler'] ?? ''} metin={metin} />
      <Bolum kimlik="rehber" baslik={metin['kt.rehber'] ?? ''} alt={metin['kt.rehber-alt']}>
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
          <YaziVerisi supabase={supabase} dil={lang} metin={metin} />
        </Suspense>
      </Bolum>
    </SayfaKabi>
  )
}
