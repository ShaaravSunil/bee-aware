import { ChangeEvent, DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { ChatMarkdown } from './ChatMarkdown'
import { CheckRecord, EPA_LABEL_SEARCH, PesticideRecord, pesticides, Risk, riskLabels, STORAGE_KEY } from './data'
import { defaultPrompts, PromptSet, PROMPT_STORAGE_KEY, readPrompts } from './prompts'
import { catalogEmergencyPesticide, EmergencyPesticide, emergencyIngredientGuides, readEmergencyPesticide, rememberEmergencyPesticide } from './emergency'

type Screen = 'check' | 'history' | 'safety' | 'learn' | 'profile' | 'settings' | 'chat' | 'prompts' | 'location'
type DataSource = 'local' | 'fda'
type FdaEnforcementRecord = { recall_number?: string; reason_for_recall?: string; status?: string; classification?: string; report_date?: string; product_description?: string; recalling_firm?: string; distribution_pattern?: string }
type SpeechRecognitionResult = { transcript: string }
type SpeechRecognitionEvent = { results: ArrayLike<ArrayLike<SpeechRecognitionResult>> }
type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
}
type WindowWithSpeech = Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }

const tabs: Array<{ id: Screen; label: string; icon: string }> = [
  { id: 'check', label: 'Check', icon: '⌕' },
  { id: 'safety', label: 'Safety', icon: '✚' },
  { id: 'profile', label: 'Profile', icon: '◉' },
  { id: 'chat', label: 'Chat', icon: '✦' },
  { id: 'location', label: 'Location', icon: '⌖' },
  { id: 'prompts', label: 'Prompts', icon: '✎' },
]

const weatherOptions = ['Clear', 'Cloudy', 'Windy', 'Rain nearby', 'Not recorded']
const SOURCE_KEY = 'bee-chemistry-source-v1'
const LOCATION_KEY = 'bee-chemistry-location-v1'
const FDA_ENFORCEMENT_API = 'https://api.fda.gov/food/enforcement.json'

type SavedLocation = { latitude: number; longitude: number; accuracy: number; savedAt: string }

function readSavedLocation(): SavedLocation | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(LOCATION_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return null
    const value = saved as Partial<SavedLocation>
    if (typeof value.latitude !== 'number' || typeof value.longitude !== 'number' || typeof value.accuracy !== 'number' || typeof value.savedAt !== 'string') return null
    if (value.latitude < -90 || value.latitude > 90 || value.longitude < -180 || value.longitude > 180) return null
    return value as SavedLocation
  } catch { return null }
}

function screenFromHash(): Screen {
  const hash = window.location.hash.replace('#', '')
  return hash === 'settings' || tabs.some((tab) => tab.id === hash) ? (hash as Screen) : 'check'
}

function todayLocal() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function readDataSource(): DataSource {
  try { return window.localStorage.getItem(SOURCE_KEY) === 'fda' ? 'fda' : 'local' } catch { return 'local' }
}

function readHistory(): CheckRecord[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((entry): entry is CheckRecord => Boolean(entry && typeof entry === 'object' && typeof entry.id === 'string' && typeof entry.name === 'string' && typeof entry.pesticideId === 'string' && pesticides.some((pesticide) => pesticide.id === entry.pesticideId) && typeof entry.createdAt === 'string' && !Number.isNaN(Date.parse(entry.createdAt)) && ['toxic', 'caution', 'lower'].includes(entry.risk))).slice(0, 100)
  } catch { return [] }
}

function BeeMark() { return <span className="bee-mark" aria-hidden="true"><i /><i /><i /></span> }
function Arrow() { return <span aria-hidden="true">→</span> }

