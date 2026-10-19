import { FormEvent, useEffect, useRef, useState } from 'react'
import { ChatMarkdown } from './ChatMarkdown'
import { SavedLocation } from './CheckScreen'
import type { ChatPesticideContext } from './chatContext'
import { defaultPrompts, PromptSet } from './prompts'
import { BeeMark, Button, Card, Disclosure, Icon, PageHeader, PreferenceRow, Status } from './ui'

export type DataSource = 'local' | 'fda'

export function EmergencyContacts() {
  return <div className="emergency-call-links"><a href="tel:911"><Icon name="phone" /><span>Call 911</span></a><a href="tel:18002221222"><Icon name="phone" /><span>Poison Control<small>1-800-222-1222</small></span></a></div>
}

export function SafetyScreen() {
  return <section className="standard-screen safety-screen">
    <PageHeader title="Keep people safe" description="Simple steps for your family and the people around you." />
    <Card className="safety-contacts"><div><span className="icon-tile"><Icon name="phone" /></span><h2>Need help now?</h2></div><p>Call 911 for unconsciousness, trouble breathing, or seizures.</p><EmergencyContacts /></Card>
    <div className="safety-grid">
      <Card className="safety-card"><span className="icon-tile"><Icon name="child" /></span><h2>Children</h2><ul className="action-list"><li>Lock pesticides away in their original containers.</li><li>Keep children and pets out of treated areas for the full time listed on the label.</li><li>After possible exposure, follow the label and call Poison Control promptly.</li></ul><a className="text-link" href="https://www.poison.org/common-and-dangerous-poisons" target="_blank" rel="noreferrer">Children & exposure<Icon name="external" /></a></Card>
      <Card className="safety-card"><span className="icon-tile"><Icon name="heart" /></span><h2>Older adults</h2><ul className="action-list"><li>Ask for help reading small print and first-aid directions.</li><li>Wear the protective equipment listed on the label.</li><li>Get advice promptly after possible exposure.</li></ul><a className="text-link" href="https://www.epa.gov/pesticide-worker-safety/case-pesticide-poisoning" target="_blank" rel="noreferrer">EPA exposure guidance<Icon name="external" /></a></Card>
    </div>
  </section>
}

const promptFields: Array<{ key: keyof PromptSet; title: string; label: string; description: string }> = [
  { key: 'assistant', title: 'Chat', label: 'Chat prompt', description: 'How the assistant answers your questions.' },
  { key: 'identification', title: 'Label', label: 'Label prompt', description: 'How a photo is read and ingredients are identified.' },
  { key: 'toxicity', title: 'Bee safety', label: 'Bee safety prompt', description: 'How bee risk and people safety are explained.' },
  { key: 'weather', title: 'Weather', label: 'Weather prompt', description: 'How application conditions are reviewed.' },
]

export function PromptsScreen({ prompts, onSave }: { prompts: PromptSet; onSave: (next: PromptSet) => boolean }) {
  const [draft, setDraft] = useState(prompts)
  const [active, setActive] = useState<keyof PromptSet>('assistant')
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState(false)
  useEffect(() => setDraft(prompts), [prompts])
  const field = promptFields.find((item) => item.key === active)!
  const dirty = promptFields.some(({ key }) => draft[key] !== prompts[key])

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (promptFields.some(({ key }) => !draft[key].trim())) { setSaveError(true); setNotice('Add text to each prompt before saving.'); return }
    const saved = onSave(draft)
    setSaveError(!saved)
    setNotice(saved ? 'Changes saved. Your next request will use them.' : 'Changes couldn’t be saved. Check browser storage settings.')
  }

  return <section className="standard-screen prompts-screen">
    <PageHeader title="Prompts" description="Make the helper work the way you like." />
    <Card className="prompt-card">
      <div className="prompt-selectors" role="group" aria-label="Choose a prompt">{promptFields.map((item) => <button key={item.key} type="button" aria-pressed={active === item.key} className={active === item.key ? 'selected' : ''} onClick={() => setActive(item.key)}>{item.title}</button>)}</div>
      <form onSubmit={save}>
        <div className="prompt-field-heading"><div><label htmlFor="prompt-editor">{field.label}</label><p>{field.description}</p></div><Status tone={dirty ? 'caution' : 'neutral'}>{dirty ? 'Unsaved changes' : 'No unsaved changes'}</Status></div>
        <textarea id="prompt-editor" className="prompt-textarea" value={draft[active]} maxLength={5000} rows={12} onChange={(event) => { setDraft((current) => ({ ...current, [active]: event.target.value })); setNotice(''); setSaveError(false) }} />
        <div className="prompt-actions"><Button type="submit" disabled={!dirty}><Icon name="check" />Save changes</Button><Button variant="quiet" onClick={() => { setDraft(defaultPrompts); setNotice('Defaults loaded. Save changes to apply them.'); setSaveError(false) }}><Icon name="refresh" />Restore defaults</Button></div>
        {notice && <p className={`form-message ${saveError ? 'is-error' : ''}`} role="status">{notice}</p>}
      </form>
    </Card>
    <Disclosure title="About saved prompts"><p>Edits are saved on this device and used in future chat and photo checks. The app’s built-in safety instructions still apply.</p></Disclosure>
  </section>
}

