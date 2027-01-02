'use client'

import { useContext, useEffect, useState } from 'react'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import { listeDeposu, type ListeKalemi } from '@/lib/teklif/liste-deposu'

/**
 * Hesabım ekranlarının tarayıcıdaki teklif listesine bağlantısı (TSR-199, HT-3, HT-6, HT-9). Liste yalnız bu tarayıcıdadır
 * (`vh-liste`, `lib/teklif/liste-deposu.ts`); sunucu onu göremez, bu yüzden sayı ve liste küçük istemci uçlarında çizilir, sayfanın
 * geri kalanı sunucuda kalır (kural 4). Sunucu ve ilk istemci çizimi "henüz okunmadı"dır (`null`): depo ancak bağlandıktan sonra
 * okunur (hidrasyon). Depo okunamazsa (depolama kapalı) liste boş sayılır, sayfa çökmez (`listeDeposu` hatayı yutar).
 */
export function useTeklifKalemleri(): readonly ListeKalemi[] | null {
  const [depo] = useState(() => listeDeposu())
  /* Kabuktaki liste paneli kendi depo örneğini kullanır; farklı örnekler aynı sekmede birbirine haber vermez. Panel listeyi değiştirince
     kabuğun `urunler` dizisi yenilenir: bu, depodan yeniden okuma işaretidir (yazımlar aynı localStorage'a gider). Sağlayıcı yoksa
     (test, kabuksuz çizim) yalnız kendi aboneliği çalışır. */
  const kabukUrunleri = useContext(KabukListeBaglam)?.urunler
  const [kalemler, setKalemler] = useState<readonly ListeKalemi[] | null>(null)

  useEffect(() => {
    const oku = () => setKalemler(depo.al())
    oku()
    return depo.abone(oku)
  }, [depo, kabukUrunleri])

  return kalemler
}

/** Listedeki ürün (kalem) sayısı; liste henüz okunmadıysa `yedek` (varsayılan hiçbir şey). */
export function TeklifSayisi({ yedek = null }: { yedek?: string | null }) {
  const kalemler = useTeklifKalemleri()
  return <>{kalemler === null ? yedek : String(kalemler.length)}</>
}
