'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { rotaAdresi } from '@/lib/rota'
import { siteKoku } from '@/lib/rota/site-koku'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { dilBelirle } from '@/lib/yetki/auth-eylemleri'
import { hesapIpucuCerezeYaz } from '@/lib/yetki/hesap-cerezi'
import { girisHesapListesi } from '@/lib/yetki/hesap-okuma'
import { hesapSecHataAdresi, hesapSecimiYap, type HesapSecimiSonucu } from '@/lib/yetki/hesap-secimi'

/**
 * Hesap seçimi sunucu eylemi (ALT-471; şartname §2 madde 2, §3, §4). İnce kabuk: karar `lib/yetki/hesap-secimi.ts`'tedir (DI'lı, çerezsiz testli).
 * Gönderilen `hesap` anahtarı hiçbir şey kanıtlamaz: liste bu istekte sunucuda yeniden okunur ve anahtar orada aranır; listede olmayan seçim
 * seçim sayfasına hata ile döner, liste okunamazsa hiçbir hesaba gidilmez. Oturum yoksa girişe yönlendirilir. `redirect` try bloğunun DIŞINDADIR
 * (NEXT_REDIRECT istisnası yutulmaz). Dışa açık tek işlev bu.
 */
export async function hesapSec(form: FormData): Promise<void> {
  const ham = form.get('hesap')
  const nextHam = form.get('next')
  const next = typeof nextHam === 'string' && nextHam !== '' ? nextHam : null
  const basliklar = await headers()
  const dil = dilBelirle(basliklar, siteKoku())

  let sonuc: HesapSecimiSonucu
  try {
    const cerezler = await cookies()
    const supabase = await supabaseSunucuIstemcisi()
    sonuc = await hesapSecimiYap(typeof ham === 'string' ? ham : null, next, {
      listeOku: () => girisHesapListesi(supabase),
      ipucuYaz: (kimlikId, hesap) => hesapIpucuCerezeYaz(cerezler, process.env.AUTH_ISARET_ANAHTARI, kimlikId, hesap, Date.now()),
      dil,
    })
  } catch {
    sonuc = { tur: 'sunucu' }
  }

  if (sonuc.tur === 'oturumsuz') redirect(rotaAdresi('sabit', 'giris', dil) ?? `/${dil}/auth/login`)
  if (sonuc.tur === 'yonlendir') redirect(sonuc.hedef)
  redirect(hesapSecHataAdresi(dil, next, sonuc.tur))
}