function App() {
  const [screen, setScreen] = useState<Screen>(screenFromHash)
  const [history, setHistory] = useState<CheckRecord[]>(readHistory)
  const [emergencyPesticide, setEmergencyPesticide] = useState<EmergencyPesticide | null>(() => readEmergencyPesticide(readHistory()))
  const [prompts, setPrompts] = useState<PromptSet>(readPrompts)
  const [savedLocation, setSavedLocation] = useState<SavedLocation | null>(readSavedLocation)
  const [dataSource, setDataSource] = useState<DataSource>(readDataSource)
  const [fdaRecords, setFdaRecords] = useState<FdaEnforcementRecord[]>([])
  const [fdaLoading, setFdaLoading] = useState(false)
  const [fdaMessage, setFdaMessage] = useState('')
  const [storageNote, setStorageNote] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<PesticideRecord | null>(null)
  const [result, setResult] = useState<PesticideRecord | null>(null)
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(todayLocal)
  const [weather, setWeather] = useState('Not recorded')
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoName, setPhotoName] = useState('')
  const [photoPending, setPhotoPending] = useState(false)
  const [emergencyOpen, setEmergencyOpen] = useState(false)
  const [voiceMessage, setVoiceMessage] = useState('')
  const [searchMessage, setSearchMessage] = useState('')
  const emergencyTrigger = useRef<HTMLButtonElement>(null)
  const emergencyDialog = useRef<HTMLElement>(null)

  useEffect(() => {
    const onHashChange = () => {
      setScreen(screenFromHash())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    if (!emergencyOpen) return
    emergencyDialog.current?.querySelector<HTMLButtonElement>('.dialog-close')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmergencyOpen(false)
      if (event.key !== 'Tab' || !emergencyDialog.current) return
      const focusable = Array.from(emergencyDialog.current.querySelectorAll<HTMLElement>('button, a[href]'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown); emergencyTrigger.current?.focus() }
  }, [emergencyOpen])

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
      setStorageNote('')
    } catch {
      setStorageNote('This browser could not save history. Your current checks remain available until you leave.')
    }
  }, [history])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_KEY, dataSource) } catch { /* Settings remain usable for this session. */ }
  }, [dataSource])

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  const suggestions = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return []
    return pesticides.filter((pesticide) => [pesticide.name, ...pesticide.aliases].some((term) => term.toLowerCase().includes(value) || value.includes(term.toLowerCase()))).slice(0, 5)
  }, [query])

  function navigate(next: Screen) {
    window.location.hash = next
    setScreen(next)
    setSearchMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function savePrompts(next: PromptSet) {
    try {
      window.localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(next))
      setPrompts(next)
      return true
    } catch { return false }
  }

  function rememberPesticide(next: EmergencyPesticide | null) {
    setEmergencyPesticide(next)
    rememberEmergencyPesticide(next)
  }

  function choosePesticide(pesticide: PesticideRecord) {
    setSelected(pesticide)
    setQuery(pesticide.name)
    setSearchMessage('')
  }

  function showResult(match: PesticideRecord) {
    setSelected(match)
    setQuery(match.name)
    setResult(match)
    rememberPesticide(catalogEmergencyPesticide(match))
    const record: CheckRecord = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, pesticideId: match.id, name: match.name, risk: match.risk, createdAt: new Date(`${date || todayLocal()}T12:00:00`).toISOString(), location: location.trim() || undefined, weather: weather === 'Not recorded' ? undefined : weather }
    setHistory((previous) => [record, ...previous].slice(0, 100))
  }

  async function checkFda(queryText: string) {
    const term = queryText.trim()
    if (!term) { setSearchMessage('Enter a product or active ingredient name to search FDA food-enforcement records.'); return }
    setFdaLoading(true)
    setFdaMessage('')
    setFdaRecords([])
    setResult(null)
    setSearchMessage('')
    const escaped = term.replace(/[+\-&|!(){}\[\]^"~*?:\\/]/g, '\\$&')
    const url = new URL(FDA_ENFORCEMENT_API)
    url.searchParams.set('search', `product_description:*${escaped}*`)
    url.searchParams.set('limit', '5')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    try {
      const response = await fetch(url, { signal: controller.signal })
      const body = await response.json() as { results?: FdaEnforcementRecord[]; error?: { message?: string } }
      if (!response.ok && response.status !== 404) throw new Error(body.error?.message || `FDA returned ${response.status}.`)
      setFdaRecords(body.results ?? [])
      setFdaMessage(body.results?.length ? `FDA food-enforcement records matching “${term}”. These are not pesticide residue or bee-risk findings.` : `No FDA food-enforcement records matched “${term}”. This does not indicate that a pesticide is safe.`)
    } catch (error) {
      setFdaMessage(error instanceof Error && error.name === 'AbortError' ? 'FDA search timed out. Try again or switch to the local bee-risk guide.' : 'FDA records could not be reached. Check your connection or switch to the local bee-risk guide.')
    } finally { window.clearTimeout(timeout); setFdaLoading(false) }
  }

  async function checkPesticide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (dataSource === 'fda') { await checkFda(query); return }
    const match = selected ?? pesticides.find((pesticide) => [pesticide.name, ...pesticide.aliases].some((term) => term.toLowerCase() === query.trim().toLowerCase()))
    if (!match) {
      setSearchMessage(query.trim() ? 'No exact catalog match yet. Try an active ingredient, select a suggestion, or check the EPA label database.' : 'Enter a pesticide or active ingredient to begin.')
      setResult(null)
      return
    }
    showResult(match)
  }

  function onPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setSearchMessage('Choose an image file of the pesticide label.')
      event.target.value = ''
      return
    }
    if (photoUrl) URL.revokeObjectURL(photoUrl)
    setPhotoUrl(URL.createObjectURL(file))
    setPhotoName(file.name)
    setPhotoPending(true)
    setSearchMessage('')
    setResult(null)
    event.target.value = ''
  }

  async function confirmPhoto() {
    if (dataSource === 'fda') {
      await checkFda(query)
      if (query.trim()) { setPhotoPending(false); setPhotoName('') }
      return
    }
    const match = pesticides.find((pesticide) => [pesticide.name, ...pesticide.aliases].some((term) => term.toLowerCase() === query.trim().toLowerCase()))
    if (!match) {
      setSearchMessage('Select a matching catalog suggestion or enter its active ingredient before confirming the photo.')
      return
    }
    showResult(match)
    setPhotoPending(false)
    setPhotoName('')
  }

  function discardPhoto() {
    setPhotoPending(false)
    setPhotoName('')
    setPhotoUrl((current) => { if (current) URL.revokeObjectURL(current); return '' })
  }

  function startVoiceSearch() {
    const speechWindow = window as WindowWithSpeech
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceMessage('Voice search is not available in this browser. Type the name or use the label photo option.')
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    setVoiceMessage('Listening… say the product or active ingredient name.')
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript ?? ''
      setQuery(spoken)
      setSelected(null)
      setVoiceMessage(spoken ? `Heard “${spoken}”. Confirm a catalog match below.` : 'No name was heard. Try again or type it.')
    }
    recognition.onerror = () => setVoiceMessage('Voice search stopped. You can type the name instead.')
    recognition.onend = () => undefined
    try { recognition.start() } catch { setVoiceMessage('Voice search could not start. Type the name instead.') }
  }

  function clearHistory() {
    if (!window.confirm('Clear all locally saved pesticide checks from this device?')) return
    setHistory([])
    rememberPesticide(null)
  }

  function openResult(pesticideId: string) {
    const found = pesticides.find((item) => item.id === pesticideId)
    if (!found) return
    setSelected(found)
    setResult(found)
    setQuery(found.name)
    rememberPesticide(catalogEmergencyPesticide(found))
    navigate('check')
  }

  return <div className="app-shell">
    <header className="app-header">
      <button className="brand" onClick={() => navigate('check')} aria-label="Bee Chemistry, go to Check"><BeeMark /><span>Bee Chemistry</span></button>
      <span className="header-tag"><span className="live-dot" /> FIELD GUIDE · UNITED STATES</span>
      <button ref={emergencyTrigger} className="emergency-button" onClick={() => setEmergencyOpen(true)}><span aria-hidden="true">!</span> Emergency</button>
    </header>

    <main className="main-content" id="main-content">
      {screen === 'learn' && <LearnScreen onCheck={() => navigate('check')} onSafety={() => navigate('safety')} />}
      {screen === 'check' && <CheckScreen prompts={prompts} savedLocation={savedLocation} onIdentified={rememberPesticide} />}
      {screen === 'history' && <HistoryScreen history={history} onOpen={openResult} storageNote={storageNote} />}
      {screen === 'safety' && <SafetyScreen />}
      {screen === 'profile' && <ProfileScreen historyCount={history.length} storageNote={storageNote} onClear={clearHistory} dataSource={dataSource} onSettings={() => navigate('settings')} onPrompts={() => navigate('prompts')} onLocation={() => navigate('location')} />}
      {screen === 'settings' && <SettingsScreen dataSource={dataSource} onChange={(source) => { setDataSource(source); setFdaRecords([]); setFdaMessage(''); setResult(null) }} />}
      {screen === 'chat' && <ChatScreen prompts={prompts} onPrompts={() => navigate('prompts')} />}
      {screen === 'prompts' && <PromptsScreen prompts={prompts} onSave={savePrompts} />}
      {screen === 'location' && <LocationScreen savedLocation={savedLocation} onSave={(next) => { try { window.localStorage.setItem(LOCATION_KEY, JSON.stringify(next)); setSavedLocation(next); return true } catch { return false } }} onClear={() => { try { window.localStorage.removeItem(LOCATION_KEY); setSavedLocation(null); return true } catch { return false } }} />}
    </main>

    <nav className="bottom-nav" aria-label="Main navigation">{tabs.map((tab) => <a href={`#${tab.id}`} key={tab.id} className={screen === tab.id ? 'active' : ''} aria-current={screen === tab.id ? 'page' : undefined} onClick={(event) => { if (screen === tab.id) { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) } }}><span className="tab-icon" aria-hidden="true">{tab.icon}</span><span>{tab.label}</span></a>)}</nav>

    {emergencyOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEmergencyOpen(false) }}>
      <section ref={emergencyDialog} className="emergency-dialog" role="dialog" aria-modal="true" aria-labelledby="emergency-title">
        <button className="dialog-close" aria-label="Close emergency information" onClick={() => setEmergencyOpen(false)}>×</button>
        <p className="eyebrow">Immediate help · United States</p>
        <h2 id="emergency-title">Pesticide exposure?</h2>
        <p className="emergency-critical">Call 911 immediately for unconsciousness, trouble breathing, or seizures.</p>
        <div className="emergency-call-links"><a href="tel:911">Call 911</a><a href="tel:18002221222">Poison Control <span>1-800-222-1222</span></a></div>
        <ol><li>Follow the first-aid directions on the exact product label.</li><li>For a suspected exposure, contact Poison Control promptly, even if symptoms have not appeared.</li><li>Have the product container or label available if you can do so safely.</li></ol>
        {emergencyPesticide ? <EmergencyPesticideGuidance pesticide={emergencyPesticide} onForget={() => rememberPesticide(null)} /> : <p className="emergency-no-pesticide">No pesticide is selected. After a label check, this panel will show the saved product details and any matching ingredient precautions.</p>}
        <p className="emergency-foot">Do not enter a contaminated area unless it is safe for you to do so.</p>
        <div className="dialog-links"><a href="https://www.epa.gov/rodenticides/case-pesticide-emergency" target="_blank" rel="noreferrer">EPA emergency guidance <span>↗</span></a><a href="https://www.poison.org/how-to-get-help-from-poison-control" target="_blank" rel="noreferrer">Poison Control guidance <span>↗</span></a></div>
      </section>
    </div>}
  </div>
}

