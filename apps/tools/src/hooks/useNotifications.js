import { useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { acceptGlobal, stopGlobal } from '../lib/globalShare'
import { acceptTabShare } from '../lib/shares'

// Une seule écoute en direct pour toute l'app : chaque page a son en-tête, et la connexion était coupée
// puis rouverte à chaque changement d'onglet. Fermée 5 s après le dernier en-tête (déconnexion).
let live = null // { userId, channel, listeners }
function listen(userId, onInsert) {
  if (live?.userId !== userId) {
    if (live) supabase.removeChannel(live.channel)
    const listeners = new Set()
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'notifications',
        filter: `user_id=eq.${userId}`,
      }, () => listeners.forEach(fn => fn()))
      .subscribe()
    live = { userId, channel, listeners }
  }
  const mine = live
  mine.listeners.add(onInsert)
  return () => {
    mine.listeners.delete(onInsert)
    setTimeout(() => {
      if (mine !== live || mine.listeners.size) return
      supabase.removeChannel(mine.channel)
      live = null
    }, 5000)
  }
}

export function useNotifications(userId) {
  const [notifications, setNotifications] = useRemembered('notifications', [])

  const fetch = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30)
    if (data) setNotifications(data)
  }, [userId])

  useEffect(() => {
    fetch()
    if (!userId) return
    return listen(userId, fetch)
  }, [userId, fetch])

  const markAllRead = useCallback(async () => {
    if (!userId) return
    const unread = notifications.filter(n => !n.read)
    if (!unread.length) return
    await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false)
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [userId, notifications])

  const acceptShare = useCallback(async (notification) => {
    const shareId = notification.data?.share_id
    const ownerId = notification.data?.owner_id
    if (!shareId) return

    if (notification.type === 'global_share_request') {
      const error = await acceptGlobal(shareId, ownerId, notification.data?.recipient_name ?? 'Un utilisateur')
      if (error) return
      await supabase.from('notifications').delete().eq('id', notification.id)
      setNotifications(prev => prev.filter(n => n.id !== notification.id))
      window.dispatchEvent(new Event('global-share-change'))
      return
    }

    const table = notification.type === 'calendar_share_request' ? 'calendar_shares' : 'collection_shares'

    // Récupère l'utilisateur courant directement pour éviter les stale closures
    const { data: { user } } = await supabase.auth.getUser()
    const currentUserId = user?.id
    if (!currentUserId) return

    await acceptTabShare(table, { shareId, ownerId, userId: currentUserId, myName: notification.data?.recipient_name ?? 'Un utilisateur' })
    await supabase.from('notifications').update({ read: true }).eq('id', notification.id)

    setNotifications(prev => prev.filter(n => n.id !== notification.id))
  }, [])

  const declineShare = useCallback(async (notification) => {
    const shareId = notification.data?.share_id
    if (!shareId) return

    if (notification.type === 'global_share_request') {
      if (await stopGlobal(shareId)) return
      await supabase.from('notifications').delete().eq('id', notification.id)
      setNotifications(prev => prev.filter(n => n.id !== notification.id))
      window.dispatchEvent(new Event('global-share-change'))
      return
    }

    const table = notification.type === 'calendar_share_request' ? 'calendar_shares' : 'collection_shares'

    await supabase.from(table).update({ status: 'declined' }).eq('id', shareId)
    await supabase.from('notifications').update({ read: true }).eq('id', notification.id)

    setNotifications(prev => prev.filter(n => n.id !== notification.id))
  }, [])

  const deleteNotification = useCallback(async (id) => {
    await supabase.from('notifications').delete().eq('id', id)
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  const deleteAll = useCallback(async () => {
    if (!userId) return
    await supabase.from('notifications').delete().eq('user_id', userId)
    setNotifications([])
  }, [userId])

  const unreadCount = notifications.filter(n => !n.read).length

  return { notifications, unreadCount, markAllRead, acceptShare, declineShare, deleteNotification, deleteAll }
}
