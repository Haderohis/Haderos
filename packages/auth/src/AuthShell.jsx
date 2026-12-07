import { useState } from 'react'

export function EyeIcon({ open }) {
  return open ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  )
}

export const inputCls = 'w-full h-12 px-4 bg-white border border-[#e8e2f5] rounded-[10px] text-[#211738] placeholder-[#a49ffe] text-sm outline-none focus:border-[#6c63ff] transition-colors'
export const labelCls = 'block text-[#6c63ff] text-xs font-medium mb-1'

/** Mise en page commune des écrans d'auth : blobs, logo, titre de l'app, sous-titre. */
export function AuthShell({ logo, appName, subtitle, children }) {
  return (
    <main className="min-h-dvh relative overflow-hidden bg-[#f6f4f9] flex flex-col items-center justify-center px-4 py-10">
      <div className="absolute rounded-full blur-3xl opacity-30 pointer-events-none" style={{ width: 300, height: 300, background: '#c4b5fd', top: -60, left: -60 }} />
      <div className="absolute rounded-full blur-3xl opacity-25 pointer-events-none" style={{ width: 280, height: 280, background: '#fde68a', bottom: 0, right: -40 }} />
      <div className="absolute rounded-full blur-3xl opacity-20 pointer-events-none" style={{ width: 250, height: 250, background: '#6ee7b7', bottom: 80, left: -30 }} />
      <div className="absolute rounded-full blur-3xl opacity-20 pointer-events-none" style={{ width: 200, height: 200, background: '#a5b4fc', top: 100, right: 20 }} />

      <div className="relative z-10 w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          {logo}
          <h1 className="mt-3 text-[28px] font-bold text-[#211738]">{appName}</h1>
          <p className="text-sm text-[#736694] mt-0.5">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  )
}

/** Champ mot de passe avec bouton afficher/masquer. */
export function PasswordInput({ value, onChange, autoComplete }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} autoComplete={autoComplete} required className={inputCls + ' pr-12'} placeholder="••••••••" value={value} onChange={onChange} />
      <button type="button" onClick={() => setShow(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#a49ffe]">
        <EyeIcon open={show} />
      </button>
    </div>
  )
}
