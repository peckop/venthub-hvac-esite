'use client'

import React from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { FileField } from '@/components/ds/form/FileField'
import { FormFrame } from '@/components/ds/form/FormFrame'
import { TextField } from '@/components/ds/form/TextField'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { telefonGecerliMi } from '@/components/kabuk/geri-arama'
import { DestekBaglamKutusu, useKatalogModeli, type DestekBaglamMetni } from './destek-baglam'
import { DestekBelgeKutusu, type DestekBelgeKutusuVerisi } from './destek-belge-kutusu'
import { BELGE_EK_KIMLIGI, destekBaglaminiOku, destekIstegiOku, type DestekBaglami } from './destek-istek'
import { KvkkKatmani, type KvkkKatmanVerisi } from './kvkk-katmani'

/** Prototipteki e-posta kuralı (`VHForm.epostaOk`; TextField'ın satır içi denetimiyle aynı). */
const EPOSTA_KURALI = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export interface DestekFormMetni {
  konuB: string
  soruB: string
  adB: string
  epostaB: string
  epostaPh: string
  telB: string
  telPh: string
  telNot: string
  dosyaB: string
  dosyaDugme: string
  istege: string
  kvkkLink: string
  kvkkSon: string
  /** DS-57: KVKK bağlantısı yeni sekmede açılır; ekran okuyucuya bilgi (görünmez ek metin). */
  kvkkYeniSekme: string
  kvkkHref: string | null
  /**
   * DS-30: aydınlatma metni sayfa içi katmanda açılır (prototip; kutuyu işaretlemez). Veri yoksa bağlantı eski gibi yasal sayfayı yeni
   * sekmede açar (`kvkkHref`); ikisi de yoksa düz yazı.
   */
  kvkkKatman?: KvkkKatmanVerisi
  /** Gönder düğmesi (`tx.e_destekIsteN`). */
  gonder: string
  /** Form özeti başlığı ve cümlesi (`{eksik}` yer tutucusu alan adlarıyla dolar). */
  eksikBaslik: string
  eksikListe: string
  soruHata: string
  epostaHata: string
  telHata: string
  /** Alanlar geçerliyken dürüst ileti: gönderim ucu henüz açık değil (hiçbir yere veri gitmez). */
  kapali: string
}
export interface DestekFormKonusu {
  id: string
  ad: string
  alt: string
  soruYerTutucu: string
  ek: { id: string; etiket: string; yerTutucu?: string; birim?: string }[]
}

export interface DestekFormProps {
  dil: 'TR' | 'EN'
  metin: DestekFormMetni
  /** "Soruya eklenecek" kutusunun metinleri (URN-352 A14). */
  baglamMetni: DestekBaglamMetni
  /** Belge kipi kartının verisi (URN-352): sunucuda hazırlanan katalog listesi ve metinler; verilmezse kart çizilmez. */
  belgeKipi?: DestekBelgeKutusuVerisi
  konular: readonly DestekFormKonusu[]
  /** Belge türü kimliği ve görünen adı (adresteki `belge=` kimlikleri bu adlarla, ", " ile ön dolar). */
  belgeTurleri: readonly { id: string; ad: string }[]
}

/**
 * Destek formu arayüzü (URN-241). Alanlar prototipteki sırada ve konuya göre değişir. Gönderim ucu yok (Satış STS-46): bu parça
 * veriyi HİÇBİR YERE göndermez (ağ çağrısı yok). TSR-164: "Destek iste" düğmesi çizilir; basınca alanlar denetlenir (soru en az 3
 * karakter, e-posta kuralı, telefon doluysa telefon kuralı, KVKK işaretli; hepsi aynı anda işaretlenir). Alanlar geçerliyse
 * "Gönderim henüz açık değil" der; sahte talep numarası ve "alındı" ekranı YOK. Taslak saklama ve model arama bu sürümde yok.
 *
 * Adres ön seçimi (TSR-162): `?konu=` ve `?belge=` YALNIZ `DestekIstegiOku` ucunda okunur; uç kendi `<Suspense>` sınırındadır
 * (sınır yalnız formu sarar, sayfayı değil; kural 5). Sunucu çıktısı (yedek) varsayılan konuyla tam formdur, sayfa statik kalır.
 */
