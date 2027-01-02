'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useState } from 'react'

import { useCikisUyarisi } from '@/components/panel/cikis-uyarisi'
import type { Dil } from '@/lib/dil'
import type { FirmaAyari } from '@/lib/panel/ayar/firma-okuma'
import { type FirmaAlanHatasi, firmaGirdisiniDogrula, type FirmaKaydetEylemi, type FirmaYazilan, type FirmaYazmaHatasi, yazilanDegeri } from '@/lib/panel/ayar/firma-yazma'

import { AyarKabugu, type AyarKayitBaglantisi, type AyarKirintisi } from './ayar-kabugu'
import { FirmaFormu } from './firma-formu'
import type { FirmaMetni } from './firma-metin'

/**
 * Firma bilgileri ekranı (TSR-256 PR2; MA-1, MA-2, MM-2, MM-3): form durumu, kaydet ve çıkış uyarısı. Sunucu bileşeni okunan değeri ve sunucu eylemini verir;
 * burası `FirmaFormu`'nu kontrollü kullanır. Kaydet yalnız kirliyken açılır; yerel doğrulama (biçim, MM-3) sunucuya gitmeden hata gösterir ve ilk hatalı alana odaklanır.
 * Sonuç `ok` ise yeni `updated_at` bir sonraki kaydın beklenen damgası olur ve form kayıtlı değere döner. `eski`: kullanıcının girdisi KORUNUR, "Yenile" yalnız
 * kullanıcı isteyince sayfayı yeniler (sessiz üzerine yazma yok). Ağ hatasında girdi korunur ve yeniden denenir. Kayıtsız değişiklikle uygulama içi bağlantıya
 * basınca onay sorulur (`useCikisUyarisi`).
 */

export interface FirmaEkraniProps {
  baslik: string
  alt: string
  /** Ana sayfa kırıntısı ve telefon geri oku; verilmezse çizilmez. */
  kirinti?: AyarKirintisi
  sayfa: string
  ayar: FirmaAyari
  /** Okunan `firma` satırının `updated_at` HAM metni; satır yoksa null. */
  damga: string | null
  dil: Dil
  metin: FirmaMetni
  /** Yoksa ekran salt okunur çizilir (alanlar devre dışı, Kaydet/Vazgeç "Henüz açık değil"); bkz. `FIRMA_KAYDI_ACIK`. */
  kaydet?: FirmaKaydetEylemi
}

const HATA_ANAHTARI: Readonly<Record<Exclude<FirmaYazmaHatasi['kod'], 'eski'>, string>> = {
  dogrulama: 'ma.fy-hata-kayit',
  yetkisiz: 'fb.kayit-yetkisiz',
  'kayit-yapilamadi': 'fb.kayit-hata',
  ag: 'fb.kayit-ag',
}

export function FirmaEkrani({ baslik, alt, kirinti, sayfa, ayar, damga, dil, metin, kaydet }: FirmaEkraniProps): ReactNode {
  const router = useRouter()
  const M = (k: string): string => metin[k] ?? ''
  const [taban, setTaban] = useState<FirmaYazilan>(() => yazilanDegeri(ayar))
  const [deger, setDeger] = useState<FirmaYazilan>(taban)
  const [beklenen, setBeklenen] = useState<string | null>(damga)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [hatalar, setHatalar] = useState<Readonly<Record<string, FirmaAlanHatasi>>>({})
  const [genel, setGenel] = useState<FirmaYazmaHatasi['kod'] | null>(null)

  const kirli = JSON.stringify(deger) !== JSON.stringify(taban)
  useCikisUyarisi(kirli, M('pn.degisti-cik'))

  const degistir = (yama: Partial<FirmaYazilan>): void => {
    setDeger((onceki) => ({ ...onceki, ...yama }))
    // Düzeltilen alanın hatası kalkar; genel "doğrulama/ağ" bandı yeni girdide kapanır, `eski` kapanmaz (sürüm hâlâ eski).
    setHatalar((h) => {
      const sonraki = { ...h }
      for (const ad of Object.keys(yama)) delete sonraki[ad]
      return sonraki
    })
    setGenel((g) => (g === 'dogrulama' || g === 'ag' || g === 'kayit-yapilamadi' ? null : g))
  }

  const vazgec = (): void => {
    setDeger(taban)
    setHatalar({})
    setGenel(null)
  }

  const kaydetTikla = async (): Promise<void> => {
    if (kaydediliyor || !kirli) return
    const yerel = firmaGirdisiniDogrula(deger)
    if (!yerel.ok) {
      setHatalar(yerel.alanlar)
      setGenel('dogrulama')
      return
    }
    setHatalar({})
    setGenel(null)
    setKaydediliyor(true)
    let sonuc
    try {
      // `okunanParaBirimi`: formun bildiği kayıtlı para birimi; sunucu yalnız kullanıcı değiştirdiyse ve arada başkası değiştirmediyse yazar.
      if (!kaydet) return
      sonuc = await kaydet(beklenen, { ...deger, okunanParaBirimi: taban.paraBirimi })
    } catch {
      // Ağ kopması ya da sunucu eylemi hatası: girdi korunur, aynı beklenen damgayla yeniden denenir.
      sonuc = { ok: false as const, hata: { kod: 'ag' as const } }
    }
    setKaydediliyor(false)
    if (!sonuc.ok) {
      if (sonuc.guncelleme !== undefined) {
        // Kısmi yazma: `firma` kaydedildi, para birimi kaydedilemedi. Kayıtlı taban gönderilen değerlere çekilir (para birimi eski kalır); aksi hâlde
        // Vazgeç eski değerleri "kayıtlı" gösterir ve sonraki kayıt onları geri yazardı.
        setBeklenen(sonuc.guncelleme === '' ? null : sonuc.guncelleme)
        setTaban({ ...yerel.girdi, paraBirimi: taban.paraBirimi })
      }
      if (sonuc.hata.kod === 'dogrulama') setHatalar(sonuc.hata.alanlar)
      setGenel(sonuc.hata.kod)
      return
    }
    // Kayıt başarılı: gönderilen (kırpılmış) değer yeni taban olur; sayfa verisi taze gelsin.
    const kayitli = yerel.girdi
    setTaban(kayitli)
    setDeger(kayitli)
    setBeklenen(sonuc.guncelleme === '' ? null : sonuc.guncelleme)
    router.refresh()
  }

  const hataBandi: AyarKayitBaglantisi['hata'] =
    genel === null
      ? null
      : genel === 'eski'
        ? { anahtar: 'fb.eski', eylem: { ad: M('pn.sag-yenile'), onClick: () => window.location.reload() } }
        : { anahtar: HATA_ANAHTARI[genel] }
  const durum = kaydediliyor ? 'pk.kaydediliyor' : kirli ? 'ma.degisti' : 'ma.kayitli'
  const kayit: AyarKayitBaglantisi = { kirli, kaydediliyor, durum, hata: hataBandi, onKaydet: () => void kaydetTikla(), onVazgec: vazgec }

  return (
    <AyarKabugu baslik={baslik} alt={alt} kirinti={kirinti} sayfa={sayfa} metin={metin} kayit={kaydet ? kayit : undefined}>
      {/* Kayıt kapalıyken (kaydet yok) bütün alanlar devre dışı: yerel <select> ve <input> fieldset'ten devre dışı kalır. */}
      <fieldset disabled={!kaydet} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <FirmaFormu deger={deger} onDeger={degistir} hatalar={hatalar} logoVar={ayar.logoYolu !== null} dil={dil} metin={metin} />
      </fieldset>
    </AyarKabugu>
  )
}
