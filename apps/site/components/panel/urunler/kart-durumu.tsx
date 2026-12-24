'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/ds/button/Button'
import { Card } from '@/components/ds/surface/Card'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı okuma hâlleri (HL-3, HL-4): `olculemedi` = okuma başarısız (kayıt yok DEĞİL) → hata kartı + "Yeniden dene"; `yetkisiz` = RPC 42501 ya da
 * belirteçte kiracı yok → yetki metni, yeniden deneme düğmesi yok. Yarım bilgi çizilmez.
 */
export function KartDurumu({ durum, metin }: { durum: 'olculemedi' | 'yetkisiz'; metin: UrunKartiMetni }) {
  const router = useRouter()
  return (
    <main id="icerik" data-sayfa="urun-karti" data-durum={durum} style={{ padding: 'var(--bosluk-16)' }}>
      <Card>
        <p role="alert" style={{ margin: 0 }}>
          {metin[durum === 'olculemedi' ? 'pk.okunamadi' : 'pk.yetkisiz']}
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
