'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { dosyaIndir } from '@/components/panel/liste/indir'
import { doldur } from '@/lib/panel/teklifler/doldur'
import type { DisaAktarHatasi, DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'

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
}

const bosAbone = (): (() => void) => () => undefined

function hataMetni(kod: DisaAktarHatasi['kod'], M: (a: string) => string): string {
  if (kod === 'iz-yazilamadi') return M('tkl.csv-hata-iz')
  if (kod === 'yetkisiz') return M('tkl.csv-yetkisiz')
  if (kod === 'gecersiz-suzgec') return M('tkl.csv-hata-suzgec')
  return M('tkl.csv-hata')
}

export function BaslikEylemleri({ metin, dil, csvEylemi, csvGoster = false }: BaslikEylemleriProps) {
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
      // Süzgeç TIKLAMA ANINDA okunur (liste yuvaya yazar); yuva yoksa süzgeçsiz çağrılır.
      const an = yuva?.oku()
      if (an?.tasinamayan === true) return
      const suzgec = an?.suzgec
      const sonuc = suzgec === undefined ? await csvEylemi(dil) : await csvEylemi(dil, suzgec)
      if (sonuc.ok) {
        dosyaIndir(sonuc.dosyaAdi, sonuc.icerik, 'text/csv;charset=utf-8')
        const indi = doldur(M('tkl.csv-indi'), { n: sonuc.satir })
        // Liste sayfa sınırında kesildiyse dosya EKSİK olabilir: kullanıcıya söylenir (sessiz kesik dosya yok).
        setIleti(sonuc.kesildi ? `${indi} ${doldur(M('tkl.csv-kesildi'), { n: sonuc.satir })}` : indi)
      } else {
        setIleti(hataMetni(sonuc.hata.kod, M))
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
      {csvGoster ? (
        <Button tur="cerceveli" disabled={csvEylemi === undefined || bekliyor || tasinamayan} title={csvEylemi === undefined ? M('pu.henuz-acik-degil') : tasinamayan ? M('tkl.csv-suzgec-tasinamaz') : undefined} onClick={() => void indir()}>
          {M('kh.csv')}
        </Button>
      ) : null}
      {/* Prototip 175: turuncu birincil düğme, etkin görünür; yazan işlem bu dilimde kapalı olduğundan basınca "Henüz açık değil" yazar (yeni teklif açılmaz). */}
      <Button tur="ana" onClick={() => setIleti(M('pu.henuz-acik-degil'))}>
        {M('tk.yeni')}
      </Button>
    </>
  )
}