function EmergencyPesticideGuidance({ pesticide, onForget }: { pesticide: EmergencyPesticide; onForget: () => void }) {
  const guides = emergencyIngredientGuides(pesticide)
  return <section className="emergency-product" aria-labelledby="emergency-product-title">
    <p className="eyebrow">Most recently checked pesticide</p>
    <h3 id="emergency-product-title">{pesticide.productName}</h3>
    <p className="emergency-product-reminder">Confirm these saved details against the container involved in the exposure. {pesticide.source === 'photo' ? 'Photo identification can contain errors.' : 'This is an ingredient guide; the exact product may differ.'}</p>
    <dl><div><dt>Active ingredients</dt><dd>{pesticide.activeIngredients.join(', ')}</dd></div>{pesticide.concentration && <div><dt>Concentration</dt><dd>{pesticide.concentration}</dd></div>}<div><dt>EPA registration</dt><dd>{pesticide.epaRegistrationNumber || 'Not recorded — check the container'}</dd></div><div><dt>Last checked</dt><dd>{new Date(pesticide.checkedAt).toLocaleString()}</dd></div></dl>
    <p className="emergency-share-details">Give Poison Control the exact product name, concentration, and EPA registration number. Also describe how and when the exposure occurred.</p>
    {guides.length > 0 ? guides.map((guide) => <article className="emergency-ingredient" key={guide.id}><h4>{guide.name} precautions</h4><p>{guide.humanSafety}</p><a href={guide.sourceUrl} target="_blank" rel="noreferrer">Ingredient reference ↗</a></article>) : <p className="emergency-no-guide">No curated ingredient precautions are available for this pesticide. Use its current label’s First Aid section and contact Poison Control for product-specific instructions.</p>}
    <a className="emergency-label-link" href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Find this product’s label at EPA ↗</a>
    <p className="emergency-label-note">Search using {pesticide.epaRegistrationNumber ? `EPA registration ${pesticide.epaRegistrationNumber}` : 'the exact product name or EPA registration number on the container'}. Ingredient precautions do not replace the product’s first-aid directions.</p>
    <button className="inline-link" type="button" onClick={onForget}>Different pesticide? Use general guidance</button>
  </section>
}

