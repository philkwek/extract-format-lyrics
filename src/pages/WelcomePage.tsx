import { useEffect } from 'react'
import Closing from '../components/welcome/Closing'
import Faq from '../components/welcome/Faq'
import Journey from '../components/welcome/Journey'
import PadStep from '../components/welcome/PadStep'
import SourcesBand from '../components/welcome/SourcesBand'
import WelcomeFooter from '../components/welcome/WelcomeFooter'
import WelcomeHero from '../components/welcome/WelcomeHero'
import { WelcomePadProvider } from '../components/welcome/WelcomePadContext'
import { useSeo } from '../lib/useSeo'
import { markWelcomeSeen } from '../lib/welcomeSeen'
import './welcome/welcome.css'

export default function WelcomePage() {
  useSeo({
    title: 'How Sets & Sheets works · Chord sheets and setlists',
    description:
      'Find a chord sheet, play it in the right key, put your songs in order and send the lyrics to everyone’s phone. Free, no account needed.',
    path: '/welcome',
  })

  useEffect(() => {
    markWelcomeSeen()
  }, [])

  return (
    <WelcomePadProvider>
      <div className="welcome bg-ui-canvas text-ui-text font-sans">
        <WelcomeHero />
        <SourcesBand />
        <Journey padStep={<PadStep />} />
        <Faq />
        <Closing />
        <WelcomeFooter />
      </div>
    </WelcomePadProvider>
  )
}
