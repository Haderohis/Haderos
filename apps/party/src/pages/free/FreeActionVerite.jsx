import { Navigate } from 'react-router-dom'
import { ActionVeriteGame } from '../event/ActionVerite'
import { useFreePlayers, MIN_PLAYERS } from './FreeGames'

export default function FreeActionVerite() {
  const [players] = useFreePlayers()
  if (players.length < MIN_PLAYERS['action-verite']) return <Navigate to="/jeux" replace />
  return <ActionVeriteGame players={players} backTo="/jeux" />
}
