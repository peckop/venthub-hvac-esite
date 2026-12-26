'use client'

import { useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { dosyaIndir } from '@/components/panel/liste/indir'
import { doldur } from '@/lib/panel/teklifler/doldur'
import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'

/**
 * Teklifler sayfa başlığının sağındaki eylemler (STS-141). "Yeni teklif" bu dilimde KAPALIDIR (yazan işlem, "Henüz açık değil"). "CSV indir" sunucu eylemidir:
 * önce denetim izi yazılır, iz yazılamazsa dosya verilmez (`disa-aktar.ts`); eylem verilmezse (ölçüm yolu) düğme kapalı çizilir ve hiçbir çağrı yapılmaz.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export interface BaslikEylemleriProps {
  metin: Readonly<Record<string, string>>
  dil: 'tr' | 'en'
  csvEylemi?: (dil: string) => Promise<DisaAktarSonucu>
}

export function BaslikEylemleri({ metin, dil, csvEylemi }: BaslikEylemleriProps) {
  const M = (a: string): string => metin[a] ?? ''
  const [bekliyor, setBekliyor] = useState(false)
  const [ileti, setIleti] = useState('')
  // Çift tıklama koruması: state güncellenmeden gelen ikinci çağrıyı eşzamanlı ref keser.
  const surer = useRef(false)

  const indir = async (): Promise<void> => {
    if (csvEylemi === undefined || surer.current) return
    surer.current = true
    setBekliyor(true)
    setIleti('')
    try {
      const sonuc = await csvEylemi(dil)
      if (sonuc.ok) {
        dosyaIndir(sonuc.dosyaAdi, sonuc.icerik, 'text/csv;charset=utf-8')
        const indi = doldur(M('tkl.csv-indi'), { n: sonuc.satir })
        setIleti(sonuc.kesildi ? `${indi} ${doldur(M('tkl.csv-kesildi'), { n: sonuc.satir })}` : indi)
      } else {
        setIleti(sonuc.hata.kod === 'iz-yazilamadi' ? M('tkl.csv-hata-iz') : sonuc.hata.kod === 'yetkisiz' ? M('tkl.csv-yetkisiz') : M('tkl.csv-hata'))
      }
    } catch {
      setIleti(M('tkl.csv-ag'))
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  return (
    <>
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
      <Button tur="cerceveli" disabled={csvEylemi === undefined || bekliyor} title={csvEylemi === undefined ? M('pu.henuz-acik-degil') : undefined} onClick={() => void indir()}>
        {M('kh.csv')}
      </Button>
      <Button tur="ana" disabled aria-disabled="true" title={M('pu.henuz-acik-degil')}>
        {M('tk.yeni')}
      </Button>
    </>
  )
}
