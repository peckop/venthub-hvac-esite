'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useSyncExternalStore } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { type FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Panel } from '@/components/ds/surface/Panel'
import { type ListeEylemi, type ListeSutunu, IstemciListe } from '@/components/panel/liste'
import type { DisaAktarSonucu } from '@/lib/panel/kullanicilar/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { TopluSonuc } from '@/lib/panel/liste/secim'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { RolDegistir, kullaniciHataMetni } from './rol-degistir'
import type { KullaniciListesiMetni, KullaniciSatiri } from './toplu-rol'

/**
 * Kullanıcılar MASAÜSTÜ tablosu (STS-135): ortak liste kalıbının (`IstemciListe`) tablo, arama, sıralama, satıra tıkla hızlı bakış ve çoklu seçim özellikleriyle çizilir
 * (prototip `kullanicilar-mantik.js:18`: Kullanıcı · Rol · Durum · Son giriş). Her genişlikte tek bileşen çizilir; `toplu-rol.tsx` yalnız boş durumu ve bu tabloyu bağlar.
 *
 * YAZMA YOLU YENİ DEĞİLDİR: tek rol `RolDegistir` (mevcut form ve sunucu eylemi, hızlı bakış çekmecesinde); yetki kapısı, son sahip kuralı ve kendi rolünü değiştirememe
 * SUNUCU eyleminde ve veritabanındadır. Toplu rol kodu yerinde durur ama `kapat.secim` ile erişilemez; CSV ve Excel sunucu eylemleri (`eylemler.ts`) ekrana bağlı değildir.
 *
 * KVKK: arama metni adrese yazılmaz (`aramaAdreste = false`; kişi adı ve e-posta URL'e sızmaz). Kalıbın tarayıcıda dosya üreten dışa aktarma menüsü kapalıdır
 * (`kapat.disaAktar`): `admin_audit_log` izini atlatırdı. Prototipte kullanıcı tablosu için İndir yoktur, rayda İndir bloğu çizilmez. Kalıbın Kayıtlı görünümler
 * bloğu `ListToolbar.gorunumKayit` deposundan gelir.
 */

export interface KullaniciTablosuProps {
  satirlar: readonly KullaniciSatiri[]
  secenekler: readonly { deger: string; ad: string }[]
  metin: KullaniciListesiMetni
  /** Kalıp ve DS sözcükleri (sunucuda `tabloMetniDilden`). */
  tabloMetni: Readonly<Record<string, string>>
  dil: ListeDili
  topluSinir: number
  rolEylemi?: (hedefId: string, yeniRol: string) => Promise<KullaniciSonucu>
  topluEylemi?: (hedefIdler: string[], yeniRol: string) => Promise<TopluSonucu>
  /** Denetim izli dışa aktarma sunucu eylemleri sayfaya bağlıdır ama bu tablo kullanmaz: prototipte kullanıcı tablosu için İndir yoktur, rayda çizilmez. */
  csvEylemi?: (dil: string) => Promise<DisaAktarSonucu>
  excelEylemi?: (dil: string) => Promise<DisaAktarSonucu>
}

/** Kayıtlı görünüm deposu (DS `ListToolbar.gorunumKayit`) değişince `vh-gorunum` olayı gelir; blok bu olayla yenilenir. */
const gorunumAbone = (f: () => void): (() => void) => {
  window.addEventListener('vh-gorunum', f)
  return () => window.removeEventListener('vh-gorunum', f)
}

/** Verisi okunamayan hücre (durum ve son giriş sitede yoktur). */
const VERISIZ = '—'

const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

interface Bekleyen {
  readonly kayitlar: readonly KullaniciSatiri[]
  readonly coz: (sonuc: TopluSonuc | undefined) => void
}

interface Ozet {
  readonly basarili: number
  readonly basarisiz: number
  readonly hatalar: readonly { id: string; kod: string }[]
}