function LearnScreen({ onCheck, onSafety }: { onCheck: () => void; onSafety: () => void }) {
  return <section className="learn-screen">
    <div className="learn-hero"><div className="learn-copy"><p className="eyebrow">A field guide for pollinator health</p><h1>Good decisions<br />start <em>with a check.</em></h1><p>See what a pesticide’s active ingredient may mean for honey bees, understand the limits, and know where to verify the label.</p><button className="primary-button" onClick={onCheck}>Check a pesticide <Arrow /></button><span className="hero-assurance"><span>12</span> evidence-linked ingredient guides</span></div><div className="learn-bee-art"><div className="sun-disc" /><img src="/honey-bee.jpg" alt="Honey bee gathering pollen on a flower" /><span className="art-caption">POLLINATOR HEALTH<br />STARTS IN THE FIELD</span><span className="hex hex-one" /><span className="hex hex-two" /></div></div>
    <div className="learning-strip"><div><span className="strip-number">01</span><span><strong>Risk depends on use.</strong><small>Ingredient, formulation, dose, timing, and exposure all matter.</small></span></div><div><span className="strip-number">02</span><span><strong>The label is the authority.</strong><small>Verify the EPA registration number and directions before use.</small></span></div><button onClick={onSafety}>Open safety guide <Arrow /></button></div>
    <section className="learn-lower"><div><p className="eyebrow">Read the bee banner</p><h2>Three signals.<br /><em>One smart habit.</em></h2><p className="lower-copy">Color is a quick cue. Always open the details and compare them with your exact product label and conditions in the field.</p></div><div className="risk-explainer"><div className="risk-row toxic"><span className="risk-symbol">!</span><span><strong>Toxic to bees</strong><small>Known bee hazard; prevent exposure and check restrictions.</small></span></div><div className="risk-row caution"><span className="risk-symbol">~</span><span><strong>Use caution around bees</strong><small>Effects can depend on formulation, mixtures, and timing.</small></span></div><div className="risk-row lower"><span className="risk-symbol">✓</span><span><strong>Lower bee risk</strong><small>Lower acute risk in some tests is not “risk-free.”</small></span></div></div></section>
    <div className="learn-note"><span className="note-bee">✳</span><p>This is an educational guide to active ingredients. Pesticide labels apply to specific products and uses. For a product-level decision, use the EPA registration number on the label.</p><a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Search EPA labels <Arrow /></a></div>
  </section>
}

type Identification = { identified: boolean; product_name: string; active_ingredients: string[]; concentration: string; epa_registration_number: string; confidence: string; evidence: string; visible_directions: string[] }
type BeeAnalysis = { bee_risk: string; bee_summary: string; human_safety: string; safer_practices: string[]; alternatives: string[]; evidence_note: string; label_caveat: string }
type WeatherAnalysis = { assessment: string; summary: string; factors: string[]; label_check: string }
type PesticideAnalysis = { identification: Identification; toxicity: BeeAnalysis | null; weather: WeatherAnalysis | null; weather_data: { area: string; current: Record<string, unknown>; next_hours: Array<Record<string, unknown>> } | null; sources: Array<{ label: string; url: string }> }

async function prepareLabelImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file of the pesticide label.')
  if (file.size > 15 * 1024 * 1024) throw new Error('That image is too large. Choose a photo under 15 MB.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) { bitmap.close(); throw new Error('This browser cannot prepare the selected image.') }
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not read this image. Try a JPEG or PNG photo.')), 'image/jpeg', 0.8))
  if (blob.size > 2_800_000) throw new Error('That label photo is still too large after compression. Try a smaller or lower-resolution image.')
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read this image.'))
    reader.onerror = () => reject(new Error('Could not read this image.'))
    reader.readAsDataURL(blob)
  })
}

