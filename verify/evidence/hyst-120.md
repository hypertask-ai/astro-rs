# HYST-120 parity investigation

## Reference and scope

The reference is https://hypertask.ai. This branch starts at site commit `2da55a5c4f481fc836b3d5e5de834f8a4e2bc3e0`, also the head of [parity run 46715503114](https://github.com/hypertask-ai/astro-rs/actions/runs/46715503114). Its `parity-46715503114` artifact contains `report.json`, old/new screenshots, diff images, and a second capture of each site in `images/noise`.

Privacy is excluded because its text difference is accepted. No content, version pins, workflows or deployment configuration change here.

## Observations

The original artifact directory was already populated. The download command stopped rather than overwriting an existing image. I read that artifact in place and wrote investigation files only in this clone.

Commands used:

```sh
gh run download 46715503114 -R hypertask-ai/astro-rs -D /tmp/ratstack/work/astro-bands-art
curl -fsSL https://hypertask.ai/
curl -fsSL https://hypertask.ai/about/
curl -fsSL https://hypertask.ai/hypertask-vs-linear/
curl -fsSL https://hypertask.ai/hallmark/
curl -fsSL https://hypertask.ai/use-cases/marketing/
curl -fsSL https://hypertask.ai/use-cases/agency/
curl -fsSL https://hypertask.ai/_astro/_slug_.BLz9sRhA.css
curl -fsSL https://hypertask.ai/_astro/hallmark.MOlPkJjy.css
curl -fsSL https://hypertask.ai/_astro/hypertask-vs-linear.Co-dH6W1.css
curl -fsSL https://hypertask.ai/ratstack/about/
git -C /home/valentin/projects/astro-old-9134 show origin/main:src/components/ui/Header.astro
git -C /home/valentin/projects/astro-old-9134 show origin/main:src/components/ui/CTAButton.astro
git -C /home/valentin/projects/astro-old-9134 show origin/main:src/components/sections/use-cases/UseCaseHero.astro
```

Python Pillow inspected the artifact without running the app. For each of the five named pages and both viewports, `ImageChops.difference(old.convert("RGB"), noise_old.convert("RGB")).getbbox()` returned `None`. All ten live reload comparisons are pixel-identical. The animation hypothesis is ruled out for these captures.

| Area | Artifact evidence | Live rule and cause |
| --- | --- | --- |
| Header | Every named desktop page has 375 changed pixels in rows 47 to 57. Black text on the old white button has grey antialiasing; the new button has coloured fringes. | Live positions only Login, to anchor its tooltip. The rebuild also positioned Start free. Restore the original paint order, leaving Login relative. The verifier still needs to confirm the rasterization result. |
| Cookie title | 965 changed pixels in desktop rows 748 to 761 and phone rows 671 to 684 on each named page. | Live mutes only `.cookie-copy p` with `#fff9`. The rebuild muted the wrapper, including the title. Move that colour to the paragraph. |
| About | Desktop rows 141 to 187 contain 8,341 changed pixels. In crop `(300,130,780,190)`, live has 5,842 pure-white pixels, while the rebuild has the same count at `(250,250,250)`. | The live heading has `text-white`; the rebuild inherited the frame's `#fafafa`. Restore white. Its geometry already matches. |
| Marketing and agency | The first module differs in rows 480 to 619, ending along the glow boundary. Marketing crop `(855,505,1325,585)` contains 7,961 pure-white pixels on live. The rebuild tints that white with the purple glow. Background pixels outside the text match. | Live glows use negative stacking order. Rebuilt glows at zero paint over later unpositioned text. Restore negative stacking and remove the extra opaque frame background that would otherwise hide them. The root canvas already supplies black. |
| Hallmark | Only pricing title and price glyphs differ after the shared bands: desktop rows 5330 to 5452 and 5640 to 5680. | Live requests `Newsreader, Georgia, serif` but Hallmark supplies no Newsreader font face. Home supplies Newsreader. The rebuild loads it globally. Select the existing serif fallback for Hallmark only, including all plan prices. |
| Linear comparison | Product-name glyphs differ at desktop rows 1782 to 1797. Lower actions and footer differ from row 3193. | The old inline mark is followed by a collapsed space. The rebuild omitted it. The old action row stretches both buttons; its large text uses 24px phone and 28px desktop line boxes, with a transparent secondary background. Restore those facts. |

The StyleX files remain the only writers of these styles. No new browser state or JavaScript workaround is introduced. Modern Web Guidance guide `css` informed scoped specialization and inherited values; the old page remains the authority for every visual choice.

## Regression coverage and verification

`apps/web/test/parity-bands.test.ts` reads the built HTML and compiled CSS rather than searching source strings. It checks normal header paint order and tooltip anchoring, inherited title ink, glow ordering relative to later text, Hallmark's fallback versus home/pricing, the inline mark boundary, and the comparison action surfaces and line boxes at 390px and 1440px. Existing glow tests additionally ensure glows remain above the page background.

The base has the opposite result for each fixed cause: relative solid header links, grey consent title, off-white About heading, nonnegative glows, Newsreader on Hallmark, a missing inline space, and inherited comparison line height with a black secondary surface. This is source and artifact evidence, not a claimed execution of the new tests against base.

File-only Oxfmt and Oxlint passed. No build, test, typecheck, browser session, dev server, deployment, Cloudflare, Alchemy or wrangler command ran on this server. The new tests have not been executed locally or against the parent. GitHub CI and the independent verifier must provide that execution and before/after screenshots.

For the GitHub-hosted verifier: compare the five paths above at 390px and 1440px, with no stored cookie choice. Inspect header text and consent title at the top, the first use-case module, Hallmark pricing, and the Linear table header and closing actions. Scroll the whole page before taking a full-page screenshot so lazy images and reveal sections settle. Repeat live twice to confirm stability. Check home and standalone pricing retain Newsreader. Keep the browser trace and screenshots in the verifier artifact. On a disposable runner checkout of the parent, copy in the new test and build before running it to record the failing baseline; repeat against this head. No deployment is needed.

## Local tooling receipt

The available linked dependency tree initially failed `pnpm exec` with `ERR_PNPM_VERIFY_DEPS_BEFORE_RUN`. Its app dependencies also lacked `@foldkit/markdown/content`. Links inside this clone were pointed at an existing complete dependency tree, with workspace links for lint resolution. Only pnpm's dependency-state check was disabled for the permitted file-only commands; no lint rule or repository configuration was changed.

```sh
corepack pnpm --config.verify-deps-before-run=false exec oxfmt <changed TypeScript files>
corepack pnpm --config.verify-deps-before-run=false exec oxlint <changed TypeScript files>
git diff --check
```

The linked dependencies and raw investigation downloads are untracked and are not part of the PR. The orchestrator should record this local setup limitation on the Rat Stack board if it needs tracking. It does not establish a fault in the clean GitHub install.
