export interface TextPart {
  text: string
  bold?: boolean
}

/** One paragraph, split into plain and bold runs so <strong> stays in the copy. */
export type Paragraph = TextPart[]

export type ClipBase =
  | 'welcome-step-1-pick-songs'
  | 'welcome-step-2-change-key'
  | 'welcome-step-3-edit-sections'
  | 'welcome-step-4-arrange'
  | 'welcome-step-5-share-lyrics'
  | 'welcome-step-5-present'
  | 'welcome-step-5-send-copy'
  | 'welcome-step-5-share-live'
  | 'welcome-step-7-full-screen'

export interface WelcomeClip {
  base: ClipBase
  labelLight: string
  labelDark: string
}

export interface ChapterCopy {
  id: string
  number: 1 | 2 | 3
  eyebrow: string
  title: string
}

export interface ShareOption {
  id: 'lyrics' | 'present' | 'copy' | 'live'
  label: string
  clip: ClipBase
  paragraphs: Paragraph[]
}

export interface StepCopy {
  id: string
  chapter: 1 | 2 | 3
  eyebrow: string
  title: string
  paragraphs: Paragraph[]
  clip?: ClipBase
  options?: ShareOption[]
}

export interface FaqItem {
  question: string
  answer: string
}

export interface FooterLink {
  label: string
  href: string
}

export const welcomeClips: WelcomeClip[] = [
  {
    base: 'welcome-step-1-pick-songs',
    labelLight: 'Searching for songs, adding them to the tray and creating a set',
    labelDark: 'Searching for songs, adding them to the tray and creating a set',
  },
  {
    base: 'welcome-step-2-change-key',
    labelLight: 'Opening the Key menu and changing the key of a song',
    labelDark: 'Opening the Key menu and changing the key of a song',
  },
  {
    base: 'welcome-step-3-edit-sections',
    labelLight: 'Renaming and removing sections of a song',
    labelDark: 'Renaming and removing sections of a song',
  },
  {
    base: 'welcome-step-4-arrange',
    labelLight: 'Dragging songs into a new order in the set',
    labelDark: 'Dragging songs into a new order in the set',
  },
  {
    base: 'welcome-step-5-share-lyrics',
    labelLight: 'Sharing a set as lyrics only, with a link ready to copy',
    labelDark: 'Sharing a set as lyrics only, with a link ready to copy',
  },
  {
    base: 'welcome-step-5-present',
    labelLight: 'Starting a presentation and moving between sections on the TV',
    labelDark: 'Starting a presentation and moving between sections on the TV',
  },
  {
    base: 'welcome-step-5-send-copy',
    labelLight: 'Sending a copy of the set to a friend',
    labelDark: 'Sending a copy of the set to a friend',
  },
  {
    base: 'welcome-step-5-share-live',
    labelLight: 'Sharing the whole set live, with Share live turned on',
    labelDark: 'Sharing the whole set live, with Share live turned on',
  },
  {
    base: 'welcome-step-7-full-screen',
    labelLight: 'Going full screen and fitting the whole song on the screen',
    labelDark: 'Going full screen and fitting the whole song on the screen',
  },
]

export const sourcesBand = {
  label: 'Works with charts from',
  sites: [
    'Ultimate Guitar',
    'PNW Chords',
    'Essential Worship',
    'Worship Together',
    'WorshipChords',
  ],
}

export const heroCopy = {
  heading: 'Chord sheets and setlists made intuitive.',
  body: "Search for a song or paste a chord-sheet link. Change the key, put the songs in order, and send the lyrics to everyone's phone.",
  primaryLabel: 'Open the app',
  secondaryLabel: 'See how it works',
  captionLead: 'Try it: change the key, switch to two columns, change the text size, or tap ',
  captionEmphasis: 'Simplify',
  captionTail: '.',
}

export const journeyCopy = {
  eyebrow: 'How it works',
  heading: "Here's a typical way to use Sets & Sheets.",
  body: "Say you're preparing to lead worship at Friday's cell group.",
}

export const chapters: ChapterCopy[] = [
  { id: 'ch-1', number: 1, eyebrow: 'Chapter 1', title: 'Prepare the set' },
  { id: 'ch-2', number: 2, eyebrow: 'Chapter 2', title: 'Share it' },
  { id: 'ch-3', number: 3, eyebrow: 'Chapter 3', title: 'Play' },
]

export const shareOptions: ShareOption[] = [
  {
    id: 'lyrics',
    label: 'Share song lyrics for your friends to see on their phones',
    clip: 'welcome-step-5-share-lyrics',
    paragraphs: [
      [
        { text: 'Tap ' },
        { text: 'Share set/lyrics', bold: true },
        { text: ', then ' },
        { text: 'Create link', bold: true },
        {
          text: '. Paste the link into your group chat.',
        },
      ],
      [
        {
          text: 'Songs you add later on to your set get their lyrics automatically added, no need to manually update the link!',
        },
      ],
    ],
  },
  {
    id: 'present',
    label: 'Present lyrics on the big screen',
    clip: 'welcome-step-5-present',
    paragraphs: [
      [
        { text: 'Tap ' },
        { text: 'Start presentation', bold: true },
        { text: ', then ' },
        { text: 'Open presenter window', bold: true },
        {
          text: " and drag the window onto the TV. It shows the song you're currently on and changes when you do.",
        },
      ],
      [
        { text: 'To pick each section yourself, open ' },
        { text: 'Settings', bold: true },
        { text: ' and choose ' },
        { text: 'Switch to manual control', bold: true },
        {
          text: '. The presenter console opens on your laptop, and you click a section to put it on the TV.',
        },
      ],
      [
        { text: 'Using a different device to project? Use ' },
        { text: 'Copy link', bold: true },
        { text: " and open it on the laptop that's plugged in." },
      ],
    ],
  },
  {
    id: 'copy',
    label: 'Share your set with a friend',
    clip: 'welcome-step-5-send-copy',
    paragraphs: [
      [
        { text: 'Tap ' },
        { text: 'Share set/lyrics', bold: true },
        { text: ', then ' },
        { text: 'Send a copy', bold: true },
        {
          text: '. Your friend gets the songs, keys, pad and simplify choices as their own copy.',
        },
      ],
      [
        {
          text: "Your song and chord edits don't get carried over.",
        },
      ],
    ],
  },
  {
    id: 'live',
    label: 'Share your chords and edits live',
    clip: 'welcome-step-5-share-live',
    paragraphs: [
      [
        { text: 'Tap ' },
        { text: 'Share set/lyrics', bold: true },
        { text: ', then turn on ' },
        { text: 'Share live', bold: true },
        {
          text: '. The band sees your key, chord and section changes as you make them.',
        },
      ],
      [{ text: 'Keep your device awake and online.' }],
    ],
  },
]

