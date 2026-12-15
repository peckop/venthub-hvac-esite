/**
 * Teklif v4: müşteriye giden A4 teklif (kalıp 9; stil `styles/belge-teklif-v4.css`). Antet (firma adı, teklif numarası) ve paraf satırı
 * yazdırmada her sayfada tekrarlanır (dış tablonun thead/tfoot'u); gövde tbody'dedir, yoksa sayfaya bölünemez. Ödeme planı bloğu kaynakta kapalıdır (`odemeVar: false`), taşınmadı.
 */
import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { bedelAdi, fiyatYaz, iskontoYaz, kalemNetYaz, kalemNotu, miktarYaz, tarihYaz, toplamSatirlari, vergiSatiri, yaziylaTutar, yuzdeYaz, yerelSec } from './hesap'
import { belgeM } from './metin'
import type { BelgeAnahtar } from './metin'
import { teklifOrtak, type TeklifProps, type TeklifVeri } from './TeklifV3'
import { ISARET_LACIVERT as VARSAYILAN_ISARET } from './varlik/isaret'


export interface TeklifV4Veri extends TeklifVeri {
  dogrulamaKodu?: string
}

const PARA_ANAHTARI: Record<string, BelgeAnahtar> = { TRY: 'bg.para-TRY', USD: 'bg.para-USD', EUR: 'bg.para-EUR' }

