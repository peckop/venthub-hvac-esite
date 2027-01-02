import Link from 'next/link'
import { IK, Yol } from './hesapla-ikon'

/**
 * Araç sayfası üst satırı (TSR-332): h1 = araç adı, sağında Hesapla girişine dönen tek "Bütün hesaplar" bağlantısı. Dört araç sayfası da bunu kullanır;
 * araçlar arası geçiş şeridi yoktur, her sayfada yalnız kendi aracı durur. Başlık sığmazsa bağlantı alt satıra iner (`hesapla-arac.css`).
 */
export function AracUstu({ baslik, tumAd, girisHref }: { baslik: string; tumAd: string; girisHref: string }) {
  return (
    <header className="ha-ust">
      <h1>{baslik}</h1>
      <Link className="ha-tum" href={girisHref}><Yol d={IK.sol} b={18} />{tumAd}</Link>
    </header>
  )
}