export const steps: StepCopy[] = [
  {
    id: 'pick-songs',
    chapter: 1,
    eyebrow: 'Step 1',
    title: 'Pick your songs',
    clip: 'welcome-step-1-pick-songs',
    paragraphs: [
      [
        { text: "Search by song title or artist. If you're adding multiple songs, tap " },
        { text: 'Add multiple songs', bold: true },
        { text: ' on your first song choice, then ' },
        { text: 'Add to set', bold: true },
        { text: " on the rest. Once you've got all your songs added, tap " },
        { text: 'Create set', bold: true },
        { text: '.' },
      ],
      [
        {
          text: 'Already have links from our supported sites? Paste up to 20 links to import them directly.',
        },
      ],
    ],
  },
  {
    id: 'change-key',
    chapter: 1,
    eyebrow: 'Step 2',
    title: 'Change the key',
    clip: 'welcome-step-2-change-key',
    paragraphs: [
      [
        { text: 'Pick a key from the ' },
        { text: 'Key', bold: true },
        { text: ' menu to transpose all chords automatically. ' },
        { text: 'Simplify', bold: true },
        { text: ' swaps in easier chords.' },
      ],
    ],
  },
  {
    id: 'edit-sections',
    chapter: 1,
    eyebrow: 'Step 3',
    title: 'Rename or remove sections',
    clip: 'welcome-step-3-edit-sections',
    paragraphs: [
      [
        { text: 'Tap a section name to rename it, or tap ' },
        { text: '✕', bold: true },
        { text: ' to remove it. Removed the wrong one? Tap ' },
        { text: 'Undo', bold: true },
        { text: ' within five seconds to revert.' },
      ],
    ],
  },
  {
    id: 'arrange',
    chapter: 1,
    eyebrow: 'Step 4',
    title: 'Put the songs in order',
    clip: 'welcome-step-4-arrange',
    paragraphs: [
      [
        {
          text: 'On a laptop, drag the song tabs at the top of the set to change its arrangement. On a phone or tablet, tap ',
        },
        { text: 'Arrange setlist', bold: true },
        { text: ' and use the arrows.' },
      ],
    ],
  },
  {
    id: 'share',
    chapter: 2,
    eyebrow: 'Step 5',
    title: 'Share it',
    paragraphs: [[{ text: 'Pick how you want to share the set.' }]],
    options: shareOptions,
  },
  {
    id: 'pad',
    chapter: 3,
    eyebrow: 'Step 6',
    title: 'Fill the atmosphere with a pad',
    paragraphs: [
      [
        {
          text: "The pad plays an atmospheric backing track in the song's key. If you play with a capo, choose ",
        },
        { text: 'Custom', bold: true },
        {
          text: " to select the key you're playing in. Tip: Try it for yourself right here!",
        },
      ],
    ],
  },
  {
    id: 'full-screen',
    chapter: 3,
    eyebrow: 'Step 7',
    title: 'Go full screen',
    clip: 'welcome-step-7-full-screen',
    paragraphs: [
      [
        { text: 'Tap ' },
        { text: 'Go full screen', bold: true },
        {
          text: ' and the set automatically adjusts to maximise visibility of your chords on one single page. Swipe, or use the arrow keys, to move to the next song.',
        },
      ],
    ],
  },
]

export const faqItems: FaqItem[] = [
  {
    question: 'Which chord sites can I import from?',
    answer:
      "Ultimate Guitar, PNW Chords, Essential Worship, Worship Together and WorshipChords. Links from other sites won't import. Sometimes, one of these sites might block a search; trying again later usually works.",
  },
  {
    question: 'How many songs can a set hold?',
    answer: 'Up to 30 songs in a single set.',
  },
  {
    question: 'How long do links last?',
    answer:
      'Lyrics, live and presenter links stop working seven days after your last change to the set.',
  },
  {
    question: "Does the lyrics link follow the song I'm on?",
    answer:
      'No. Each person picks the song on their own phone. The presenter screen can follow you, but it stops if your device goes to sleep or loses its connection. The same goes for Share live.',
  },
  {
    question: 'Where are my sets saved?',
    answer:
      'Sets are stored locally in your browser. Sign in to save your sets in the cloud to access them across devices.',
  },
]

export const closingCopy = {
  heading: 'Open the site and make your first set.',
  body: 'This site will always be free to use, and you can start without an account.',
  primaryLabel: 'Open the site',
  secondaryLabel: 'Install as a web app',
}

export const footerCopy = {
  tagline: 'Sets & Sheets · setsandsheets.com',
  analytics: 'We use Google Analytics to understand how this site is used. You can turn it off.',
}

export const footerLinks: FooterLink[] = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'How it works', href: '#journey' },
  { label: 'Open the app', href: '/' },
]
