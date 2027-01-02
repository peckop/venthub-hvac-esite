'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { Panel } from '@/components/ds/surface/Panel'
import type { KullaniciSonucu } from '@/lib/panel/kullanicilar/yazma'

import { kullaniciHataMetni, type HataMetinleri } from './rol-degistir'

/**
 * "Rolü değiştir" çekmecesi (STS-135; prototip `kullanicilar-mantik.js` 43-44, 59, 80-82, `PanelKullanicilar.dc.html` 22): ad bağlantısı, satır menüsü ve hızlı bakışın ana
 * eylemi bu çekmeceyi açar. İçerik prototiptekidir: "Rol *" seçici, seçili rolün kapsam açıklaması (`aria-live`), altta Vazgeç / Kaydet.
 *
 * YAZMA YOLU YENİ DEĞİLDİR: sunucu eylemi (`kaydetKullaniciRol`) aynıdır; yetki kapısı, son sahip kuralı ve kendi rolünü değiştirememe SUNUCUDA ve veritabanındadır
 * (çağıran yalnız `degistirilebilir` satırlar için çekmeceyi açar, bu gösterimdir, yetki değildir). Kaydet bekleme sırasında devre dışıdır ve çift tıklama TEK çağrıdır (ref);
 * seçim değişmediyse hiçbir yazma çağrısı yapılmaz (çekmece kapanır). Hatada seçim KORUNUR ve yalnız hata KODUNA bağlı metin çekmecenin hata satırında görünür.
 * `eylem` verilmezse (ölçüm yolu) Kaydet devre dışıdır. Bu dosya `i18n` içe almaz: metin çağıranın çözdüğü sözlükten gelir.
 */
export interface RolPaneliMetni {
  /** Çekmece başlığı: "Rolü değiştir". */
  readonly baslik: string
  /** Seçici etiketi: "Rol". */
  readonly rol: string
  readonly kaydet: string
  readonly vazgec: string
  readonly hata: HataMetinleri
  /** Rol kodu → kapsam açıklaması (prototip `rolAc`); bilinmeyen rolde açıklama çizilmez. */
  readonly aciklama: Readonly<Record<string, string>>
}

export interface RolPaneliProps {
  uyeId: string
  mevcutRol: string
  /** Prototipteki kişi satırı: "Ad · e-posta" (adı yoksa yalnız e-posta); çekmecenin kime ait olduğunu söyler. */
  kisi: string
  secenekler: readonly { deger: string; ad: string }[]
  metin: RolPaneliMetni
  /** Çekmece kabuğunun sözcükleri (kalıp sözlüğü: `t.kapat` ✕ düğmesinin adı). */
  panelMetni: Readonly<Record<string, string>>
  eylem?: (uyeId: string, yeniRol: string) => Promise<KullaniciSonucu>
  onKapat: () => void
}

export function RolPaneli({ uyeId, mevcutRol, kisi, secenekler, metin, panelMetni, eylem, onKapat }: RolPaneliProps) {
  const router = useRouter()
  const [secilen, setSecilen] = useState(mevcutRol)
  const [bekliyor, setBekliyor] = useState(false)
  const [hataKodu, setHataKodu] = useState<string | null>(null)
  // Çift tıklamanın ikinci çağrısı state güncellenmeden gelir; eşzamanlı koruma ref ile.
  const surer = useRef(false)

  const kaydet = async (): Promise<void> => {
    if (surer.current) return
    if (secilen === mevcutRol) {
      onKapat()
      return
    }
    if (eylem === undefined) return
    surer.current = true
    setBekliyor(true)
    setHataKodu(null)
    try {
      const sonuc = await eylem(uyeId, secilen)
      if (sonuc.ok) {
        router.refresh()
        onKapat()
      } else {
        // Ağ hatasında RPC veritabanında tamamlanmış olabilir: liste tazelenir ki "eski role dön + Kaydet" yazmasız kapanış sahte geri alma göstermesin.
        if (sonuc.hata.kod === 'ag') router.refresh()
        setHataKodu(sonuc.hata.kod)
      }
    } catch {
      // Eylem fırlatmamalı; fırlatırsa ağ hatası sayılır (seçim korunur), liste yine tazelenir. Ayrıntı gösterilmez.
      router.refresh()
      setHataKodu('ag')
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  return (
    <Panel
      acik
      genislik={440}
      baslik={metin.baslik}
      metin={panelMetni}
      onKapat={() => {
        if (!surer.current) onKapat()
      }}
      hata={hataKodu === null ? undefined : kullaniciHataMetni(hataKodu, metin.hata)}
      eylemler={{
        ana: { ad: metin.kaydet, onClick: () => void kaydet(), disabled: bekliyor || eylem === undefined },
        ikincil: { ad: metin.vazgec, onClick: () => { if (!surer.current) onKapat() } },
      }}
    >
      <div data-rol-formu="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik, var(--bosluk-12))' }}>
        <p data-rol-kisi="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>
          {kisi}
        </p>
        <SelectField
          baslik={metin.rol}
          zorunlu
          secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))}
          secili={secilen}
          onSec={(deger) => {
            setSecilen(String(deger))
            setHataKodu(null)
          }}
        />
        <p aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>
          {metin.aciklama[secilen] ?? ''}
        </p>
      </div>
    </Panel>
  )
}
