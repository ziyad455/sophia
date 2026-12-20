import { useEffect, useMemo, useRef, useState } from 'react'
import { PdfErrorCode } from '@embedpdf/models'
import { useTilingCapability, type Tile, type TilingScope } from '@embedpdf/plugin-tiling/react'

type DetailProps = { documentId: string; pageIndex: number; density: number; scale: number }

// EmbedPDF's stock TileImg keys its raster by tile ID alone. Keep EmbedPDF's
// visibility calculations and PDF coordinates, but invalidate also on density.
export function PDFDetailTiles({ documentId, pageIndex, density, scale }: DetailProps) {
  const { provides } = useTilingCapability()
  const scope = useMemo(() => provides?.forDocument(documentId), [provides, documentId])
  const layer = useRef<HTMLDivElement>(null)
  const [tiles, setTiles] = useState<Tile[]>([])

  useEffect(() => {
    const target = layer.current
    if (!target || !scope) return
    // The plugin retains the last tile list for pages in the scroll buffer.
    // Drop that list outside the viewport, leaving just the bounded preview.
    let unsubscribe: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      unsubscribe?.()
      unsubscribe = undefined
      if (!entry.isIntersecting) {
        setTiles([])
        return
      }
      unsubscribe = scope.onTileRendering((pages) => {
        const next = (pages[pageIndex] ?? []).filter((tile) => !tile.isFallback)
        // Status updates from renderTile must not re-request the same bitmap.
        setTiles((prev) =>
          prev.length === next.length && prev.every((item, i) => item.id === next[i].id) ? prev : next,
        )
      })
    })
    observer.observe(target)
    return () => {
      observer.disconnect()
      unsubscribe?.()
    }
  }, [scope, pageIndex])

  return (
    <div ref={layer} data-pdf-detail className="absolute inset-0 overflow-hidden">
      {scope &&
        tiles.map(
          (tile) =>
            tile.srcScale === scale && (
              <DetailImage key={tile.id} scope={scope} pageIndex={pageIndex} tile={tile} density={density} />
            ),
        )}
    </div>
  )
}

function DetailImage({
  scope,
  pageIndex,
  tile,
  density,
}: {
  scope: TilingScope
  pageIndex: number
  tile: Tile
  density: number
}) {
  const [src, setSrc] = useState<string>()
  // The parent keys by geometry and refresh token. Tile status is bookkeeping.
  const initialTile = useRef(tile)
  useEffect(() => {
    let active = true
    let url: string | undefined
    const task = scope.renderTile({
      pageIndex,
      tile: initialTile.current,
      dpr: density,
      imageType: 'image/png',
    })
    task.wait(
      (blob) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      },
      () => {
        /* The page preview remains readable on render failure. */
      },
    )
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
      else task.abort({ code: PdfErrorCode.Cancelled, message: 'Tile left the viewport.' })
    }
  }, [scope, pageIndex, density])
  const { origin, size } = tile.screenRect
  return src ? (
    <img
      alt=""
      className="absolute max-w-none"
      src={src}
      onLoad={() => URL.revokeObjectURL(src)}
      onError={() => setSrc(undefined)}
      style={{ left: origin.x, top: origin.y, width: size.width, height: size.height }}
    />
  ) : null
}
