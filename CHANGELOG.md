# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.2] - 2026-12-30

### Fixed

- `<DateRail>` / `<MonthRail>`: clicking a cell with a mouse selects it again. The rail captured the pointer on every press, so Chromium sent the click to the scroll container instead of the cell. The pointer is now captured only once a drag has started; dragging still works outside the rail, and the click that ends a drag is still ignored
- `<DateRail>` / `<MonthRail>`: arrow keys and `Home` work after clicking a cell in Safari. Safari does not focus a clicked button, so the keys never reached the rail
- `<DateRail>`: dragging into the past no longer jumps by the width of the added dates each time earlier dates load
- `<DateRail>`: `←` / `→` skip disabled dates instead of stopping in front of them, and `Home` goes to the next enabled date when today is disabled, or to the previous one when none follows. The search ends at `minDate` / `maxDate`, or after 366 days
- The selected cell is centered correctly when the rail does not start at the left edge of its positioned ancestor, for example next to a sidebar. This also applies to `scrollToDate()` in `useDateRail()`
- `<DateRail>`: changes to `minDate`, `maxDate`, `loadMoreDays` and `initialPastDays` / `initialFutureDays` after mount are no longer ignored. New bounds trim or extend the rendered range right away and keep the scroll position. `useDateRail()` does the same when it is given a `reactive()` options object
- `<DateRail>` / `useDateRail()`: when the starting date lies far outside `minDate` / `maxDate`, the rail is filled from the boundary instead of showing a single cell

## [0.2.1] - 2026-11-09

### Changed

- No library code changes; `src/` is identical to 0.2.0
- Releases now publish through npm Trusted Publishing (OIDC) on Node 24, with no long-lived npm token
- README: shared bilingual DevsLab publisher attribution

## [0.2.0] - 2026-07-28

### Added

- `<DateRail>`: `showMonth` / `showWeekday` props (both default `true`) to hide the month and/or weekday line in each cell — e.g. `"Jul 28"` without the weekday, `"Tue 28"` without the month, or a compact day-number-only rail

## [0.1.1] - 2026-07-25

### Changed

- Docs only, no code changes
- README: wrapped long code-example lines that caused horizontal scrollbars on the npm package page
- README: added live-demo and StackBlitz playground links

## [0.1.0] - 2026-07-25

### Added

- `<DateRail>` — horizontal infinite-scroll day strip with scroll-position compensation, min/max clamping, `disabledDate`, marker/cell slots, keyboard navigation, `Intl`-based i18n
- `<MonthRail>` — horizontal month strip sharing the same theming system
- `useDateRail()` headless composable exposing the infinite-scroll mechanics
- Desktop input support — vertical wheel → horizontal scroll translation and mouse drag-to-scroll (`useDragScroll()`)
- Utility-CSS (Tailwind) support — `unstyled` / `cellClass` / `itemClass` props and `data-selected` / `data-today` / `data-current` / `data-disabled` cell attributes
- `createFormatters()` and date utilities (`dateKey`, `generateDates`, `addMonths`, …)
- CSS custom property theming (`--vdr-*`) with dark-mode support
