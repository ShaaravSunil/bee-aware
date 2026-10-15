import { ChangeEvent, useRef } from 'react'
import { Button, Icon } from './ui'

export function PhotoPicker({ disabled, onPhoto }: { disabled: boolean; onPhoto: (file: File) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    // Reset both paths so the same photo can be selected again after an error.
    event.currentTarget.value = ''
    if (file) onPhoto(file)
  }

  return <div className="photo-picker">
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden disabled={disabled} onChange={choosePhoto} aria-label="Camera photo" />
    <input ref={uploadRef} type="file" accept="image/*" hidden disabled={disabled} onChange={choosePhoto} aria-label="Photo library or files" />
    <Button onClick={() => cameraRef.current?.click()} disabled={disabled}><Icon name="camera" />Take a photo</Button>
    <Button variant="secondary" onClick={() => uploadRef.current?.click()} disabled={disabled}><Icon name="image" />Upload a photo</Button>
  </div>
}
