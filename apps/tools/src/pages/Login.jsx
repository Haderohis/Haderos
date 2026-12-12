import { LoginPage } from '@haderos/auth'
import ToolsLogo from '../components/ToolsLogo'

export default function Login() {
  return <LoginPage appName="HadeTools" logo={<ToolsLogo />} />
}
