# Aéthos Merchant Admin Console

Front-end admin console for the Aéthos e-commerce platform: catalogue, orders, payments,
fulfilment, marketing and store-design screens behind one sidebar.

This is a **UI prototype, not a product build**. There is no backend, no API layer and no
database. Every screen reads seeded records from a local `*Data.ts` module, and every write
(save, publish, adjust stock) updates React state only, so a page reload restores the seed
data. Treat it as a clickable, fully-wired specification.

## Stack

| | |
|---|---|
| Build | Vite 8 |
| UI | React 19, TypeScript |
| Styling | Tailwind CSS 4 (CSS-first config — there is no `tailwind.config.js`) |
| Icons | lucide-react |

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
```

| Script | Does |
|---|---|
| `npm run dev` | Vite dev server on port 3000 |
| `npm run build` | Production bundle into `dist/` |
| `npm run preview` | Serve the built bundle locally |
| `npm run lint` | `tsc --noEmit` type check |
| `npm run clean` | Remove `dist/` |

No environment variables are required.

## Layout

```
index.html                 Vite entry: #root, Inter font, page metadata
src/main.tsx               Mounts <App /> and the stylesheet
src/index.css              Tailwind import + base body styles
src/App.tsx                Chooses SignIn vs Dashboard; the console sidebar is the only navigation
src/components/            All screens, mock data modules and shared primitives
src/assets/images/         Product and collection imagery imported by the data modules
public/assets/brand/       Static files served from the public URL
```

### `src/components` at a glance

- **`Dashboard.tsx`** — the shell. Owns the sidebar, the top bar, the pinned breadcrumb bar,
  the toast, and the `activeNav` → screen switch.
- **29 screen components** — one per sidebar destination, plus their sub-flows
  (`Products` → `ProductAdd` / `ProductEdit`, `Orders` → `OrderDetail`, and so on).
- **14 `*Data.ts` modules** — the mock data layer: TypeScript types, seeded records,
  and the formatters each domain needs.
- **Shared pieces** — `ui.tsx` (buttons, pills, cards, modal and table primitives),
  `Crumbs.tsx` (the sticky breadcrumb), `PackageCard.tsx`, `ProductPicker.tsx`, `PkgThumb.tsx`.

## Architecture notes

**No router.** Screens are swapped by an `activeNav` string held in `Dashboard`, and
create/edit/detail flows render inline inside their parent list component rather than at a
URL. Consequences worth knowing before adding a page:

- Deep links don't exist; state lives in memory.
- The breadcrumb trail is a React context registry. A screen calls `useCrumbs(trail)` and the
  shell renders it once through `CrumbsBar`, pinned under the header in a single
  `sticky top-0 z-30` wrapper.
- Auth is a mock gate in `SignIn.tsx` — it accepts any non-empty credentials and stores the
  session in `localStorage`. Do not extend it as if it were real authentication.

**The data layer is the integration surface.** To connect a real API, replace the exports of
each `*Data.ts` module with fetch calls of the same shape; the screens should not need edits.

**Comment convention.** Every file in `src/components` carries a short header (what it is, who
renders it, where its data comes from), `// ---...--- <topic>` banners over each logical
section, and one-liners on non-obvious steps. Preserve them when editing, and extend them to
anything you add.

## Repository scope

Local tooling caches, unreferenced image sources and the original design mock screenshots are
deliberately excluded via `.gitignore` (`.dev-tools/`, `/assets/`, `Python/`).
"# aethos-admin" 
