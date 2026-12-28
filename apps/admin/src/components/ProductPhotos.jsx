import { ArrowLeftOutlined, ArrowRightOutlined, DeleteOutlined, PictureOutlined, PlusCircleFilled } from '@ant-design/icons'
import { useState } from 'react'
import api from '../lib/api'
import { notify } from '../lib/notify'
import { photo } from '../lib/photo'
import { newPhoto } from '../lib/productForm'
import { FilterTabs, IconButton, SelectField } from './ui'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTOS = 20

const send = (body) => api.post('/upload/image', body, { timeout: 60_000 })
// The server takes a certain number a minute, and a few at the same time. Then this waits,
// instead of losing the rest.
const sendPhoto = (body) =>
  send(body).catch(async (error) => {
    if (!error.retryAfter) throw error
    await new Promise((done) => setTimeout(done, error.retryAfter * 1000))
    return send(body)
  })

/** The photos of a product, one colour at a time. */
export function ProductPhotos({ images, colours, onAdd, onChange }) {
  const [uploading, setUploading] = useState(0)
  const [chosen, setChosen] = useState(null)
  const [picked, setPicked] = useState(null)

  // One colour at a time, as customers see them. '' holds photos for any colour.
  const groups = [...new Set([...images.map((x) => x.colorName), ...colours])].sort((a, b) => !a - !b)
  const colour = groups.includes(picked) ? picked : (images[0]?.colorName ?? groups[0] ?? '')
  const own = images.filter((x) => x.colorName === colour)
  const isFirst = !own.length || own[0] === images[0]

  const upload = async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    const good = files.filter((f) => PHOTO_TYPES.includes(f.type) && f.size <= 10 * 1024 * 1024)
    const problems = []
    if (good.length < files.length) problems.push('Photos must be JPEG, PNG or WebP, up to 10 MB.')
    const batch = good.slice(0, MAX_PHOTOS - images.length)
    if (batch.length < good.length) problems.push(`A product can have ${MAX_PHOTOS} photos.`)
    setUploading(batch.length)
    for (const file of batch) {
      const body = new FormData()
      body.append('image', file)
      try {
        const { url } = await sendPhoto(body)
        onAdd({ ...newPhoto(url), colorName: colour })
      } catch (error) {
        problems.push(`${file.name}: ${error.message}`)
      }
      setUploading((n) => n - 1)
    }
    setUploading(0)
    if (problems.length) notify.warning('Some photos were not added', problems.join(' '))
  }
  // Changes places with the next photo of the same colour, wherever that is in the whole list.
  const move = (i, by) => {
    const next = [...images]
    const [a, b] = [images.indexOf(own[i]), images.indexOf(own[i + by])]
    ;[next[a], next[b]] = [next[b], next[a]]
    setChosen(own[i].key)
    onChange(next)
  }
  // The large one: the photo that was clicked, else the first of this colour.
  const at = Math.max(
    own.findIndex((x) => x.key === chosen),
    0,
  )
  const shown = own[at]
  const add = (large) => (
    <label
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-control p-2 text-center text-[13px] text-fg-secondary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:bg-surface-muted ${large ? 'h-72' : 'aspect-square'}`}
    >
      {large ? (
        <PictureOutlined className="size-8" aria-hidden />
      ) : (
        <PlusCircleFilled className="size-5 text-action" aria-hidden />
      )}
      {uploading ? `Uploading ${uploading}…` : 'Add photos'}
      <input
        type="file"
        multiple
        accept={PHOTO_TYPES.join()}
        className="sr-only"
        disabled={uploading > 0}
        onChange={upload}
      />
    </label>
  )
  return (
    <>
      {groups.length > 1 && (
        <div className="mb-4">
          <FilterTabs
            label="Photos of"
            value={colour}
            onChange={setPicked}
            tabs={groups.map((name) => ({
              id: name,
              label: name || 'Any colour',
              count: images.filter((x) => x.colorName === name).length,
            }))}
          />
          {!isFirst && (
            <button
              type="button"
              className="mt-2 text-[13px] font-medium text-link hover:underline"
              onClick={() => onChange([...own, ...images.filter((x) => x.colorName !== colour)])}
            >
              Show {colour || 'these'} first in the shop
            </button>
          )}
        </div>
      )}
      {shown ? (
        <>
          <div className="relative h-72 overflow-hidden rounded-lg border border-line bg-canvas">
            <img src={photo(shown.url, 700)} alt={`Photo ${at + 1}`} loading="lazy" className="size-full object-contain" />
            {shown === images[0] && (
              <span className="absolute top-2 left-2 rounded-md bg-surface px-2 py-0.5 text-xs font-medium shadow-card">
                Main photo
              </span>
            )}
            <div className="absolute right-2 bottom-2 flex rounded-md bg-surface shadow-card">
              <IconButton
                icon={ArrowLeftOutlined}
                label={`Move photo ${at + 1} earlier`}
                disabled={at === 0}
                onClick={() => move(at, -1)}
              />
              <IconButton
                icon={ArrowRightOutlined}
                label={`Move photo ${at + 1} later`}
                disabled={at === own.length - 1}
                onClick={() => move(at, 1)}
              />
              <IconButton
                danger
                icon={DeleteOutlined}
                label={`Remove photo ${at + 1}`}
                onClick={() => onChange(images.filter((x) => x.key !== shown.key))}
              />
            </div>
          </div>
          <SelectField
            className="mt-3"
            label="Colour of this photo"
            value={shown.colorName}
            onChange={(e) => {
              const colorName = e.target.value
              onChange(images.map((x) => (x.key === shown.key ? { ...x, colorName } : x)))
              setPicked(colorName)
              setChosen(shown.key)
            }}
          >
            <option value="">Any colour</option>
            {groups.filter(Boolean).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </SelectField>
          <ul className="mt-4 grid grid-cols-5 gap-2">
            {own.map((image, i) => (
              <li key={image.key}>
                <button
                  type="button"
                  aria-label={`Show photo ${i + 1}`}
                  aria-pressed={i === at}
                  onClick={() => setChosen(image.key)}
                  className={`block aspect-square w-full overflow-hidden rounded-lg border-2 bg-canvas transition-colors ${i === at ? 'border-action' : 'border-line hover:border-line-control'}`}
                >
                  <img src={photo(image.url, 160)} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              </li>
            ))}
            {images.length < MAX_PHOTOS && <li>{add(false)}</li>}
          </ul>
        </>
      ) : (
        images.length < MAX_PHOTOS && add(true)
      )}
      <p className="mt-3 text-xs text-fg-tertiary">
        JPEG, PNG or WebP, up to 10 MB. The main photo is the one on listing pages.
      </p>
    </>
  )
}
