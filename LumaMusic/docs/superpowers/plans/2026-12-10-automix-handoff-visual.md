# AutoMix visual handoff
- Use one progress rail: animate only the outgoing region while the engine
  reports an active transition; at the actual handoff, show the incoming
  segment already heard and settle to the ordinary progress bar.
- Respect reduced motion. Keep the button glow bounded to the button.
- Dissolve the small cover; old and new track labels fade in sequence inside a
  fixed slot. Format and playback controls remain live and stationary.
- Consume existing renderer status and handoff data. Do not mutate playback or
  change native/engine formats. Test native notification fixtures, cancellation,
  ordinary playback, theme, keyboard seeking and reduced motion.
