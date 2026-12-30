'use client'

import { useEffect, useState } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { Panel } from '@/components/ds/surface/Panel'
import { SORUMLU_EN_COK_TEKLIF, type AdayOkumasi, type SorumluAday, type SorumluHataKodu, type SorumluSonucu } from '@/lib/panel/teklifler/sorumlu-yazma'

/**
 * "Sorumlu değiştir" atama paneli (STS-154 kalan bölüm; prototip `teklifler-mantik.js` 170-172): sağdan açılan `Panel`, tek zorunlu seçici (boşken "Sorumlu seçin"), not
 * "Seçili {n} teklife aynı sorumlu atanır.", ana düğme "Ata" (sorumlu seçilmeden KAPALI), ikincil "Vazgeç". Yazma sunucu eylemiyledir (`quote_sorumlu_ata`); bu bileşen yetki KARARI vermez
 * (düğmenin gizli olması yetki değildir, kapı veritabanında). Hata hâlleri: yetki yok, teklif yok (silinmiş), hedef kişi geçersiz (silinmiş/personel değil), ağ ve genel hata; kısmi başarıda
 * atananlar korunur ve panel açık kalır (kalan tekliflerle yeniden denenir). Kişi listesi panel açılınca okunur; okunamazsa seçici yerine hata yazılır ve "Ata" kapalı kalır.
 */
export interface SorumluPaneliProps {
  readonly acik: boolean
  /** Seçili teklif kimlikleri (panel açıldığı andaki seçim). */
  readonly teklifler: readonly string[]
  readonly mobil: boolean
  readonly M: (anahtar: string) => string
  readonly adaylariGetir: () => Promise<AdayOkumasi>
  readonly ata: (teklifler: readonly string[], kullanici: string) => Promise<SorumluSonucu>
  readonly onKapat: () => void
  /** Başarıdan sonra: atanan sayısı ve atanan kişinin adı (ileti ve liste yenileme çağıranın). */
  readonly onBitti: (atanan: number, ad: string) => void
}

const HATA_ANAHTARI: Readonly<Record<SorumluHataKodu, string>> = {
  yetkisiz: 'tkl.sorumlu-h-yetkisiz',
  'teklif-yok': 'tkl.sorumlu-h-teklif-yok',
  'hedef-gecersiz': 'tkl.sorumlu-h-hedef',
  dogrulama: 'tkl.sorumlu-h-genel',
  ag: 'tkl.sorumlu-h-ag',
  'kayit-yapilamadi': 'tkl.sorumlu-h-genel',
}

function doldur(sablon: string, degerler: Readonly<Record<string, string | number>>): string {
  return Object.entries(degerler).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), sablon)
}

/**
 * Sunucu eylemi tek çağrıda en çok SORUMLU_EN_COK_TEKLIF teklif kabul eder; "süzgece uyan hepsini seç" bunu aşabilir. Seçim parçalara bölünür, ilk hatada durulur:
 * o parçanın hatalıları + hiç denenmeyen parçalar `hatali` listesine girer (panel kalanı oradan süzer, sayı eksik yazılmaz). Fırlatan çağrı çağırana yayılır.
 */
export async function parcaParca(teklifler: readonly string[], cagir: (parca: readonly string[]) => Promise<SorumluSonucu>): Promise<SorumluSonucu> {
  let atanan = 0
  for (let i = 0; i < teklifler.length; i += SORUMLU_EN_COK_TEKLIF) {
    const s = await cagir(teklifler.slice(i, i + SORUMLU_EN_COK_TEKLIF))
    atanan += s.atanan
    if (s.ok) continue
    const denenmeyen = teklifler.slice(i + SORUMLU_EN_COK_TEKLIF).map((id) => ({ id, kod: s.kod }))
    return { ok: false, atanan, hatali: [...s.hatali, ...denenmeyen], kod: s.kod }
  }
  return { ok: true, atanan }
}

