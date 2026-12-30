'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { Crosshair, RotateCcw, Trash2 } from 'lucide-react'
import type { ISGPhotoAnnotation } from '@/types/isg'

type Point = { x: number; y: number }

function clamp(value: number) {
  return Math.max(0, Math.min(1, value))
}

export function InspectionPhotoAnnotation({
  photoUrl,
  annotation,
  onChange,
  label = 'Riskli alan',
  editable = true,
}: {
  photoUrl: string
  annotation?: ISGPhotoAnnotation
  onChange?: (annotation: ISGPhotoAnnotation | undefined) => void
  label?: string
  editable?: boolean
}) {
  const startRef = useRef<Point | null>(null)
  const [isMarking, setIsMarking] = useState(false)
  const [draft, setDraft] = useState<ISGPhotoAnnotation | null>(null)

  const pointFromEvent = (event: PointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    }
  }

  const beginMarking = (event: PointerEvent<HTMLDivElement>) => {
    if (!isMarking || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    startRef.current = point
    setDraft({ x: point.x, y: point.y, width: 0, height: 0 })
  }

  const moveMarking = (event: PointerEvent<HTMLDivElement>) => {
    const start = startRef.current
    if (!isMarking || !start) return
    const point = pointFromEvent(event)
    setDraft({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    })
  }

  const finishMarking = (event: PointerEvent<HTMLDivElement>) => {
    const start = startRef.current
    if (!isMarking || !start) return
    const point = pointFromEvent(event)
    let x = Math.min(start.x, point.x)
    let y = Math.min(start.y, point.y)
    let width = Math.abs(point.x - start.x)
    let height = Math.abs(point.y - start.y)

    // A tap places a practical starter box so touch users can mark precisely.
    if (width < 0.025 || height < 0.025) {
      width = Math.min(0.2, 1 - x)
      height = Math.min(0.2, 1 - y)
      x = Math.max(0, Math.min(x - width / 2, 1 - width))
      y = Math.max(0, Math.min(y - height / 2, 1 - height))
    }

    onChange?.({ x, y, width, height })
    startRef.current = null
    setDraft(null)
    setIsMarking(false)
  }

  const visibleAnnotation = draft?.width && draft.height ? draft : annotation

  return (
    <div className="inspection-photo-annotation">
      <div
        className={`inspection-photo-frame${isMarking ? ' is-marking' : ''}`}
        onPointerDown={beginMarking}
        onPointerMove={moveMarking}
        onPointerUp={finishMarking}
        onPointerCancel={() => {
          startRef.current = null
          setDraft(null)
        }}
        aria-label={isMarking ? 'Fotoğraf üzerinde riskli alanı işaretle' : 'Denetim fotoğrafı'}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoUrl} alt="Saha denetim fotoğrafı" draggable={false} />
        {visibleAnnotation ? (
          <div
            className="inspection-photo-box"
            style={{
              left: `${visibleAnnotation.x * 100}%`,
              top: `${visibleAnnotation.y * 100}%`,
              width: `${visibleAnnotation.width * 100}%`,
              height: `${visibleAnnotation.height * 100}%`,
            }}
          >
            <span>{label}</span>
          </div>
        ) : null}
        {isMarking ? <div className="inspection-photo-hint">Riskli alanın çevresini sürükleyerek çiz</div> : null}
      </div>

      {editable ? (
        <div className="inspection-annotation-tools">
          <p>
            <Crosshair size={14} aria-hidden="true" />
            {annotation ? 'İşaretlenen alan raporda fotoğrafla birlikte görünür.' : 'Rapor çıktısında göstermek için riskli alanı işaretleyin.'}
          </p>
          <div>
            <button
              type="button"
              onClick={() => {
                setDraft(null)
                setIsMarking((value) => !value)
              }}
              aria-pressed={isMarking}
            >
              {annotation ? <RotateCcw size={14} /> : <Crosshair size={14} />}
              {isMarking ? 'İşaretlemeyi iptal et' : annotation ? 'Alanı yeniden çiz' : 'Alanı işaretle'}
            </button>
            {annotation ? (
              <button type="button" className="is-destructive" onClick={() => onChange?.(undefined)}>
                <Trash2 size={14} /> İşareti kaldır
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
