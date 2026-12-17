import { iconPaths, type IconName } from '../../art/icons'

/** Ícone decorativo na cor do texto; o rótulo fica sempre no elemento em volta. */
export function PixelIcon({ name }: { name: IconName }) {
  const [solid, soft] = iconPaths(name)
  return (
    <svg className="pixel-icon" viewBox="0 0 12 12" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={solid} />
      {soft && <path d={soft} opacity="0.5" />}
    </svg>
  )
}
