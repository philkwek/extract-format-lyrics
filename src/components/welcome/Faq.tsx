import { faqItems } from '../../lib/welcomeContent'

export default function Faq() {
  return (
    <section id="questions" aria-labelledby="questions-heading">
      <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-5 pt-8 pb-12 md:px-12 md:pt-12 md:pb-[72px] lg:grid-cols-[5fr_7fr] lg:gap-12">
        <div className="flex flex-col gap-3 md:gap-5">
          <p className="text-ui-accent-strong font-mono text-[12px] tracking-[0.08em] uppercase">
            Questions
          </p>
          <h2
            id="questions-heading"
            className="font-display text-ui-text text-[28px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[34px] md:leading-[1.08]"
          >
            What it can and can't do
          </h2>
        </div>
        <div>
          {faqItems.map((item, index) => (
            <details
              key={item.question}
              className="welcome-faq border-ui-border border-t last:border-b"
              open={index === 0}
            >
              <summary className="font-display text-ui-text focus-visible:ring-ui-focus flex cursor-pointer list-none items-center justify-between gap-6 px-1 py-3.5 text-[17px] font-semibold tracking-[-0.01em] outline-none focus-visible:ring-3">
                <span>{item.question}</span>
                <span
                  className="welcome-faq__plus text-ui-text-muted font-mono text-lg"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="text-ui-text-muted max-w-[760px] px-1 pb-6 text-base leading-[1.55] md:text-[17px]">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
