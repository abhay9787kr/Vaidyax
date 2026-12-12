# VaidyaX Design & Frontend Conventions

VaidyaX is designed as a calm, trustworthy, high-contrast healthcare coordination product.

## Visual Language

- **Palette**:
  - Surface: `slate-50` (`#f8fafc`), Cards: `white` (`#ffffff`) with `1px` `slate-200` borders.
  - Primary Accent: `teal-700` (`#0f766e`) / `teal-800` for primary actions and healthcare trust cues.
  - Semantic States: `emerald` (available), `amber` (limited / synthetic demo notice), `red` (critical / emergency / unavailable).
- **Typography**: Clean system/Inter sans-serif stack, strong heading hierarchy, tabular numerals for bed counts and wait times.
- **Spacing & Sizing**: Consistent `4px`/`8px` scale, generous padding (`p-4` to `p-6`), minimum `44px` touch targets on mobile.

## UX & Engineering Rules

- **Mobile-First Responsive**: Layouts must work cleanly across mobile (`375px`), tablet (`768px`), and desktop (`1280px+`).
- **Explicit States**: Every async view must handle loading (skeletons), empty, and error states cleanly.
- **Restraint**: Avoid excessive gradients, neon/flashy colors, decorative animations, and overcrowded dashboards.
- **Accessibility**: Maintain WCAG AA contrast, semantic HTML landmarks, and `aria-hidden` on decorative icons.
