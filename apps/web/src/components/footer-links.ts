export interface FooterLink {
  href: '/leagues' | '/h2h' | '/frank' | '/vs-livefpl' | '/privacy' | '/terms' | '/support';
  labelKey?: 'leagues.title' | 'h2h.title' | 'footer.privacy' | 'footer.terms' | 'footer.support';
  label?: string;
}

export const FOOTER_LINKS: readonly FooterLink[] = [
  { href: '/leagues', labelKey: 'leagues.title' },
  { href: '/h2h', labelKey: 'h2h.title' },
  { href: '/frank', label: 'Frank' },
  { href: '/vs-livefpl', label: 'SimplyFPL vs livefpl.net' },
  { href: '/privacy', labelKey: 'footer.privacy' },
  { href: '/terms', labelKey: 'footer.terms' },
  { href: '/support', labelKey: 'footer.support' },
];
