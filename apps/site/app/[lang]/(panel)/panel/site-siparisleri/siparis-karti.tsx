import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { ListeKartBasligi } from '@/components/panel/liste'
import { panelTarih } from '@/lib/panel/tarih'
import { GecisAlani } from '@/components/panel/yazma-ortak/gecis-alani'
import { kapaliGecisler, rozetSinifi, SIPARIS_SONRAKI, sonrakiDurumlar } from '@/lib/panel/site-siparisleri/gorunum'
import type { SiparisKaydi } from '@/lib/panel/site-siparisleri/okuma'
import { gecisSecenekleri } from '@/lib/panel/yazma-ortak/gecis'
import { yazmaMetni } from '@/lib/panel/yazma-ortak/metin'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { DURUM_ANAHTARI, doldur, EYLEM_ANAHTARI, kodMetni, ODEME_ANAHTARI, type SiparisMetni } from './metin-dilden'

const ZAMAN_DILIMI = 'Europe/Istanbul'

/** Durum geçişi sunucu eylemi (`eylemler.ts` `gecSiparis`); verilmezse (ölçüm yolu) geçiş düğmeleri çizilir ama devre dışıdır. */
export type SiparisEylemi = (siparisId: string, hedef: string, neden: string, beklenen: string) => Promise<IslemSonucu>

export function tarihYaz(dil: Dil, iso: string, saatli: boolean): string {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return iso
  return saatli
    ? t.toLocaleString(dil, { dateStyle: 'short', timeStyle: 'short', timeZone: ZAMAN_DILIMI })
    : t.toLocaleDateString(dil, { dateStyle: 'medium', timeZone: ZAMAN_DILIMI })
}

/** Tutar siparişin kendi para biriminde; geçersiz birim kodu ham yazılır (ekran çökmez). */
export function paraYaz(dil: Dil, tutar: number, birim: string): string {
  try {
    return new Intl.NumberFormat(dil, { style: 'currency', currency: birim }).format(tutar)
  } catch {
    return `${tutar} ${birim}`
  }
}

function odemeYontemi(metin: SiparisMetni, kod: string): string {
  const k = kod.toLowerCase()
  if (['iyzico', 'kart', 'card', 'credit_card'].includes(k)) return metin['sy.odeme-kart']
  if (['havale', 'eft', 'bank_transfer'].includes(k)) return metin['js.Havale']
  return kod
}

function teslimSekli(metin: SiparisMetni, kod: string): string {
  return ['magaza', 'pickup', 'store_pickup', 'store'].includes(kod.toLowerCase()) ? metin['ck.y-magaza'] : metin['sy.teslim-kargo']
}

const bolumBaslik = { margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 700 } as const
const bolumSatir = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' } as const

/**
 * Tek sipariş kartı (STS-107; prototip PanelSite.dc.html 23-31): `<details>` ile aç/kapa, başlıkta durum ve ödeme rozetleri, bilgi satırı.
 * Durum değiştiren HER düğme ve alan çizilir ama devre dışıdır ("Henüz açık değil"): yazma dilimi ayrı. Teslim edilmiş siparişte `İptal et`
 * çizilmez (D2 kararı 3), ödeme durumu geçiş düğmesi hiç çizilmez (D2 kararı 1).
 */
