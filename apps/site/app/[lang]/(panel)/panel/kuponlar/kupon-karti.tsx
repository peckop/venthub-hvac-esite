import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import { ListeKartBasligi } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { panelTarih } from '@/lib/panel/tarih'
import { istanbulGunu } from '@/lib/panel/kuponlar/kupon-girdi'
import { ALAN_ETIKETI, gecerlilik, islemAnahtari, rozetSinifi } from '@/lib/panel/kuponlar/gorunum'
import type { GecmisDegeri, GecmisOkuma, GecmisSatiri, KuponKaydi } from '@/lib/panel/kuponlar/okuma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { paraYaz, tarihYaz } from '../site-siparisleri/siparis-karti'
import { DenemeAlani } from './deneme-alani'
import { KuponDurdur, KuponDuzenle, type KuponDurdurEylemi, type KuponGuncelleEylemi } from './kupon-yazma'
import { type KuponMetni, kuponFormMetni } from './metin-dilden'

const bolumBaslik = { margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 700 } as const
const bolumSatir = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' } as const
const PARA_BIRIMI = 'TRY'

const sayiYaz = (dil: Dil, x: number): string => new Intl.NumberFormat(dil, { maximumFractionDigits: 4 }).format(x)

/** İndirim türü adı; tanınmayan kod ham gösterilir (yeni tür eklenirse ekran çökmez, kod görünür). */
function turAdi(metin: KuponMetni, tur: string): string {
  return tur === 'percentage' ? metin['sy.tur-percent'] : tur === 'fixed_amount' ? metin['sy.tur-fixed'] : tur
}

function indirimMetni(k: KuponKaydi, dil: Dil, metin: KuponMetni): string {
  if (k.tur === 'percentage') return doldur(metin['sy.yuzde-v'], { v: sayiYaz(dil, k.deger) })
  if (k.tur === 'fixed_amount') return doldur(metin['sy.tutar-v'], { v: paraYaz(dil, k.deger, PARA_BIRIMI) })
  return `${k.tur} ${sayiYaz(dil, k.deger)}`
}

function gecerlilikMetni(k: KuponKaydi, dil: Dil, metin: KuponMetni): string {
  const g = gecerlilik(k)
  if (g.tur === 'suresiz') return metin['se.bitis-yok']
  const gun = (iso: string | null): string => (iso === null ? '—' : panelTarih(iso) || iso)
  return doldur(metin['sy.gecerlilik-v'], { a: gun(g.baslangic), b: gun(g.bitis) })
}

/** Geçmiş satırındaki değeri alanına göre yazar: durum, tür, tarih ve tutar biçimli; boş değer "—" (sınırda "∞"). */
function degerYaz(dil: Dil, metin: KuponMetni, alan: keyof typeof ALAN_ETIKETI, d: GecmisDegeri | undefined): string {
  if (d === undefined) return '—'
  if (alan === 'is_active') return d === true ? metin['ku.d-etkin'] : d === false ? metin['sy.pasif'] : '—'
  if (d === null) return alan === 'usage_limit' ? '∞' : '—'
  if (alan === 'discount_type') return turAdi(metin, String(d))
  if (alan === 'valid_from' || alan === 'valid_until') return typeof d === 'string' ? panelTarih(d) || d : '—'
  if (alan === 'minimum_order_amount') return typeof d === 'number' ? paraYaz(dil, d, PARA_BIRIMI) : '—'
  return typeof d === 'number' ? sayiYaz(dil, d) : String(d)
}

/** Tek geçmiş satırı: tarih · işlem · değişen alanlar · neden. Kişi kimliği (actor) okuma katmanında atıldığı için burada yoktur. */
function gecmisSatiri(g: GecmisSatiri, dil: Dil, metin: KuponMetni): string {
  const farklar = g.degisiklikler.map((c) => {
    const a = metin[ALAN_ETIKETI[c.alan]]
    return c.once === undefined ? doldur(metin['sy.k-fark-yeni'], { a, sonra: degerYaz(dil, metin, c.alan, c.sonra) }) : doldur(metin['sy.k-fark'], { a, once: degerYaz(dil, metin, c.alan, c.once), sonra: degerYaz(dil, metin, c.alan, c.sonra) })
  })
  return [tarihYaz(dil, g.tarih, true), metin[islemAnahtari(g.islem)], ...farklar, g.neden].filter((x): x is string => x !== null && x !== '').join(' · ')
}

/**
 * Tek kupon kartı (şartname KP-3..KP-5, E-4; prototip PanelSite.dc.html 107-111): `<details>` ile aç/kapa. "İşlem geçmişi" bölümü seçili kartta
 * (`gecmis` verilmiş, kart açık gelir) satırları, diğerlerinde "Geçmişi göster" bağlantısını çizer (her kart için ayrı okuma yapılmaz). Düzenleme alanları ve Kaydet / Durdur / Etkinleştir çizilir ama devre dışıdır ("Henüz açık değil"); Deneme alanı yazma değildir ve ÇALIŞIR.
 */
