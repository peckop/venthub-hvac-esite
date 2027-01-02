import { Button } from '@/components/ds/button'
import type { Dil } from '@/lib/dil'

import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * "Garantili ürünlerim" tablosu ve boş durum varyantları (STS-58, IS-13, HT-23; prototip `HesapIadeServis.dc` GarantiliUrunlerim: `grBos`/`grBosYazi`/`grL`).
 *  - Dolu: Cihaz (ad · SKU) · Seri no · Sevk tarihi · Garanti bitişi · Kalan ("N gün" ya da "Doldu"; 60 günden azsa kırmızı vurgu) · "Servis talebi aç".
 *    Satırlar garanti bitişine göre artan sıralanır (prototip). Seri yoksa "–".
 *  - Boş: üç yazı varyantı (prototip `grBosYazi`): hesap müşteri kaydıyla eşleşmedi, eşleşti ama sevk edilmiş seri numaralı cihaz yok, oturumsuz.
 *
 * Garantinin veri kaynağı (satış ve stok kaydı: kesilmiş irsaliye ürünleri, seri, garanti bitişi) gelince bağlanır: bugün üretimde satır VERİLMEZ, bu yüzden
 * ekran hep boş durumdadır ve hiçbir tarih ya da cihaz uydurulmaz. Bileşen yalnız verilen satırı çizer.
 */

export interface GarantiSatiri {
  id: string
  ad: string
  sku: string
  seri: string | null
  /** Sevk tarihi (ISO). */
  sevk: string
  /** Garanti bitişi (YYYY-MM-DD). */
  bitis: string
}

/** Boş durum varyantı (prototip `grBosYazi`): `cari-yok` = hesap müşteri kaydıyla eşleşmedi; `bos` = eşleşti ama cihaz yok; `giris-yok` = oturumsuz. */
export type GarantiBosDurumu = 'cari-yok' | 'bos' | 'giris-yok'

/** Prototipteki eşik: bundan az gün kalan satır kırmızı vurgulanır (`k < 60`). */
export const GARANTI_UYARI_GUN = 60

const BOS_ANAHTAR: Record<GarantiBosDurumu, HesapAnahtari> = {
  'cari-yok': 'isv.gr-bos-cari',
  bos: 'isv.gr-bos',
  'giris-yok': 'isv.bos-giris',
}

/** Boş durum yazısının sözlük anahtarı. */
export function garantiBosAnahtari(durum: GarantiBosDurumu): HesapAnahtari {
  return BOS_ANAHTAR[durum]
}

/** Bugünden bitişe tam gün sayısı (prototip `gunFark`); bozuk tarihte `null`. Negatif = doldu. */
export function garantiKalanGun(bitis: string, bugun: string): number | null {
  const b = Date.parse(`${bitis}T00:00:00Z`)
  const t = Date.parse(`${bugun}T00:00:00Z`)
  if (Number.isNaN(b) || Number.isNaN(t)) return null
  return Math.round((b - t) / 86_400_000)
}

/** "Garantisi dolacak" kutusunun cihazları (prototip HesapIadeServis.dc: garantisi sürüyor ve en çok GARANTI_UYARI_GUN gün kaldı), bitişe göre. */
export function garantisiDolacaklar(satirlar: readonly GarantiSatiri[], bugun: string): { satir: GarantiSatiri; kalan: number }[] {
  return satirlar
    .map((satir) => ({ satir, kalan: garantiKalanGun(satir.bitis, bugun) }))
    .filter((x): x is { satir: GarantiSatiri; kalan: number } => x.kalan !== null && x.kalan >= 0 && x.kalan <= GARANTI_UYARI_GUN)
    .sort((a, b) => a.kalan - b.kalan)
}

/** Sayfa sonu "Garanti Süresi Dolacak (N)" kutusunun eşiği ve satır sınırı (prototip HesapIadeServis.dc:50: 0..90 gün, en çok 5). */
export const GARANTI_DOLACAK_KUTU_GUN = 90
export const GARANTI_DOLACAK_KUTU_SATIR = 5

/** Sayfa sonu kutusunun cihazları: garantisi sürüyor ve en çok 90 gün kaldı, en yakın bitiş önce, en çok 5. */
export function garantiSuresiDolacaklar(satirlar: readonly GarantiSatiri[], bugun: string): { satir: GarantiSatiri; kalan: number }[] {
  return satirlar
    .map((satir) => ({ satir, kalan: garantiKalanGun(satir.bitis, bugun) }))
    .filter((x): x is { satir: GarantiSatiri; kalan: number } => x.kalan !== null && x.kalan >= 0 && x.kalan <= GARANTI_DOLACAK_KUTU_GUN)
    .sort((a, b) => a.kalan - b.kalan)
    .slice(0, GARANTI_DOLACAK_KUTU_SATIR)
}

/** Bugünün Türkiye takvim günü (YYYY-MM-DD). */
export function bugunTarihi(an: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(an)
}

