'use client'

import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ds/button'
import { Segmented, TextField, ilkHata } from '@/components/ds/form'
import type { FaturaProfiliTuru } from '@/lib/hesap/fatura-profili'
import {
  FORM_HATA_ANAHTARLARI,
  adSoyadAyir,
  adSoyadBirlestir,
  faturaProfiliDogrula,
  gorunurFaturaAlanlari,
  type FaturaProfiliAlanlari,
  type FaturaProfiliHatalari,
} from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'

/**
 * Fatura bilgisi TEK FORMU (STS-82, prototip `faturaVals`): form her zaman açıktır (liste, "Ekle", silme ve varsayılan yoktur);
 * Bireysel/Firma seçimi, bireyselde tek "Ad soyad" (zorunlu) ile isteğe bağlı T.C. kimlik no, firmada unvan, vergi no ve vergi
 * dairesi (hepsi zorunlu). Adres, il, ilçe ve ülke alanı ÇİZİLMEZ.
 *
 * Gönderimden ÖNCE istemcide denetlenir (`faturaProfiliDogrula`, sunucu aynı işlevi yeniden koşar). Hata TEK satırdır (prototip,
 * `role="alert"`): bireyselde ad soyad için `hf.h-ad`, kimlik no için `hf.h-tckn`; firmada üç alan için tek `hf.h-firma`. Hatalı alan
 * ayrıca `aria-invalid` olur (DS `TextField.hata` = true) ve ilk hatalı alana odak DS `ilkHata` ile gider. "Ad soyad" SON boşluktan
 * ad ve soyada bölünür (`adSoyadAyir`); tek kelime ad hatasıdır. Başarıda `role="status"` `hf.oldu` görünür; bir alan değişince kalkar.
 * Sunucu alan hatası dönerse (ör. DB CHECK, tür-ad) aynı alanlarda görünür. Eylem reddedilirse (ağ yok) ham hata gösterilmez, girdiler korunur.
 * Başarı durumu ve "yeni kayıt yenilemesi bekleniyor" kilidi üst bileşendedir (kayıt oluşunca form yeni kimlikle yeniden kurulur).
 */

export interface FaturaProfiliFormuProps {
  metin: HesapMetni
  baslangic: FaturaProfiliAlanlari
  girisHref?: string
  kaydet: (alanlar: FaturaProfiliAlanlari) => Promise<FormSonucu>
  onKaydedildi: () => void
  /** Son kayıt başarılı ve henüz değişiklik yok: `role="status"` çizilir. */
  oldu: boolean
  /** Kullanıcı bir alanı ya da türü değiştirdi: başarı iletisi kalkar. */
  onDegisti: () => void
  /** Yeni kayıt yapıldı ama liste henüz yenilenmedi: ikinci bir "oluştur" çağrısı yinelenen kayıt açardı, düğme pasif. */
  kilitli: boolean
}

function turMu(deger: string): deger is FaturaProfiliTuru {
  return deger === 'individual' || deger === 'corporate'
}

/** Tek hata satırının sözlük anahtarı (prototip): hatasızsa null. */
function ozetAnahtari(tur: FaturaProfiliTuru, hatalar: FaturaProfiliHatalari): string | null {
  const degerler = Object.values(hatalar)
  if (degerler.length === 0) return null
  if (degerler.includes(FORM_HATA_ANAHTARLARI.uzun)) return FORM_HATA_ANAHTARLARI.uzun
  if (tur === 'corporate') return 'hf.h-firma'
  if (hatalar.first_name !== undefined || hatalar.last_name !== undefined) return 'hf.h-ad'
  return FORM_HATA_ANAHTARLARI.tckn
}

