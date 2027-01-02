import { Button } from '@/components/ds/button/Button'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { DESTEK_KISA_YOLLARI, DESTEK_KONULARI } from '@/lib/destek/veri'
import { dogrudanKanallar, kiraciIletisimi } from '@/lib/iletisim/veri'
import { rotaAdresi } from '@/lib/rota'
import { yasalIcerigi } from '@/lib/yasal/metin'
import { BELGE_TURLERI, belgeKonusuEkAlanlari, destekSeriKataloglari } from './destek-belge'
import { DestekFormu } from './destek-formu'
import { DestekGeriAramaDugmesi } from './destek-geri-arama'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/**
 * Destek (URN-241): `/tr/destek`, `/en/support`. Prototip `templates/destek/Destek.dc.html`. Sol: konu, soru ve iletişim alanları
 * (TSR-164: "Destek iste" düğmesi alanları denetler; gönderim ucu bağlanana kadar "açık değil" der, veri gitmez). Sağ: acil kanal (WhatsApp, yalnız numara varsa) ve "Önce bunlara bakın"
 * kısa yolları. SUNUCU bileşenidir; yalnız form istemcidir.
 *
 * URN-352 A14: H1 altı giriş cümlesi (`tx.e_destekNot`) ve formdaki "Soruya eklenecek" bağlam kutusu (`destek-baglam.tsx`) prototipteki
 * yerlerinde çizilir; kutu `?siparis=`, `?model=` ve tarayıcıdaki teklif listesinden dolar, satır yoksa çizilmez. "Hattınız" satırının
 * (prototip `hesapOzet`) sitede kaynağı yok, çizilmez.
 *
 * Acil kartın yanıt süresi cümlesi (`ds.destek-sure`) prototipteki gibi çizilir (OPS kararı 24 Aralık, URN-362); WhatsApp numarası yoksa düğme yerine "—" (menü bandı ile aynı).
 */
