import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * Panel hesap menüsündeki "Çıkış yap" eylemi. Yeni uç yok: vitrindeki Hesap sayfasının kullandığı
 * `POST /auth/signout` ucu çağrılır (çerezleri silen tek yer orası). Uç yönlendirme döner; fetch yönlendirmeyi
 * izler, son adrese bakılır:
 * - `cikis=hata` ya da `cikis=giris` içeren adres: çıkış tamamlanmadı, o adrese gidilir (Hesap sayfası iletiyi gösterir).
 * - yönlendirme olmuş, yanıt ok, adreste `cikis=` yok (ana sayfa): çıkış oldu, giriş sayfasına dönülür.
 * - yönlendirmesiz yanıt (403, 500): çıkış olmadı sayılır, Hesap `?cikis=hata`.
 * - ağ hatası: çıkış yapılamadı sayılır, Hesap sayfasına `?cikis=hata` ile gidilir.
 */
export type CikisFetcher = (adres: string, init: RequestInit) => Promise<Pick<Response, 'url' | 'ok' | 'redirected'>>

export async function panelCikisi(args: {
  dil: Dil
  git: (adres: string) => void
  fetcher?: CikisFetcher
}): Promise<void> {
  const { dil, git } = args
  const fetcher: CikisFetcher = args.fetcher ?? ((adres, init) => fetch(adres, init))
  const hesap = rotaAdresi('sabit', 'hesap', dil) ?? `/${dil}`
  const giris = rotaAdresi('sabit', 'giris', dil) ?? `/${dil}`
  try {
    const yanit = await fetcher(`/auth/signout?dil=${dil}`, { method: 'POST', credentials: 'same-origin' })
    const son = yanit.url
    if (/[?&]cikis=(hata|giris)\b/.test(son)) {
      const sorgu = son.slice(son.indexOf('?'))
      git(`${hesap}${sorgu}`)
      return
    }
    // Başarı yalnız yönlendirme gerçekleştiyse, yanıt ok ise ve adreste `cikis=` yoksa sayılır;
    // yönlendirmesiz 403/500 çıkış değildir (çerezler durur).
    if (yanit.redirected && yanit.ok && !/[?&]cikis=/.test(son) && !son.includes('/auth/signout')) {
      git(giris)
      return
    }
    git(`${hesap}?cikis=hata`)
  } catch {
    git(`${hesap}?cikis=hata`)
  }
}
