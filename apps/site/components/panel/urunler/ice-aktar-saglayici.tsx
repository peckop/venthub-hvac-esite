'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { HenuzDugmesi } from '@/components/panel/urunler/henuz-dugmesi'
import { IceAktarKutusu } from '@/components/panel/urunler/ice-aktar-kutusu'
import type { IceAktarBaglami, IceAktarBaglamOkuma } from '@/lib/panel/urunler/ice-aktar/baglam'
import type { MevcutModel } from '@/lib/panel/urunler/ice-aktar/onizleme'
import type { IceAktarDili } from '@/lib/panel/urunler/ice-aktar/tipler'
import type { YazimSatiri, YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'

/**
 * Ürünler "İçe aktar" bağlayıcısı (URN-408): sayfadaki TÜM İçe aktar düğmeleri (masaüstü başlık, telefon başlık satırı, "Başlangıç" kartı) TEK kutuyu açar.
 * Bağlam (mevcut modeller + damgaları, seri, tür, teknik alanlar) her ürün listesi görüntülemesinde DEĞİL, düğmeye basılınca sunucu eylemiyle (`baglamOku`) okunur:
 * bir liste görüntülemesine ~10 istek eklemez ve önizleme damgası kutu açıldığı anın damgasıdır (bayat damga `eski` çakışması üretmez). Okunamazsa ya da yetki yoksa
 * kutu AÇILMAZ ve panelin ortak "Henüz açık değil" bildirimi çıkar (düğme eski davranışına döner). Yazıcı (`onUygula`) sunucu eyleminin sarmalayıcısıdır; bu dosya veri çekmez.
 */

export interface IceAktarSaglayiciEylemleri {
  /** Sunucu eylemi: oturumdaki kiracının bağlamını okur; hata FIRLATMAZ, `yetkisiz` ya da `olculemedi` döner. */
  readonly baglamOku: () => Promise<IceAktarBaglamOkuma>
  readonly onUygula: (parca: readonly YazimSatiri[]) => Promise<YazimSonucu>
}

interface Baglam {
  readonly ac: () => void
  readonly yukleniyor: boolean
}

const IceAktarSozlesmesi = createContext<Baglam | null>(null)

export interface IceAktarSaglayiciProps {
  readonly eylemler: IceAktarSaglayiciEylemleri
  readonly dil: IceAktarDili
  readonly metin: Readonly<Record<string, string>>
  /** Kutu açılamadığında gösterilen "Henüz açık değil" metni. */
  readonly yazi: string
  readonly children: ReactNode
}

export function IceAktarSaglayici({ eylemler, dil, metin, yazi, children }: IceAktarSaglayiciProps) {
  const tost = useContext(ToastBaglam)
  const [baglam, setBaglam] = useState<IceAktarBaglami | null>(null)
  const [yukleniyor, setYukleniyor] = useState(false)
  const [acik, setAcik] = useState(false)
  // Çift tık: okuma sürerken ikinci basış yok sayılır (state güncellemesi yetişmeyebilir).
  const surer = useRef(false)

  const ac = useCallback(() => {
    if (surer.current) return
    surer.current = true
    setYukleniyor(true)
    void (async () => {
      let okuma: IceAktarBaglamOkuma
      try {
        okuma = await eylemler.baglamOku()
      } catch {
        okuma = { durum: 'olculemedi' }
      }
      surer.current = false
      setYukleniyor(false)
      if (okuma.durum === 'tamam') {
        setBaglam(okuma.baglam)
        setAcik(true)
      } else {
        tost?.goster({ metin: yazi })
      }
    })()
  }, [eylemler, tost, yazi])

  const mevcut = useMemo(() => new Map<string, MevcutModel>(baglam?.mevcut ?? []), [baglam])
  const deger = useMemo<Baglam>(() => ({ ac, yukleniyor }), [ac, yukleniyor])

  return (
    <IceAktarSozlesmesi.Provider value={deger}>
      {children}
      {baglam === null ? null : <IceAktarKutusu acik={acik} onKapat={() => setAcik(false)} dil={dil} metin={metin} mevcut={mevcut} seriler={baglam.seriler} turler={baglam.turler} teknik={baglam.teknik} onUygula={eylemler.onUygula} />}
    </IceAktarSozlesmesi.Provider>
  )
}

/** Sağlayıcı yoksa (ölçüm yolu) eski davranış: "Henüz açık değil" bildirimi. */
export function IceAktarDugmesi({ tur = 'cerceveli', yazi, children }: { tur?: 'cerceveli' | 'ana'; yazi: string; children: ReactNode }) {
  const baglam = useContext(IceAktarSozlesmesi)
  if (baglam === null) {
    return (
      <HenuzDugmesi tur={tur} yazi={yazi}>
        {children}
      </HenuzDugmesi>
    )
  }
  return (
    <Button tur={tur} onClick={baglam.ac} aria-busy={baglam.yukleniyor}>
      {children}
    </Button>
  )
}
