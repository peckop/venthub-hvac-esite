'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import type { KullaniciSonucu } from '@/lib/panel/kullanicilar/yazma'

/**
 * Tek kişinin rolünü değiştirme formu (STS-126). Yalnız DEĞİŞTİRİLEBİLİR satırlara çizilir (kendi satırı ve firma sahibi satırında hiç çizilmez; sunucu eylemi aynı
 * kuralı ayrıca uygular, düğmenin gizli olması yetki değildir). Düğme bekleme sırasında devre dışıdır, çift tıklama TEK çağrıdır (ref). Hatada seçim KORUNUR ve
 * yalnız hata KODUNA bağlı metin gösterilir; başarıda `router.refresh()` listeyi tazeler. `eylem` DI ile gelir (sayfa sunucu eylemini verir, test sahtesini verir).
 * Bu dosya `i18n` içe almaz: metin ekranın çözdüğü sözlükten prop olarak gelir.
 */
export interface HataMetinleri {
  readonly 'son-sahip': string
  readonly 'kendi-rol': string
  readonly sahip: string
  readonly yetkisiz: string
  readonly yok: string
  readonly ag: string
  readonly dogrulama: string
  readonly kayit: string
}

/** Hata kodu → görünen metin; bilinmeyen kod genel "kayıt yapılamadı"ya düşer. */
export function kullaniciHataMetni(kod: string, metin: HataMetinleri): string {
  switch (kod) {
    case 'son-sahip':
    case 'kendi-rol':
    case 'sahip':
    case 'yetkisiz':
    case 'yok':
    case 'ag':
    case 'dogrulama':
      return metin[kod]
    default:
      return metin.kayit
  }
}

export interface RolDegistirMetni {
  readonly baslik: string
  readonly kaydet: string
  readonly kaydedildi: string
  readonly hata: HataMetinleri
}

export interface RolDegistirProps {
  uyeId: string
  mevcutRol: string
  secenekler: readonly { deger: string; ad: string }[]
  metin: RolDegistirMetni
  /** Verilmezse (ölçüm yolu) düğme çizilir ama devre dışıdır. */
  eylem?: (uyeId: string, yeniRol: string) => Promise<KullaniciSonucu>
}

export function RolDegistir({ uyeId, mevcutRol, secenekler, metin, eylem }: RolDegistirProps) {
  const router = useRouter()
  const [secilen, setSecilen] = useState(mevcutRol)
  const [bekliyor, setBekliyor] = useState(false)
  const [hataKodu, setHataKodu] = useState<string | null>(null)
  const [basari, setBasari] = useState(false)
  // Çift tıklamanın ikinci çağrısı state güncellenmeden gelir; eşzamanlı koruma ref ile.
  const surer = useRef(false)

  const yaz = async () => {
    if (surer.current || eylem === undefined) return
    surer.current = true
    setBekliyor(true)
    setHataKodu(null)
    setBasari(false)
    try {
      const sonuc = await eylem(uyeId, secilen)
      if (sonuc.ok) {
        setBasari(true)
        router.refresh()
      } else {
        setHataKodu(sonuc.hata.kod)
      }
    } catch {
      // Eylem fırlatmamalı; fırlatırsa ağ hatası sayılır (seçim korunur). Ayrıntı gösterilmez.
      setHataKodu('ag')
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SelectField
        baslik={metin.baslik}
        secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))}
        secili={secilen}
        onSec={(deger) => {
          setSecilen(deger)
          setBasari(false)
          setHataKodu(null)
        }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        <Button tur="ana" disabled={bekliyor || secilen === mevcutRol || eylem === undefined} onClick={() => void yaz()}>
          {metin.kaydet}
        </Button>
      </div>
      {hataKodu === null ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {kullaniciHataMetni(hataKodu, metin.hata)}
        </p>
      )}
      {basari ? (
        <p role="status" style={{ margin: 0 }}>
          {metin.kaydedildi}
        </p>
      ) : null}
    </div>
  )
}
