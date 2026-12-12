import { LoginPage } from '@haderos/auth'
import PartyLogo from '../components/PartyLogo'

export default function Login() {
  return <LoginPage appName="HadeParty" logo={<PartyLogo />} />
}
