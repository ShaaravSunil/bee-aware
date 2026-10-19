import { useEffect, useRef, useState } from 'react'
import { CheckScreen, SavedLocation } from './CheckScreen'
import { CheckRecord, EPA_LABEL_SEARCH, pesticides, STORAGE_KEY } from './data'
import { EmergencyPesticide, emergencyIngredientGuides, readEmergencyPesticide, rememberEmergencyPesticide } from './emergency'
import { PromptSet, PROMPT_STORAGE_KEY, readPrompts } from './prompts'
import { ChatScreen, DataSource, EmergencyContacts, LocationScreen, ProfileScreen, PromptsScreen, SafetyScreen, SettingsScreen } from './screens'
import { BeeMark, Button, Card, Disclosure, Icon, IconName } from './ui'
import { MODEL_SETTING_KEY, readModelSetting } from './modelSettings'

type Screen = 'check' | 'chat' | 'safety' | 'location' | 'prompts' | 'profile' | 'settings'
const tabs: Array<{ id: Screen; label: string; icon: IconName }> = [
  { id: 'check', label: 'Check', icon: 'camera' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'safety', label: 'Safety', icon: 'shield' },
  { id: 'location', label: 'Location', icon: 'pin' },
  { id: 'prompts', label: 'Prompts', icon: 'sliders' },
  { id: 'profile', label: 'Profile', icon: 'user' },
]
const SOURCE_KEY = 'bee-chemistry-source-v1'
const LOCATION_KEY = 'bee-chemistry-location-v1'

function readSavedLocation(): SavedLocation | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(LOCATION_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return null
    const value = saved as Partial<SavedLocation>
    if (typeof value.latitude !== 'number' || !Number.isFinite(value.latitude) || typeof value.longitude !== 'number' || !Number.isFinite(value.longitude) || typeof value.accuracy !== 'number' || !Number.isFinite(value.accuracy) || typeof value.savedAt !== 'string') return null
    if (value.latitude < -90 || value.latitude > 90 || value.longitude < -180 || value.longitude > 180) return null
    return value as SavedLocation
  } catch { return null }
}

