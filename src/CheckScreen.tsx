import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react'
import { EPA_LABEL_SEARCH, Risk, riskLabels } from './data'
import { EmergencyPesticide } from './emergency'
import { PromptSet } from './prompts'
import type { ModelAssessment } from './modelTypes'
import { Button, Card, Disclosure, Icon, PageHeader, Status, Tone } from './ui'

export type SavedLocation = { latitude: number; longitude: number; accuracy: number; savedAt: string }
type Identification = { identified: boolean; product_name: string; active_ingredients: string[]; concentration: string; epa_registration_number: string; confidence: string; evidence: string; visible_directions: string[] }
type BeeAnalysis = { bee_risk: string; bee_summary: string; human_safety: string; safer_practices: string[]; alternatives: string[]; evidence_note: string; label_caveat: string }
type WeatherAnalysis = { assessment: string; summary: string; factors: string[]; label_check: string }
export type PesticideAnalysis = { identification: Identification; toxicity: BeeAnalysis | null; weather: WeatherAnalysis | null; model_assessment?: ModelAssessment | null; weather_data: { area: string; current: Record<string, unknown>; next_hours: Array<Record<string, unknown>> } | null; sources?: Array<{ label: string; url: string }> }

async function prepareLabelImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo of the pesticide label.')
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose a photo smaller than 15 MB.')
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) }
  catch { throw new Error('That photo couldn’t be opened. Try a JPEG or PNG photo.') }
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) { bitmap.close(); throw new Error('This browser couldn’t prepare the photo. Try another browser.') }
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Try a JPEG or PNG photo.')), 'image/jpeg', 0.8))
  if (blob.size > 2_800_000) throw new Error('Try a smaller photo so we can read the label.')
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Try another photo.'))
    reader.onerror = () => reject(new Error('Try another photo.'))
    reader.readAsDataURL(blob)
  })
}

function riskTone(value: string): Tone {
  return value === 'toxic' || value === 'avoid' ? 'toxic' : value === 'lower' || value === 'favorable' ? 'lower' : value === 'caution' ? 'caution' : 'neutral'
}

