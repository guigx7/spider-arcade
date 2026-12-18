import { useEffect } from 'react'
import { BANNER_MS, useBanner, type Banner } from '../../store/bannerStore'
import { isReduced } from '../../store/settingsStore'

export function BannerLayer() {
  const shown = useBanner((s) => s.shown)
  return shown ? <BannerStripe key={shown.id} banner={shown} /> : null
}

/**
 * Faixa torta que entra de lado, letras que caem uma a uma com tranco e
 * saída pelo outro lado. Só enfeite: o anúncio para leitores de tela é outro.
 */
function BannerStripe({ banner }: { banner: Banner }) {
  const clear = useBanner((s) => s.clear)
  useEffect(() => {
    const t = setTimeout(() => { clear(banner.id) }, isReduced() ? 900 : BANNER_MS)
    return () => { clearTimeout(t) }
  }, [banner.id, clear])
  const letters = [...banner.text]
  return (
    <div className="banner" data-tone={banner.tone} data-big={banner.big || undefined} aria-hidden="true" style={{ '--n': letters.length } as React.CSSProperties}>
      <div className="banner-stripe">
        <p className="banner-text">
          {letters.map((c, i) => (
            <span key={i} style={{ '--i': i, '--r': `${((i * 53) % 17) - 8}deg` } as React.CSSProperties}>{c === ' ' ? '\u00a0' : c}</span>
          ))}
        </p>
        {banner.sub && <p className="banner-sub">{banner.sub}</p>}
      </div>
    </div>
  )
}