/** CSS dizesi: " ve \ kaçışlanır, < \3c olur (stil öğesinden çıkış yok), denetim karakteri boşluk olur. */
function cssDizesi(d: string): string {
  return '"' + d.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/["\\]/g, (c) => '\\' + c).replace(/</g, '\\3c ') + '"'
}

export function TeklifV4({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: TeklifProps<TeklifV4Veri>) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const { rev, T, no, genel, kosullar, imzaAd } = teklifOrtak(v, M, yerel)
  const st = v.satici
  const al = v.alici
  const paraAdi = PARA_ANAHTARI[v.para] ? M(PARA_ANAHTARI[v.para]!) : v.para
  const yazi = yaziylaTutar(T.genel)
  const yaziMetni = [yazi.lira, paraAdi, yazi.kurus ? M('bg.kurus', { yazi: yazi.kurus }) : ''].filter(Boolean).join(' ')
  const numara = no || M('bg.tk-numarasiz')
  const kod = v.dogrulamaKodu

  return (
    <div className="vh-belge-kalip" lang={dil}>
      {/* TSR-128: sayfa kenar kutusu (@page @bottom-left) değeri belge öğesinden değil kök (<html>) öğesinden kalıtır; özellik bu yüzden :root'ta tanımlanır. Yalnız teklif v4'ün adlı sayfasındaki kutu okur. */}
      <style data-pt-sayfa-etiket="" dangerouslySetInnerHTML={{ __html: ':root{--pt-sayfa-etiket:' + cssDizesi(M('bg.sayfa-etiket')) + '}' }} />
      <section className="pt-sayfa pt-sayfa-tek-kalem">
        <table className="pt-baski-tablo" role="presentation">
          <thead>
            <tr>
              <td>
                <div className="pt-sayfa-bas">
                  <header className="pt-antet">
                    <img className="pt-logo-resim" src={guvenliAdres(st.logo) ?? VARSAYILAN_ISARET} alt={st.unvan ?? ''} width={52} height={52} />
                    <div className="pt-firma-kunye">
                      <div className="pt-firma-unvan">{st.unvan}</div>
                      <div className="pt-firma-satir">{st.adres}</div>
                      <div className="pt-firma-satir">{[st.tel, st.eposta, st.web].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div className="pt-teklif-bilgi-kutu">
                      <div className="pt-teklif-baslik-satir">
                        <h1 className="pt-teklif-sozcuk">{M('bg.tk4-baslik')}</h1>
                        <span className="pt-rev-rozet">{M('bg.tk4-rev', { n: rev - 1 })}</span>
                      </div>
                      {(
                        [
                          ['bg.tk4-no', numara],
                          ['bg.tk4-tarih', tarihYaz(v.tarih, yerel)],
                          ['bg.tk4-gecerlilik', tarihYaz(v.gecerlilik, yerel)],
                          ['bg.tk4-para', v.para],
                        ] as const
                      ).map(([ad, deger]) => (
                        <div key={ad} className="pt-teklif-meta-satir">
                          <span>{M(ad)}</span>
                          <strong>{deger}</strong>
                        </div>
                      ))}
                    </div>
                  </header>
                </div>
              </td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div className="pt-sayfa-ust">
                  <div className="pt-adres-grid">
                    <div className="pt-adres-kutu">
                      <div className="pt-adres-baslik">{M('bg.musteri')}</div>
                      <div className="pt-adres-satir">
                        <strong>{al.unvan}</strong>
                      </div>
                      <div className="pt-adres-satir">{al.adres}</div>
                      <div className="pt-adres-satir">{vergiSatiri(al, M)}</div>
                    </div>
                    <div className="pt-adres-kutu">
                      <div className="pt-adres-baslik">{M('bg.ilgili-kisi')}</div>
                      <div className="pt-adres-satir">{al.unvan}</div>
                      <div className="pt-adres-satir">{al.yetkili}</div>
                      <div className="pt-adres-satir">{[al.eposta, al.tel].filter(Boolean).join(' · ')}</div>
                      {v.projeAd ? <div className="pt-adres-satir">{M('bg.proje-satir', { ad: v.projeAd })}</div> : null}
                    </div>
                  </div>
                  <div className="pt-bolum-baslik">
                    <span>{M('bg.tk4-bolum')}</span>
                    <span>{M('bg.kalem-adet', { n: v.kalemler.length })}</span>
                  </div>
                  <table className="pt-kalem-tablo">
                    <thead>
                      <tr>
                        <th scope="col" className="pt-col-sira pt-ort">{M('bg.sira')}</th>
                        <th scope="col">{M('bg.urun-teknik')}</th>
                        <th scope="col" className="pt-col-birim pt-ort">{M('bg.birim')}</th>
                        <th scope="col" className="pt-col-adet pt-sag">{M('bg.adet')}</th>
                        <th scope="col" className="pt-col-fiyat pt-sag">{M('bg.birim-fiyat')}</th>
                        <th scope="col" className="pt-col-isk pt-sag">{M('bg.iskonto-kisa')}</th>
                        <th scope="col" className="pt-col-kdv pt-sag">{M('bg.kdv')}</th>
                        <th scope="col" className="pt-col-tutar pt-sag">{M('bg.tutar')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.kalemler.map((k, i) => {
                        const fiyatsiz = (k.bedel || 'fiyatli') !== 'fiyatli'
                        const not = kalemNotu(k, M)
                        const no = k.no ?? i + 1
                        return (
                          <React.Fragment key={no}>
                            {k.grup && k.grup !== v.kalemler[i - 1]?.grup ? (
                              <tr className="pt-ara-toplam">
                                <td colSpan={8}>{k.grup}</td>
                              </tr>
                            ) : null}
                            <tr>
                              <td className="pt-ort">{no}</td>
                              <td>
                                <div className="pt-urun-hucre">
                                  <div className="pt-urun-metin">
                                    <div className="pt-urun-ad">{k.ad}</div>
                                    <div className="pt-teknik-satir">
                                      <span className="pt-kod-etiket">{k.kod}</span>
                                      {not ? ' · ' + not : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="pt-ort">{k.birim || M('bg.birim-adet')}</td>
                              <td className="pt-sag">{miktarYaz(k.miktar, undefined, yerel)}</td>
                              <td className="pt-sag">{fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel)}</td>
                              <td className="pt-sag pt-isk">
                                {(fiyatsiz ? '–' : iskontoYaz(k.isk, yerel)).split(' + ').map((oran, j) => (
                                  <React.Fragment key={j}>
                                    {j ? ' ' : null}
                                    <span className="pt-isk-parca">{j ? '+ ' + oran : oran}</span>
                                  </React.Fragment>
                                ))}
                              </td>
                              <td className="pt-sag">{yuzdeYaz(k.kdv, yerel)}</td>
                              <td className="pt-sag">{fiyatsiz ? bedelAdi(k.bedel!, M) : kalemNetYaz(k, yerel)}</td>
                            </tr>
                          </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="pt-bitis-guvenlik-alan">
                    <div className="pt-bitis-satir">{M('bg.kalem-bitti')}</div>
                    <div className="pt-iptal-capraz-cizgi" aria-hidden="true" />
                  </div>
                  <div className="pt-ust-finans-kosul-blok">
                    <div className="pt-toplam-bolge">
                      <div className="pt-sol-finans-sutun">
                        {/* Yazıyla toplam yalnız Türkçe belgede: sayı okunuşu Türkçe üretilir (yazi.ts ile aynı kural). */}
                        {dil === 'tr' && T.genel ? <div className="pt-yazi-tutar-kutu">{M('bg.yaziyla', { yazi: yaziMetni, tutar: genel })}</div> : null}
                      </div>
                      <table className="pt-toplam-tablo">
                        <tbody>
                          {toplamSatirlari(T, M, yerel).map((t) => (
                            <tr key={t.ad}>
                              <td>{t.ad}</td>
                              <td className="pt-sag">{t.tutar}</td>
                            </tr>
                          ))}
                          <tr className="pt-genel-toplam">
                            <td>{M('bg.genel-toplam-buyuk')}</td>
                            <td className="pt-sag">{genel}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="pt-kosul-tek-kutu">
                      <div className="pt-kosul-ana-baslik">{M('bg.ticari-kosullar')}</div>
                      <div className="pt-kosul-2-sutun">
                        {kosullar.map((k, i) => (
                            <div key={k.ad + i} className="pt-kosul-madde">
                              <span className="pt-kosul-etiket">{k.ad}</span>
                              <span className="pt-kosul-deger">{k.metin}</span>
                            </div>
                          ))}
                      </div>
                      <div className="pt-kosul-son-satir">{M('bg.elle-degisiklik')}</div>
                    </div>
                  </div>
                  <div className="pt-bitis-guvenlik-alan">
                    <div className="pt-bitis-satir">{M('bg.metin-bitti')}</div>
                    <div className="pt-iptal-capraz-cizgi" aria-hidden="true" />
                  </div>
                </div>
                <div className="pt-sayfa-taban">
                  <div className="pt-imza-ustu-ozet">{M('bg.imza-ozet', { no: numara, n: v.kalemler.length, tutar: genel })}</div>
                  <div className="pt-imza-satir-3">
                    <div className="pt-imza-kutu-32">
                      <div className="pt-imza-baslik">{M('bg.hazirlayan-satici')}</div>
                      <div className="pt-imza-noktali" />
                      <div className="pt-imza-alt-satir">
                        <span>{imzaAd}</span>
                        <span>{M('bg.kase-imza-alan')}</span>
                      </div>
                    </div>
                    <div className="pt-imza-kutu-32">
                      <div className="pt-imza-baslik">{M('bg.siparis-onayi-musteri')}</div>
                      <div className="pt-imza-noktali" />
                      <div className="pt-imza-alt-satir">
                        <span>{M('bg.tarih-bos', { yil: v.tarih.slice(0, 4) })}</span>
                        <span>{M('bg.yetkili-kase-imza')}</span>
                      </div>
                    </div>
                    {kod ? (
                      <div className="pt-qr-kutu-48">
                        <div className="pt-qr-ust-satir">
                          <div className="pt-qr-metin-grup">
                            <span className="pt-qr-baslik">{M('bg.cevrimici-onay')}</span>
                            <span className="pt-qr-aciklama">{M('bg.kod-okut')}</span>
                          </div>
                        </div>
                        <span className="pt-qr-kod-metin">{kod}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>
                <div className="pt-sayfa-altbilgi">
                  <div className="pt-altbilgi-sol">
                    <span className="pt-sayfa-no">{M('bg.sayfa', { no: '1 / 1' })}</span>
                    {kod ? <span>{M('bg.dogrulama', { kod })}</span> : null}
                  </div>
                  <div className="pt-altbilgi-sag">
                    <span className="pt-paraf-kutu">
                      {M('bg.satici-paraf')}
                      <span className="pt-paraf-cizgi" />
                    </span>
                    <span className="pt-paraf-kutu">
                      {M('bg.musteri-paraf')}
                      <span className="pt-paraf-cizgi" />
                    </span>
                  </div>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </section>
    </div>
  )
}

