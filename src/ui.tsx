import { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'

export type IconName = 'camera' | 'chat' | 'shield' | 'pin' | 'sliders' | 'user' | 'arrow' | 'chevron' | 'close' | 'alert' | 'check' | 'leaf' | 'cloud' | 'sun' | 'wind' | 'rain' | 'phone' | 'child' | 'heart' | 'book' | 'image' | 'trash' | 'plus' | 'send' | 'external' | 'info' | 'file' | 'lock' | 'refresh'

const paths: Record<IconName, ReactNode> = {
  camera: <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z" /><circle cx="12" cy="13" r="4" /></>,
  chat: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8Z" /><path d="M8 10h8M8 14h5" /></>,
  shield: <><path d="M12 3 3 7v6c0 5 9 9 9 9s9-4 9-9V7Z" /><path d="m8 12 3 3 5-6" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  sliders: <><path d="M4 7h9m4 0h3M4 17h3m4 0h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  arrow: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
  chevron: <path d="m9 5 7 7-7 7" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  alert: <><path d="m10.3 3.9-8.4 14.5A2 2 0 0 0 3.6 21h16.8a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  leaf: <><path d="M20 3c-8 0-16 3-16 10a7 7 0 0 0 7 7c7 0 9-9 9-17Z" /><path d="M3 21 14 10" /></>,
  cloud: <path d="M20 16.2A4.5 4.5 0 0 0 18 7.7a6 6 0 0 0-11.7 1.6A3.5 3.5 0 0 0 6 16h14Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  wind: <><path d="M3 8h12a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h5a3 3 0 1 1-3 3" /></>,
  rain: <><path d="M20 13A4.5 4.5 0 0 0 18 4.5 6 6 0 0 0 6.3 6.1 3.5 3.5 0 0 0 6 13h14Z" /><path d="m8 17-1 3m6-3-1 3m6-3-1 3" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3 5.2 2 2 0 0 1 5 3h3a2 2 0 0 1 2 1.7l.5 2.5a2 2 0 0 1-.6 2L8.6 10.5a16 16 0 0 0 4.9 4.9l1.3-1.3a2 2 0 0 1 2-.6l2.5.5a2 2 0 0 1 2.7 2.9Z" />,
  child: <><circle cx="12" cy="4" r="2" /><path d="m5 9 7 3 7-3M12 6v9m0 0-4 6m4-6 4 6" /></>,
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />,
  book: <><path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v15" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1" /><path d="m21 15-5-5L5 21" /></>,
  trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  external: <><path d="M15 3h6v6m0-6L10 14M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></>,
  file: <><path d="M14 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9Zm0 0v7h7M7 14h10M7 18h7" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  refresh: <><path d="M20 7V3m0 4h-4M4 17v4m0-4h4M20 7a8 8 0 0 0-14-2M4 17a8 8 0 0 0 14 2" /></>,
}

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={`icon ${className}`} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export function BeeMark({ className = '' }: { className?: string }) {
  return <svg className={`bee-mark ${className}`} viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 2 43 13v22L24 46 5 35V13Z" fill="#F3C64D" /><g stroke="#173F35" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M24 16c-8-11-14-7-10-1 2 3 6 4 10 4m0-3c8-11 14-7 10-1-2 3-6 4-10 4" fill="#FFFBE9" /><ellipse cx="24" cy="26" rx="8" ry="10" fill="#173F35" /><path d="M17 23h14m-14 6h14" stroke="#F3C64D" strokeWidth="3" /><path d="m21 17-2-4m8 4 2-4m-5 23v3" /></g></svg>
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="page-header"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>
}

export function Button({ variant = 'primary', className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; children: ReactNode }) {
  return <button className={`button button-${variant} ${className}`} type="button" {...props}>{children}</button>
}

export function Card({ className = '', children, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`card ${className}`} {...props}>{children}</section>
}

export type Tone = 'toxic' | 'caution' | 'lower' | 'neutral'

export function Status({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`status status-${tone}`}><Icon name={tone === 'lower' ? 'check' : tone === 'toxic' || tone === 'caution' ? 'alert' : 'info'} />{children}</span>
}

export function Disclosure({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <details className={`disclosure ${className}`}><summary>{title}<Icon name="chevron" /></summary><div className="disclosure-content">{children}</div></details>
}

export function PreferenceRow({ icon, title, description, onClick }: { icon: IconName; title: string; description: string; onClick: () => void }) {
  return <button className="preference-row" onClick={onClick}><span className="icon-tile"><Icon name={icon} /></span><span><strong>{title}</strong><small>{description}</small></span><Icon name="chevron" /></button>
}