export function GarantiTablosu({
  m,
  dil,
  satirlar,
  bosDurum,
  bugun,
  onServis,
}: {
  m: (anahtar: HesapAnahtari) => string
  dil: Dil
  satirlar: readonly GarantiSatiri[]
  bosDurum: GarantiBosDurumu
  bugun: string
  /** "Servis talebi aç": servis panelini bu cihaz seçili açar (prototip: cihaz ve seri dolu gelir). */
  onServis: (satir: GarantiSatiri) => void
}) {
  if (satirlar.length === 0) {
    return <p data-isv-bos="">{m(garantiBosAnahtari(bosDurum))}</p>
  }
  const sirali = satirlar.slice().sort((a, b) => a.bitis.localeCompare(b.bitis))
  return (
    <div data-isv-kaydir="">
      <table aria-label={m('isv.gr-liste')} data-isv-tablo="">
        <thead>
          <tr>
            <th scope="col">{m('isv.gr-cihaz')}</th>
            <th scope="col">{m('isv.gr-seri')}</th>
            <th scope="col">{m('isv.gr-sevk')}</th>
            <th scope="col">{m('isv.gr-bitis')}</th>
            <th scope="col" data-isv-sag="">
              {m('isv.gr-kalan')}
            </th>
            <th scope="col">
              <span data-isv-gizli="">{m('isv.gr-servis')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sirali.map((s) => {
            const kalan = garantiKalanGun(s.bitis, bugun)
            const az = kalan !== null && kalan < GARANTI_UYARI_GUN
            return (
              <tr key={s.id}>
                <td>
                  <strong>{s.ad}</strong>
                  {` · ${s.sku}`}
                </td>
                <td>{s.seri ?? '–'}</td>
                <td>{siparisTarihi(s.sevk, dil)}</td>
                <td>{siparisTarihi(`${s.bitis}T00:00:00Z`, dil)}</td>
                <td data-isv-sag="" data-isv-gun="" data-garanti-kalan={az ? 'az' : 'tamam'}>
                  {kalan === null ? '–' : kalan >= 0 ? m('isv.gr-gun').replace('{n}', String(kalan)) : m('isv.gr-doldu')}
                </td>
                <td>
                  <Button tur="sade" data-isv-servis-btn="" onClick={() => onServis(s)}>
                    {m('isv.gr-servis')}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** "Garantisi dolacak" kutusu (prototip `AltKutular`): cihaz adı ve "tarih · N gün"; dolacak cihaz yoksa HİÇ çizilmez. */
export function GarantiDolacakKutusu({ m, dil, satirlar, bugun }: { m: (anahtar: HesapAnahtari) => string; dil: Dil; satirlar: readonly GarantiSatiri[]; bugun: string }) {
  const dolacak = garantisiDolacaklar(satirlar, bugun)
  if (dolacak.length === 0) return null
  return (
    <div data-isv-alt-kutular="">
      <section data-isv-alt-kutu="">
        <b>{m('isv.gd-b')}</b>
        {dolacak.map(({ satir, kalan }) => (
          <div key={satir.id} data-isv-alt-satir="">
            <span>{satir.ad}</span>
            <span data-isv-alt-ayrinti="">{m('isv.gd-alt').replace('{t}', siparisTarihi(`${satir.bitis}T00:00:00Z`, dil)).replace('{n}', String(kalan))}</span>
          </div>
        ))}
      </section>
    </div>
  )
}

/**
 * Sayfa sonu "Garanti Süresi Dolacak (N)" kutusu (prototip HesapIadeServis.dc:19, :50): 0..90 gün, en çok 5 satır, kalan gün sağda ("N gün"), 60 günün altı kırmızı, başlıkta "Kalan".
 * Prototipte :90'daki ikinci `gdL` tanımı :50'dekini ezip kalan günü boş bırakır (prototip kusuru, kopyalanmadı): burada kalan gün dolu. Dolacak cihaz yoksa HİÇ çizilmez.
 */
export function GarantiSuresiDolacakKutusu({ m, satirlar, bugun }: { m: (anahtar: HesapAnahtari) => string; satirlar: readonly GarantiSatiri[]; bugun: string }) {
  const dolacak = garantiSuresiDolacaklar(satirlar, bugun)
  if (dolacak.length === 0) return null
  return (
    <div data-isv-dolacak-uc="">
      <section aria-label={m('isv.gd-baslik').replace('{n}', String(dolacak.length))} data-isv-dolacak-kutu="">
        <div data-isv-kutu-ust="">
          <span>{m('isv.gd-baslik').replace('{n}', String(dolacak.length))}</span>
          <span>{m('isv.gd-kalan')}</span>
        </div>
        <div data-isv-dolacak-liste="">
          {dolacak.map(({ satir, kalan }) => (
            <div key={satir.id} data-isv-dolacak-satir="">
              <span>{satir.seri === null ? satir.ad : `${satir.ad} · ${satir.seri}`}</span>
              <strong data-isv-dolacak-gun="" data-garanti-kalan={kalan < GARANTI_UYARI_GUN ? 'az' : 'tamam'}>
                {m('isv.gr-gun').replace('{n}', String(kalan))}
              </strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
