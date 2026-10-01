import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { CheckRecord, EPA_LABEL_SEARCH, PesticideRecord, pesticides, Risk, riskLabels, STORAGE_KEY } from './data'

type Screen = 'check' | 'history' | 'safety' | 'learn' | 'profile' | 'settings' | 'chat'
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
  { id: 'history', label: 'My Pesticides', icon: '▤' },
  { id: 'safety', label: 'Safety', icon: '✚' },
  { id: 'learn', label: 'Learn', icon: '✿' },
  { id: 'profile', label: 'Profile', icon: '◉' },
  { id: 'chat', label: 'Ask AI', icon: '✦' },
]

const weatherOptions = ['Clear', 'Cloudy', 'Windy', 'Rain nearby', 'Not recorded']
const SOURCE_KEY = 'bee-chemistry-source-v1'
const FDA_ENFORCEMENT_API = 'https://api.fda.gov/food/enforcement.json'

function screenFromHash(): Screen {
  const hash = window.location.hash.replace('#', '')
  return hash === 'settings' || tabs.some((tab) => tab.id === hash) ? (hash as Screen) : 'learn'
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

  function choosePesticide(pesticide: PesticideRecord) {
    setSelected(pesticide)
    setQuery(pesticide.name)
    setSearchMessage('')
  }

  function showResult(match: PesticideRecord) {
    setSelected(match)
    setQuery(match.name)
    setResult(match)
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
  }

  function openResult(pesticideId: string) {
    const found = pesticides.find((item) => item.id === pesticideId)
    if (!found) return
    setSelected(found)
    setResult(found)
    setQuery(found.name)
    navigate('check')
  }

  return <div className="app-shell">
    <header className="app-header">
      <button className="brand" onClick={() => navigate('learn')} aria-label="Bee Chemistry, go to Learn"><BeeMark /><span>Bee Chemistry</span></button>
      <span className="header-tag"><span className="live-dot" /> FIELD GUIDE · UNITED STATES</span>
      <button ref={emergencyTrigger} className="emergency-button" onClick={() => setEmergencyOpen(true)}><span aria-hidden="true">!</span> Emergency</button>
    </header>

    <main className="main-content" id="main-content">
      {screen === 'learn' && <LearnScreen onCheck={() => navigate('check')} onSafety={() => navigate('safety')} />}
      {screen === 'check' && <CheckScreen query={query} setQuery={(value) => { setQuery(value); setSelected(null); setResult(null); setFdaRecords([]); setFdaMessage(''); setSearchMessage('') }} suggestions={suggestions} selected={selected} choose={choosePesticide} onSubmit={checkPesticide} message={searchMessage} setMessage={setSearchMessage} onPhotoChange={onPhotoChange} photoUrl={photoUrl} photoName={photoName} photoPending={photoPending} confirmPhoto={confirmPhoto} cancelPhoto={discardPhoto} location={location} setLocation={setLocation} date={date} setDate={setDate} weather={weather} setWeather={setWeather} voiceMessage={voiceMessage} onVoice={startVoiceSearch} result={result} onSafety={() => navigate('safety')} dataSource={dataSource} fdaRecords={fdaRecords} fdaLoading={fdaLoading} fdaMessage={fdaMessage} onUseLocal={() => { setDataSource('local'); setFdaRecords([]); setFdaMessage('') }} />}
      {screen === 'history' && <HistoryScreen history={history} onOpen={openResult} storageNote={storageNote} />}
      {screen === 'safety' && <SafetyScreen />}
      {screen === 'profile' && <ProfileScreen historyCount={history.length} storageNote={storageNote} onClear={clearHistory} dataSource={dataSource} onSettings={() => navigate('settings')} />}
      {screen === 'settings' && <SettingsScreen dataSource={dataSource} onChange={(source) => { setDataSource(source); setFdaRecords([]); setFdaMessage(''); setResult(null) }} />}
      {screen === 'chat' && <ChatScreen />}
    </main>

    <nav className="bottom-nav" aria-label="Main navigation">{tabs.map((tab) => <a href={`#${tab.id}`} key={tab.id} className={screen === tab.id ? 'active' : ''} aria-current={screen === tab.id ? 'page' : undefined} onClick={(event) => { if (screen === tab.id) { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) } }}><span className="tab-icon" aria-hidden="true">{tab.icon}</span><span>{tab.label}</span></a>)}</nav>

    {emergencyOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEmergencyOpen(false) }}><section ref={emergencyDialog} className="emergency-dialog" role="dialog" aria-modal="true" aria-labelledby="emergency-title"><button className="dialog-close" aria-label="Close emergency information" onClick={() => setEmergencyOpen(false)}>×</button><p className="eyebrow">Immediate help</p><h2 id="emergency-title">Pesticide exposure?</h2><p className="emergency-critical">If someone is unconscious, having trouble breathing, or having convulsions, call 911 now.</p><ol><li>Follow the first-aid directions on the product label.</li><li>For exposure guidance in the U.S., call Poison Control at <a href="tel:18002221222">1-800-222-1222</a>.</li><li>Have the product container or label available if you can do so safely.</li></ol><p className="emergency-foot">Do not enter a contaminated area unless it is safe for you to do so.</p><div className="dialog-links"><a href="https://www.epa.gov/pesticide-incidents/first-aid-case-pesticide-exposure" target="_blank" rel="noreferrer">EPA first aid guidance <span>↗</span></a><a href="https://www.poison.org/contact-us" target="_blank" rel="noreferrer">Poison Control <span>↗</span></a></div></section></div>}
  </div>
}

