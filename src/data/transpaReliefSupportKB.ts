export interface SupportRouteAction {
  label: string;
  route: string;
}

export interface SupportKnowledgeEntry {
  id: string;
  title: string;
  keywords: string[];
  response: string;
  actions?: SupportRouteAction[];
}

export interface SupportBotReply {
  text: string;
  actions: SupportRouteAction[];
}

export const SUPPORT_QUICK_REPLIES = [
  "🗺️ App Navigation Guide",
  "📦 Track Relief / Aid Status",
  "🔍 Transparency & Audit Reports",
  "🛠️ Technical Troubleshooting",
  "❓ General FAQs",
] as const;

export const TRANSPARELIEF_SUPPORT_KNOWLEDGE_BASE: SupportKnowledgeEntry[] = [
  {
    id: "navigation",
    title: "App Navigation Guide",
    keywords: [
      "app navigation guide", "navigation", "where do i", "where can i", "sections",
      "disaster watch", "dashboard", "map", "families page", "family registry",
      "public ledger", "ledger", "donate", "sign in", "login", "agency portal",
      "admin", "help page", "tulong saan", "paano gamitin",
    ],
    response: `**Disaster Watch (/):** Explore the live map and nationwide, PSGC-filterable feed of active Philippine emergencies. Filter from Island Group → Region → Province/HUC → City/Municipality → Barangay. LGUs, CDRRMO, and DSWD coordinate response.

**Affected Families (/families):** Browse the public, anonymized household registry, including Priority Tiers, Wave schedules, and allocated Base / Per-Capita relief kits.

**Public Ledger (/ledger):** Review the real-time audit trail for **Total Inflow**, system auto-allocations, and Stellar testnet verification.

**Donate (/donate):** Contribute to the Whole-System Relief Pool (Total Inflow), a specific verified disaster campaign, or a needs-category pool.

**Sign In (/login):** Public Users can access with only a Name and Email—no ID or photo upload. Registered Households can sign in to use the Family Support Desk (/help). Only Authorized Agencies and System Administrators can access the Agency Portal (/admin).`,
    actions: [
      { label: "Open Disaster Watch →", route: "/" },
      { label: "Browse Affected Families →", route: "/families" },
      { label: "Open Public Ledger →", route: "/ledger" },
      { label: "Go to Donate →", route: "/donate" },
      { label: "Go to Sign In →", route: "/login" },
      { label: "Family Support Desk →", route: "/help" },
      { label: "Agency Portal →", route: "/admin" },
    ],
  },
  {
    id: "tracking",
    title: "Track Relief / Aid Status",
    keywords: [
      "track relief", "aid status", "relief status", "family id", "fam-0422",
      "assistance progress", "progress bar", "my relief claims", "relief claim",
      "priority tier", "priority", "wave", "kit", "kits", "assessment",
      "ayuda", "tulong", "relief tracking", "rehistro", "registered household",
      "family support desk", "pamilya",
    ],
    response: `**Check your status:** Visit Affected Families (/families) to look up the public anonymized registry, Priority Tier, scheduled Wave, and allocated kits. For your household details, sign in as a Registered Household and open the Family Support Desk (/help). Use your Family ID (for example, **FAM-0422**) to view the 5-step assistance progress bar and **My Relief Claims**. You can message the LGU/DRRMO team directly there.

**How priority is calculated:** The 1.00–5.00 Weighted Needs Assessment determines relief priority and wave. Household Base Kits are allocated per household; Per-Capita Rations are calculated by family members.

1. **Wave 1 — 4.00–5.00 Very High Priority | 0–48 hrs:** Base Emergency Shelter, Cooking & Kitchen, and Household Sanitation Kits (1× per household); full Food, Water, and Hygiene & Sleep Rations (× family members); plus Vulnerable Care Add-Ons for Infants/Toddlers (0–3 yrs), Seniors (60+), PWDs, and Sanitary Napkins.
2. **Wave 2 — 3.00–3.99 High Priority | 48–72 hrs:** Base Light & Repair and Sanitation Kits, plus full Per-Capita Rations.
3. **Wave 3 — 2.00–2.99 Moderate Priority | Days 3–5:** Base Sanitation Kit plus Standard Food & Basic Hygiene Rations.
4. **Wave 4 — 1.00–1.99 Low Priority | Day 5+ Buffer:** Supplemental Food Rations.`,
    actions: [
      { label: "Browse Affected Families →", route: "/families" },
      { label: "Family Support Desk →", route: "/help" },
      { label: "Go to Sign In →", route: "/login" },
    ],
  },
  {
    id: "transparency",
    title: "Transparency & Audit Reports",
    keywords: [
      "transparency", "audit", "audit report", "donations", "donation",
      "donasyon", "total inflow", "whole-system", "whole system", "relief pool",
      "funding gap", "unit price", "qty", "amount", "stellar", "testnet",
      "where does my donation go", "individual household",
    ],
    response: `Donations to the **Whole-System Relief Pool** enter **Total Inflow**. The system automatically distributes available funds according to priority tier and funding gap, supporting fair triage across affected households.

Donors cannot send funds directly to an individual household. This anti-bias safeguard helps keep assistance decisions based on assessed need rather than donor preference.

On the **Public Ledger**, inspect each allocation’s **Qty / Amount** and **Unit Price (₱)** breakdown, as well as the real-time audit trail and Stellar testnet verification.`,
    actions: [
      { label: "Open Public Ledger →", route: "/ledger" },
      { label: "View Donation Options →", route: "/donate" },
      { label: "Browse Affected Families →", route: "/families" },
    ],
  },
  {
    id: "troubleshooting",
    title: "Technical Troubleshooting",
    keywords: [
      "troubleshooting", "technical", "localstorage", "local storage", "browser",
      "refresh", "clear site data", "wallet", "connect wallet", "freighter",
      "location filter", "filters", "barangay", "search barangay", "911",
      "emergency", "baha", "lindol", "bagyo", "flood", "earthquake", "typhoon",
    ],
    response: `**Browser-local prototype storage**
1. Household registrations, help requests, and simulated ledger transactions are stored in this browser’s localStorage.
2. Refreshing the page keeps those demo entries.
3. Clearing this site’s browser data/localStorage resets the demo entries on this device.

**Stellar wallet**
1. Choose **Connect Wallet** in the top navigation and follow your Stellar testnet wallet’s prompts.
2. You can still browse the app, ask for help, and explore donation information without connecting a wallet.

**Location filters**
1. Select Island Group → Region → Province/HUC → City/Municipality in order.
2. Then search for the official barangay name using at least 2 characters.

**Immediate danger:** Call **911** or go to your local barangay emergency desk immediately. This prototype is not an emergency dispatch service.`,
    actions: [
      { label: "Open Disaster Watch →", route: "/" },
      { label: "View Donation Options →", route: "/donate" },
      { label: "Family Support Desk →", route: "/help" },
    ],
  },
  {
    id: "faqs",
    title: "General FAQs",
    keywords: [
      "general faqs", "faq", "crypto wallet", "wallet required", "need a wallet",
      "ask for help", "who can access", "who can use", "agency portal access",
      "public user", "public access", "name and email", "no id", "no photo",
      "can i register", "how do i join", "questions",
    ],
    response: `**Do I need a crypto wallet to ask for help?** No. A wallet is not required to ask for help or use the Family Support Desk.

**Who can access the Agency Portal?** Authorized Agencies and System Administrators only. Public Users and Registered Households do not have agency access.

**How can Public Users join?** Sign in with your Name and Email only—no ID or photo upload is required.

For household-specific support, sign in as a Registered Household and open the Family Support Desk.`,
    actions: [
      { label: "Go to Sign In →", route: "/login" },
      { label: "Family Support Desk →", route: "/help" },
      { label: "Agency Portal →", route: "/admin" },
    ],
  },
];