function CheckScreen({ prompts, savedLocation, onIdentified }: { prompts: PromptSet; savedLocation: SavedLocation | null; onIdentified: (context: EmergencyPesticide) => void }) {
  const [preview, setPreview] = useState('')
  const [analysis, setAnalysis] = useState<PesticideAnalysis | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function analyzeFile(file?: File) {
    if (!file) return
    setError('')
    setAnalysis(null)
    if (preview) URL.revokeObjectURL(preview)
    const localPreview = URL.createObjectURL(file)
    setPreview(localPreview)
    setBusy(true)
    try {
      const imageDataUrl = await prepareLabelImage(file)
      const response = await fetch('/api/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl, prompts, location: savedLocation ? { latitude: savedLocation.latitude, longitude: savedLocation.longitude } : undefined }),
      })
      const raw = await response.text()
      let payload: PesticideAnalysis & { error?: string }
      try { payload = JSON.parse(raw) as PesticideAnalysis & { error?: string } }
      catch { throw new Error(`The analysis endpoint returned an unexpected response (${response.status}). Check that the Cloudflare Worker chat/analyze routes are deployed.`) }
      if (!response.ok) throw new Error(payload.error || 'The label analysis could not be completed.')
      setAnalysis(payload)
      if (payload.identification.identified && payload.identification.active_ingredients.length > 0) {
        onIdentified({ productName: payload.identification.product_name || payload.identification.active_ingredients.join(', '), activeIngredients: payload.identification.active_ingredients, concentration: payload.identification.concentration || '', epaRegistrationNumber: payload.identification.epa_registration_number || '', checkedAt: new Date().toISOString(), source: 'photo' })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The label could not be analyzed. Try another image.')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) { void analyzeFile(event.target.files?.[0]) }
  function onDrop(event: DragEvent<HTMLLabelElement>) { event.preventDefault(); void analyzeFile(event.dataTransfer.files?.[0]) }
  const weatherClass = (value: string) => value === 'avoid' || value === 'toxic' ? 'toxic' : value === 'favorable' || value === 'lower' ? 'lower' : 'caution'
  const weatherLabel = (value: string) => ({ avoid: 'Avoid application conditions', caution: 'Weather caution', favorable: 'Weather appears favorable', unknown: 'Weather unknown' }[value] ?? 'Weather unknown')

  return <section className="check-screen image-check-screen">
    <div className="image-check-heading"><p className="eyebrow">Fast field check</p><h1>Check a <em>pesticide.</em></h1></div>
    <div className="image-upload-card">
      <label className={`image-dropzone ${busy ? 'is-busy' : ''}`} htmlFor="label-upload" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
        <input ref={inputRef} id="label-upload" type="file" accept="image/*" capture="environment" onChange={onFileChange} disabled={busy} />
        <span className="upload-icon" aria-hidden="true">{busy ? <span className="upload-spinner" /> : '↑'}</span>
        <strong>{busy ? 'Reading your label…' : 'Upload a pesticide label'}</strong>
        <span className="upload-hint">{busy ? 'Identifying ingredients · checking bee and human safety · reviewing local weather' : 'Take a photo or choose an image from your device'}</span>
        {!busy && <span className="upload-cta">Choose label image</span>}
      </label>
    </div>

    {preview && <div className="analysis-layout"><div className="analysis-image"><img src={preview} alt="Selected pesticide label preview" /><p className="upload-privacy">The photo is sent to OpenAI for analysis and is not saved by Bee Chemistry. Weather uses your saved location if available; otherwise it uses Cloudflare’s approximate network location. <a href="#location">Location settings</a></p>{!busy && <button className="quiet-button" onClick={() => inputRef.current?.click()}>Analyze another label</button>}</div>
      {busy && <div className="analysis-progress" role="status"><span className="upload-spinner" /><strong>Analyzing label and conditions</strong><small>This can take a few moments.</small></div>}
      {error && <p className="chat-error" role="alert">{error}</p>}
      {analysis && <div className="analysis-results" aria-live="polite">
        <section className="analysis-card"><p className="eyebrow">Label identification · {analysis.identification.confidence || 'confidence not reported'}</p>{analysis.identification.identified ? <><h2>{analysis.identification.product_name || 'Pesticide identified'}</h2><p><strong>Active ingredient{analysis.identification.active_ingredients.length === 1 ? '' : 's'}:</strong> {analysis.identification.active_ingredients.join(', ')}</p>{analysis.identification.concentration && <p><strong>Concentration:</strong> {analysis.identification.concentration}</p>}{analysis.identification.epa_registration_number && <p><strong>EPA Reg. No.:</strong> {analysis.identification.epa_registration_number}</p>}{analysis.identification.evidence && <p className="analysis-muted">{analysis.identification.evidence}</p>}{analysis.identification.visible_directions?.length > 0 && <div><h3>Directions visible in the photo</h3><ul>{analysis.identification.visible_directions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}</> : <><h2>Couldn’t confidently identify this label</h2><p>{analysis.identification.evidence || 'Try a clearer, well-lit image with the product name and active ingredient visible.'}</p></>}</section>
        {analysis.toxicity && <section className="analysis-card"><div className={`analysis-banner ${weatherClass(analysis.toxicity.bee_risk)}`}><span className="banner-kicker">AI-ASSISTED INGREDIENT SCREEN</span><strong>{riskLabels[analysis.toxicity.bee_risk as Risk] || 'Bee risk needs verification'}</strong></div><h2>Pollinator and people safety</h2><p>{analysis.toxicity.bee_summary}</p><h3>Human safety</h3><p>{analysis.toxicity.human_safety}</p>{analysis.toxicity.safer_practices?.length > 0 && <><h3>Reduce exposure</h3><ul>{analysis.toxicity.safer_practices.map((item, index) => <li key={index}>{item}</li>)}</ul></>}{analysis.toxicity.alternatives?.length > 0 && <><h3>Consider first</h3><ul>{analysis.toxicity.alternatives.map((item, index) => <li key={index}>{item}</li>)}</ul></>}{analysis.toxicity.evidence_note && <p className="analysis-muted">{analysis.toxicity.evidence_note}</p>}</section>}
        {analysis.weather && <section className="analysis-card"><div className={`analysis-banner ${weatherClass(analysis.weather.assessment)}`}><span className="banner-kicker">WEATHER · {analysis.weather_data?.area || 'LOCATION UNAVAILABLE'}</span><strong>{weatherLabel(analysis.weather.assessment)}</strong></div><p>{analysis.weather.summary}</p>{analysis.weather.factors?.length > 0 && <ul>{analysis.weather.factors.map((item, index) => <li key={index}>{item}</li>)}</ul>}{analysis.weather_data?.current && <p className="analysis-muted">Now: {String(analysis.weather_data.current.temperature_2m ?? '—')}° · wind {String(analysis.weather_data.current.wind_speed_10m ?? '—')} km/h · gusts {String(analysis.weather_data.current.wind_gusts_10m ?? '—')} km/h · rain {String(analysis.weather_data.current.precipitation ?? '—')} mm</p>}{analysis.weather.label_check && <p className="analysis-muted">{analysis.weather.label_check}</p>}</section>}
        {analysis.sources?.length > 0 && <div className="analysis-sources">{analysis.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div>}
        <p className="analysis-disclaimer">AI can misread labels or get safety details wrong. This is not a product clearance or medical advice. Weather is an estimate and may not represent your exact field. Always follow the current EPA-registered label and check conditions at the application site.</p>
      </div>}
    </div>}
  </section>
}

function ResultCard({ pesticide, onSafety }: { pesticide: PesticideRecord; onSafety: () => void }) {
  const [detailOpen, setDetailOpen] = useState(true)
  return <article className="result-card" aria-live="polite"><div className={`result-banner ${pesticide.risk}`}><span className="banner-symbol">{pesticide.risk === 'toxic' ? '!' : pesticide.risk === 'caution' ? '~' : '✓'}</span><div><span className="banner-kicker">BEE RISK · INGREDIENT GUIDE</span><h2>{riskLabels[pesticide.risk]}</h2></div><span className="confidence-label">Ingredient-level<br />screen</span></div><div className="result-body"><div className="result-title"><div><p className="eyebrow">{pesticide.category}</p><h3>{pesticide.name}</h3></div><button className="expand-button" onClick={() => setDetailOpen(!detailOpen)} aria-expanded={detailOpen}>{detailOpen ? 'Hide details' : 'Show details'} <span>{detailOpen ? '−' : '+'}</span></button></div>{detailOpen && <><p className="result-impact">{pesticide.beeImpact}</p><div className="result-columns"><section><h4>Reduce bee exposure</h4><p>{pesticide.saferPractice}</p><p className="alternatives-note"><strong>Consider first:</strong> scouting, thresholds, mechanical controls, and other crop-appropriate IPM steps. Ask a local extension specialist about alternatives for your pest and crop.</p></section><section><h4>Human safety</h4><p>{pesticide.humanSafety}</p><button className="inline-link" onClick={onSafety}>See child and older adult guidance <Arrow /></button></section></div><div className="source-row"><a href={pesticide.sourceUrl} target="_blank" rel="noreferrer">{pesticide.sourceLabel} <span>↗</span></a><a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Verify product label at EPA <span>↗</span></a></div></>}<p className="result-disclaimer">This is an educational ingredient-level screen, not a product clearance. Bee risk depends on the exact formulation, dose, crop, timing, and exposure. Follow the current product label.</p></div></article>
}

function FdaResults({ records, message, loading, onUseLocal }: { records: FdaEnforcementRecord[]; message: string; loading: boolean; onUseLocal: () => void }) {
  return <section className="fda-results" aria-live="polite"><div className="fda-results-heading"><div><p className="eyebrow">FDA · FOOD ENFORCEMENT</p><h2>{loading ? 'Searching federal records…' : 'FDA record search'}</h2></div><span className="fda-badge">Live API</span></div>{message && <p className="fda-message">{message}</p>}{records.length > 0 && <div className="fda-record-list">{records.map((record, index) => <article className="fda-record" key={`${record.recall_number ?? 'record'}-${index}`}><div className="fda-record-meta"><strong>{record.recall_number || 'Enforcement record'}</strong><span>{record.classification || record.status || 'FDA record'}</span></div><h3>{record.product_description || 'Product description unavailable'}</h3><p>{record.reason_for_recall || 'Reason not provided.'}</p><small>{[record.recalling_firm, record.report_date ? `Reported ${record.report_date}` : '', record.distribution_pattern].filter(Boolean).join(' · ')}</small></article>)}</div>}<div className="fda-limit"><strong>Important: this is not a bee-safety database.</strong><p>FDA food-enforcement matches are recall and enforcement notices. They do not determine whether an active ingredient is toxic to bees or measure residues on a particular farm product.</p><button className="inline-link" onClick={onUseLocal}>Switch to the local bee-risk guide <Arrow /></button></div></section>
}

function HistoryScreen({ history, onOpen, storageNote }: { history: CheckRecord[]; onOpen: (id: string) => void; storageNote: string }) {
  return <section className="standard-screen"><div className="page-heading"><div><p className="eyebrow">Private field log</p><h1>My <em>pesticides.</em></h1></div><p>Only saved on this browser. Label photos are not kept.</p></div>{storageNote && <p className="form-message">{storageNote}</p>}{history.length ? <div className="history-list">{history.map((item) => <button className="history-row" key={item.id} onClick={() => onOpen(item.pesticideId)}><span className={`history-risk ${item.risk}`}><span className="mini-dot" />{riskLabels[item.risk]}</span><span className="history-name"><strong>{item.name}</strong><small>{item.location || 'No location recorded'}{item.weather ? ` · ${item.weather}` : ''}</small></span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time><span className="row-arrow"><Arrow /></span></button>)}</div> : <div className="empty-state"><span className="empty-bee">✳</span><h2>Your field log is ready.</h2><p>Confirmed checks will appear here, saved only in this browser.</p><a href="#check" className="primary-button">Start your first check <Arrow /></a></div>}<p className="privacy-callout"><span>⌑</span> Private by design: history stays on this device and is never uploaded.</p></section>
}

function SafetyScreen() {
  return <section className="standard-screen"><div className="page-heading"><div><p className="eyebrow">People first</p><h1>Safety in the<br /><em>field and home.</em></h1></div><p>Use the pesticide label for product-specific instructions. Get expert help if exposure may have happened.</p></div><div className="safety-grid"><article className="safety-card child-safety"><span className="safety-icon">⌂</span><p className="eyebrow">Children</p><h2>Keep exposure low.</h2><ul><li>Store pesticides locked up, in original containers, away from food and children.</li><li>Keep children and pets out of treated areas for the label’s full re-entry interval.</li><li>After possible exposure, follow the product label and contact Poison Control promptly.</li></ul><a href="https://www.poison.org/common-and-dangerous-poisons" target="_blank" rel="noreferrer">Poison Control: children and exposure <Arrow /></a></article><article className="safety-card older-safety"><span className="safety-icon">♡</span><p className="eyebrow">Older adults</p><h2>Make the label easier to follow.</h2><ul><li>Ask someone to help read PPE, mixing, and re-entry directions if print is difficult.</li><li>Use the exact label precautions; do not handle product without required protection.</li><li>For symptoms or possible exposure, get advice rather than waiting for symptoms to worsen.</li></ul><a href="https://www.epa.gov/pesticide-worker-safety/case-pesticide-poisoning" target="_blank" rel="noreferrer">EPA: pesticide poisoning guidance <Arrow /></a></article></div><div className="safety-bottom"><div><strong>Need help now?</strong><span>For unconsciousness, trouble breathing, or convulsions, call 911.</span></div><a href="tel:18002221222">Poison Control <strong>1-800-222-1222</strong></a></div><p className="medical-note">This guide is educational and does not diagnose or treat illness. Follow the product label and directions from emergency or poison control professionals.</p></section>
}

function PromptsScreen({ prompts, onSave }: { prompts: PromptSet; onSave: (next: PromptSet) => boolean }) {
  const [draft, setDraft] = useState(prompts)
  const [notice, setNotice] = useState('')
  useEffect(() => setDraft(prompts), [prompts])
  const fields: Array<{ key: keyof PromptSet; title: string; description: string }> = [
    { key: 'assistant', title: 'Chat prompt', description: 'Sets how the Chat assistant responds. Saved changes are used in future chat requests.' },
    { key: 'identification', title: '1 · Identify the label', description: 'Sent with the uploaded label image. Controls product, active ingredient, and visible direction extraction.' },
    { key: 'toxicity', title: '2 · Assess bee and human safety', description: 'Sent after a pesticide is identified, along with any matching curated guide facts.' },
    { key: 'weather', title: '3 · Assess application weather', description: 'Sent with current conditions and the next six hourly weather readings.' },
  ]
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (fields.some(({ key }) => !draft[key].trim())) { setNotice('Each prompt needs some text.'); return }
    setNotice(onSave(draft) ? 'Prompts saved on this device. Future AI requests will use them.' : 'Could not save prompts in this browser. Check local storage settings.')
  }
  return <section className="standard-screen prompts-screen"><div className="page-heading"><div><p className="eyebrow">Personalize the AI</p><h1>Prompt <em>library.</em></h1></div><p>These saved instructions are included in each future label analysis and Chat request.</p></div><div className="settings-warning"><strong>Prompts are sent to the AI with your request.</strong><p>They are saved in this browser only. The app also applies fixed safety requirements that cannot be edited here, so AI results remain educational and never replace the exact product label.</p></div><form className="prompt-editor" onSubmit={save}>{fields.map(({ key, title, description }) => <label className="prompt-field" key={key}><span><strong>{title}</strong><small>{description}</small></span><textarea value={draft[key]} maxLength={5000} rows={key === 'assistant' ? 5 : 8} onChange={(event) => { setDraft((current) => ({ ...current, [key]: event.target.value })); setNotice('') }} /></label>)}<div className="prompt-actions"><button className="primary-button" type="submit">Save prompts <Arrow /></button><button className="quiet-button" type="button" onClick={() => { setDraft(defaultPrompts); setNotice('Defaults loaded into the editor. Save to apply them.') }}>Restore defaults</button><span aria-live="polite">{notice}</span></div></form></section>
}

function LocationScreen({ savedLocation, onSave, onClear }: { savedLocation: SavedLocation | null; onSave: (next: SavedLocation) => boolean; onClear: () => boolean }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  function requestLocation() {
    setNotice('')
    if (!navigator.geolocation) { setNotice('This browser does not support location. Weather can use an approximate network location instead.'); return }
    setBusy(true)
    navigator.geolocation.getCurrentPosition((position) => {
      const next: SavedLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, savedAt: new Date().toISOString() }
      setNotice(onSave(next) ? 'Location saved on this device.' : 'Could not save this location. Check browser storage settings.')
      setBusy(false)
    }, (error) => {
      setNotice(error.code === error.PERMISSION_DENIED ? 'Location permission was denied. You can enable it in your browser’s site settings, or continue with approximate network weather.' : error.code === error.TIMEOUT ? 'Location lookup timed out. Try again or continue with approximate network weather.' : 'The browser could not determine your location. You can still use the app with approximate network weather.')
      setBusy(false)
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 })
  }
  return <section className="standard-screen location-screen"><div className="page-heading"><div><p className="eyebrow">Local field settings</p><h1>Your <em>location.</em></h1></div><p>Save this device’s location once for more relevant weather checks on future label photos.</p></div><article className="location-panel"><span className="location-icon" aria-hidden="true">⌖</span><div className="location-copy"><h2>{savedLocation ? 'Location saved' : 'No saved location'}</h2><p>{savedLocation ? `Coordinates ${savedLocation.latitude.toFixed(3)}, ${savedLocation.longitude.toFixed(3)} · accuracy about ${Math.round(savedLocation.accuracy)} m` : 'The app can use an approximate location from the network instead. Saving your location is optional.'}</p>{savedLocation && <small>Saved {new Date(savedLocation.savedAt).toLocaleString()}</small>}</div></article><div className="location-actions"><button className="primary-button" type="button" onClick={requestLocation} disabled={busy}>{busy ? 'Getting location…' : savedLocation ? 'Update my location' : 'Use my current location'} <Arrow /></button>{savedLocation && <button className="danger-outline" type="button" onClick={() => { setNotice(onClear() ? 'Saved location removed from this device.' : 'Could not remove the saved location.') }}>Remove saved location</button>}</div>{notice && <p className="form-message" role="status">{notice}</p>}<div className="location-privacy"><strong>How location is used</strong><p>Only the coordinates and save time are kept in this browser’s local storage. When you upload a pesticide label, the coordinates are sent to the app’s Cloudflare endpoint so it can fetch weather from Open-Meteo. Coordinates are not sent to OpenAI or saved on the server. Without a saved location, the app uses Cloudflare’s approximate network location when available.</p><p>Your browser asks for permission only after you click the location button above. You can remove the saved location here at any time.</p></div></section>
}

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string }
const CHAT_MODELS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna · efficient' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol · balanced' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra · advanced' },
]

