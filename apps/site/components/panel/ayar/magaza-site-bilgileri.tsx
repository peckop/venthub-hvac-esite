'use client'

import { useRouter } from 'next/navigation'
import { type CSSProperties, type ReactNode, useState } from 'react'

import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { SettingRow } from '@/components/ds/form/SettingRow'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { useCikisUyarisi } from '@/components/panel/cikis-uyarisi'
import type { MagazaAyari } from '@/lib/panel/ayar/magaza-okuma'
import type { MagazaKaydetEylemi } from '@/lib/panel/ayar/magaza-yazma'

import { AyarKabugu, type AyarKayitBaglantisi, type AyarKirintisi } from './ayar-kabugu'
import { EKRAN_STILI, MagazaAlani, MagazaBolumu } from './magaza-bolum'
import type { MagazaMetni } from './magaza-metin'

/**
 * Panel › Mağaza › Site bilgileri (TSR-263; MA-14, MA-15): "Sitedeki tanıtım" kartı salt okunurdur (kısa tanıtım ve "Site görünümü" satırı; ekran henüz yok: satır PASİF,
 * "Henüz açık değil"). "Katalog ve içerik" kartı: Ürünler listesine gerçek bağlantı (`katalogAdresi`) ve ALTINDA tek yazılabilir anahtar (OPS-988): "Yeni seri açarken marka
 * zorunlu". Anahtar kayıt çubuğuna bağlıdır (TSR-288: otomatik kayıt yok; yapışık "Kaydedilmemiş değişiklik" çubuğundan Kaydet / Vazgeç). Varsayılan AÇIK: kayıt yoksa ya da
 * okunamazsa açık gösterilir (veritabanı da ZORUNLU sayar, fail-closed). Yalnız bu anahtar yazılır; `magaza` satırındaki öbür alanlar sunucuda olduğu gibi korunur.
 * `kaydet` verilmezse (ölçüm yolu) anahtar kilitlidir: durumunu gösterir, değişmez.
 */

export interface MagazaSiteBilgileriEkraniProps {
  baslik: string
  alt: string
  kirinti?: AyarKirintisi
  sayfa: string
  ayar: MagazaAyari
  /** Okunan `magaza` satırının `updated_at` HAM metni (yazma kilidi); satır yoksa null. */
  damga?: string | null
  /** Panel › Ürünler adresi (`sayfaAdresi(dil, 'urunler')`). */
  katalogAdresi: string
  metin: MagazaMetni
  /** Yoksa anahtar kilitlidir (salt okunur çizim). */
  kaydet?: MagazaKaydetEylemi
}

const HATA_ANAHTARI = {
  dogrulama: 'fb.magaza-kayit-hata',
  yetkisiz: 'fb.magaza-kayit-yetkisiz',
  'kayit-yapilamadi': 'fb.magaza-kayit-hata',
  ag: 'fb.magaza-kayit-ag',
} as const

/** Ekran okuyucuya okunur, görünmez (anahtarın erişilebilir adı satır etiketidir; görünen metin Açık / Kapalı). */
const SADECE_OKUYUCU: CSSProperties = { position: 'absolute', width: 'var(--cizgi-ince)', height: 'var(--cizgi-ince)', padding: 0, margin: 'calc(-1 * var(--cizgi-ince))', overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }

export function MagazaSiteBilgileriEkrani({ baslik, alt, kirinti, sayfa, ayar, damga = null, katalogAdresi, metin, kaydet }: MagazaSiteBilgileriEkraniProps): ReactNode {
  const router = useRouter()
  const M = (k: string): string => metin[k] ?? ''
  // Kayıt yok ya da okunamadı = AÇIK (zorunlu).
  const [taban, setTaban] = useState<boolean>(ayar.seriMarkaZorunlu ?? true)
  const [zorunlu, setZorunlu] = useState<boolean>(taban)
  const [beklenen, setBeklenen] = useState<string | null>(damga)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [genel, setGenel] = useState<keyof typeof HATA_ANAHTARI | 'eski' | null>(null)

  const kirli = zorunlu !== taban
  useCikisUyarisi(kirli, M('pn.degisti-cik'))

  const degistir = (s: boolean): void => {
    setZorunlu(s)
    setGenel((g) => (g === 'eski' ? g : null))
  }
  const vazgec = (): void => {
    setZorunlu(taban)
    setGenel(null)
  }
  const kaydetTikla = async (): Promise<void> => {
    if (kaydediliyor || !kirli || !kaydet) return
    setGenel(null)
    setKaydediliyor(true)
    let sonuc
    try {
      sonuc = await kaydet(beklenen, zorunlu)
    } catch {
      // Ağ kopması ya da sunucu eylemi hatası: seçim korunur, aynı beklenen damgayla yeniden denenir.
      sonuc = { ok: false as const, hata: { kod: 'ag' as const } }
    }
    setKaydediliyor(false)
    if (!sonuc.ok) {
      setGenel(sonuc.hata.kod === 'eski' ? 'eski' : sonuc.hata.kod)
      return
    }
    setTaban(zorunlu)
    setBeklenen(sonuc.guncelleme === '' ? null : sonuc.guncelleme)
    router.refresh()
  }

  const hataBandi: AyarKayitBaglantisi['hata'] =
    genel === null
      ? null
      : genel === 'eski'
        ? { anahtar: 'fb.magaza-eski', eylem: { ad: M('pn.sag-yenile'), onClick: () => window.location.reload() } }
        : { anahtar: HATA_ANAHTARI[genel] }
  const durum = kaydediliyor ? 'pk.kaydediliyor' : kirli ? 'ma.degisti' : 'ma.kayitli'
  const kayit: AyarKayitBaglantisi = { kirli, kaydediliyor, durum, hata: hataBandi, onKaydet: () => void kaydetTikla(), onVazgec: vazgec }

  return (
    <AyarKabugu baslik={baslik} alt={alt} kirinti={kirinti} sayfa={sayfa} metin={metin} kayit={kaydet ? kayit : undefined}>
      <div data-magaza-ekrani="site-bilgileri" style={EKRAN_STILI}>
        <MagazaBolumu kimlik="tanitim" baslik={M('pn.site-tanitim')}>
          <MagazaAlani ilk alan="kisa_tanitim" etiket={M('ma.tanitim')} deger={ayar.kisaTanitim} metin={metin} aciklama={M('ma.tanitim-ac')} />
          <SettingRow ad={M('pn.site-gorunum')} aciklama={M('ma.gorunum-ac')}>
            <span data-pasif="gorunum">{M('pu.henuz-acik-degil')}</span>
          </SettingRow>
        </MagazaBolumu>
        <MagazaBolumu kimlik="katalog" baslik={M('ma.katalog')} dolgu="var(--bosluk-4) var(--bosluk-20)">
          <LinkRow ad={M('kt.baslik')} alt={M('kt.kisa')} href={katalogAdresi} ok cizgi="yok" />
          <SettingRow ad={M('ma.marka-zorunlu')} aciklama={M('ma.marka-zorunlu-ac')}>
            <span data-alan="seri_marka_zorunlu" data-deger={zorunlu ? 'acik' : 'kapali'}>
              <CheckboxField tur="anahtar" secili={zorunlu} onDegis={degistir} kilitli={!kaydet} disabled={kaydediliyor}>
                <span style={SADECE_OKUYUCU}>{M('ma.marka-zorunlu')}: </span>
                {M(zorunlu ? 't.acik' : 't.kapali')}
              </CheckboxField>
            </span>
          </SettingRow>
        </MagazaBolumu>
      </div>
    </AyarKabugu>
  )
}
