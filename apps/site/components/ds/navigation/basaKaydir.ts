'use client'

/* Başa dön · tek yer (11-23 OPS tur2 8): pencere ve düğmenin kayan bütün ataları başa kayar.
 * Sayfa iç bir kutuda kayıyorsa (önizleme kabuğu, telefon çerçevesi) yalnız window.scrollTo yetmiyordu. */
type Kayan = Pick<Element, 'scrollTo'> & { scrollTop?: number };
export function basaKaydir(el?: Element | null): void {
  const git = (k: Kayan) => { try { k.scrollTo({ top: 0, behavior: 'smooth' }); } catch { try { k.scrollTop = 0; } catch { /* kayan öğe yazılamıyorsa sessiz geç (arşivle aynı) */ } } };
  git(window);
  for (let k: HTMLElement | null | undefined = el && el.parentElement; k && k !== document.documentElement; k = k.parentElement) { if (k.scrollTop > 0 && k.scrollHeight > k.clientHeight) git(k); }
}