function ChatScreen({ prompts, onPrompts }: { prompts: PromptSet; onPrompts: () => void }) {
  const [model, setModel] = useState(CHAT_MODELS[0].id)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const conversationEnd = useRef<HTMLDivElement>(null)

  useEffect(() => { conversationEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || busy) return
    if (messages.length >= 16) {
      setError('This chat has reached its message limit. Start a new chat to continue.')
      return
    }
    const next: ChatMessage[] = [...messages, { id: crypto.randomUUID(), role: 'user', content: text }]
    setMessages(next)
    setDraft('')
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, assistantPrompt: prompts.assistant, messages: next.map(({ role, content }) => ({ role, content })) }),
      })
      const payload = await response.json() as { reply?: string; error?: string }
      if (!response.ok) throw new Error(payload.error || 'The chat service could not complete that request.')
      if (!payload.reply) throw new Error('The chat service returned an empty response. Please try again.')
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: payload.reply! }])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reach the chat service. Try again when you are online.')
    } finally { setBusy(false) }
  }

  return <section className="standard-screen chat-screen"><div className="page-heading"><div><p className="eyebrow">Bee Chemistry assistant</p><h1>Ask a <em>question.</em></h1></div><p>Explore pollinator science, understand labels, or ask how to use this field guide.</p></div><section className="chat-panel" aria-label="Chat with the Bee Chemistry assistant"><div className="chat-toolbar"><div><strong>OpenAI chat</strong><small>Messages are sent to OpenAI for a response. This chat is not saved by the app.</small></div><label htmlFor="chat-model">Model<select id="chat-model" value={model} onChange={(event) => setModel(event.target.value)} disabled={busy}>{CHAT_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><button className="chat-clear" type="button" onClick={onPrompts}>Prompts</button><button className="chat-clear" type="button" onClick={() => { setMessages([]); setError('') }} disabled={!messages.length || busy}>New chat</button></div><div className="chat-transcript" role="log" aria-live="polite" aria-relevant="additions text">{messages.length === 0 && <div className="chat-welcome"><span className="chat-sparkle">✦</span><h2>How can I help?</h2><p>Ask about honey bees, pesticide labels, pollinator-friendly practices, or what Bee Chemistry can and cannot tell you.</p><div className="chat-suggestions"><button type="button" onClick={() => setDraft('What does “toxic to bees” mean on this guide?')}>What does a bee-risk result mean?</button><button type="button" onClick={() => setDraft('What should I check on a pesticide label to protect pollinators?')}>How do I protect pollinators?</button></div></div>}{messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}><span className="chat-role">{message.role === 'user' ? 'You' : 'Bee Chemistry AI'}</span><ChatMarkdown>{message.content}</ChatMarkdown></article>)}{busy && <div className="chat-message assistant" role="status"><span className="chat-role">Bee Chemistry AI</span><p className="typing-indicator"><i /><i /><i /> Thinking…</p></div>}{error && <p className="chat-error" role="alert">{error}</p>}<div ref={conversationEnd} /></div><form className="chat-composer" onSubmit={sendMessage}><label className="sr-only" htmlFor="chat-input">Your message</label><textarea id="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Ask a question…" disabled={busy} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} /><button className="primary-button" type="submit" disabled={busy || !draft.trim()}>{busy ? 'Sending…' : 'Send'} <Arrow /></button><small>Enter to send · Shift + Enter for a new line · up to 4,000 characters</small></form></section><aside className="chat-safety-note"><strong>Use care with pesticide decisions.</strong><p>AI answers can be incomplete or mistaken. They are educational only—not product clearance, medical advice, or a replacement for current EPA-registered label directions. For emergencies, use the Emergency button.</p></aside></section>
}