function screenFromHash(): Screen {
  const hash = window.location.hash.replace('#', '')
  return hash === 'settings' || tabs.some((tab) => tab.id === hash) ? hash as Screen : 'check'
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

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

function EmergencyPesticideGuidance({ pesticide, onForget }: { pesticide: EmergencyPesticide; onForget: () => void }) {
  const guides = emergencyIngredientGuides(pesticide)
  return <Card className="emergency-product">
    <span className="small-label">Latest pesticide</span>
    <h3>{pesticide.productName}</h3>
    <p className="emergency-product-reminder">Check that this is the product involved in the exposure.</p>
    <dl className="detail-list"><div><dt>Ingredients</dt><dd>{pesticide.activeIngredients.join(', ')}</dd></div>{pesticide.concentration && <div><dt>Concentration</dt><dd>{pesticide.concentration}</dd></div>}<div><dt>EPA registration</dt><dd>{pesticide.epaRegistrationNumber || 'Check the container'}</dd></div></dl>
    <p>Share the product name, strength, and EPA registration number with Poison Control.</p>
    {guides.length ? guides.map((guide) => <div className="emergency-ingredient" key={guide.id}><h4>{guide.name} precautions</h4><p>{guide.humanSafety}</p><a className="text-link" href={guide.sourceUrl} target="_blank" rel="noreferrer">Ingredient reference<Icon name="external" /></a></div>) : <p>Use the product’s First Aid section and ask Poison Control for instructions.</p>}
    <Disclosure title="Product label & check details"><p>Last checked {new Date(pesticide.checkedAt).toLocaleString()}. Verify the photo identification against the container.</p><a className="text-link" href={EPA_LABEL_SEARCH} target="_blank" rel="noreferrer">Find the product label at EPA<Icon name="external" /></a><p>Search with {pesticide.epaRegistrationNumber || 'the product name or EPA registration number on the container'}.</p></Disclosure>
    <Button variant="quiet" onClick={onForget}>Different product? Use general guidance</Button>
  </Card>
}

function App() {
  const [screen, setScreen] = useState<Screen>(screenFromHash)
  const [history, setHistory] = useState<CheckRecord[]>(readHistory)
  const [emergencyPesticide, setEmergencyPesticide] = useState<EmergencyPesticide | null>(() => readEmergencyPesticide(readHistory()))
  const [prompts, setPrompts] = useState<PromptSet>(readPrompts)
  const [savedLocation, setSavedLocation] = useState<SavedLocation | null>(readSavedLocation)
  const [dataSource, setDataSource] = useState<DataSource>(readDataSource)
  const [useToxicityModel, setUseToxicityModel] = useState(readModelSetting)
  const [storageNote, setStorageNote] = useState('')
  const [emergencyOpen, setEmergencyOpen] = useState(false)
  const emergencyTrigger = useRef<HTMLButtonElement>(null)
  const emergencyDialog = useRef<HTMLElement>(null)

  useEffect(() => {
    const onHashChange = () => { setScreen(screenFromHash()); scrollToTop() }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    if (!emergencyOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    emergencyDialog.current?.querySelector<HTMLButtonElement>('.dialog-close')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmergencyOpen(false)
      if (event.key !== 'Tab' || !emergencyDialog.current) return
      const focusable = Array.from(emergencyDialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], summary'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKeyDown); emergencyTrigger.current?.focus() }
  }, [emergencyOpen])

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history)); setStorageNote('') }
    catch { setStorageNote('This browser couldn’t save your checks.') }
  }, [history])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_KEY, dataSource) }
    catch { setStorageNote('This browser couldn’t save your preferences.') }
  }, [dataSource])

  function navigate(next: Screen) { window.location.hash = next; setScreen(next); scrollToTop() }
  function changeModelSetting(enabled: boolean) {
    setUseToxicityModel(enabled)
    try { window.localStorage.setItem(MODEL_SETTING_KEY, String(enabled)); setStorageNote('') }
    catch { setStorageNote('The model preference changed for this visit, but couldn’t be saved.') }
  }
  function rememberPesticide(next: EmergencyPesticide | null) { setEmergencyPesticide(next); rememberEmergencyPesticide(next) }
  function savePrompts(next: PromptSet) {
    try { window.localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(next)); setPrompts(next); return true }
    catch { return false }
  }
  function clearHistory() {
    if (!window.confirm('Clear saved pesticide checks from this device?')) return
    setHistory([])
    rememberPesticide(null)
  }

  return <div className="app-shell">
    <div className="app-interface" inert={emergencyOpen} aria-hidden={emergencyOpen || undefined}>
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
      <header className="app-header">
        <button className="brand" onClick={() => navigate('check')} aria-label="BeeAware, go to Check"><BeeMark /><span>BeeAware</span></button>
        <span className="header-tag"><Icon name="leaf" />For farms & gardens</span>
        <button ref={emergencyTrigger} className="emergency-button" onClick={() => setEmergencyOpen(true)}><Icon name="phone" />Emergency</button>
      </header>
      <nav className="app-nav" aria-label="Main navigation"><span className="nav-heading">Your field guide</span><div className="nav-links">{tabs.map((tab) => <a href={'#' + tab.id} key={tab.id} className={screen === tab.id || screen === 'settings' && tab.id === 'profile' ? 'active' : ''} aria-current={screen === tab.id ? 'page' : undefined} onClick={(event) => { if (screen === tab.id) { event.preventDefault(); scrollToTop() } }}><Icon name={tab.icon} /><span>{tab.label}</span></a>)}</div><div className="nav-footer"><BeeMark /><span>Small steps.<br />Healthier gardens.</span></div></nav>
      <main className="main-content" id="main-content" tabIndex={-1}>
        {screen === 'check' && <CheckScreen prompts={prompts} savedLocation={savedLocation} useToxicityModel={useToxicityModel} onIdentified={rememberPesticide} />}
        {screen === 'safety' && <SafetyScreen />}
        {screen === 'profile' && <ProfileScreen historyCount={history.length} storageNote={storageNote} onClear={clearHistory} dataSource={dataSource} useToxicityModel={useToxicityModel} onModelChange={changeModelSetting} onSettings={() => navigate('settings')} onPrompts={() => navigate('prompts')} onLocation={() => navigate('location')} />}
        {screen === 'settings' && <SettingsScreen dataSource={dataSource} onChange={setDataSource} />}
        {screen === 'chat' && <ChatScreen prompts={prompts} pesticide={emergencyPesticide} onPrompts={() => navigate('prompts')} />}
        {screen === 'prompts' && <PromptsScreen prompts={prompts} onSave={savePrompts} />}
        {screen === 'location' && <LocationScreen savedLocation={savedLocation} onSave={(next) => { try { window.localStorage.setItem(LOCATION_KEY, JSON.stringify(next)); setSavedLocation(next); return true } catch { return false } }} onClear={() => { try { window.localStorage.removeItem(LOCATION_KEY); setSavedLocation(null); return true } catch { return false } }} />}
      </main>
    </div>
    {emergencyOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEmergencyOpen(false) }}>
      <section ref={emergencyDialog} className="emergency-dialog" role="dialog" aria-modal="true" aria-labelledby="emergency-title">
        <Button variant="quiet" className="dialog-close" aria-label="Close emergency information" onClick={() => setEmergencyOpen(false)}><Icon name="close" /></Button>
        <span className="emergency-heading-icon"><Icon name="phone" /></span>
        <h2 id="emergency-title">Pesticide exposure?</h2>
        <p className="emergency-critical">Call 911 for unconsciousness, trouble breathing, or seizures.</p>
        <EmergencyContacts />
        <ol className="emergency-steps"><li>Follow the first-aid directions on the product label.</li><li>Call Poison Control promptly, even without symptoms.</li><li>Have the container or label nearby if it’s safe.</li></ol>
        {emergencyPesticide ? <EmergencyPesticideGuidance pesticide={emergencyPesticide} onForget={() => rememberPesticide(null)} /> : <p className="emergency-no-pesticide">After a label check, the latest product details will appear here.</p>}
        <p className="emergency-foot">Stay out of contaminated areas unless it’s safe.</p>
        <div className="source-links"><a href="https://www.epa.gov/rodenticides/case-pesticide-emergency" target="_blank" rel="noreferrer">EPA emergency guidance<Icon name="external" /></a><a href="https://www.poison.org/how-to-get-help-from-poison-control" target="_blank" rel="noreferrer">Poison Control guidance<Icon name="external" /></a></div>
      </section>
    </div>}
  </div>
}

export default App