function LearnScreen({ onCheck, onSafety }: { onCheck: () => void; onSafety: () => void }) {
  return <section className="learn-screen">
    <div className="learn-hero"><div className="learn-copy"><p className="eyebrow">A field guide for pollinator health</p><h1>Good decisions<br />start <em>with a check.</em></h1><p>See what a pesticide’s active ingredient may mean for honey bees, understand the limits, and know where to verify the label.</p><button className="primary-button" onClick={onCheck}>Check a pesticide <Arrow /></button><span className="hero-assurance"><span>12</span> evidence-linked ingredient guides</span></div><div className="learn-bee-art"><div className="sun-disc" /><img src="/honey-bee.jpg" alt="Honey bee gathering pollen on a flower" /><span className="art-caption">POLLINATOR HEALTH<br />STARTS IN THE FIELD</span><span className="hex hex-one" /><span className="hex hex-two" /></div></div>
    <div className="learning-strip"><div><span className="strip-number">01</span><span><strong>Risk depends on use.</strong><small>Ingredient, formulation, dose, timing, and exposure all matter.</small></span></div><div><span className="strip-number">02</span><span><strong>The label is the authority.</strong><small>Verify the EPA registration number and directions before use.</small></span></div><button onClick={onSafety}>Open safety guide <Arrow /></button></div>
    <section className="learn-lower"><div><p className="eyebrow">Read the bee banner</p><h2>Three signals.<br /><em>One smart habit.</em></h2><p className="lower-copy">Color is a quick cue. Always open the details and compare them with your exact product label and conditions in the field.</p></div><div className="risk-explainer"><div className="risk-row toxic"><span className="risk-symbol">!</span><span><strong>Toxic to bees</strong><small>Known bee hazard; prevent exposure and check restrictions.</small></span></div><div className="risk-row caution"><span className="risk-symbol">~</span><span><strong>Use caution around bees</strong><small>Effects can depend on formulation, mixtures, and timing.</small></span></div><div className="risk-row lower"><span className="risk-symbol">✓</span><span><strong>Lower bee risk</strong><small>Lower acute risk in some tests is not “risk-free.”</small></span></div></div></section>
    <div className="learn-note"><span className="note-bee">✳</span><p>This is an educational guide to active ingredients. Pesticide labels apply to specific products and uses. For a product-level decision, use the EPA registration number on the label.</p><a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Search EPA labels <Arrow /></a></div>
  </section>
}

type CheckScreenProps = {
  query: string; setQuery: (value: string) => void; suggestions: PesticideRecord[]; selected: PesticideRecord | null; choose: (pesticide: PesticideRecord) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; message: string; setMessage: (value: string) => void; onPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void; photoUrl: string; photoName: string; photoPending: boolean; confirmPhoto: () => void; cancelPhoto: () => void; location: string; setLocation: (value: string) => void; date: string; setDate: (value: string) => void; weather: string; setWeather: (value: string) => void; voiceMessage: string; onVoice: () => void; result: PesticideRecord | null; onSafety: () => void; dataSource: DataSource; fdaRecords: FdaEnforcementRecord[]; fdaLoading: boolean; fdaMessage: string; onUseLocal: () => void
}

