import { Link } from 'react-router-dom'
import { footerCopy } from '../../lib/welcomeContent'

export default function WelcomeFooter() {
  return (
    <footer className="border-ui-border border-t font-sans">
      <div className="text-ui-text-muted mx-auto w-full max-w-[1200px] px-5 py-6 text-[15px] md:px-12 md:py-8">
        <span>{footerCopy.tagline}</span>
      </div>
      <div className="mx-auto w-full max-w-[1200px] px-5 pb-6 md:px-12">
        <p className="text-ui-text-muted text-center text-xs leading-5">
          <Link to="/privacy" className="underline">
            Privacy and usage tracking
          </Link>
          {' · '}
          {footerCopy.analytics}
        </p>
      </div>
    </footer>
  )
}