function ProfileScreen({ historyCount, storageNote, onClear, dataSource, onSettings, onPrompts, onLocation }: { historyCount: number; storageNote: string; onClear: () => void; dataSource: DataSource; onSettings: () => void; onPrompts: () => void; onLocation: () => void }) {
  return <section className="standard-screen"><div className="page-heading"><div><p className="eyebrow">Your preferences</p><h1>Field <em>profile.</em></h1></div><p>A simple, local profile for this device.</p></div><div className="profile-panel"><div className="profile-avatar"><BeeMark /></div><div className="profile-info"><p className="eyebrow">No account required</p><h2>Local field user</h2><p>Your field checks stay in this browser. Label photos are sent to OpenAI only when you submit one for analysis; the app does not save them.</p></div><span className="local-badge"><span className="live-dot" /> On this device</span></div><button className="profile-source-card" onClick={onLocation}><span className="setting-icon">⌖</span><span><strong>Location & weather</strong><small>Save your browser location locally for weather checks</small></span><span className="row-arrow"><Arrow /></span></button><button className="profile-source-card" onClick={onPrompts}><span className="setting-icon">✎</span><span><strong>AI prompt library</strong><small>Review and edit the prompts used for analysis and chat</small></span><span className="row-arrow"><Arrow /></span></button><button className="profile-source-card" onClick={onSettings}><span className="setting-icon">⚙</span><span><strong>Data source settings</strong><small>Current source: {dataSource === 'local' ? 'Local bee-risk catalog' : 'FDA food-enforcement API'}</small></span><span className="row-arrow"><Arrow /></span></button><div className="profile-settings"><div><span className="setting-icon">▤</span><span><strong>Saved checks</strong><small>{historyCount} {historyCount === 1 ? 'entry' : 'entries'} in local history</small></span></div><div><span className="setting-icon">▧</span><span><strong>Label photos</strong><small>Previewed temporarily for analysis; never retained by the app</small></span></div></div>{storageNote && <p className="form-message">{storageNote}</p>}<div className="clear-history"><div><strong>Clear local history</strong><small>Remove all saved checks from this browser.</small></div><button className="danger-outline" onClick={onClear}>Clear history</button></div><p className="profile-source">AI guidance is educational. Confirm every pesticide use against the current product label.</p></section>
}