const HATA_SATIRI_STILI = { fontSize: 'var(--size-caption)', color: 'hsl(var(--action-terracotta-deep))' } as const
const OLDU_STILI = { fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' } as const

export function FaturaProfiliFormu({ metin, baslangic, girisHref, kaydet, onKaydedildi, oldu, onDegisti, kilitli }: FaturaProfiliFormuProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const formRef = useRef<HTMLFormElement>(null)
  const baslangicBireysel = baslangic.profile_type === 'individual'
  const [tur, setTur] = useState<FaturaProfiliTuru>(baslangic.profile_type)
  const [ad, setAd] = useState(() => adSoyadBirlestir(baslangic.first_name, baslangic.last_name))
  const [tckn, setTckn] = useState(baslangicBireysel ? baslangic.tax_number : '')
  const [unvan, setUnvan] = useState(baslangic.company_name)
  const [vkn, setVkn] = useState(baslangicBireysel ? '' : baslangic.tax_number)
  const [vd, setVd] = useState(baslangic.tax_office)
  const [hatalar, setHatalar] = useState<FaturaProfiliHatalari>({})
  const [durum, setDurum] = useState<Durum | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const bireysel = tur === 'individual'
  const ozet = ozetAnahtari(tur, hatalar)

  /** Alan değişti: o alanın hatası ve başarı iletisi kalkar (öteki alanların hatası yerinde kalır). */
  function degistir(alanlar: readonly (keyof FaturaProfiliAlanlari)[], yaz: (deger: string) => void): (deger: string) => void {
    return (deger) => {
      yaz(deger)
      onDegisti()
      setDurum(null)
      setHatalar((onceki) => {
        const kalan = { ...onceki }
        for (const alan of alanlar) delete kalan[alan]
        return kalan
      })
    }
  }

  function turSec(deger: string) {
    if (!turMu(deger) || deger === tur) return
    setTur(deger)
    // Öteki türün alanları gizlendi (yazılanlar korunur); eski türün hatası bayat kalmasın.
    setHatalar({})
    setDurum(null)
    onDegisti()
  }

  async function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (bekliyor || kilitli) return
    // Yalnız görünen türün alanları doğrulanır ve gönderilir; gizli alandaki eski değer isteği düşürmez, sunucuya gitmez.
    const gonderilecek = gorunurFaturaAlanlari({
      profile_type: tur,
      ...adSoyadAyir(ad),
      company_name: unvan,
      tax_number: bireysel ? tckn : vkn,
      tax_office: vd,
    })
    const bulunan = faturaProfiliDogrula(gonderilecek)
    if (Object.keys(bulunan).length > 0) {
      setHatalar(bulunan)
      setDurum(null)
      ilkHata(formRef.current)
      return
    }
    setHatalar({})
    setDurum(null)
    setBekliyor(true)
    const sonuc = await eylemiCalistir(() => kaydet(gonderilecek))
    setBekliyor(false)
    if (sonuc.tur === 'tamam') {
      onKaydedildi()
      return
    }
    if (sonuc.tur === 'alan_hatasi') {
      setHatalar(sonuc.alanlar)
      ilkHata(formRef.current)
      return
    }
    setDurum(hataDurumu(sonuc))
  }

  const adHatali = hatalar.first_name !== undefined || hatalar.last_name !== undefined

  return (
    <form ref={formRef} data-hesap-fatura-form="" noValidate onSubmit={gonder} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <Segmented
        yanit
        etiket={m('hf.tur')}
        secenekler={[
          { id: 'individual', ad: m('hf.bireysel') },
          { id: 'corporate', ad: m('hf.firma') },
        ]}
        secili={tur}
        onSec={turSec}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form-site)', gap: 'var(--bosluk-12)' }}>
        {bireysel ? (
          <>
            <TextField
              etiket={m('hf.ad')}
              zorunlu
              deger={ad}
              onDeger={degistir(['first_name', 'last_name'], setAd)}
              otomatik="name"
              hata={adHatali}
            />
            <TextField
              etiket={m('hf.tckn')}
              ek={m('hf.istege')}
              sayisal
              deger={tckn}
              onDeger={degistir(['tax_number'], setTckn)}
              otomatik="off"
              hata={hatalar.tax_number !== undefined}
            />
          </>
        ) : (
          <>
            <TextField
              etiket={m('hf.unvan')}
              zorunlu
              deger={unvan}
              onDeger={degistir(['company_name'], setUnvan)}
              otomatik="organization"
              hata={hatalar.company_name !== undefined}
            />
            <TextField
              etiket={m('hf.vkn')}
              zorunlu
              sayisal
              deger={vkn}
              onDeger={degistir(['tax_number'], setVkn)}
              otomatik="off"
              hata={hatalar.tax_number !== undefined}
            />
            <TextField
              etiket={m('hf.vd')}
              zorunlu
              deger={vd}
              onDeger={degistir(['tax_office'], setVd)}
              otomatik="off"
              hata={hatalar.tax_office !== undefined}
            />
          </>
        )}
      </div>
      {ozet === null ? null : (
        <span role="alert" style={HATA_SATIRI_STILI}>
          {hesapMetni(metin, ozet)}
        </span>
      )}
      {oldu && ozet === null && durum === null ? (
        <span role="status" style={OLDU_STILI}>
          {m('hf.oldu')}
        </span>
      ) : null}
      <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} />
      <div style={{ display: 'flex' }}>
        <Button type="submit" tur="ana" disabled={bekliyor || kilitli} aria-busy={bekliyor}>
          {m('hf.kaydet')}
        </Button>
      </div>
    </form>
  )
}
