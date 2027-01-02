'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'

import { csvIndir } from './csv-indir'
import { type EkranSuzgeci, useEkranSuzgeciYuvasi } from './ekran-suzgeci'

/**
 * Teklifler sayfa başlığının sağındaki eylemler (STS-141). "Yeni teklif" turuncu birincil düğmedir (prototip); yazan işlem bu dilimde kapalı olduğundan basınca "Henüz açık değil" yazar.
 * "CSV indir" başlıktan KALKTI (prototipte yok; `csvGoster` yalnız testte). CSV sunucu eylemidir:
 * önce denetim izi yazılır, iz yazılamazsa dosya verilmez (`disa-aktar.ts`); dosya ekranda SÜZÜLEN kümeyi taşır (süzgeç `EkranSuzgeciSaglayici` yuvasından tıklama anında okunur,
 * sunucu doğrular); liste sayfa sınırında kesildiyse indirme sonrası uyarı yazılır; eylem verilmezse (ölçüm yolu) düğme kapalı çizilir ve hiçbir çağrı yapılmaz.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export interface BaslikEylemleriProps {
  metin: Readonly<Record<string, string>>
  dil: 'tr' | 'en'
  /** İkinci parametre ekranda süzülen kümenin süzgecidir (HAM değer; sunucu doğrular). Arama metni (`q`) yalnız bu çağrının gövdesinde gider, adrese yazılmaz. */
  csvEylemi?: (dil: string, suzgec?: EkranSuzgeci) => Promise<DisaAktarSonucu>
  /**
   * "CSV indir" düğmesini başlıkta çizer. Prototip başlığında CSV YOKTUR (OPS kararı): üretim yolu bunu vermez, düğme başlıktan KALKMIŞTIR. Sunucu eylemi ve indirme akışı
   * silinmedi (denetim izi, süzgeç taşıma, KVKK); toplu "Dışa aktar" yuvası açılınca oraya bağlanır. Bu bayrak yalnız o akışın testini sürdürür.
   */
  csvGoster?: boolean
  /** "Yeni teklif" belge ekranının adresi (STS-177). Verilirse düğme o sayfaya giden bağlantıdır; verilmezse (eski çağıran) düğme "Henüz açık değil" yazar. */
  yeniAdresi?: string
}

const bosAbone = (): (() => void) => () => undefined

export function BaslikEylemleri({ metin, dil, csvEylemi, csvGoster = false, yeniAdresi }: BaslikEylemleriProps) {
  const M = (a: string): string => metin[a] ?? ''
  const yuva = useEkranSuzgeciYuvasi()
  // Ekranda uygulanan ama dosyaya geçemeyen süzgeç (durum dışı sütun süzgeci) varken düğme KAPALI kalır; yuva yoksa bu kural işlemez.
  const tasinamayan = useSyncExternalStore(yuva?.abone ?? bosAbone, () => yuva?.oku().tasinamayan === true, () => yuva?.oku().tasinamayan === true)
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
      // Süzgeç TIKLAMA ANINDA okunur (liste yuvaya yazar); akış `csv-indir.ts`'tedir ve toplu "Dışa aktar" ile ortaktır. Taşınamayan süzgeçte düğme zaten kapalıdır; yine de çağrı yapılmaz.
      if (yuva?.oku().tasinamayan === true) return
      setIleti(await csvIndir({ eylem: csvEylemi, dil, yuva, M }))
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
      {csvGoster ? (
        <Button tur="cerceveli" disabled={csvEylemi === undefined || bekliyor || tasinamayan} title={csvEylemi === undefined ? M('pu.henuz-acik-degil') : tasinamayan ? M('tkl.csv-suzgec-tasinamaz') : undefined} onClick={() => void indir()}>
          {M('kh.csv')}
        </Button>
      ) : null}
      {/* Prototip 175: turuncu birincil düğme, etkin görünür. Adres verilmişse Yeni teklif belge ekranına gider (yetki ve kapı o sayfada); verilmemişse basınca "Henüz açık değil" yazar. */}
      {yeniAdresi === undefined ? (
        <Button tur="ana" onClick={() => setIleti(M('pu.henuz-acik-degil'))}>
          {M('tk.yeni')}
        </Button>
      ) : (
        <Button tur="ana" href={yeniAdresi}>
          {M('tk.yeni')}
        </Button>
      )}
    </>
  )
}
