'use client'

import React from 'react'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { FileField } from '@/components/ds/form/FileField'
import { FormFrame } from '@/components/ds/form/FormFrame'
import { TextField } from '@/components/ds/form/TextField'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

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
  kvkkHref: string | null
}
export interface DestekFormKonusu {
  id: string
  ad: string
  alt: string
  soruYerTutucu: string
  ek: { id: string; etiket: string; yerTutucu?: string; birim?: string }[]
}

/**
 * Destek formu arayüzü (URN-241). Alanlar prototipteki sırada ve konuya göre değişir. Gönderim ucu yok: bu parça veriyi
 * göndermez ve gönderme düğmesi çizmez (uç bağlanınca `ileri` verilir). Taslak saklama ve model arama bu sürümde yok.
 */
export function DestekFormu({ dil, metin, konular }: { dil: 'TR' | 'EN'; metin: DestekFormMetni; konular: readonly DestekFormKonusu[] }) {
  const mobil = React.useContext(OlcuBaglam)
  const [konu, setKonu] = React.useState(konular[0]?.id ?? '')
  const [soru, setSoru] = React.useState('')
  const [ek, setEk] = React.useState<Record<string, string>>({})
  const [ad, setAd] = React.useState('')
  const [eposta, setEposta] = React.useState('')
  const [tel, setTel] = React.useState('')
  const [dosyalar, setDosyalar] = React.useState<string[]>([])
  const [kvkk, setKvkk] = React.useState(false)
  const secili = konular.find((k) => k.id === konu) ?? konular[0]
  return (
    <FormFrame mobil={mobil} dil={dil}>
      <div data-ds-form="" className="flex flex-col gap-bosluk-14">
        <FieldLabel>{metin.konuB}</FieldLabel>
        <div role="radiogroup" aria-label={metin.konuB} style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-destek-konu)', gap: 'var(--bosluk-8)' }}>
          {konular.map((k) => (
            <ChoiceRow key={k.id} tur="tek" baslik={k.ad} alt={k.alt} secili={k.id === konu} onClick={() => setKonu(k.id)} boy="orta" style={{ height: '100%' }} />
          ))}
        </div>
        <TextField etiket={metin.soruB} yerTutucu={secili?.soruYerTutucu} cokSatir deger={soru} onDeger={setSoru} />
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
        <TextField etiket={metin.epostaB} zorunlu tip="email" otomatik="email" yerTutucu={metin.epostaPh} deger={eposta} onDeger={setEposta} />
        <TextField etiket={metin.telB} ek={metin.istege} tip="tel" otomatik="tel" yerTutucu={metin.telPh} aciklama={metin.telNot} deger={tel} onDeger={setTel} />
        <FileField baslik={metin.dosyaB} dugme={metin.dosyaDugme} dosyalar={dosyalar} onSec={(f) => setDosyalar(f.map((x) => x.name))} />
        <div data-form-alan="kvkk">
          <CheckboxField secili={kvkk} onDegis={setKvkk} zorunlu>
            {metin.kvkkHref === null ? (
              metin.kvkkLink
            ) : (
              <a href={metin.kvkkHref} target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}>
                {metin.kvkkLink}
              </a>
            )}{' '}
            {metin.kvkkSon}
          </CheckboxField>
        </div>
      </div>
    </FormFrame>
  )
}