function SettingsScreen({ dataSource, onChange }: { dataSource: DataSource; onChange: (source: DataSource) => void }) {
  return <section className="standard-screen settings-screen"><div className="page-heading"><div><p className="eyebrow">App preferences</p><h1>Data <em>settings.</em></h1></div><p>Choose which database the Check tool searches. Your choice is saved only in this browser.</p></div><fieldset className="source-choices"><legend>Pesticide information source</legend><label className={`source-choice ${dataSource === 'local' ? 'selected' : ''}`}><input type="radio" name="data-source" value="local" checked={dataSource === 'local'} onChange={() => onChange('local')} /><span className="source-choice-copy"><strong>Local bee-risk catalog</strong><small>Search the 12 curated ingredient guides. Works offline and gives an ingredient-level bee-risk screen with EPA label links.</small></span><span className="source-status">Recommended for bee checks</span></label><label className={`source-choice ${dataSource === 'fda' ? 'selected' : ''}`}><input type="radio" name="data-source" value="fda" checked={dataSource === 'fda'} onChange={() => onChange('fda')} /><span className="source-choice-copy"><strong>FDA food-enforcement API</strong><small>Search live openFDA food recall and enforcement notices by product description. Searches send the entered term to FDA; internet access is required.</small></span><span className="source-status live">Live API · no key</span></label></fieldset><aside className="settings-warning"><strong>These sources answer different questions.</strong><p>FDA food-enforcement records are not pesticide residue measurements and do not classify bee toxicity. The FDA option will show federal food recall notices only; switch back to the local catalog for bee-risk information.</p></aside><section className="recommendations"><p className="eyebrow">Recommended FDA data for a future residue feature</p><h2>Two useful datasets</h2><div className="recommendation-grid"><article><span className="recommendation-number">01</span><h3>Pesticide Residue Monitoring Program</h3><p>FDA’s annual sampling and residue-monitoring results are the closest match for pesticide-related food data. The published FY2023 data is downloadable rather than a simple public REST API, so a future static integration could bundle a reviewed export.</p><a href="https://www.fda.gov/food/pesticides/pesticide-residue-monitoring-report-and-data-fy-2023" target="_blank" rel="noreferrer">FDA monitoring report & data <span>↗</span></a></article><article><span className="recommendation-number">02</span><h3>Total Diet Study</h3><p>FDA analyzes foods as consumed for pesticide residues and other contaminants. It adds dietary-exposure context, but does not assess effects on bees; published tables are dataset downloads, not a live lookup API.</p><a href="https://www.fda.gov/food/reference-databases-and-monitoring-programs-food/fda-total-diet-study-tds" target="_blank" rel="noreferrer">FDA Total Diet Study <span>↗</span></a></article></div></section><p className="settings-source-note">For product-specific application restrictions and pollinator protections, continue to verify the exact EPA-registered label. FDA data should supplement—not replace—the bee-risk guide.</p></section>
}

export default App