export function LocationScreen({ savedLocation, onSave, onClear }: { savedLocation: SavedLocation | null; onSave: (next: SavedLocation) => boolean; onClear: () => boolean }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  function requestLocation() {
    setNotice('')
    setFailed(false)
    if (!navigator.geolocation) { setFailed(true); setNotice('Location isn’t available in this browser. You can still check labels.'); return }
    setBusy(true)
    navigator.geolocation.getCurrentPosition((position) => {
      const next: SavedLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, savedAt: new Date().toISOString() }
      const saved = onSave(next)
      setFailed(!saved)
      setNotice(saved ? 'Your location is saved.' : 'Location couldn’t be saved. Check browser storage settings.')
      setBusy(false)
    }, (error) => {
      setFailed(true)
      setNotice(error.code === error.PERMISSION_DENIED ? 'Allow location in your browser settings, or continue using approximate weather.' : error.code === error.TIMEOUT ? 'Location took too long. Please try again.' : 'We couldn’t find your location. You can still check labels.')
      setBusy(false)
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 })
  }

  return <section className="standard-screen location-screen">
    <PageHeader title="Your location" description="Get weather that’s closer to your field or garden." />
    <Card className="location-card"><div className="location-status"><span className="location-art"><Icon name="pin" /></span><div><Status tone={savedLocation ? 'lower' : 'neutral'}>{savedLocation ? 'Location saved' : 'Not set yet'}</Status><h2>{savedLocation ? 'Ready for local weather' : 'A more local weather check'}</h2><p>{savedLocation ? 'Future label checks will use this location.' : 'Save your location once. Update it whenever you move.'}</p></div></div><div className="location-actions"><Button onClick={requestLocation} disabled={busy}><Icon name={busy ? 'refresh' : 'pin'} />{busy ? 'Finding your location…' : savedLocation ? 'Update my location' : 'Use my location'}</Button>{savedLocation && <Button variant="quiet" onClick={() => { const cleared = onClear(); setFailed(!cleared); setNotice(cleared ? 'Saved location removed.' : 'Location couldn’t be removed.') }} disabled={busy}>Remove location</Button>}</div>{notice && <p className={`form-message ${failed ? 'is-error' : ''}`} role="status">{notice}</p>}{savedLocation && <Disclosure title="Saved location details"><dl className="detail-list"><div><dt>Coordinates</dt><dd>{savedLocation.latitude.toFixed(3)}, {savedLocation.longitude.toFixed(3)}</dd></div><div><dt>Accuracy</dt><dd>About {Math.round(savedLocation.accuracy)} metres</dd></div><div><dt>Saved</dt><dd>{new Date(savedLocation.savedAt).toLocaleString()}</dd></div></dl></Disclosure>}</Card>
    <Disclosure title="How location is used"><p>Your browser asks for permission when you tap “Use my location.” Coordinates and the save time stay in this browser. During a label check, coordinates go to the app’s weather service to fetch Open-Meteo weather. They aren’t sent to OpenAI or saved on the server.</p><p>Without a saved location, weather may use an approximate network location. You can remove your saved location here.</p></Disclosure>
  </section>
}

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; sources?: Array<{ label: string; url: string }>; epaStatus?: string }
const CHAT_MODELS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra' },
]

