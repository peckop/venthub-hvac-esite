'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { Panel } from '@/components/ds/surface/Panel'
import type { RolHatasi, RolSonucu } from '@/lib/panel/uyeler/rol-yazma'

/**
 * "Rolü kaydet" formu (yalnız firma sahibine çizilir; sunucu eylemi aynı şartı ayrıca denetler). Rol seçici + düğme; düğme bekleme sırasında devre dışıdır ve
 * çift tıklama TEK çağrıdır (eşzamanlı koruma ref ile). Hatada seçim KORUNUR ve anlaşılır metin gösterilir; başarıda `router.refresh()` listeyi tazeler.
 * Firma sahibi yetkisini düşürmek (`super_admin` → başka rol) ya da vermek (başka rol → `super_admin`) onay penceresi ister (DS `Panel`, kalıp `yazma-ortak/gecis-dugmesi.tsx`); hata pencerede görünür, pencere kapanmaz.
 * `eylem` DI ile gelir (sayfa sunucu eylemini verir, test sahtesini verir). Bu dosya `i18n` içe almaz: metin ekranın çözdüğü sözlükten prop olarak gelir.
 */
export interface RolFormuMetni {
  readonly baslik: string
  readonly kaydet: string
  readonly onayla: string
  readonly vazgec: string
  readonly onay: string
  /** Firma sahibi yetkisi VERİLİRKEN sorulan onay. */
  readonly 'onay-ver': string
  readonly kaydedildi: string
  readonly 'hata-son-sahip': string
  readonly 'hata-kendi-rol': string
  readonly 'hata-yetkisiz': string
  readonly 'hata-yok': string
  readonly 'hata-ag': string
  readonly 'hata-kayit': string
  readonly 'hata-dogrulama': string
}

export interface RolFormuProps {
  uyeId: string
  mevcutRol: string
  secenekler: readonly { deger: string; ad: string }[]
  metin: RolFormuMetni
  eylem: (uyeId: string, yeniRol: string) => Promise<RolSonucu>
  /** Panel (onay penceresi) mobil kipi; varsayılan masaüstü. */
  mobil?: boolean
  /** Rol seçicinin yanında, AYNI ızgarada çizilecek alan (prototip PanelSite.dc.html:140: rol seçici ve Neden yan yana). Yalnız yerleşimdir, işlev değildir. */
  yanAlan?: ReactNode
  /** "Rolü kaydet"in yanında, AYNI düğme satırında çizilecek düğme (prototip :142: Rolü kaydet ve Askıya al tek satırda). */
  yanDugme?: ReactNode
}

/** Hata kodu → görünen metin; sunucunun bilmediği/ilgisiz kodlar genel "kayıt yapılamadı"ya düşer. */
export function rolHataMetni(hata: RolHatasi, metin: RolFormuMetni): string {
  switch (hata.kod) {
    case 'son-sahip':
      return metin['hata-son-sahip']
    case 'kendi-rol':
      return metin['hata-kendi-rol']
    case 'yetkisiz':
      return metin['hata-yetkisiz']
    case 'yok':
      return metin['hata-yok']
    case 'ag':
      return metin['hata-ag']
    case 'dogrulama':
      return metin['hata-dogrulama']
    default:
      return metin['hata-kayit']
  }
}

/** Onay isteyen geçiş: firma sahibi yetkisini DÜŞÜRMEK (`super_admin` -> başka rol) ya da VERMEK (başka rol -> `super_admin`). Rol değişmiyorsa onay yok. */
export function onayGerekirMi(mevcut: string, secilen: string): boolean {
  return mevcut !== secilen && (mevcut === 'super_admin' || secilen === 'super_admin')
}

export function RolFormu({ uyeId, mevcutRol, secenekler, metin, eylem, mobil = false, yanAlan, yanDugme }: RolFormuProps) {
  const router = useRouter()
  const [secilen, setSecilen] = useState(mevcutRol)
  const [bekliyor, setBekliyor] = useState(false)
  const [hata, setHata] = useState<RolHatasi | null>(null)
  const [basari, setBasari] = useState(false)
  const [onayAcik, setOnayAcik] = useState(false)
  // Çift tıklamanın ikinci çağrısı state güncellenmeden gelir; eşzamanlı koruma ref ile.
  const surer = useRef(false)

  const yaz = async () => {
    if (surer.current) return
    surer.current = true
    setBekliyor(true)
    setHata(null)
    setBasari(false)
    try {
      const sonuc = await eylem(uyeId, secilen)
      if (sonuc.ok) {
        setOnayAcik(false)
        setBasari(true)
        router.refresh()
      } else {
        setHata(sonuc.hata)
      }
    } catch {
      // Eylem fırlatmamalı; fırlatırsa ağ hatası sayılır (seçim korunur, yeniden denenir). Ayrıntı gösterilmez.
      setHata({ kod: 'ag' })
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const kaydetTikla = () => {
    if (surer.current) return
    if (onayGerekirMi(mevcutRol, secilen)) {
      setHata(null)
      setBasari(false)
      setOnayAcik(true)
      return
    }
    void yaz()
  }

  const kapat = () => {
    if (surer.current) return
    setOnayAcik(false)
    setHata(null)
  }

  const hataYazisi = hata === null ? undefined : rolHataMetni(hata, metin)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div data-uye-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' }}>
        <SelectField
          baslik={metin.baslik}
          secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))}
          secili={secilen}
          onSec={(deger) => {
            setSecilen(deger)
            setBasari(false)
            setHata(null)
          }}
        />
        {yanAlan}
      </div>
      <div data-uye-dugmeler="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        <Button tur="ana" disabled={bekliyor || secilen === mevcutRol} onClick={kaydetTikla}>
          {metin.kaydet}
        </Button>
        {yanDugme}
      </div>
      {hataYazisi !== undefined && !onayAcik ? <p role="alert" style={{ margin: 0 }}>{hataYazisi}</p> : null}
      {basari ? <p role="status" style={{ margin: 0 }}>{metin.kaydedildi}</p> : null}
      <Panel
        acik={onayAcik}
        mobil={mobil}
        genislik={440}
        sorma
        onKapat={kapat}
        baslik={metin.kaydet}
        hata={onayAcik ? hataYazisi : undefined}
        eylemler={{ ana: { ad: metin.onayla, onClick: () => void yaz(), disabled: bekliyor }, ikincil: { ad: metin.vazgec, onClick: kapat } }}
      >
        <p style={{ margin: 0 }}>{secilen === 'super_admin' ? metin['onay-ver'] : metin.onay}</p>
      </Panel>
    </div>
  )
}