export function KullaniciTablosu({ satirlar, secenekler, metin, tabloMetni, dil, topluSinir, rolEylemi, topluEylemi }: KullaniciTablosuProps) {
  const router = useRouter()
  const [rol, setRol] = useState(secenekler[0]?.deger ?? '')
  const [bekleyen, setBekleyen] = useState<Bekleyen | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [hata, setHata] = useState<string | null>(null)
  const [ozet, setOzet] = useState<Ozet | null>(null)
  // Çift tıklama koruması: state güncellenmeden gelen ikinci çağrıyı eşzamanlı ref keser.
  const surer = useRef(false)
  // Sunucu ve ilk istemci çizimi `[]` görür (hydration uyuşmaz olmaz); depo istemcide okunur.
  const kayitliHam = useSyncExternalStore(gorunumAbone, ListToolbar.gorunumKayit.ham, () => '[]')

  const kim = (s: KullaniciSatiri): string => s.ad ?? s.eposta ?? '—'
  const adBul = (id: string): string => {
    const s = satirlar.find((x) => x.id === id)
    return s === undefined ? '—' : kim(s)
  }
  const rolAdiBul = (kod: string): string => secenekler.find((s) => s.deger === kod)?.ad ?? kod

  const sutunlar: ListeSutunu<KullaniciSatiri>[] = [
    {
      id: 'kim',
      ad: metin.kimSutunu,
      esnek: true,
      metin: (s) => `${kim(s)} ${s.eposta ?? ''}`.trim(),
      siraAnahtar: (s) => kim(s).toLocaleLowerCase(dil),
      // Prototip (mantik:21): ana `ad · siz`; alt satır e-posta YALNIZ ad varken (adı olmayanda e-posta zaten ana satırdır).
      hucre: (s) => ({ ana: s.ben ? `${kim(s)} · ${metin.ben}` : kim(s), alt: s.ad !== null && s.eposta !== null ? s.eposta : undefined }),
    },
    // Prototip (mantik:20): Rol düz metindir (rozet yok); sol süzgeç rayında Rol bloğu bu sütundan gelir (`suzgec`).
    { id: 'rol', ad: metin.rolSutunu, genislik: 'var(--sutun-rozet)', metin: (s) => s.rolAdi, suzgecDeger: (s) => s.rol, suzgec: { baslik: metin.rolSutunu, etiket: (kod) => satirlar.find((s) => s.rol === kod)?.rolAdi ?? kod }, hucre: (s) => s.rolAdi },
    // Durum ve son giriş verisi sitede yoktur (user_profiles'ta durum, auth son girişi okunmaz): okunamayan hücre "—".
    { id: 'durum', ad: metin.durumSutunu, genislik: 'var(--sutun-rozet)', metin: () => VERISIZ, hucre: () => ({ tanimsiz: true }) },
    { id: 'son', ad: metin.sonSutunu, genislik: 'var(--sutun-orta)', metin: () => VERISIZ, hucre: () => ({ tanimsiz: true }) },
  ]
  /**
   * Süzgeç rayı blokları (prototip `liste-kalip.js`: Kayıtlı görünümler önce, ardından kalıbın blokları). Kayıtlı görünüm yoksa blok çizilmez; adres sorgusu yalnız
   * rol süzgecini taşır (arama adrese yazılmaz, kişisel veri saklanmaz). Prototipte kullanıcı tablosu için İndir bloğu yoktur; rayda çizilmez.
   */
  const rayDuzeni = (varsayilan: FilterRailBlok[]): FilterRailBlok[] => {
    const depo = ListToolbar.gorunumKayit
    const kayitli = depo.coz(kayitliHam)
    const sorgu = kayitli.length === 0 ? '' : depo.sorgu()
    const baslangic: FilterRailBlok[] =
      kayitli.length === 0
        ? []
        : [
            {
              id: '__kayitli',
              baslik: tabloMetni['tk.tt-gorunumler'] ?? '',
              ogeler: kayitli.map((g) => ({
                id: `k:${g.id}`,
                ad: `\u2605 ${g.ad}`,
                secili: sorgu === g.q,
                onClick: () => depo.ac(g),
                sil: { etiket: `${tabloMetni['lt.gorunum-sil'] ?? ''}: ${g.ad}`, onClick: () => depo.sil(g.id) },
              })),
            },
          ]
    return [...baslangic, ...varsayilan]
  }

  const kapaliEylem = (ad: string, tehlike = false): ListeEylemi => ({ ad: `${ad} (${metin.henuzAcik})`, disabled: true, tehlike })
  /** Hızlı bakıştaki "Rolü değiştir": rol formuna odaklanır (form çekmecenin gövdesindedir). */
  const rolFormunaGit = (): void => {
    document.querySelector<HTMLElement>('[data-rol-formu] select, [data-rol-formu] button')?.focus()
  }

  /** Toplu rol: yalnız DEĞİŞTİRİLEBİLİR satırlar eyleme gider (aynı sunucu eylemi, aynı yetki kapısı); öteki satırlar nedeniyle başarısız sayılır. */
  const uygula = async (b: Bekleyen): Promise<void> => {
    if (surer.current || topluEylemi === undefined) return
    surer.current = true
    setBekliyor(true)
    setHata(null)
    try {
      const gidecek = b.kayitlar.filter((s) => s.degistirilebilir)
      const engelli = b.kayitlar.filter((s) => !s.degistirilebilir).map((s) => ({ id: s.id, kod: s.ben ? 'kendi-rol' : 'sahip' }))
      const sonuc = gidecek.length === 0 ? null : await topluEylemi(gidecek.map((s) => s.id), rol)
      if (sonuc !== null && !sonuc.ok) {
        setHata(kullaniciHataMetni(sonuc.hata.kod, metin.hata))
        return
      }
      const hatalar = [...engelli, ...(sonuc === null ? [] : sonuc.hatalar)]
      setBekleyen(null)
      setOzet({ basarili: sonuc === null ? 0 : sonuc.basarili, basarisiz: hatalar.length, hatalar })
      b.coz({ basarili: sonuc === null ? [] : gidecek.map((s) => s.id).filter((id) => !hatalar.some((h) => h.id === id)), hatali: hatalar.map((h) => h.id) })
      router.refresh()
    } catch {
      setHata(metin.hata.ag)
      // Sıralı yazımın ortasında bağlantı kopmuş olabilir: sunucudaki gerçek roller yeniden okunur.
      router.refresh()
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const vazgec = (): void => {
    if (surer.current || bekleyen === null) return
    bekleyen.coz(undefined)
    setBekleyen(null)
    setHata(null)
  }

  const secimSayisi = bekleyen?.kayitlar.length ?? 0
  const sinirAsildi = secimSayisi > topluSinir

  return (
    <>
      <IstemciListe<KullaniciSatiri>
        ad="kullanicilar"
        etiket={metin.listeEtiketi}
        sutunAnahtar="ku-liste"
        sutunlar={sutunlar}
        kimlik={(s) => s.id}
        kayitlar={satirlar}
        metin={tabloMetni}
        dil={dil}
        suzgecSutunlari={['rol']}
        aramaAdreste={false}
        aramaMetni={(s) => `${kim(s)} ${s.eposta ?? ''} ${s.rolAdi}`}
        varsayilanSira={{ id: 'kim', yon: 'artan' }}
        // Prototipte bu listede alt durum şeridi yoktur (kabuk durum satırı başlığın altındadır).
        altDurum={false}
        suzgecBlokDuzeni={rayDuzeni}
        kapat={{
          disaAktar: 'Kalıbın tarayıcı menüsü dosyayı istemcide üretir ve admin_audit_log izini atlatırdı; İndir bloğu (rayda) sunucu eylemiyle iz yazarak indirir.',
          gorunum: 'Prototipte bu listede Tablo/Kart anahtarı yok (liste-kalip.js GORUNUM: kullanıcılar için yalnız tablo); telefonda kart kalıpça gelir.',
          secim: 'Seçim, toplu rol ve toplu dışa aktarma bu dilimde açık değil: tarayıcıdan dosya üretimi iz yazmaz, toplu rol tek rol yolundan ayrı yazma yüzeyidir; rol değiştirme satırın menüsünde.',
        }}
        satirEylemleri={(s) => [
          { ad: metin.rolDegistirAd, bakisAc: true, disabled: !s.degistirilebilir },
          kapaliEylem(metin.kapaliEylemler.sube),
          kapaliEylem(metin.kapaliEylemler.limit),
          kapaliEylem(metin.kapaliEylemler.pasif),
          kapaliEylem(metin.kapaliEylemler.kaldir, true),
        ]}
        topluEylemler={[
          {
            ad: metin.topluUygula,
            disabled: topluEylemi === undefined,
            onClick: (kayitlar) =>
              new Promise<TopluSonuc | undefined>((coz) => {
                setOzet(null)
                setHata(null)
                setBekleyen({ kayitlar, coz })
              }),
          },
        ]}
        bakis={(s) => ({
          baslik: kim(s),
          // Prototip alt satırı "rol · durum": durum verisi yok, yalnız rol yazılır.
          alt: s.rolAdi,
          ozet: [
            [metin.rolSutunu, s.rolAdi],
            [metin.bakis.eposta, s.eposta ?? '—'],
            [metin.bakis.onay, s.bakis.onay],
            [metin.bakis.maliyet, s.bakis.maliyet],
          ],
          eylemler: [
            { ad: metin.rolDegistirAd, ana: true, disabled: !s.degistirilebilir, onClick: rolFormunaGit },
            { ad: `${metin.kapaliEylemler.sube} (${metin.henuzAcik})`, disabled: true },
            // Prototip (HTML script): hızlı bakışta ilk üç tehlikesiz, onaysız satır eylemi (Rolü değiştir, Şubeye ata, Kişisel limit).
            { ad: `${metin.kapaliEylemler.limit} (${metin.henuzAcik})`, disabled: true },
          ],
          govde: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
              {/* "Modül yetkileri" bölümü: DS RecordPeek `bolumler`ının işaretiyle AYNI (vh-onz-*, tablo.css). Kalıp `ListeBakisi`nde `bolumler` yuvası yok (rapor), bu yüzden gövdede. */}
              <section data-modul-yetkileri="" className="vh-onz-bolum" aria-label={metin.bakis.kapsam}>
                <h3 className="vh-onz-baslik">{metin.bakis.kapsam}</h3>
                {s.bakis.moduller === null ? (
                  <p style={{ margin: 0 }}>{metin.henuzAcik}</p>
                ) : (
                  s.bakis.moduller.map((m) => (
                    <div key={m.ad} className="vh-onz-satir">
                      <span title={m.ad}>{m.ad}</span>
                      <strong>{m.deger}</strong>
                    </div>
                  ))
                )}
              </section>
              <div data-rol-formu="">
                {s.degistirilebilir ? (
                  <RolDegistir key={`${s.id}:${s.rol}`} uyeId={s.id} mevcutRol={s.rol} secenekler={secenekler} metin={metin.rol} eylem={rolEylemi} />
                ) : (
                  <p style={{ margin: 0 }}>{metin.secKapali}</p>
                )}
              </div>
            </div>
          ),
        })}
      />

      {ozet === null ? null : (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{doldur(metin.topluOzet, { n: ozet.basarili, m: ozet.basarisiz })}</p>
          {ozet.hatalar.length === 0 ? null : (
            <>
              <p style={{ margin: 0 }}>{metin.topluHatali}</p>
              <ul style={{ margin: 0, paddingLeft: 'var(--bosluk-16)' }}>
                {ozet.hatalar.map((h) => (
                  <li key={h.id} data-hata-kimlik={h.id}>
                    {adBul(h.id)}: {kullaniciHataMetni(h.kod, metin.hata)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <Panel
        acik={bekleyen !== null}
        genislik={440}
        sorma
        onKapat={vazgec}
        baslik={metin.topluUygula}
        hata={bekleyen !== null && hata !== null ? hata : undefined}
        eylemler={{
          ana: { ad: metin.onayla, onClick: () => { if (bekleyen !== null) void uygula(bekleyen) }, disabled: bekliyor || sinirAsildi || rol === '' },
          ikincil: { ad: metin.vazgec, onClick: vazgec },
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <SelectField baslik={metin.topluRol} secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))} secili={rol} onSec={(d) => setRol(String(d))} />
          {sinirAsildi ? (
            <p role="status" style={{ margin: 0 }}>
              {doldur(metin.topluSinir, { n: topluSinir })}
            </p>
          ) : null}
          <p style={{ margin: 0 }}>{doldur(metin.topluOnay, { n: secimSayisi, r: rolAdiBul(rol) })}</p>
        </div>
      </Panel>
    </>
  )
}
