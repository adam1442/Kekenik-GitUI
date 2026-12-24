---
name: "Kekenik Design System"
description: "JetBrains Rider Islands-inspired dark theme with floating rounded panels, calm neutral charcoal layers, and crisp blue accents for a beginner-friendly Git desktop client."
---

## Overview

Kekenik is a Git GUI designed from the ground up for complete beginners who want the power of version control without terminal intimidation. Inspired by **JetBrains Rider's New UI (Islands Dark)**, the interface arranges distinct rounded tool islands over a darker window canvas with generous `8px` gutters, crisp `1px` borders, and calm charcoal surfaces.

Every surface, control, and label balances IDE-grade precision with beginner clarity: 10px rounded corners, subtle tonal depth, and crisp **Inter** + **JetBrains Mono** typography. Destructive actions are visually isolated and unmistakably marked, while every Git concept is paired with plain-language guidance so users always understand what happens before they click.

## Colors

The palette follows **JetBrains Islands Dark**: a deep outer window canvas (`#18191D`) framing `#1E1F22` and `#2B2D30` floating islands with `#393B40` borders. A calm JetBrains blue primary (`#2E65D8` / `#548AF7`) highlights active selections, primary Commit actions, and Sync controls without visual noise.

- **Primary & Selection (JetBrains Blue):** Used for the primary Commit action, active sidebar island items, selection highlights (`#2E436E`), and Next Step guidance cues.
- **Git Status & Branch Graph Tokens:** Mode-independent semantic hues distinguish Added, Modified, Deleted, and Renamed states, plus five high-contrast branch lane colors (`branch-main`, `branch-develop`, `branch-feat-a`, `branch-feat-b`, `branch-feat-c`) for the commit graph.
- **Destructive Actions:** Always styled with `error-container` or `git-deleted` fills/outlines and explicit confirmation cues so they never look like routine actions.

```yaml
colors:
  accent-violet: "#2E65D8"
  accent-cyan: "#548AF7"
  git-added: "#5FAD65"
  on-git-added: "#091E0B"
  git-modified: "#E0BB65"
  on-git-modified: "#261B04"
  git-deleted: "#F75464"
  on-git-deleted: "#1C0406"
  git-renamed: "#6897BB"
  on-git-renamed: "#081724"
  branch-main: "#548AF7"
  branch-develop: "#38BDF8"
  branch-feat-a: "#5FAD65"
  branch-feat-b: "#E0BB65"
  branch-feat-c: "#C77DBB"
  light:
    primary: "#2E65D8"
    on-primary: "#FFFFFF"
    primary-container: "#3574F0"
    on-primary-container: "#0E0E0E"
    secondary: "#00687A"
    on-secondary: "#FFFFFF"
    secondary-container: "#D4E2FF"
    on-secondary-container: "#16356B"
    tertiary: "#7D3D00"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#A15100"
    on-tertiary-container: "#FFE0CD"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F7F8FA"
    on-background: "#1E1F22"
    surface: "#F7F8FA"
    surface-dim: "#EBECF0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FFFFFF"
    surface-container: "#F2F3F5"
    surface-container-high: "#EBECF0"
    surface-container-highest: "#DFE1E5"
    on-surface: "#1E1F22"
    surface-variant: "#EBECF0"
    on-surface-variant: "#5A5D65"
    outline: "#71757E"
    outline-variant: "#D3D5DB"
  dark:
    primary: "#548AF7"
    on-primary: "#0B162C"
    primary-container: "#2E65D8"
    on-primary-container: "#FFFFFF"
    secondary: "#6BA1FF"
    on-secondary: "#0B1933"
    secondary-container: "#2E436E"
    on-secondary-container: "#DFE1E5"
    tertiary: "#E0BB65"
    on-tertiary: "#261B04"
    tertiary-container: "#4D3B14"
    on-tertiary-container: "#F7E3AF"
    error: "#F75464"
    on-error: "#29070B"
    error-container: "#402226"
    on-error-container: "#FFB4AB"
    background: "#18191D"
    on-background: "#DFE1E5"
    surface: "#18191D"
    surface-dim: "#141518"
    surface-bright: "#35383E"
    surface-container-lowest: "#141518"
    surface-container-low: "#1E1F22"
    surface-container: "#23252A"
    surface-container-high: "#2B2D30"
    surface-container-highest: "#35383E"
    on-surface: "#DFE1E5"
    surface-variant: "#2B2D30"
    on-surface-variant: "#9DA0A8"
    outline: "#6F737A"
    outline-variant: "#393B40"
```

## Typography

Kekenik pairs **Inter** for all UI chrome, explanations, and commit messages with **JetBrains Mono** for commit hashes, branch refs, file paths, and diff code blocks. All numeric counters, timestamps, and line numbers use `tabular-nums` so columns never jitter.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a **1440×900 desktop window** with a fixed 3-zone shell:
1. **Top Bar (56px):** Repository switcher, branch switcher, smart Sync action with ahead/behind counts, and Command Palette trigger (`Ctrl+K`).
2. **Left Sidebar (220px):** Primary workspace destinations (`Changes`, `History`, `Branches`, `Stashes`, `Settings`) plus a compact repository health/next-step summary at the bottom.
3. **Main Workspace:** Multi-pane split tailored to the active view (e.g., Changed Files + Commit Box beside the Diff Viewer in Changes; Commit Graph Table + Slide-over Commit Inspector in History).

Spacing follows a strict **4px base grid** with generous internal padding (`16px`–`20px`) inside panels so dense code diffs and commit graphs remain calm and scannable.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 20px
  section: 24px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy is communicated through **tonal layering** and **soft low-contrast borders** (`1px` `outline-variant` at subtle opacity) rather than heavy drop shadows. The deepest canvas (`surface-container-lowest`) sits behind code diffs and graph lanes, while interactive cards, popovers, and the Commit Inspector step up to `surface-container-low` and `surface-container`. Subtle ambient shadows are reserved for floating overlays and the dismissible Next Step hint card.

## Shapes

Every primary panel, button, input, and card uses **10px rounded corners (`DEFAULT`)** to give the desktop tool a friendly, approachable feel. Nested inner items (such as file rows inside a list or badge pills) step down to `6px` (`sm`) or `full` pills for branch/tag markers.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 10px
  lg: 14px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp and responsive without distracting from code reading. Hover and selection transitions settle in `120ms`, while the Commit Inspector side panel and dismissible hint card glide in smoothly over `200ms`. Only `transform`, `opacity`, and `color` properties animate.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  panel-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Kekenik speaks like a patient, knowledgeable teammate—never cryptic, never condescending.

- **Plain-Language + One-Line Explanation:** Every Git action pairs a clear verb label with a concise one-line explanation of what it does (e.g., *"Push: send your commits to GitHub"*, *"Stage: include this file in your next snapshot"*, *"Discard changes: permanently undo edits to this file"*).
- **Always Show the Next Step:** A calm, dismissible guidance card highlights the logical next action based on repository state.
- **Capitalisation & Formatting:** Sentence case for all headings, explanations, and button labels. Commit hashes are always 7-character lowercase monospace (`a4f9c2e`). Relative timestamps stay concise (`12m ago`, `2h ago`, `Yesterday`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
