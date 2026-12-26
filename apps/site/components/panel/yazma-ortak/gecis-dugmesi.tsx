'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Panel } from '@/components/ds/surface/Panel'
import type { GecisSecenegi } from '@/lib/panel/yazma-ortak/gecis'
import { nedenDogrula } from '@/lib/panel/yazma-ortak/neden'
import type { IslemSonucu, YazmaHatasi } from '@/lib/panel/yazma-ortak/yazma-tipleri'

import { NedenAlani } from './neden-alani'

/**
 * Durum geçişi düğme grubu + onay penceresi (sipariş, iade ve benzeri ekranların ortak parçası).
 *
 * - `acik: false` düğme devre dışıdır ve `title` = `metin['henuz-acik']`.
 * - Açık düğme onay penceresini açar; neden `NedenAlani` ile alınır (`nedenZorunlu`). Onayda `onay(hedef, neden)` çağrılır.
 * - `ok: false` dönerse hata kodu `metin['hata-<kod>']` ile PENCEREDE gösterilir (`kayit-yapilamadi` → `hata-kayit`); pencere kapanmaz,
 *   girdi korunur, yeniden denenebilir. Bekleme sırasında düğmeler devre dışıdır ve çift tıklama tek çağrıdır. Başarıda pencere kapanır.
 * - Metinler ekranın çözdüğü sözlükten gelir (`sy.` öneki atılmış): `henuz-acik`, `onayla`, `vazgec`, `hata-*` ve `NedenAlani` anahtarları.
 *
 * Neden: `OnayPenceresi` olay tabanlıdır ('vh-onay-sor'), evet'te kendini kapatır ve hata gösteremez; bu yüzden aynı DS `Panel` doğrudan kullanılır.
 */
export interface GecisDugmesiProps<T extends string> {
  secenekler: readonly GecisSecenegi<T>[]
  /** Hedef durumun görünen adı (düğme ve pencere başlığı); ekran sözlükten çözer. */
  etiket: (hedef: T) => string
  nedenZorunlu: boolean
  onay: (hedef: T, neden: string | null) => Promise<IslemSonucu>
  metin: Record<string, string>
  mobil?: boolean
  /**
   * Verilirse ve hata `eski` (kayıt başkasınca değişti) ise pencerenin ana düğmesi "Yenile" (`metin['yenile']`) olur: `yenile()` listeyi tazeler, hata silinir,
   * yazılan neden KORUNUR; tazelenen kayıtla aynı pencerede yeniden onaylanır.
   */
  yenile?: () => void
}

/** Hata kodu → metin anahtarı (`hata-` öneki; sözlükte kısa ad `hata-kayit`). */
export function hataAnahtari(kod: YazmaHatasi['kod']): string {
  return kod === 'kayit-yapilamadi' ? 'hata-kayit' : `hata-${kod}`
}

export function GecisDugmesi<T extends string>({ secenekler, etiket, nedenZorunlu, onay, metin, mobil = false, yenile }: GecisDugmesiProps<T>) {
  const [hedef, setHedef] = useState<T | null>(null)
  const [neden, setNeden] = useState('')
  const [nedenHata, setNedenHata] = useState<'zorunlu' | 'gecersiz' | null>(null)
  const [hata, setHata] = useState<YazmaHatasi | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  // Çift tıklamanın ikinci çağrısı state güncellenmeden gelir; eşzamanlı koruma ref ile.
  const surer = useRef(false)

  // Hedef kaybı: pencere açıkken kayıt yenilenir ve seçilen geçiş artık açık seçenekler arasında değilse (ör. kayıt
  // başka yerde sonlandı) pencere kapanır; yoksa kullanıcı artık yapılamayan bir geçişi onaylatmaya çalışırdı.
  // Yazma sürerken (bekliyor) dokunulmaz: sonuç gelince normal akış kapatır.
  const hedefGecerli = hedef !== null && secenekler.some((s) => s.hedef === hedef && s.acik)
  useEffect(() => {
    if (hedef !== null && !hedefGecerli && !surer.current) setHedef(null)
  }, [hedef, hedefGecerli])

  const ac = (h: T) => {
    setNeden('')
    setNedenHata(null)
    setHata(null)
    setHedef(h)
  }
  const kapat = () => {
    if (surer.current) return
    setHedef(null)
  }
  const onayla = async () => {
    if (hedef === null || surer.current) return
    const dogru = nedenDogrula(neden, { zorunlu: nedenZorunlu })
    if (!dogru.ok) {
      setNedenHata(dogru.hata)
      return
    }
    surer.current = true
    setBekliyor(true)
    setNedenHata(null)
    setHata(null)
    try {
      const sonuc = await onay(hedef, dogru.neden)
      if (sonuc.ok) {
        setHedef(null)
      } else {
        setHata(sonuc.hata)
        if (sonuc.hata.kod === 'dogrulama') setNedenHata(sonuc.hata.alanlar['neden'] ?? null)
      }
    } catch {
      // Eylem fırlatmamalı; fırlatırsa ağ hatası sayılır (girdi korunur, yeniden denenir). Ayrıntı gösterilmez.
      setHata({ kod: 'ag' })
    } finally {
      // Başarıda da sıfırlanır: bileşen sökülmezse (pencere kapanır, düğmeler yerinde kalır) düğmeler kilitli kalmasın.
      surer.current = false
      setBekliyor(false)
    }
  }

  return (
    <>
      <div role="group" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        {secenekler.map((s) => (
          <Button key={s.hedef} tur="cerceveli" disabled={!s.acik || bekliyor} title={s.acik ? undefined : metin['henuz-acik']} onClick={() => ac(s.hedef)}>
            {etiket(s.hedef)}
          </Button>
        ))}
      </div>
      <Panel
        acik={hedef !== null}
        mobil={mobil}
        genislik={440}
        sorma
        onKapat={kapat}
        baslik={hedef === null ? undefined : etiket(hedef)}
        hata={hata === null ? undefined : metin[hataAnahtari(hata.kod)]}
        eylemler={{
          ana:
            hata?.kod === 'eski' && yenile !== undefined
              ? { ad: metin['yenile'] ?? '', onClick: () => { setHata(null); yenile() }, disabled: bekliyor }
              : { ad: metin['onayla'] ?? '', onClick: () => void onayla(), disabled: bekliyor },
          ikincil: { ad: metin['vazgec'] ?? '', onClick: kapat },
        }}
      >
        <NedenAlani deger={neden} degistir={setNeden} zorunlu={nedenZorunlu} hata={nedenHata} metin={metin} />
      </Panel>
    </>
  )
}
