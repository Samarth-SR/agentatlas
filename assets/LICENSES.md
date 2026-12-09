# Asset licences

| Asset | Source | Licence | Use |
|---|---|---|---|
| Lucide icons (`Lu*` in `icons/`) | https://lucide.dev via `react-icons` 5.x | ISC (Lucide) | UI and diagram icons |
| Simple Icons brand glyphs (`Si*` in `icons/`) | https://simpleicons.org via `react-icons` | CC0 1.0 for the icon data. **The brand marks remain trademarks of their owners** (TypeScript/Microsoft, React/Meta, Docker Inc., GitHub, Anthropic, Node.js/OpenJS, Ollama, pnpm, Cytoscape.js, Model Context Protocol). | Tech-stack slide only, to name the technologies we build with. No endorsement is implied. |
| `react-icons` package | https://github.com/react-icons/react-icons | MIT | Rendering pipeline |
| Fonts: Arial, Courier New | System fonts on Windows/macOS; available in Google Slides | Not embedded or redistributed | Deck typography |

Every diagram (capability graph, trident, attack chain, architecture, 2×2, mockups) is drawn as native PowerPoint shapes in `proposal/build_deck.js`. It is original work with no third-party art.

Regenerate the icons with `node assets/render_icons.js`.