export function ChatScreen({ prompts, pesticide, onPrompts }: { prompts: PromptSet; pesticide: ChatPesticideContext | null; onPrompts: () => void }) {
  const [model, setModel] = useState(CHAT_MODELS[0].id)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [usePesticide, setUsePesticide] = useState(true)
  const activePesticide = usePesticide ? pesticide : null
  const conversationEnd = useRef<HTMLDivElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  useEffect(() => () => requestRef.current?.abort(), [])
  useEffect(() => { if (messages.length) conversationEnd.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }) }, [messages, busy])

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || busy) return
    if (messages.length >= 16) { setError('Start a new chat to keep the conversation going.'); return }
    const next: ChatMessage[] = [...messages, { id: crypto.randomUUID(), role: 'user', content: text }]
    setMessages(next)
    setDraft('')
    setBusy(true)
    setError('')
    const controller = new AbortController()
    requestRef.current = controller
    try {
      const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ model, assistantPrompt: prompts.assistant, pesticide: activePesticide, messages: next.map(({ role, content }) => ({ role, content })) }) })
      let payload: { reply?: string; error?: string; sources?: Array<{ label: string; url: string }>; epa_status?: string }
      try { payload = await response.json() as typeof payload } catch { throw new Error('Chat is unavailable right now. Please try again in a moment.') }
      if (!response.ok) throw new Error(payload.error || 'Please try sending your question again.')
      if (!payload.reply) throw new Error('We didn’t get an answer. Please try again.')
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: payload.reply!, sources: payload.sources, epaStatus: payload.epa_status }])
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Check your connection and try again.') }
    finally { setBusy(false) }
  }

  return <section className="standard-screen chat-screen">
    <PageHeader title="Chat" description="A helping hand for bees, labels, and your garden." />
    <Card className="chat-panel" aria-label="Chat with BeeAware">
      <div className="chat-toolbar"><label htmlFor="chat-model"><span className="sr-only">Model</span><select id="chat-model" value={model} onChange={(event) => setModel(event.target.value)} disabled={busy}>{CHAT_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><div className="chat-toolbar-actions"><Button variant="quiet" className="toolbar-action" aria-label="Edit chat prompt" onClick={onPrompts}><Icon name="sliders" /><span>Prompts</span></Button><Button variant="quiet" className="toolbar-action" aria-label="New chat" onClick={() => { setMessages([]); setError(''); setUsePesticide(true) }} disabled={(!messages.length && usePesticide) || busy}><Icon name="plus" /><span>New chat</span></Button></div></div>
      {activePesticide && <div className="chat-pesticide-context" role="group" aria-label="Pesticide for follow-up questions"><Icon name="file" /><div><small>Your latest pesticide</small><strong>{activePesticide.productName}</strong></div><Button variant="quiet" onClick={() => { setUsePesticide(false); setMessages([]); setError('') }} disabled={busy}>General chat</Button></div>}
      <div className="chat-transcript" role="log" aria-live="polite" aria-relevant="additions text">
        {!messages.length && <div className="chat-welcome"><BeeMark /><h2>{activePesticide ? 'Ask about your pesticide' : 'What’s on your mind?'}</h2><p>{activePesticide ? 'No need to type its name again.' : 'Let’s take care of your garden together.'}</p><div className="chat-suggestions"><button onClick={() => setDraft(activePesticide ? 'How does this pesticide affect bees?' : 'How can I protect bees in my garden?')}><Icon name="leaf" />{activePesticide ? 'What about bees?' : 'Protect bees'}</button><button onClick={() => setDraft(activePesticide ? 'What precautions should I take with this pesticide?' : 'What should I look for on a pesticide label?')}><Icon name="file" />{activePesticide ? 'How should I handle it?' : 'Read a label'}</button></div></div>}
        {messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}><span className="chat-role">{message.role === 'user' ? 'You' : 'BeeAware'}</span><ChatMarkdown>{message.content}</ChatMarkdown>{message.sources?.length ? <div className="chat-epa-sources">{message.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}<Icon name="external" /></a>)}</div> : message.epaStatus === 'unavailable' ? <p className="chat-epa-sources">EPA records couldn’t be checked for this answer.</p> : null}</article>)}
        {busy && <div className="chat-thinking" role="status"><span className="spinner" />Thinking about your question…</div>}
        {error && <p className="chat-error" role="alert"><Icon name="info" />{error}</p>}<div ref={conversationEnd} />
      </div>
      <form className="chat-composer" onSubmit={sendMessage}><label className="sr-only" htmlFor="chat-input">Your message</label><textarea id="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Ask a question…" disabled={busy} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} /><Button type="submit" aria-label={busy ? 'Sending message' : 'Send message'} disabled={busy || !draft.trim()}><Icon name="send" /><span>Send</span></Button></form>
    </Card>
    <div className="chat-footer"><span>Check the product label before use.</span><Disclosure title="About this chat"><p>Matching EPA PPIS product records support answers about names, registrations, and ingredients. This is a dated snapshot of active Section 3 products, not live label text or bee-toxicity data.</p><p>Messages, the selected pesticide’s label details, and matching records are sent to OpenAI. The photo itself is not resent. This app keeps the conversation only while this page is open. Enter sends your message; Shift + Enter adds a new line.</p></Disclosure></div>
  </section>
}