function CheckScreen(props: CheckScreenProps) {
  const { query, setQuery, suggestions, selected, choose, onSubmit, message, setMessage, onPhotoChange, photoUrl, photoName, photoPending, confirmPhoto, cancelPhoto, location, setLocation, date, setDate, weather, setWeather, voiceMessage, onVoice, result, onSafety, dataSource, fdaRecords, fdaLoading, fdaMessage, onUseLocal } = props
  return <section className="check-screen">
    <div className="page-heading"><div><p className="eyebrow">Fast field check</p><h1>Know before<br /><em>you spray.</em></h1></div><p>Search an ingredient or brand name. Then verify the product label for your crop and use.</p></div>
    <div className="check-layout"><div className="check-main">
      <form className="search-card" onSubmit={onSubmit}>
        <label className="field-label" htmlFor="pesticide-search">{dataSource === 'local' ? 'What pesticide are you checking?' : 'Search FDA food-enforcement records'}</label>
        <div className="search-field"><span className="search-icon" aria-hidden="true">⌕</span><input id="pesticide-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ingredient or product name" autoComplete="off" /><button type="button" className="voice-button" onClick={onVoice} aria-label="Search by voice">♩ <span>Voice</span></button></div>
        {dataSource === 'local' && suggestions.length > 0 && !result && <div className="suggestions" role="listbox" aria-label="Catalog suggestions">{suggestions.map((item) => <button type="button" key={item.id} onClick={() => choose(item)} role="option" aria-selected={selected?.id === item.id}><span><strong>{item.name}</strong><small>{item.category}</small></span><span className={`mini-dot ${item.risk}`} /></button>)}</div>}
        {voiceMessage && <p className="helper-message" aria-live="polite">{voiceMessage}</p>}
        <p className="privacy-hint"><span>⌑</span> {dataSource === 'local' ? 'Your search stays on this device. Voice recognition may use your browser’s speech service.' : 'Your search term is sent to openFDA. FDA food-enforcement records do not assess pesticide residues or bee risk.'}</p>
        <div className="search-actions"><button type="submit" className="primary-button" disabled={fdaLoading}>{fdaLoading ? 'Searching FDA…' : dataSource === 'local' ? 'Check bee risk' : 'Search FDA records'} <Arrow /></button><label className="photo-button"><input type="file" accept="image/*" capture="environment" onChange={onPhotoChange} /><span aria-hidden="true">▧</span> Take label photo</label></div>
        {message && <p className="form-message" role="status">{message} {query.trim() && !suggestions.length && <a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Search EPA database <Arrow /></a>}</p>}
      </form>

      {photoUrl && <section className="photo-confirmation" aria-labelledby="photo-title"><div className="photo-preview"><img src={photoUrl} alt="Preview of pesticide label photo" /></div><div className="photo-details"><p className="eyebrow">Photo stays on this device</p><h2 id="photo-title">Confirm the product</h2><p>We do not scan or upload this image. Enter the name or active ingredient shown on the label, then select a matching catalog result.</p><div className="selected-file">▧ {photoName}</div>{photoPending && <div className="photo-actions"><button className="primary-button" onClick={confirmPhoto}>Confirm catalog match</button><button className="quiet-button" onClick={cancelPhoto}>Cancel</button></div>}</div></section>}

      {result && <ResultCard pesticide={result} onSafety={onSafety} />}
      {dataSource === 'fda' && (fdaMessage || fdaLoading) && <FdaResults records={fdaRecords} message={fdaMessage} loading={fdaLoading} onUseLocal={onUseLocal} />}
    </div><aside className="context-card"><div className="context-heading"><span className="context-icon">⌖</span><div><strong>Field context</strong><small>Optional · saved on this device</small></div></div><label htmlFor="location">Location or field name</label><input id="location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. North orchard" /><label htmlFor="check-date">Date checked</label><input id="check-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /><label htmlFor="weather">Weather at application</label><select id="weather" value={weather} onChange={(event) => setWeather(event.target.value)}>{weatherOptions.map((option) => <option key={option}>{option}</option>)}</select><p className="context-foot">We do not request your GPS location or fetch weather data.</p></aside></div>
    <div className="catalog-reminder"><span>?</span><p>Can’t find the product? Search by the active ingredient or EPA Registration Number. A product can contain more than one active ingredient.</p><a href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">EPA label search <Arrow /></a></div>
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

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string }
const CHAT_MODELS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna · efficient' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol · balanced' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra · advanced' },
]