export function SorumluPaneli({ acik, teklifler, mobil, M, adaylariGetir, ata, onKapat, onBitti }: SorumluPaneliProps) {
  const [adaylar, setAdaylar] = useState<readonly SorumluAday[] | null>(null)
  const [okunamadi, setOkunamadi] = useState(false)
  const [secili, setSecili] = useState('')
  const [hata, setHata] = useState('')
  const [bekliyor, setBekliyor] = useState(false)
  // Kısmi başarıdan sonra yalnız atanamayanlar yeniden denenir.
  const [kalan, setKalan] = useState<readonly string[]>(teklifler)

  // Panel her açıldığında ya da seçim değiştiğinde durum baştan kurulur (efekt içinde değil, çizim sırasında: "önceki girdiyle karşılaştır" kalıbı).
  const [onceki, setOnceki] = useState({ acik, teklifler })
  if (onceki.acik !== acik || onceki.teklifler !== teklifler) {
    setOnceki({ acik, teklifler })
    if (acik) {
      setSecili('')
      setHata('')
      setBekliyor(false)
      setKalan(teklifler)
      setAdaylar(null)
      setOkunamadi(false)
    }
  }

  useEffect(() => {
    if (!acik) return undefined
    let iptal = false
    adaylariGetir().then(
      (o) => {
        if (iptal) return
        if (o.durum === 'tamam') setAdaylar(o.adaylar)
        else setOkunamadi(true)
      },
      () => {
        if (!iptal) setOkunamadi(true)
      },
    )
    return () => {
      iptal = true
    }
  }, [acik, teklifler, adaylariGetir])

  const adSecili = adaylar?.find((a) => a.id === secili)?.ad ?? ''

  const gonder = (): void => {
    if (secili === '' || bekliyor || kalan.length === 0) return
    setBekliyor(true)
    setHata('')
    parcaParca(kalan, (parca) => ata(parca, secili)).then(
      (s) => {
        setBekliyor(false)
        if (s.ok) {
          onBitti(s.atanan, adSecili)
          return
        }
        const hatali = new Set(s.hatali.map((h) => h.id))
        if (s.atanan > 0) {
          setKalan(kalan.filter((id) => hatali.has(id)))
          setHata(doldur(M('tkl.sorumlu-h-kismi'), { n: s.atanan, h: hatali.size }))
          return
        }
        setHata(M(HATA_ANAHTARI[s.kod]))
      },
      () => {
        // Sunucu eylemi fırlarsa (ağ kopması, oturum): ayrıntı gösterilmez, girdi korunur.
        setBekliyor(false)
        setHata(M('tkl.sorumlu-h-ag'))
      },
    )
  }

  const bos = adaylar !== null && adaylar.length === 0
  return (
    <Panel
      acik={acik}
      mobil={mobil}
      genislik={520 /* prototip atama paneli: aside x832 w520 (1366'da) */}
      baslik={M('tk.sorumlu-degistir')}
      onKapat={onKapat}
      hata={okunamadi ? M('tkl.sorumlu-okunamadi-kisi') : hata}
      eylemler={{
        ana: { ad: M('tkl.sorumlu-ata'), onClick: gonder, disabled: secili === '' || bekliyor || okunamadi || kalan.length === 0 },
        ikincil: { ad: M('tkl.sorumlu-vazgec'), onClick: onKapat },
      }}
    >
      {/* Açıklama: prototip ölçüsü p 19,5 px (satır yüksekliği 1,5) + altında 12 px boşluk (Tasarım ölçümü, STS-154). */}
      <p style={{ margin: '0 0 var(--bosluk-12)', fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{doldur(M('tkl.sorumlu-not'), { n: kalan.length })}</p>
      {adaylar === null && !okunamadi ? (
        <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{M('pu.yukleniyor')}</p>
      ) : bos ? (
        <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{M('tkl.sorumlu-aday-yok')}</p>
      ) : okunamadi ? null : (
        <SelectField
          baslik={M('tkl.sorumlu-alan')}
          zorunlu
          secenekler={[{ deger: '', ad: M('tkl.sorumlu-sec') }, ...(adaylar ?? []).map((a) => ({ deger: a.id, ad: a.ad }))]}
          secili={secili}
          onSec={(d) => {
            setSecili(d)
            setHata('')
          }}
          disabled={bekliyor}
        />
      )}
    </Panel>
  )
}
