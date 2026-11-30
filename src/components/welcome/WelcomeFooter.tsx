import { Link } from 'react-router-dom'
import { footerCopy, footerLinks } from '../../lib/welcomeContent'

const linkClass =
  'text-ui-text-muted hover:text-ui-text focus-visible:ring-ui-focus rounded-md py-2 text-[15px] font-medium outline-none focus-visible:ring-3'

export default function WelcomeFooter() {
  return (
    <footer className="border-ui-border border-t font-sans">
      <div className="text-ui-text-muted mx-auto flex w-full max-w-[1200px] flex-col items-start gap-2 px-5 py-6 text-[15px] md:flex-row md:items-center md:justify-between md:gap-6 md:px-12 md:py-8">
        <span>{footerCopy.tagline}</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-0">
          {footerLinks.map((link) =>
            link.href.startsWith('#') ? (
              <a key={link.href} href={link.href} className={linkClass}>
                {link.label}
              </a>
            ) : (
              <Link key={link.href} to={link.href} className={linkClass}>
                {link.label}
              </Link>
            ),
          )}
        </nav>
      </div>
      <div className="mx-auto w-full max-w-[1200px] px-5 pb-6 md:px-12">
        <p className="text-ui-text-muted text-xs leading-5">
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
