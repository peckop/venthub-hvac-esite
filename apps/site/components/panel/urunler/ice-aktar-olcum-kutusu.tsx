'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { IceAktarKutusu, type IceAktarIlkDurum } from '@/components/panel/urunler/ice-aktar-kutusu'
import type { MevcutModel, SeriKaydi, TurKaydi } from '@/lib/panel/urunler/ice-aktar/onizleme'
import type { IceAktarDili, TeknikAlanlar } from '@/lib/panel/urunler/ice-aktar/tipler'
import type { YazimSatiri, YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'

/**
 * Ölçüm yolu kutu sarmalayıcısı (URN-408 ekran dilimi): kutu AÇIK başlar (ölçüm doğrudan kutuyu görsün); kapatılırsa "İçe aktar" düğmesiyle yeniden açılır
 * ve aynı başlangıç durumuna döner. Yazıcı SAHTEDİR: ağ ve veritabanı yok, her satır yazılmış sayılır. Üretimde bu sarmalayıcı yoktur; kutuyu liste açar.
 */

const GECIKME_MS = 250

export async function sahteYaz(parca: readonly YazimSatiri[]): Promise<YazimSonucu> {
  await new Promise<void>((coz) => setTimeout(coz, GECIKME_MS))
  return {
    ok: true,
    rapor: {
      eklenen: parca.filter((s) => s.tur === 'yeni').length,
      guncellenen: parca.filter((s) => s.tur === 'guncel').length,
      degismeyen: 0,
      hatalar: [],
      atlananTeknik: 0,
      yayinaAlinmayan: 0,
      arsivDurumuKorunan: 0,
      yazilanSatirlar: parca.map((s) => s.satirNo),
    },
  }
}

export function IceAktarOlcumKutusu({
  dil,
  metin,
  ilkDurum,
  mevcut,
  seriler,
  turler,
  teknik,
}: {
  readonly dil: IceAktarDili
  readonly metin: Readonly<Record<string, string>>
  readonly ilkDurum?: IceAktarIlkDurum
  readonly mevcut: readonly (readonly [string, MevcutModel])[]
  readonly seriler: readonly SeriKaydi[]
  readonly turler: readonly TurKaydi[]
  readonly teknik: TeknikAlanlar
}) {
  const [acik, setAcik] = useState(true)
  return (
    <div data-panel-olcum-ice-aktar="">
      <Button tur="cerceveli" onClick={() => setAcik(true)}>
        {metin['pu.ice'] ?? ''}
      </Button>
      <IceAktarKutusu acik={acik} onKapat={() => setAcik(false)} dil={dil} metin={metin} mevcut={new Map(mevcut)} seriler={seriler} turler={turler} teknik={teknik} ilkDurum={ilkDurum} onUygula={sahteYaz} />
    </div>
  )
}
