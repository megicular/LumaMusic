# Original-reference design QA

Target: the owner's original ivory music-library screenshot. Captured the real
renderer with 480 fixture tracks at 1366×768 (the reference's 16:9 aspect ratio)
and checked layout at widths 920, 1024, 1366 and 1920.

- Matched the ivory surfaces, cream active row, direct library table, champagne
  format tags and floating player that does not cover any clickable rows.
- Preserved Windows window controls and the existing locate-current action.
  Real tracks supply actual covers and format strings.
- Verified icon-only sidebar, keyboard-accessible control names, persistent
  collapse, narrow default, and continuation of playback.
- Verified long source/output format, virtual scrolling, search, locate,
  queue, theme, cover-stage race and focus. No script errors in browser tests.
- Native Windows packaging and attached DAC playback were not exercised in the
  Linux renderer environment.

Final result: passed (renderer design and interaction scope).
