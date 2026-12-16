// Registers WebMCP tools so in-browser AI agents can learn about Modern Dental Pro.
// Only public product information is exposed; no clinic or patient data.

const SITE = 'https://dental.moderninnovix.com';

const SITE_INFO = {
  name: 'Modern Dental Pro',
  publisher: 'Modern Innovix',
  description:
    'Bengali and English dental practice management software for dentists and dental clinics in Bangladesh.',
  features: [
    'Patient records with medical history and global patient search',
    'Appointment scheduling and a daily schedule',
    'Treatment plans and progress tracking',
    'Printable prescriptions',
    'Billing, payments and transactions in BDT',
    'Staff accounts with custom roles and permissions',
  ],
  languages: ['en', 'bn'],
  contact: { email: 'moderninnovix@gmail.com', phone: '+8801753503305', location: 'Jashore, Bangladesh' },
  pages: {
    home: `${SITE}/`,
    about: `${SITE}/about/`,
    contact: `${SITE}/contact/`,
    terms: `${SITE}/terms/`,
    privacy: `${SITE}/privacy/`,
    llms: `${SITE}/llms.txt`,
  },
};

const PAGES = ['about', 'contact', 'terms', 'privacy'] as const;

type ToolResult = { content: { type: 'text'; text: string }[] };
type ModelContext = {
  registerTool: (tool: {
    name: string;
    description: string;
    inputSchema: object;
    annotations?: object;
    execute: (input: Record<string, unknown>) => Promise<ToolResult> | ToolResult;
  }) => unknown;
};

const text = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});

export function registerWebMcpTools() {
  const mc = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  if (!mc?.registerTool) return;

  try {
    mc.registerTool({
      name: 'get_product_info',
      description:
        'Describe Modern Dental Pro: what it is, its features, supported languages and links to its about, contact, terms and privacy pages.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: () => text(SITE_INFO),
    });

    mc.registerTool({
      name: 'open_page',
      description: 'Open one of the Modern Dental Pro information pages in this tab.',
      inputSchema: {
        type: 'object',
        properties: { page: { type: 'string', enum: [...PAGES], description: 'Which page to open' } },
        required: ['page'],
      },
      execute: ({ page }) => {
        if (!PAGES.includes(page as (typeof PAGES)[number])) return text(`Unknown page: ${String(page)}`);
        window.location.assign(`/${page}/`);
        return text(`Opening ${SITE}/${page}/`);
      },
    });
  } catch (err) {
    console.warn('WebMCP tool registration failed', err);
  }
}
