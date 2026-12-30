// Stil dosyası sunucu girişinden alınır (hesapla.tsx ile aynı gerekçe: istemci dosyası CSS içe alırsa sözlük sızma kapısı yolu çözemez).
import './hesapla-giris.css'
import Link from 'next/link'
import { Badge } from '@/components/ds/surface/Badge'
import { sozluk } from '@/i18n'
import { ihtiyacSatirlari, type AracKaydi, type IhtiyacKimligi } from '@/lib/hesaplayici/araclar'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { AdimCizimi, GirisSahneTanim, GirisSahnesi } from './hesapla-giris-sahne'
import { buyukHarf } from './hesapla-yazi'
import { haMetinSuz, metinKur, seritMetni, type HesaplaMetinFn } from './hesapla-ortak'
import { HesaplaSerit } from './hesapla-serit'

/**
 * Hesapla giriş ekranı "Neyi çözmek istiyorsunuz?" (TSR-331; şartname HS3-31…HS3-76). SUNUCU bileşeni; statik/ISR (çerez, başlık, `searchParams` okunmaz).
 * Veri yoktur: sayfa metin ve bağlantıdan oluşur, oturumlu ve oturumsuz hâl aynıdır, JS kapalıyken bütün bağlantılar çalışır (HS3-75). Tek istemci ucu telefon kipi
 * için yol satırıdır (`HesaplaSerit`).
 *
 * Kartlar ve satırlar `lib/hesaplayici/araclar.ts` kaydından okunur (HS3-2); açık araç adresi `rotaAdresi('sabit', adresKimligi, dil)` ile gelir, "Hazırlanıyor" satırı
 * bağlantısız, adressiz, düz kutudur (HS3-42, HS3-48). Adresi çözülemeyen açık araç da "Hazırlanıyor" biçiminde çizilir (404'e giden bağlantı çıkmaz, HS3-49).
 */

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page'
const KAP_STILI: React.CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }

interface KartTanimi {
  kimlik: IhtiyacKimligi
  baslik: string
  cumle: string
}

/** Kart başlığı ve cümlesinin sözlük anahtarları (HS3-43…HS3-47); sıra örnektekiyle aynıdır. */
const KARTLAR: readonly KartTanimi[] = [
  { kimlik: 'oda', baslik: 'ha.giris-oda', cumle: 'ha.giris-oda-c' },
  { kimlik: 'otopark', baslik: 'ha.giris-otopark', cumle: 'ha.giris-otopark-c' },
  { kimlik: 'kapi', baslik: 't.kapi', cumle: 'ha.giris-kapi-c' },
  { kimlik: 'isi', baslik: 'ha.giris-isi', cumle: 'ha.giris-isi-c' },
  { kimlik: 'end', baslik: 'ha.giris-end', cumle: 'ha.giris-end-c' },
]

/** Beş adım (HS3-55): başlık ve cümle anahtarları. */
const ADIMLAR: readonly { no: 1 | 2 | 3 | 4 | 5; baslik: string; cumle: string }[] = [
  { no: 1, baslik: 'ha.giris-adim-1', cumle: 'ha.giris-adim-1-c' },
  { no: 2, baslik: 'js.çizim', cumle: 'ha.giris-adim-2-c' },
  { no: 3, baslik: 'js.Sonuç', cumle: 'ha.giris-adim-3-c' },
  { no: 4, baslik: 'hp.oner', cumle: 'ha.giris-adim-4-c' },
  { no: 5, baslik: 'ha.detay-secim', cumle: 'ha.giris-adim-5-c' },
]

function Ok() {
  return (
    <svg width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M3 8H13M9 4L13 8L9 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Satir({ kayit, dil, A }: { kayit: AracKaydi; dil: Dil; A: HesaplaMetinFn }) {
  const adres = kayit.acik && kayit.adresKimligi !== null ? rotaAdresi('sabit', kayit.adresKimligi, dil) : null
  const ad = A(kayit.ad)
  if (adres === null) {
    /* HS3-42/72: bağlantı ve düğme DEĞİL, odak almaz, `aria-disabled` yok (öğe denetim değil); "Isı geri kazanım, Hazırlanıyor" düz metin olarak okunur. */
    return (
      <li>
        <div className="ha-giris-bekle">
          <span>{ad}</span>
          <Badge dil={dil === 'en' ? 'EN' : 'TR'}>{A('js.Hazırlanıyor')}</Badge>
        </div>
      </li>
    )
  }
  const alt = kayit.alt === undefined ? null : A(kayit.alt)
  return (
    <li>
      {/* HS3-71: erişilebilir ad "Otopark kat planı, Fanları plan üstünde yerleştirin" (iki satırlı içerik virgülsüz birleşmesin). */}
      <Link className="ha-giris-git" href={adres} aria-label={alt === null ? undefined : A('ha.giris-bag-oku', { ad, alt })}>
        <span>
          {ad}
          {alt === null ? null : <small>{alt}</small>}
        </span>
        <Ok />
      </Link>
    </li>
  )
}

export function hesaplaGirisGovdesi(dil: Dil) {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const A = metinKur(haMetinSuz(s, dil))
  const anasayfa = `/${dil}`
  /* Yol satırı: "Anasayfa › Hesapla"; son parça (bulunulan sayfa) bağlantısız (HS3-33). */
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfa }, { ad: A('t.hesapla') }]
  return (
    <main id="icerik" data-tur="hesapla-giris" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <GirisSahneTanim />
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        <div data-hesapla-serit="" style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-20))' }}>
          <HesaplaSerit konum={konum} metin={seritMetni(s)} />
        </div>
        <div data-vh-hesapla-giris="" data-screen-label="Hesapla" lang={dil} className="ha-giris" style={KAP_STILI}>
          <h1>{A('ha.giris-baslik')}</h1>
          <p className="ha-giris-alt">{A('ha.giris-alt')}</p>
          <div className="ha-giris-kartlar">
            {KARTLAR.map((k) => (
              <section key={k.kimlik} className="ha-giris-kart" aria-labelledby={`ha-giris-k-${k.kimlik}`}>
                <div className="ha-giris-resim">
                  <GirisSahnesi kimlik={k.kimlik} />
                </div>
                <div className="ha-giris-ic">
                  <h2 id={`ha-giris-k-${k.kimlik}`}>{A(k.baslik)}</h2>
                  <p>{A(k.cumle)}</p>
                  <ul>
                    {ihtiyacSatirlari(k.kimlik).map((kayit) => (
                      <Satir key={kayit.kimlik} kayit={kayit} dil={dil} A={A} />
                    ))}
                  </ul>
                </div>
              </section>
            ))}
          </div>
          <section className="ha-giris-duzen" aria-labelledby="ha-giris-sira">
            <h2 id="ha-giris-sira">{A('ha.giris-sira')}</h2>
            <ol className="ha-giris-adimlar">
              {ADIMLAR.map((a) => (
                <li key={a.no}>
                  <AdimCizimi no={a.no} />
                  <h3>{`${a.no}. ${buyukHarf(A(a.baslik), dil === 'en' ? 'EN' : 'TR')}`}</h3>
                  <p>{A(a.cumle)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </main>
  )
}