function BulletList({ items }: { items?: string[] }) {
  return items?.length ? <ul className="action-list">{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : null
}

function ModelResults({ assessment }: { assessment: ModelAssessment }) {
  return <Card className="model-results">
    <div className="card-heading"><Icon name="leaf" /><h2>Random forest check</h2></div>
    {assessment.ingredients.map((item) => <div className="model-ingredient" key={item.ingredient}>
      <h3>{item.ingredient}</h3>
      {item.status === 'unsupported' ? <p>{item.reason} The AI check is still available.</p> : <>
        <Status tone={item.agreed_class === 1 ? 'toxic' : item.agreed_class === 0 ? 'neutral' : 'caution'}>
          {item.agreed_class === 1 ? 'Toxic in all tested scenarios' : item.agreed_class === 0 ? 'Class 0 in all tested scenarios' : 'Results vary by scenario'}
        </Status>
        <p>{item.agreed_class === 0 ? 'Class 0 is not a guarantee of bee safety. ' : ''}We tested nine combinations because the training code and exposure aren’t known for this photo.</p>
        <Disclosure title="Model details">
          <p>Class 1 = toxic; class 0 = the other model class. Scores describe the model, not a measured chance of harm.</p>
          <div className="model-table" role="region" aria-label={`${item.ingredient} model scenarios`} tabIndex={0}>
            <table>
              <caption>Ingredient sensitivity scenarios</caption>
              <thead><tr><th>PPDB code</th><th>Exposure</th><th>Class</th><th>Model score</th></tr></thead>
              <tbody>{item.scenarios?.map((scenario) => <tr key={`${scenario.ppdb_level}-${scenario.exposure}`}>
                <td>{scenario.ppdb_level}</td><td>{scenario.exposure}</td><td>{scenario.predicted_class}</td><td>{scenario.toxic_probability.toFixed(3)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {item.source && <a className="text-link" href={item.source} target="_blank" rel="noreferrer">Molecular structure source<Icon name="external" /></a>}
        </Disclosure>
      </>}
    </div>)}
    <Disclosure title="How predictions are calculated"><p>212 input features · {assessment.tree_count} trees. Molecular features are calculated with RDKit {assessment.descriptor_version}. Unknown PPDB codes (0, 1, 2) are evaluated separately for Contact, Oral, and Other exposure. These ingredient scenarios don’t classify a product mixture, people safety, or weather.</p></Disclosure>
  </Card>
}

export function AnalysisResults({ analysis }: { analysis: PesticideAnalysis }) {
  const { identification, toxicity, weather, weather_data } = analysis
  if (!identification.identified) return <Card className="unidentified-card"><span className="icon-tile"><Icon name="camera" /></span><h2>Let’s try a clearer photo</h2><p>Make sure the product name and ingredients are in focus.</p>{identification.evidence && <Disclosure title="Photo details"><p>{identification.evidence}</p></Disclosure>}</Card>
  const current = weather_data?.current
  const weatherLabels: Record<string, string> = { avoid: 'Avoid these conditions', caution: 'Check conditions carefully', favorable: 'Weather appears favorable', unknown: 'Weather unavailable' }
  return <div className="results-stack">
    <Card className="product-card">
      <div className="card-heading"><span className="icon-tile"><Icon name="file" /></span><div><span className="small-label">Product identified</span><h2>{identification.product_name || 'Your pesticide'}</h2></div></div>
      <p className="product-ingredient"><strong>Active ingredient{identification.active_ingredients.length === 1 ? '' : 's'}</strong>{identification.active_ingredients.join(', ') || 'Not visible on this photo'}</p>
      <Disclosure title="Label details"><dl className="detail-list">{identification.concentration && <div><dt>Concentration</dt><dd>{identification.concentration}</dd></div>}{identification.epa_registration_number && <div><dt>EPA registration</dt><dd>{identification.epa_registration_number}</dd></div>}<div><dt>Photo confidence</dt><dd>{identification.confidence || 'Not reported'}</dd></div></dl>{identification.evidence && <p>{identification.evidence}</p>}{identification.visible_directions?.length > 0 && <><h3>Directions in the photo</h3><BulletList items={identification.visible_directions} /></>}</Disclosure>
    </Card>
    <div className="result-grid">
      {toxicity && <>
        <Card className="result-card bee-result"><div className="card-heading"><Icon name="leaf" /><h2>Bee risk</h2></div><Status tone={riskTone(toxicity.bee_risk)}>{riskLabels[toxicity.bee_risk as Risk] || 'Bee risk needs verification'}</Status><p>{toxicity.bee_summary}</p><Disclosure title="Ways to protect bees"><BulletList items={toxicity.safer_practices} />{toxicity.alternatives?.length > 0 && <><h3>Consider first</h3><BulletList items={toxicity.alternatives} /></>}{toxicity.label_caveat && <p>{toxicity.label_caveat}</p>}</Disclosure></Card>
        <Card className="result-card"><div className="card-heading"><Icon name="shield" /><h2>People safety</h2></div><p>{toxicity.human_safety}</p><a className="text-link" href="#safety">Open safety guide <Icon name="arrow" /></a></Card>
      </>}
      <Card className="result-card weather-result"><div className="card-heading"><Icon name="cloud" /><h2>Weather</h2>{weather_data?.area && <span className="weather-area">{weather_data.area}</span>}</div><Status tone={riskTone(weather?.assessment || 'unknown')}>{weatherLabels[weather?.assessment || 'unknown'] || weatherLabels.unknown}</Status><p>{weather?.summary || 'Weather couldn’t be checked. Review conditions where you plan to apply the product.'}</p>{current && <div className="weather-metrics"><div><Icon name="sun" /><strong>{String(current.temperature_2m ?? '—')}°C</strong><span>Temperature</span></div><div><Icon name="wind" /><strong>{String(current.wind_speed_10m ?? '—')} km/h</strong><span>Wind</span></div><div><Icon name="rain" /><strong>{String(current.precipitation ?? '—')} mm</strong><span>Rain</span></div></div>}<Disclosure title="Weather details">{weather?.factors?.length ? <BulletList items={weather.factors} /> : <p>No forecast details are available.</p>}{current && <p>Wind gusts: {String(current.wind_gusts_10m ?? '—')} km/h.</p>}{weather?.label_check && <p>{weather.label_check}</p>}<a className="text-link" href="#location">Location settings <Icon name="arrow" /></a></Disclosure></Card>
    </div>
    {analysis.model_assessment && <ModelResults assessment={analysis.model_assessment} />}
    <Disclosure title="Sources & supporting information">
      {toxicity?.evidence_note && <p>{toxicity.evidence_note}</p>}
      <div className="source-links">{analysis.sources?.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}<Icon name="external" /></a>)}<a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Find the product label at EPA<Icon name="external" /></a></div>
    </Disclosure>
  </div>
}

export function CheckScreen({ prompts, savedLocation, useToxicityModel, onIdentified }: { prompts: PromptSet; savedLocation: SavedLocation | null; useToxicityModel: boolean; onIdentified: (context: EmergencyPesticide) => void }) {
  const [preview, setPreview] = useState('')
  const [analysis, setAnalysis] = useState<PesticideAnalysis | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const requestRef = useRef<AbortController | null>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => requestRef.current?.abort(), [])

  async function analyzeFile(file?: File) {
    if (!file || busyRef.current) return
    setDragging(false)
    setError('')
    if (!file.type.startsWith('image/')) { setError('Choose a photo of the pesticide label.'); return }
    if (file.size > 15 * 1024 * 1024) { setError('Choose a photo smaller than 15 MB.'); return }
    setAnalysis(null)
    setPreview(URL.createObjectURL(file))
    busyRef.current = true
    setBusy(true)
    const controller = new AbortController()
    requestRef.current = controller
    try {
      const imageDataUrl = await prepareLabelImage(file)
      if (controller.signal.aborted) return
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ imageDataUrl, prompts, useToxicityModel, location: savedLocation ? { latitude: savedLocation.latitude, longitude: savedLocation.longitude } : undefined }) })
      const raw = await response.text()
      let payload: PesticideAnalysis & { error?: string }
      try { payload = JSON.parse(raw) as PesticideAnalysis & { error?: string } }
      catch { throw new Error('The photo service is unavailable. Please try again in a moment.') }
      if (!response.ok) throw new Error(payload.error || 'We couldn’t complete this check. Please try again.')
      if (!payload.identification) throw new Error('We couldn’t read this label. Please try another photo.')
      setAnalysis(payload)
      if (payload.identification.identified && payload.identification.active_ingredients.length > 0) onIdentified({ productName: payload.identification.product_name || payload.identification.active_ingredients.join(', '), activeIngredients: payload.identification.active_ingredients, concentration: payload.identification.concentration || '', epaRegistrationNumber: payload.identification.epa_registration_number || '', checkedAt: new Date().toISOString(), source: 'photo' })
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Try another clear photo of the label.')
    } finally {
      busyRef.current = false
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) { void analyzeFile(event.target.files?.[0]) }
  function onDrop(event: DragEvent<HTMLLabelElement>) { event.preventDefault(); void analyzeFile(event.dataTransfer.files?.[0]) }

  return <section className={`check-screen ${preview ? 'has-preview' : ''}`}>
    <PageHeader title="Check a pesticide" />
    <input className="sr-only" ref={inputRef} id="label-upload" type="file" accept="image/*" capture="environment" onChange={onFileChange} disabled={busy} />
    {!preview ? <Card className="upload-card">
      <label className={`image-dropzone ${dragging ? 'is-dragging' : ''}`} htmlFor="label-upload" onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
        <span className="upload-art"><Icon name="camera" /><span className="upload-art-leaf"><Icon name="leaf" /></span></span>
        <h2>A photo is all it takes</h2>
        <p>Take a picture of the label or upload one.</p>
        <span className="button button-primary"><Icon name="image" />Choose a label photo</span>
        <small>JPG, PNG or WebP · up to 15 MB</small>
      </label>
    </Card> : <>
      <Card className="label-preview"><label htmlFor="label-upload" className="label-preview-photo" title="Choose a new label photo"><img src={preview} alt="Your uploaded pesticide label" /></label><strong>Your label photo</strong></Card>
      {busy && <Card className="analysis-progress" role="status"><span className="spinner" /><h2>Reading your label</h2><p>Checking ingredients, bee risk, and local weather.</p><div className="analysis-steps"><span><Icon name="file" />Label</span><span><Icon name="shield" />Safety</span><span><Icon name="cloud" />Weather</span></div></Card>}
      {analysis && <div aria-live="polite"><AnalysisResults analysis={analysis} /></div>}
    </>}
    {error && <Card className="error-card" role="alert"><Icon name="alert" /><div><h2>Let’s try again</h2><p>{error}</p>{preview && <Button variant="secondary" onClick={() => inputRef.current?.click()}><Icon name="camera" />Choose another photo</Button>}</div></Card>}
  </section>
}
