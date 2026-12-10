# Luma Music: original reference
Use the owner's original cream library image, not the hybrid proposal. Keep the Windows window controls, real library and metadata, and the existing audio backends.
1. Reproduce the library's rail, header, spacious table and floating player with normal CSS; no live blur, bundled font, or bundled artwork.
2. Use an icon-only rail when collapsed, retain accessible names, and persist explicit preferences. Use a narrow rail by default on smaller windows.
3. Keep the player outside the scrolling list; fit the whole current format, including AutoMix conversion, at minimum window width. Preserve stage, search, keyboard seek, volume and queue.
4. Compare the rendered app with the original at a matching aspect ratio, exercise the real renderer, and run the available regression tests before updating the preview branch.