export function DestekFormu(props: DestekFormProps) {
  return (
    <React.Suspense fallback={<DestekFormuGovdesi {...props} baslangicKonu={null} baslangicBelge={[]} baglam={{ siparis: null, model: null }} />}>
      <DestekIstegiOku {...props} />
    </React.Suspense>
  )
}

function DestekIstegiOku(props: DestekFormProps) {
  const arama = useSearchParams()
  const istek = destekIstegiOku(
    arama,
    props.konular.map((k) => k.id),
    props.belgeTurleri.map((t) => t.id),
  )
  const baglam = destekBaglaminiOku(arama)
  // `key`: adres istemcide değişirse form yeni ön seçimle yeniden kurulur.
  return <DestekFormuGovdesi key={`${istek.konu ?? ''}|${istek.belge.join(',')}`} {...props} baslangicKonu={istek.konu} baslangicBelge={istek.belge} baglam={baglam} />
}

function DestekFormuGovdesi({
  dil,
  metin,
  baglamMetni,
  belgeKipi,
  konular,
  belgeTurleri,
  baslangicKonu,
  baslangicBelge,
  baglam,
}: DestekFormProps & { baslangicKonu: string | null; baslangicBelge: readonly string[]; baglam: DestekBaglami }) {
  const mobil = React.useContext(OlcuBaglam)
  // `?model=` varken adı ve seri kodunu katalogdan okur (tek istek, iki kutu paylaşır); model yoksa istek yok.
  const katalog = useKatalogModeli(baglam.model, dil === 'EN' ? 'en' : 'tr')
  const [konu, setKonu] = React.useState(baslangicKonu ?? konular[0]?.id ?? '')
  const [soru, setSoru] = React.useState('')
  const [ek, setEk] = React.useState<Record<string, string>>((): Record<string, string> => {
    const adlar = baslangicBelge.flatMap((id) => belgeTurleri.find((t) => t.id === id)?.ad ?? [])
    return adlar.length > 0 ? { [BELGE_EK_KIMLIGI]: adlar.join(', ') } : {}
  })
  const [ad, setAd] = React.useState('')
  const [eposta, setEposta] = React.useState('')
  const [tel, setTel] = React.useState('')
  const [dosyalar, setDosyalar] = React.useState<string[]>([])
  const [kvkk, setKvkk] = React.useState(false)
  const [kvkkAcik, setKvkkAcik] = React.useState(false)
  const secili = konular.find((k) => k.id === konu) ?? konular[0]
  const [denendi, setDenendi] = React.useState(false)
  const [kapali, setKapali] = React.useState(false)
  const soruTamam = soru.trim().length >= 3
  const epostaTamam = EPOSTA_KURALI.test(eposta.trim())
  const telTamam = tel.trim() === '' || telefonGecerliMi(tel)
  const eksik = [!soruTamam ? metin.soruB : null, !epostaTamam ? metin.epostaB : null, !telTamam ? metin.telB : null, !kvkk ? metin.kvkkLink : null].flatMap((x) => x ?? [])
  const gonder = () => {
    // Gönderim ucu yok: yalnız denetim. Eksik varsa hepsi işaretlenir; yoksa dürüst "açık değil" iletisi (veri hiçbir yere gitmez).
    setDenendi(eksik.length > 0)
    setKapali(eksik.length === 0)
  }
  return (
    <FormFrame
      mobil={mobil}
      dil={dil}
      ileri={{ ad: metin.gonder, son: true, onClick: gonder }}
      hata={denendi && eksik.length > 0 ? { baslik: metin.eksikBaslik, metin: metin.eksikListe.replace('{eksik}', eksik.join(', ')) } : null}
    >
      <div data-ds-form="" className="flex flex-col gap-bosluk-14">
        <FieldLabel>{metin.konuB}</FieldLabel>
        <div role="radiogroup" aria-label={metin.konuB} style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-destek-konu)', gap: 'var(--bosluk-8)' }}>
          {konular.map((k) => (
            <ChoiceRow key={k.id} tur="tek" baslik={k.ad} alt={k.alt} secili={k.id === konu} onClick={() => setKonu(k.id)} boy="orta" style={{ height: '100%' }} />
          ))}
        </div>
        {/* URN-352 A14: prototipteki yeri (konu ile soru arasında); satır yoksa kutu çizilmez. */}
        <DestekBaglamKutusu baglam={baglam} dil={dil === 'EN' ? 'en' : 'tr'} metin={baglamMetni} katalog={katalog} />
        {belgeKipi === undefined ? null : <DestekBelgeKutusu konu={konu} baglam={baglam} dil={dil === 'EN' ? 'en' : 'tr'} veri={belgeKipi} katalog={katalog} />}
        <TextField etiket={metin.soruB} hata={denendi && !soruTamam ? metin.soruHata : false} yerTutucu={secili?.soruYerTutucu} cokSatir deger={soru} onDeger={setSoru} />
        {secili && secili.ek.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-destek-ek)', gap: 'var(--bosluk-14)' }}>
            {secili.ek.map((a) => (
              <TextField
                key={a.id}
                etiket={a.etiket}
                ek={metin.istege}
                yerTutucu={a.yerTutucu}
                birim={a.birim}
                deger={ek[a.id] ?? ''}
                onDeger={(v) => setEk((onceki) => ({ ...onceki, [a.id]: v }))}
              />
            ))}
          </div>
        ) : null}
        <TextField etiket={metin.adB} otomatik="name" deger={ad} onDeger={setAd} />
        <TextField etiket={metin.epostaB} zorunlu hata={denendi && !epostaTamam ? (eposta.trim() ? metin.epostaHata : true) : false} tip="email" otomatik="email" yerTutucu={metin.epostaPh} deger={eposta} onDeger={setEposta} />
        <TextField etiket={metin.telB} ek={metin.istege} hata={denendi && !telTamam ? metin.telHata : false} tip="tel" otomatik="tel" yerTutucu={metin.telPh} aciklama={metin.telNot} deger={tel} onDeger={setTel} />
        <FileField baslik={metin.dosyaB} dugme={metin.dosyaDugme} dosyalar={dosyalar} onSec={(f) => setDosyalar(f.map((x) => x.name))} />
        <div data-form-alan="kvkk">
          <CheckboxField secili={kvkk} onDegis={setKvkk} zorunlu hata={denendi && !kvkk}>
            {metin.kvkkKatman !== undefined ? (
              // DS-30: bağlantı yasal sayfaya gitmez, katmanı açar (kutu işaretlenmez: etiketin içindeki etkileşimli öğe etiketi tetiklemez, tıklama da durdurulur).
              <a
                href={metin.kvkkHref ?? '#'}
                aria-haspopup="dialog"
                onClick={(olay) => {
                  // Ctrl/Cmd/Shift/orta tık tarayıcıya kalır: yasal sayfa yeni sekmede/pencerede açılır.
                  if (olay.metaKey || olay.ctrlKey || olay.shiftKey || olay.button === 1) return
                  olay.preventDefault()
                  setKvkkAcik(true)
                }}
                style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}
              >
                {metin.kvkkLink}
              </a>
            ) : metin.kvkkHref === null ? (
              metin.kvkkLink
            ) : (
              <a href={metin.kvkkHref} target="_blank" rel="noopener noreferrer" title={metin.kvkkYeniSekme} aria-label={`${metin.kvkkLink} (${metin.kvkkYeniSekme})`} style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}>
                {metin.kvkkLink}
              </a>
            )}{' '}
            {metin.kvkkSon}
          </CheckboxField>
        </div>
        {metin.kvkkKatman === undefined ? null : <KvkkKatmani veri={metin.kvkkKatman} acik={kvkkAcik} onKapat={() => setKvkkAcik(false)} />}
        {/* DS-13: boş canlı bölge akışta yükseklik 0 öğe olarak flex aralığına +14 px ekliyordu (prototipte yok); boşken akıştan çıkar, doluyken görünür. */}
        <span role="status" data-destek="kapali" style={{ ...(kapali ? null : { position: 'absolute' as const }), fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>
          {kapali ? metin.kapali : null}
        </span>
      </div>
    </FormFrame>
  )
}