export function ProfileScreen({ historyCount, storageNote, onClear, dataSource, useToxicityModel, onModelChange, onSettings, onPrompts, onLocation }: { historyCount: number; storageNote: string; onClear: () => void; dataSource: DataSource; useToxicityModel: boolean; onModelChange: (enabled: boolean) => void; onSettings: () => void; onPrompts: () => void; onLocation: () => void }) {
  return <section className="standard-screen profile-screen">
    <PageHeader title="Your preferences" description="Set up BeeAware for this device." />
    <Card className="about-app" aria-labelledby="about-app-title">
      <div className="card-heading"><BeeMark /><h2 id="about-app-title">About the app</h2></div>
      <p>BeeAware helps farmers and home gardeners understand the pesticides they use and their potential effects on bees, other beneficial insects, people, and animals. Take or upload a photo of a pesticide label to learn about the product, its risks, and practical safety precautions.</p>
      <p>Use AI chat for follow-up questions, explore safety resources, check local weather, and quickly find emergency information. Our goal is to make pesticide information easier to understand so you can make more informed choices for your garden, farm, and environment.</p>
    </Card>
    <Card className="preferences-card"><PreferenceRow icon="pin" title="Location & weather" description="Choose the location for weather checks" onClick={onLocation} /><PreferenceRow icon="sliders" title="AI prompts" description="Personalize chat and label checks" onClick={onPrompts} /><PreferenceRow icon="book" title="Reference data" description={dataSource === 'local' ? 'Local bee-risk catalog' : 'FDA food-enforcement records'} onClick={onSettings} /></Card>
    <Card className="model-setting-card"><label className="model-preference"><span><strong>Use random forest model</strong><small>Include ingredient model predictions in photo checks.</small></span><span className="model-toggle"><input type="checkbox" role="switch" checked={useToxicityModel} onChange={(event) => onModelChange(event.target.checked)} /><span aria-hidden="true">{useToxicityModel ? 'On' : 'Off'}</span></span></label><Disclosure title="About the model"><p>Optional and off by default. Ten ingredients have calculated molecular features. Unknown training codes are tested as separate scenarios; unsupported ingredients continue with the usual AI check.</p></Disclosure></Card>
    <div className="profile-data-grid"><Card><span className="icon-tile"><Icon name="lock" /></span><h2>On this device</h2><p>Your preferences stay here.{historyCount > 0 && <> {historyCount} saved pesticide {historyCount === 1 ? 'check' : 'checks'}.</>}</p></Card><Card><span className="icon-tile"><Icon name="image" /></span><h2>Photos stay temporary</h2><p>Sent for analysis, never saved by the app.</p></Card></div>
    <Card className="clear-history"><div><h2>Clear pesticide history</h2><p>Remove saved checks and the latest pesticide.</p></div><Button variant="danger" onClick={onClear}><Icon name="trash" />Clear history</Button></Card>{storageNote && <p className="form-message is-error" role="status">{storageNote}</p>}
  </section>
}

export function SettingsScreen({ dataSource, onChange }: { dataSource: DataSource; onChange: (source: DataSource) => void }) {
  return <section className="standard-screen settings-screen">
    <PageHeader title="Reference data" description="Choose your reference preference for this device." />
    <Card className="source-card"><fieldset className="source-choices"><legend>Preferred source</legend><label className={`source-choice ${dataSource === 'local' ? 'selected' : ''}`}><input type="radio" name="data-source" checked={dataSource === 'local'} onChange={() => onChange('local')} /><span><strong>Local bee-risk catalog</strong><small>12 ingredient guides with EPA and extension sources.</small></span><Icon name="leaf" /></label><label className={`source-choice ${dataSource === 'fda' ? 'selected' : ''}`}><input type="radio" name="data-source" checked={dataSource === 'fda'} onChange={() => onChange('fda')} /><span><strong>FDA food-enforcement records</strong><small>Food recall notices, rather than bee-risk ratings.</small></span><Icon name="book" /></label></fieldset><p className="source-note"><Icon name="info" />Photo checks use AI with the local ingredient guides. This preference does not change photo analysis.</p></Card>
    <Disclosure title="Explore FDA datasets"><div className="dataset-list"><article><h2>Pesticide Residue Monitoring</h2><p>Food sampling results and pesticide-residue data.</p><a className="text-link" href="https://www.fda.gov/food/pesticides/pesticide-residue-monitoring-report-and-data-fy-2023" target="_blank" rel="noreferrer">View FDA monitoring data<Icon name="external" /></a></article><article><h2>Total Diet Study</h2><p>Dietary exposure data from foods as consumed.</p><a className="text-link" href="https://www.fda.gov/food/reference-databases-and-monitoring-programs-food/fda-total-diet-study-tds" target="_blank" rel="noreferrer">View the Total Diet Study<Icon name="external" /></a></article></div><p>These downloadable datasets provide food-residue context. They don’t assess bee safety.</p></Disclosure>
  </section>
}
