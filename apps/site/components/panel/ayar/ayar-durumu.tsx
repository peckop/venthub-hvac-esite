'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/ds/button/Button'
import { Card } from '@/components/ds/surface/Card'

import type { FirmaMetni } from './firma-metin'

/**
 * Ayar ekranı okuma hâlleri: `olculemedi` = okuma başarısız ("kayıt yok" DEĞİL) → hata kartı + "Yeniden dene"; `yetkisiz` = 42501 ya da belirteçte
 * kiracı yok → yetki metni, yeniden deneme yok. Boş kayıt bu bileşene gelmez (varsayılanlarla normal çizilir).
 */
export function AyarDurumu({
  durum,
  metin,
  sayfa,
  anahtarlar = { olculemedi: 'fb.okunamadi', yetkisiz: 'fb.yetkisiz' },
}: {
  durum: 'olculemedi' | 'yetkisiz'
  metin: FirmaMetni
  sayfa: string
  /** İleti anahtarları; verilmezse Firma bilgileri iletileri (Mağaza ekranları kendi iletilerini verir). */
  anahtarlar?: { olculemedi: string; yetkisiz: string }
}) {
  const router = useRouter()
  return (
    <main id="icerik" data-sayfa={sayfa} data-durum={durum} style={{ padding: 'var(--bosluk-16)' }}>
      <Card>
        <p role="alert" style={{ margin: 0 }}>
          {metin[anahtarlar[durum]]}
        </p>
        {durum === 'olculemedi' ? (
          <div>
            <Button tur="cerceveli" onClick={() => router.refresh()}>
              {metin['tx.tekrar']}
            </Button>
          </div>
        ) : null}
      </Card>
    </main>
  )
}