export interface KuponEylemleri {
  guncelle?: KuponGuncelleEylemi
  durdur?: KuponDurdurEylemi
}

export function KuponKarti({ k, dil, metin, gecmis, gecmisAdresi, eylemler, mobil = false }: { k: KuponKaydi; dil: Dil; metin: KuponMetni; gecmis?: GecmisOkuma; gecmisAdresi: string; eylemler?: KuponEylemleri; mobil?: boolean }) {
  const formMetni = kuponFormMetni(metin)
  const bilgi = [
    indirimMetni(k, dil, metin),
    gecerlilikMetni(k, dil, metin),
    doldur(metin['sy.kullanim-v'], { n: k.kullanilan, s: k.kullanimSiniri === null ? '∞' : k.kullanimSiniri }),
    k.enAzTutar === null ? null : doldur(metin['sy.enaz-v'], { t: paraYaz(dil, k.enAzTutar, PARA_BIRIMI) }),
  ].filter((x): x is string => x !== null)

  return (
    <Card data-kupon={k.id}>
      <details open={gecmis !== undefined}>
        <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
            <ListeKartBasligi>{k.kod}</ListeKartBasligi>
            <Badge sinif={rozetSinifi(k.aktif)}>{k.aktif ? metin['ku.d-etkin'] : metin['sy.pasif']}</Badge>
          </span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {bilgi.map((b, i) => (
              <span key={i}>{b}</span>
            ))}
          </span>
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingTop: 'var(--bosluk-12)', marginTop: 'var(--bosluk-12)' }}>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.dene']}</h2>
            <DenemeAlani
              kural={{ tur: k.tur, deger: k.deger, enAzTutar: k.enAzTutar, baslangic: k.baslangic, bitis: k.bitis, aktif: k.aktif, kullanilan: k.kullanilan, kullanimSiniri: k.kullanimSiniri }}
              dil={dil}
              metin={{
                etiket: metin['sy.f-dene'],
                bos: metin['sy.dene-ac'],
                ok: metin['sy.dene-ok'],
                uygulanmaz: metin['sy.dene-not_applicable'],
                sifir: metin['sy.dene-zero_discount'],
                gecersiz: metin['sy.dene-gecersiz'],
              }}
            />
          </section>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.gecmis']}</h2>
            {gecmis === undefined ? (
              <a href={gecmisAdresi}>{metin['sy.k-gecmis-goster']}</a>
            ) : gecmis.durum === 'yetkisiz' ? (
              <p style={bolumSatir}>{metin['sy.goruntuleme-yok']}</p>
            ) : gecmis.durum === 'olculemedi' ? (
              <p style={bolumSatir}>{metin['sy.gecmis-okunamadi']}</p>
            ) : gecmis.satirlar.length === 0 ? (
              <p style={bolumSatir}>{metin['sy.gecmis-yok']}</p>
            ) : (
              gecmis.satirlar.map((g) => (
                <p key={g.id} style={bolumSatir}>
                  {gecmisSatiri(g, dil, metin)}
                </p>
              ))
            )}
          </section>
          {/* Yazma yüzeyi (STS-115): eylem verilmezse (ölçüm yolu) çizilir ama devre dışıdır. Kod yalnız yeni kuponda yazılır; tür ve değer salt okunur (şartname KP-5). */}
          {/* `key` YOK (bilerek): kayıt yenilenince bileşen yeniden kurulmaz, başarı iletisi ve yazılan girdi kalır. Kayıp güncelleme koruması KuponDuzenle içindedir: dokunulmayan alan yeni kaydı alır, yalnız dokunulan alan gönderilir, kayıt damgası değişince onay penceresi kapanır. */}
          <KuponDuzenle
            kupon={{
              id: k.id,
              turAdi: turAdi(metin, k.tur),
              degerMetni: sayiYaz(dil, k.deger),
              ilk: { baslangic: istanbulGunu(k.baslangic), bitis: istanbulGunu(k.bitis), sinir: k.kullanimSiniri === null ? '' : String(k.kullanimSiniri), enaz: k.enAzTutar === null ? '' : String(k.enAzTutar) },
              kullanilan: k.kullanilan,
              guncelleme: k.guncelleme,
            }}
            eylem={eylemler?.guncelle}
            metin={formMetni}
            mobil={mobil}
          />
          <KuponDurdur kuponId={k.id} aktif={k.aktif} guncelleme={k.guncelleme} eylem={eylemler?.durdur} metin={formMetni} mobil={mobil} />
        </div>
      </details>
    </Card>
  )
}