export function destekGovdesi(dil: Dil) {
  const s = sozluk(dil)
  // DS-46: SSS bölümünün çapası dile göre (TR #sss, EN #faq; adres şeması: /en/faq → /en/support#faq); kısa yol aynı adı kullanır.
  const sssCapasi = dil === 'en' ? 'faq' : 'sss'
  // DS-30: aydınlatma metni katmanı yasal sayfanın verisini kullanır (metin burada yazılmaz); sunucuda hesaplanır, forma düz veri gider.
  const kvkk = yasalIcerigi('kvkk', dil)
  const wa = dogrudanKanallar(kiraciIletisimi()).find((k) => k.id === 'whatsapp')
  const kisa = DESTEK_KISA_YOLLARI.flatMap((y) => {
    // "Sık sorulan sorular": bu sayfanın #sss bölümü (OPS kuralı: prototipte görünen satır, hedef bölüm henüz yazılmamış olsa da görünür).
    const sayfa = rotaAdresi('sabit', y.hedef === 'sss' ? 'destek' : y.hedef, dil)
    const href = sayfa === null ? null : y.hedef === 'sss' ? `${sayfa}#${sssCapasi}` : sayfa
    return href === null ? [] : [{ ad: s[y.ad], ne: s[y.ne], href }]
  })
  return (
    <main id="icerik" data-tur="destek" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-20)', color: 'hsl(var(--text-strong))' }}>
        {/* #sss: prototipte hedef Destek sayfasının kendisidir; SSS içeriği yazılana kadar "Sık sorulan sorular" bağlantısı başlık bölümüne iner. */}
        <div id={sssCapasi} style={{ scrollMarginTop: 'var(--capa-pay)' }}>
          <MetinUst
            baslik={s['ds.destek-baslik']}
            alt={s['tx.e_destekNot']}
            konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['t.destek'] }]}
            metin={{
              'tx.e_konumN': s['tx.e_konumN'],
              'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
              'ds.bolumler': s['ds.bolumler'],
              'ds.diger-n': s['ds.diger-n'],
            }}
          />
        </div>
        <div className="flex flex-wrap items-start" style={{ gap: 'var(--bosluk-26)' }}>
          <div style={{ flex: '1 1 440px', minWidth: 0, maxWidth: 640 }}>
            <DestekFormu
              dil={dil === 'en' ? 'EN' : 'TR'}
              baglamMetni={{ baslik: s['tx.e_soruyaEklenecekN'], siparis: s['ds.destek-siparis'], model: s['ds.destek-model'], liste: s['t.teklif-listesi-2'], kalem: s['t.kalem'] }}
              belgeKipi={{
                kataloglar: destekSeriKataloglari(),
                metin: {
                  baslik: s['ds.destek-bl-b'],
                  alt: s['ds.destek-bl-alt'],
                  yok: s['ds.destek-bl-yok'],
                  katalog: s['js.Kataloglar'],
                  // Modelde föy, CAD, uygunluk ve kılavuz verisi yoktur: bu dört tür hep eksik sayılır (model sayfasındaki Belgeler bölümüyle aynı kural).
                  eksikTurler: [s['js.Teknik föyler'], s['js.CAD çizimleri'], s['js.Uygunluk beyanları'], s['js.Kurulum kılavuzları']],
                },
              }}
              konular={DESTEK_KONULARI.map((k) => ({
                id: k.id,
                ad: s[k.ad],
                alt: s[k.alt],
                soruYerTutucu: s[k.soruYerTutucu],
                ek: [...k.ek, ...(k.id === 'belge' ? belgeKonusuEkAlanlari() : [])].map((a) => ({ id: a.id, etiket: s[a.etiket], yerTutucu: a.yerTutucu === undefined ? undefined : s[a.yerTutucu], birim: 'birim' in a ? a.birim : undefined })),
              }))}
              belgeTurleri={BELGE_TURLERI.map((t) => ({ id: t.id, ad: s[t.ad] }))}
              metin={{
                konuB: s['tx.e_konuN'],
                soruB: s['tx.e_sorunuzN'],
                adB: s['tx.e_adSoyadN'],
                epostaB: s['tx.e_epostaKN'],
                epostaPh: s['tx.e_epostaPhN'],
                telB: s['tx.e_telefonN'],
                telPh: s['ds.teklif-telefon-ph'],
                telNot: s['ds.destek-tel-not'],
                dosyaB: s['tx.e_dosyaEkle'],
                dosyaDugme: s['ds.teklif-dosya-ekle'],
                istege: s['ds.teklif-istege-bagli'],
                kvkkLink: s['tx.e_kvkkLink'],
                kvkkSon: s['tx.e_kvkkSon'],
                kvkkYeniSekme: s['ds.yeni-sekme'],
                kvkkHref: rotaAdresi('sabit', 'yasal-kvkk', dil),
                kvkkKatman: { baslik: kvkk.baslik, ...(kvkk.durum === undefined ? {} : { durum: kvkk.durum }), bolumler: kvkk.bolumler, kapat: s['t.kapat'] },
                gonder: s['tx.e_destekIsteN'],
                eksikBaslik: s['ds.teklif-eksik-baslik'],
                eksikListe: s['tf.eksik-liste'],
                soruHata: s['ds.destek-eksik'],
                epostaHata: s['ds.teklif-eposta-hata'],
                telHata: s['ds.teklif-telefon-hata'],
                kapali: s['geriarama.kapali'],
              }}
            />
          </div>
          <div className="flex flex-col gap-bosluk-12" style={{ flex: '1 1 320px', minWidth: 0 }}>
            {/* DS-36/37/38: prototipteki her öğe görünür; WhatsApp numarası yoksa düğme çizilir ama devre dışıdır, başlığında "Henüz açık değil" (Recep kararı 25 Aralık: iletişim öğeleri bilgi yokken de görünür; numara uydurulmaz), süre cümlesi prototipteki gibi (URN-362). */}
            <Card dolgu="var(--bosluk-20)" data-destek="acil">
              <div className="flex flex-col gap-bosluk-12">
                <SectionHeading seviye={3} baslik={s['ds.destek-acil']} alt={s['ds.destek-sure']} />
                {/* Prototip Destek.dc.html:41: iki düğme tek satırda, sığmazsa sarar (flex-wrap, gap 8). */}
                <div className="flex flex-wrap gap-bosluk-8" data-destek="acil-dugmeler">
                  {wa === undefined ? (
                    <Button tur="ana" disabled aria-disabled="true" title={s['odeme.henuz-acik-degil']} data-destek="acil-yok">
                      WhatsApp
                    </Button>
                  ) : (
                    <Button tur="ana" href={wa.href} target="_blank" rel="noopener noreferrer">
                      WhatsApp
                    </Button>
                  )}
                  <DestekGeriAramaDugmesi>{s['ds.beni-arayin']}</DestekGeriAramaDugmesi>
                </div>
              </div>
            </Card>
            {kisa.length === 0 ? null : (
              <section data-destek="kisa" aria-label={s['t.once-bunlara-bakin']} className="flex flex-col gap-bosluk-12">
                <SectionHeading seviye={3} baslik={s['t.once-bunlara-bakin']} />
                <div
                  className="flex flex-col"
                  style={{ padding: '0 var(--bosluk-16)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
                >
                  {kisa.map((y) => (
                    <LinkRow key={y.href} ad={y.ad} alt={y.ne} href={y.href} ok cizgi="alt" />
                  ))}
                </div>
                <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{s['t.urun-belgeleri-katalog-teknik-foy-cad-kilavuz-il']}</span>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
