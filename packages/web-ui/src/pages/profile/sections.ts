/** Section headings, shared by the form and its loading skeleton so the page never shifts. */
export const SECTIONS = {
  identity: {
    title: "Identity",
    description: "What a business asks to confirm it is really you.",
  },
  contact: {
    title: "Contact",
    description: "Where a business can follow up with you.",
  },
  address: {
    title: "Address",
    description: "Your home or billing address.",
  },
  accounts: {
    title: "Accounts",
    description: "Membership and account numbers your agent may be asked for.",
  },
  notes: {
    title: "Notes",
    description: "Anything else your agent should know.",
  },
  defaults: {
    title: "Call defaults",
    description: "What a new call starts with.",
  },
} as const;