export function SiparisKarti({ s, dil, metin, eylem, mobil = false }: { s: SiparisKaydi; dil: Dil; metin: SiparisMetni; eylem?: SiparisEylemi; mobil?: boolean }) {
  const HAD = metin['pu.henuz-acik-degil']
  const sonraki = sonrakiDurumlar(s.durum)
  const secenekler = gecisSecenekleri(s.durum, SIPARIS_SONRAKI, kapaliGecisler(s))
  const sonDurum = sonraki.length === 0
  // Prototip PanelSite.dc.html:74: "{taşıyıcı} · takip {no}" ve "Kupon {kod} · − {tutar}". Parçalardan biri yoksa o parça yazılmaz (eksik kısmı uydurmayız).
  const kargoBilgisi =
    s.tasiyici !== null && s.takipNo !== null ? doldur(metin['sy.kargo-v'], { k: s.tasiyici, n: s.takipNo }) : [s.tasiyici, s.takipNo].filter((x): x is string => x !== null).join(' · ')
  const kupon =
    s.kuponKodu === null ? null : s.kuponIndirimi === null ? s.kuponKodu : doldur(metin['sy.kupon-v'], { k: s.kuponKodu, t: paraYaz(dil, s.kuponIndirimi, s.paraBirimi) })
  const bilgi = [
    s.eposta ?? metin['sy.misafir'],
    paraYaz(dil, s.toplam, s.paraBirimi),
    s.odemeYontemi === null ? null : odemeYontemi(metin, s.odemeYontemi),
    kargoBilgisi === '' ? null : kargoBilgisi,
    kupon,
  ].filter((x): x is string => x !== null && x !== '')
  const adresSatiri = [s.adres, s.teslim === null ? null : teslimSekli(metin, s.teslim)].filter((x): x is string => x !== null && x !== '')
  const kapali = (ad: string, tur: 'ana' | 'cerceveli', anahtar: string) => (
    <Button key={anahtar} tur={tur} disabled aria-disabled="true" title={HAD}>
      {ad}
    </Button>
  )

  return (
    <Card data-siparis={s.id}>
      <details>
        <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
            <ListeKartBasligi>{s.no} · {panelTarih(s.tarih)}</ListeKartBasligi>
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              <Badge sinif={rozetSinifi(s.durum)}>{kodMetni(metin, DURUM_ANAHTARI, s.durum)}</Badge>
              {s.odemeDurumu === null ? null : <Badge sinif={rozetSinifi(s.odemeDurumu)}>{kodMetni(metin, ODEME_ANAHTARI, s.odemeDurumu)}</Badge>}
            </span>
          </span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {bilgi.map((b, i) => (
              <span key={i}>{b}</span>
            ))}
          </span>
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingTop: 'var(--bosluk-12)', marginTop: 'var(--bosluk-12)' }}>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['tk.kalemler']}</h2>
            {s.kalemler.map((k, i) => (
              <p key={i} style={bolumSatir}>
                {doldur(metin['sy.kalem'], { ad: k.ad, n: k.adet, f: paraYaz(dil, k.fiyat, s.paraBirimi) })}
              </p>
            ))}
          </section>
          {adresSatiri.length === 0 ? null : (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
              <h2 style={bolumBaslik}>{metin['bl.adr-teslimat']}</h2>
              <p style={bolumSatir}>{adresSatiri.join(' · ')}</p>
            </section>
          )}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.notlar']}</h2>
            {s.notlar === null ? (
              <p style={bolumSatir}>{metin['sy.notlar-okunamadi']}</p>
            ) : s.notlar.length === 0 ? (
              <p style={bolumSatir}>{metin['sy.not-yok']}</p>
            ) : (
              s.notlar.map((n, i) => (
                <p key={i} style={bolumSatir}>
                  {tarihYaz(dil, n.tarih, true)} · {n.metin}
                </p>
              ))
            )}
          </section>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.gecmis']}</h2>
            {s.gecmis === null ? (
              <p style={bolumSatir}>{metin['sy.gecmis-okunamadi']}</p>
            ) : s.gecmis.length === 0 ? (
              <p style={bolumSatir}>{metin['sy.gecmis-yok']}</p>
            ) : (
              s.gecmis.map((g, i) => (
                <p key={i} style={bolumSatir}>
                  {[
                    tarihYaz(dil, g.tarih, true),
                    g.sonra === null ? null : `${g.once === null ? '' : kodMetni(metin, DURUM_ANAHTARI, g.once) + ' → '}${kodMetni(metin, DURUM_ANAHTARI, g.sonra)}`,
                    g.odeme === null ? null : kodMetni(metin, ODEME_ANAHTARI, g.odeme),
                    g.neden,
                    g.tutar === null ? null : paraYaz(dil, g.tutar, s.paraBirimi),
                  ]
                    .filter((x): x is string => x !== null && x !== '')
                    .join(' · ')}
                </p>
              ))
            )}
          </section>
          {/* Yazma yüzeyi: hepsi devre dışı (STS-107 yalnız okuma). Alanlar kartta bir kez durur; hangi alanın çizileceği sonraki adımlardan gelir. */}
          {secenekler.length === 0 ? null : (
            <GecisAlani
              secenekler={secenekler}
              etiketler={Object.fromEntries(secenekler.map((o) => [o.hedef, kodMetni(metin, EYLEM_ANAHTARI, o.hedef)]))}
              kayitId={s.id}
              beklenen={s.guncelleme}
              eylem={eylem}
              metin={yazmaMetni(metin)}
              basariMetni={metin['sy.oldu-islem']}
              mobil={mobil}
            />
          )}
          {/* Henüz açık olmayan yüzey: İç not, Not ekle, İade aç, Satış siparişini aç (kargoya verildi ve elle Ödendi de burada yok: geçiş düğmesi devre dışıdır). */}
          <div title={HAD} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' }}>
              <TextField etiket={metin['sy.f-not']} cokSatir disabled />
              {sonraki.includes('shipped') ? <TextField etiket={metin['sv.kargo']} disabled /> : null}
              {sonraki.includes('shipped') ? <TextField etiket={metin['sy.f-takip']} disabled /> : null}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              {kapali(metin['cp.y-not'], 'cerceveli', 'not')}
              {['shipped', 'delivered'].includes(s.durum) ? kapali(metin['sy.iade-ac'], 'cerceveli', 'iade') : null}
              {kapali(metin['sy.erp-ac'], 'cerceveli', 'erp')}
            </div>
            {sonDurum ? <p style={bolumSatir}>{metin['sy.son-durum']}</p> : null}
          </div>
        </div>
      </details>
    </Card>
  )
}
