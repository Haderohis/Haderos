import { useState } from 'react'
import RevealText from './RevealText'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { usePrintCare } from '../lib/printCare'
import Drawer from './Drawer'
import NotificationBell from './NotificationBell'
import { usePC } from '../hooks/usePC'

export default function AppHeader({ title, titleExtra, right }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const pc = usePC() // grand écran : le menu est fixe à gauche (Sidebar, App.jsx)
  const { user } = useAuth()
  const { notifications, unreadCount, markAllRead, acceptShare, declineShare, deleteNotification, deleteAll } = useNotifications(user?.id)
  const printCare = usePrintCare(user?.id)

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-[76px] glass-header z-30 flex items-center px-4 pc:left-side pc:px-gut">
        <button
          onClick={() => setMenuOpen(true)}
          className="flex flex-col gap-[5px] p-2 min-w-[44px] min-h-[44px] justify-center pc:hidden"
          aria-label="Ouvrir le menu"
        >
          <span className="block w-[20px] h-[2px] rounded-full bg-dark/90" />
          <span className="block w-[14px] h-[2px] rounded-full bg-dark/90" />
          <span className="block w-[20px] h-[2px] rounded-full bg-dark/90" />
        </button>
        {typeof title === 'string' ? (
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 pc:static pc:translate-x-0">
            <h1 className="text-[18px] font-semibold tracking-tight text-dark whitespace-nowrap overflow-hidden pc:text-[24px]"><RevealText text={title} /></h1>
            {titleExtra}
          </div>
        ) : (
          // Titre composant (ex. sélecteur Calendrier | Timeline) : centré sur l'écran comme les titres texte
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 pc:static pc:translate-x-0">
            {title}
            {titleExtra}
          </div>
        )}
        <div className="ml-auto shrink-0 flex items-center gap-1">
          {right}
          <NotificationBell printCare={printCare} notifications={notifications} unreadCount={unreadCount} onOpen={markAllRead} onAcceptShare={acceptShare} onDeclineShare={declineShare} onDelete={deleteNotification} onDeleteAll={deleteAll} />
        </div>
      </header>
      {!pc && <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} />}
    </>
  )
}
