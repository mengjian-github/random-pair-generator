// Words the site's own code writes for visitors. Pages pass uiStringsFor(language)
// to client components; this module imports nothing from site-config.

const primary = {
  toolLabel: "Random pair generator",
  modeLabel: "How to pair",
  modeOneList: "One list",
  modeTwoLists: "Two lists",
  rosterLabel: "Names — one per line",
  rosterPlaceholder: "Ada\nBen\nCara\nDan",
  listBLabel: "List B — one per line (optional: fill to match two lists)",
  listAHeading: "List A",
  listBHeading: "List B",
  listBPlaceholder: "Starter 1\nStarter 2",
  exclusionsLabel: "Keep-apart pairs, one per line (e.g. Bea – Sol)",
  exclusionsPlaceholder: "Bea – Sol",
  lockedLabel: "Locked pairs, one per line (e.g. Ana – Ben)",
  lockedPlaceholder: "Ana – Ben",
  roundsLabel: "Rounds",
  oddLabel: "Odd person",
  oddBye: "Rotating bye",
  oddTrio: "Trio",
  generate: "Generate pairs",
  generateAgain: "Generate again",
  notReadyHint: "Type or paste some names first.",
  optionsLabel: "More options",
  noRepeatLabel: "No repeat partners",
  noRepeatOn: "On",
  noRepeatOff: "Off",
  seedLabel: "Seed (optional, makes a draw repeatable)",
  seedPlaceholder: "Empty = fresh randomness",
  copy: "Copy pairs",
  copied: "Copied",
  print: "Print",
  downloadCsv: "Download CSV",
  reset: "Clear all",
  resultLabel: "Numbered pairs",
  pairsSummary: "{pairs} unique pairs across {rounds} rounds",
  byesSummary: "{byes} byes, all different",
  roundHeading: "Round {n}",
  byeWord: "Bye",
  byeNote: "sits out this round",
  trioWord: "Trio",
  working: "Shuffling…",
  resultEmpty: "",
  errorConflict: "A locked pair cannot also be kept apart. {a} – {b} is on both the keep-apart and locked lists — remove it from one list and generate again.",
  errorNoNames: "No names found — paste one name per line.",
  errorTooFew: "At least 2 names are needed to make a pair.",
  errorBadRounds: "Rounds must be a whole number from 1 to 20.",
  errorGeneric: "Something went wrong. Your names are still here — press Generate again.",
  menuLabel: "Menu",
  closeMenuLabel: "Close menu",
  skipToContent: "Skip to content",
  skipToTool: "Skip to the generator",
  sample: "Try a sample",
  sampleNote: "Sample roster loaded (8 demo names). Edit any name, then press Generate pairs.",
  statusIdle: "Paste or edit a list to begin.",
  statusReady: "{count} names ready — press Generate pairs.",
  statusTwoLists: "{a} on list A, {b} on list B.",
  statusWorking: "Shuffling the pairs…",
  namesCount: "{count} names",
  remainderLabel: "Unmatched participants",
  remainderSummary: "{count} left over in the remainder",
  roundsWord: "Rounds",
  resultTitle: "This week's pairs",
  listALabel: "List A — one per line",
  emptyRoster: "Ada\nBen\nCara\nDan",
  footerTagline: "Free pairs, no sign-up. Lists stay in your browser.",
  footerLegal: "Policies",
  footerTool: "The generator",
  contactNameLabel: "Your name (optional)",
  contactEmailLabel: "Email for the reply",
  contactTopicLabel: "Topic (optional)",
  contactTopicFeedback: "Feedback",
  contactTopicBug: "Something is broken",
  contactTopicOther: "Something else",
  contactMessageLabel: "Message",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactStored: "Your message has been stored. Thank you.",
  contactFailed: "We could not store your message just now. Please try again.",
  swapLists: "Swap lists",
  editInputs: "Edit inputs",
  closingCta: "Make this week's pairs",
  backToTool: "Open the pair generator",
  feedbackPrompt: "Did these pairs work for your group?",
  feedbackLink: "Send feedback",
  workedTitle: "A worked example you can reproduce",
  workedIntro: "Six people, three rounds, with Ada and Finn kept apart. The button loads exactly these inputs into the generator and reproduces the same pairs — the engine is deterministic for a fixed seed, and your own runs use fresh randomness unless you set a seed.",
  workedLoad: "Load this example",
  workedInputsLabel: "Inputs",
  workedOutputLabel: "Reproducible result",
  sampleTag: "Sample",
  navLabel: "Site",
  faqHeading: "Questions, answered",
  relatedLabel: "Related:",
  relatedRotationPrefix: "Need several rounds without pairing anybody twice? Use the",
  relatedRotationLink: "Partner Rotation Generator",
  relatedHomeLink: "Random Pair Generator",
  relatedContactLink: "Contact",
  contactClosingCta: "Make random pairs on the home page",
};

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}
