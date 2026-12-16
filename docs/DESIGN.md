# AgentAtlas design direction (locked)

Source: the team's Round 1 proposal deck. **Deck tokens override any design-skill default.**

## Mood
Calm, editorial security console. Paper background, ink type, generous whitespace, thin rules.
Red appears only for *live danger* (an attack in progress, a leaked canary). Sage appears only for *proven safety*
(a blocked attack, a passing legitimate task). Everything else is ink and grey. No stock photos, no AI gradients,
no glassmorphism, no emoji. The product UI and the graph are the visuals.

## Tokens
```css
--ink: #1C1C1C;      /* text, primary buttons */
--paper: #F1F1EF;    /* page background */
--white: #FFFFFF;    /* cards, panels */
--grey-400: #A3A39E; /* muted labels, idle graph edges */
--grey-600: #5C5C57; /* secondary text */
--grey-700: #3D3D3B; /* strong secondary, terminal bg alt */
--line: #D3D2CC;     /* borders, rules */
--wash: #E6E5E0;     /* subtle fills, hover */
--red: #E5484D;      /* attack: live danger */
--red-deep: #C7363B; /* attack text on light bg, pressed */
--sage: #5F7A5E;     /* safe: proven safety, text */
--sage-light: #8FA68E; /* safe fills, graph */
```
- Fonts: **Epilogue** (UI, headings; 400/500/700) and **JetBrains Mono** (traces, numbers, labels, ids, eyebrow labels). Google Fonts, `display=swap`.
- Type scale: eyebrow 12px mono uppercase letter-spacing .08em · body 15px · h2 28px/700 · h1 44–56px/700 tight (-0.02em).
- Radius 6px (cards), 4px (buttons, chips). Shadows: none or one 1px line; depth comes from white-on-paper.
- Spacing on a 4px grid; section padding 48–80px.

## Status language (never colour alone: always icon + label)
| State | Icon (Lucide) | Label | Colour |
|---|---|---|---|
| Verified toxic flow | `alert-triangle` | VERIFIED | red |
| Leaked canary | `key-round` | CANARY LEAKED | red |
| Blocked | `shield-check` | BLOCKED | sage |
| Legit task OK | `check-circle-2` | TASK OK | sage |
| Not reproduced | `circle-dashed` | NOT REPRODUCED | grey |
| Simulated / recorded | `flask-conical` / `history` | SIMULATED / RECORDED <date> · <model> | grey chip |
| Live model | `radio` | LIVE · <model> | ink chip |
| Fallback | `life-buoy` | FALLBACK: <reason> | grey chip |

## Graph (Cytoscape)
- Node shapes by kind: agent = round-rectangle (ink fill, white label), mcp_server = rectangle (white, ink border),
  tool = ellipse small (white, grey border; roles shown as a 3px ring: untrusted = dashed ink, sensitive = grey-700, sink = red-deep),
  data_store = barrel, credential = diamond, external_sink = hexagon.
- Idle edges grey-400 1px. Labels JetBrains Mono 10px.
- **Prove animation:** the attack moves as a red pulse node-by-node along `flow.path` (~350ms per hop), edges turn red and stay red.
- **After Enforce:** the same path animates in sage and *stops at the denied edge*: that edge gets a red-deep "✕ DENIED" label,
  everything beyond it is greyed out.
- `prefers-reduced-motion`: no pulse; the path colours in at once.

## Screens
Landing (thesis, Judge mode, Try to break it, Map your config, results card) → Graph → Prove (terminal replay,
`$ atlas prove flow#1`) → Enforce (policy diff, human Approve, before/after) → Evidence (blast-radius bars,
eval results, framework mapping, export, print stylesheet).

## Accessibility
Desktop/projector first (1440×900 and 1280×720), responsive fallback to 375px. Keyboard reachable everything,
visible 2px ink focus ring with 2px offset, landmarks, aria-live for streaming trace + verdicts, contrast AA.
Judge text is never rendered as HTML.