function ChatScreen() {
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
        body: JSON.stringify({ model, messages: next.map(({ role, content }) => ({ role, content })) }),
      })
      const payload = await response.json() as { reply?: string; error?: string }
      if (!response.ok) throw new Error(payload.error || 'The chat service could not complete that request.')
      if (!payload.reply) throw new Error('The chat service returned an empty response. Please try again.')
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: payload.reply! }])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reach the chat service. Try again when you are online.')
    } finally { setBusy(false) }
  }

  return <section className="standard-screen chat-screen"><div className="page-heading"><div><p className="eyebrow">Bee Chemistry assistant</p><h1>Ask a <em>question.</em></h1></div><p>Explore pollinator science, understand labels, or ask how to use this field guide.</p></div><section className="chat-panel" aria-label="Chat with the Bee Chemistry assistant"><div className="chat-toolbar"><div><strong>OpenAI chat</strong><small>Messages are sent to OpenAI for a response. This chat is not saved by the app.</small></div><label htmlFor="chat-model">Model<select id="chat-model" value={model} onChange={(event) => setModel(event.target.value)} disabled={busy}>{CHAT_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><button className="chat-clear" type="button" onClick={() => { setMessages([]); setError('') }} disabled={!messages.length || busy}>New chat</button></div><div className="chat-transcript" role="log" aria-live="polite" aria-relevant="additions text">{messages.length === 0 && <div className="chat-welcome"><span className="chat-sparkle">✦</span><h2>How can I help?</h2><p>Ask about honey bees, pesticide labels, pollinator-friendly practices, or what Bee Chemistry can and cannot tell you.</p><div className="chat-suggestions"><button type="button" onClick={() => setDraft('What does “toxic to bees” mean on this guide?')}>What does a bee-risk result mean?</button><button type="button" onClick={() => setDraft('What should I check on a pesticide label to protect pollinators?')}>How do I protect pollinators?</button></div></div>}{messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}><span className="chat-role">{message.role === 'user' ? 'You' : 'Bee Chemistry AI'}</span><p>{message.content}</p></article>)}{busy && <div className="chat-message assistant" role="status"><span className="chat-role">Bee Chemistry AI</span><p className="typing-indicator"><i /><i /><i /> Thinking…</p></div>}{error && <p className="chat-error" role="alert">{error}</p>}<div ref={conversationEnd} /></div><form className="chat-composer" onSubmit={sendMessage}><label className="sr-only" htmlFor="chat-input">Your message</label><textarea id="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Ask a question…" disabled={busy} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} /><button className="primary-button" type="submit" disabled={busy || !draft.trim()}>{busy ? 'Sending…' : 'Send'} <Arrow /></button><small>Enter to send · Shift + Enter for a new line · up to 4,000 characters</small></form></section><aside className="chat-safety-note"><strong>Use care with pesticide decisions.</strong><p>AI answers can be incomplete or mistaken. They are educational only—not product clearance, medical advice, or a replacement for current EPA-registered label directions. For emergencies, use the Emergency button.</p></aside></section>
}