const QUICK_REPLY_ENTRY: Record<string, string> = {
  [SUPPORT_QUICK_REPLIES[0]]: "navigation",
  [SUPPORT_QUICK_REPLIES[1]]: "tracking",
  [SUPPORT_QUICK_REPLIES[2]]: "transparency",
  [SUPPORT_QUICK_REPLIES[3]]: "troubleshooting",
  [SUPPORT_QUICK_REPLIES[4]]: "faqs",
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toReply(entry: SupportKnowledgeEntry): SupportBotReply {
  return { text: entry.response, actions: entry.actions ?? [] };
}

export function getSupportBotReply(userInput: string): SupportBotReply {
  const exactPrompt = SUPPORT_QUICK_REPLIES.find(
    (prompt) => normalize(prompt) === normalize(userInput),
  );
  const exactEntryId = exactPrompt ? QUICK_REPLY_ENTRY[exactPrompt] : undefined;
  const exactEntry = TRANSPARELIEF_SUPPORT_KNOWLEDGE_BASE.find(
    (entry) => entry.id === exactEntryId,
  );
  if (exactEntry) return toReply(exactEntry);

  const query = normalize(userInput);
  if (query) {
    const scored = TRANSPARELIEF_SUPPORT_KNOWLEDGE_BASE.map((entry) => {
      const score = entry.keywords.reduce((total, keyword) => {
        const normalizedKeyword = normalize(keyword);
        if (!normalizedKeyword || !query.includes(normalizedKeyword)) return total;
        if (query === normalizedKeyword) return total + 4;
        return total + (normalizedKeyword.includes(" ") ? 3 : 1);
      }, 0);
      return { entry, score };
    }).sort((left, right) => right.score - left.score);

    if (scored[0]?.score && scored[0].score >= 2) {
      return toReply(scored[0].entry);
    }
  }

  return {
    text: `I’m not sure which topic you mean yet. Try one of the quick-reply topics below, or visit **Family Support Desk** for household help and **Sign In** for account access.`,
    actions: [
      { label: "Family Support Desk →", route: "/help" },
      { label: "Go to Sign In →", route: "/login" },
    ],
  };
}