function ProfileScreen({ historyCount, storageNote, onClear, dataSource, onSettings }: { historyCount: number; storageNote: string; onClear: () => void; dataSource: DataSource; onSettings: () => void }) {
  return <section className="standard-screen"><div className="page-heading"><div><p className="eyebrow">Your preferences</p><h1>Field <em>profile.</em></h1></div><p>A simple, local profile for this device.</p></div><div className="profile-panel"><div className="profile-avatar"><BeeMark /></div><div className="profile-info"><p className="eyebrow">No account required</p><h2>Local field user</h2><p>Your field checks stay in this browser. No profile, photo, location, or history is sent to a server.</p></div><span className="local-badge"><span className="live-dot" /> On this device</span></div><button className="profile-source-card" onClick={onSettings}><span className="setting-icon">⚙</span><span><strong>Data source settings</strong><small>Current source: {dataSource === 'local' ? 'Local bee-risk catalog' : 'FDA food-enforcement API'}</small></span><span className="row-arrow"><Arrow /></span></button><div className="profile-settings"><div><span className="setting-icon">▤</span><span><strong>Saved checks</strong><small>{historyCount} {historyCount === 1 ? 'entry' : 'entries'} in local history</small></span></div><div><span className="setting-icon">⌖</span><span><strong>Location</strong><small>Manual entry only; GPS is not requested</small></span></div><div><span className="setting-icon">▧</span><span><strong>Label photos</strong><small>Previewed on device; never saved to history</small></span></div></div>{storageNote && <p className="form-message">{storageNote}</p>}<div className="clear-history"><div><strong>Clear local history</strong><small>Remove all saved checks from this browser.</small></div><button className="danger-outline" onClick={onClear}>Clear history</button></div><p className="profile-source">Catalog last reviewed against links to U.S. EPA and Penn State Extension material. Confirm every use against the current label.</p></section>
}

function SettingsScreen({ dataSource, onChange }: { dataSource: DataSource; onChange: (source: DataSource) => void }) {
  return <section className="standard-screen settings-screen"><div className="page-heading"><div><p className="eyebrow">App preferences</p><h1>Data <em>settings.</em></h1></div><p>Choose which database the Check tool searches. Your choice is saved only in this browser.</p></div><fieldset className="source-choices"><legend>Pesticide information source</legend><label className={`source-choice ${dataSource === 'local' ? 'selected' : ''}`}><input type="radio" name="data-source" value="local" checked={dataSource === 'local'} onChange={() => onChange('local')} /><span className="source-choice-copy"><strong>Local bee-risk catalog</strong><small>Search the 12 curated ingredient guides. Works offline and gives an ingredient-level bee-risk screen with EPA label links.</small></span><span className="source-status">Recommended for bee checks</span></label><label className={`source-choice ${dataSource === 'fda' ? 'selected' : ''}`}><input type="radio" name="data-source" value="fda" checked={dataSource === 'fda'} onChange={() => onChange('fda')} /><span className="source-choice-copy"><strong>FDA food-enforcement API</strong><small>Search live openFDA food recall and enforcement notices by product description. Searches send the entered term to FDA; internet access is required.</small></span><span className="source-status live">Live API · no key</span></label></fieldset><aside className="settings-warning"><strong>These sources answer different questions.</strong><p>FDA food-enforcement records are not pesticide residue measurements and do not classify bee toxicity. The FDA option will show federal food recall notices only; switch back to the local catalog for bee-risk information.</p></aside><section className="recommendations"><p className="eyebrow">Recommended FDA data for a future residue feature</p><h2>Two useful datasets</h2><div className="recommendation-grid"><article><span className="recommendation-number">01</span><h3>Pesticide Residue Monitoring Program</h3><p>FDA’s annual sampling and residue-monitoring results are the closest match for pesticide-related food data. The published FY2023 data is downloadable rather than a simple public REST API, so a future static integration could bundle a reviewed export.</p><a href="https://www.fda.gov/food/pesticides/pesticide-residue-monitoring-report-and-data-fy-2023" target="_blank" rel="noreferrer">FDA monitoring report & data <span>↗</span></a></article><article><span className="recommendation-number">02</span><h3>Total Diet Study</h3><p>FDA analyzes foods as consumed for pesticide residues and other contaminants. It adds dietary-exposure context, but does not assess effects on bees; published tables are dataset downloads, not a live lookup API.</p><a href="https://www.fda.gov/food/reference-databases-and-monitoring-programs-food/fda-total-diet-study-tds" target="_blank" rel="noreferrer">FDA Total Diet Study <span>↗</span></a></article></div></section><p className="settings-source-note">For product-specific application restrictions and pollinator protections, continue to verify the exact EPA-registered label. FDA data should supplement—not replace—the bee-risk guide.</p></section>
}

export default App
