# HYST-120 remaining parity bands

Valentin's goal is to rebuild hypertask.ai, docs.hypertask.ai and help.hypertask.ai on Rat Stack on Cloudflare without changing their look or content. This patch restores shared spacing and paint on the marketing site only.

## Reference and reproduction

Parent commit: `a37f21b039ff10385dd5560967f171abecb98a96`. Reference: https://hypertask.ai. Baseline: [parity run 46730679196](https://github.com/hypertask-ai/astro-rs/actions/runs/46730679196), artifact `parity-46730679196`.

The artifact was already downloaded at `/tmp/ratstack/work/astro-mobile-band-art`. I read it in place and wrote only in this clone. I also read the failed parity log with `gh run view 46730679196 -R hypertask-ai/astro-rs --log-failed`.

Fetch the live reference rules with:

```sh
curl -fsSL https://hypertask.ai/blog/
curl -fsSL https://hypertask.ai/_astro/index.D5NRC3z0.css
curl -fsSL https://hypertask.ai/_astro/_slug_.BLz9sRhA.css
```

Read the old source without modifying its checkout:

```sh
git -C /home/valentin/projects/hypertask-astro show origin/main:src/layouts/BlogPostLayout.astro
git -C /home/valentin/projects/hypertask-astro show 'origin/main:src/pages/blog/tags/[tag].astro'
git -C /home/valentin/projects/hypertask-astro show origin/main:src/components/islands/MobileMenu.tsx
git -C /home/valentin/projects/hypertask-astro show origin/main:src/pages/index.astro
```

The crops below stack old, new and diff vertically. They come from the baseline artifact, not from a build of this patch.

## Causes and evidence

- [Tag mobile crop](hyst-120-mobile/tag.png). At 390px, `/blog/tags/accountability/` differs by 0.13425577094321528 percent. Its stable bands are rows 138 to 151 in the breadcrumb and rows 41 to 55 in the menu glyph. The longer `/blog/tags/mcp/` page has the same bands. Live has collapsed spaces on both sides of the separator in addition to its `mx-2` margins. The rebuild omitted those text nodes. The visible Blog starts near x=88 on live and x=79 on the rebuild. This rules out desktop header navigation spacing as the cause.
- [Post mobile crop](hyst-120-mobile/post-mobile.png). The Linear comparison table body columns already line up. Only its header text is centered instead of left-aligned. Live explicitly gives `th,td` `text-align:start`; the rebuild allowed the browser's centered `th` default. Explicit markdown alignments still override the new default.
- [Post desktop crop](hyst-120-mobile/post-desktop.png). `/blog/claude-code-project-board/` differs by 0.12781292658803142 percent at desktop. Its largest band, rows 7179 to 7192, is another table header with the same cause. Table row separators also differ: live's inverted prose body rows use `#374151`, while the rebuild used translucent white. The live white-alpha `td` border colour does not override the border on `tr`.
- [Home mobile crop](hyst-120-mobile/home.png). Home differs by 0.15722360077198785 percent at mobile. Its main band is rows 1393 to 1422. Live's command field has 14px left and 12px right padding. The rebuild reversed them, shifting the command and Copy button by 2px. Restore the insets with explicit logical properties.
- The smaller shared menu band uses the same Unicode glyph in both sites. Live puts the glyph in an inline span with 28px and 32px line boxes and inherits the button font. The rebuild put a 1.33 line-height directly on a button without inheriting its font. Restore the original inline formatting and inherited type. Keep the existing accessible button name, expanded state and keyboard behavior.

Pillow `ImageChops.difference(old.convert("RGB"), noise_old.convert("RGB")).getbbox()` returned `None` for the mobile accountability tag, mobile home and desktop Claude Code post. No observed band in those captures is live reload noise. No animation, content or page height is changed.

## Regression coverage and verification

`apps/web/test/mobile-parity-bands.test.ts` reads built HTML and compiled StyleX CSS. Five checks cover breadcrumb text boundaries, default table heading alignment at 390px and 1440px, body row border paint, home field insets and the menu's inherited font and glyph line boxes. The parent lacks each expected value or node. The tests were committed before the fix but were not executed against the parent or this head locally.

On a GitHub-hosted runner, build the PR with `SITE_BASE_PATH=/ratstack`, then run the web tests and compare the three paths above with the live site. To reproduce the original workload against a served runner build:

```sh
node scripts/astro-parity.ts --old-base https://hypertask.ai --new-base http://127.0.0.1:4173/ratstack --threshold 0.1 --out parity-out
```

Keep screenshots and the browser trace in the verifier artifact. No updated parity percentage or green tests are claimed before GitHub runs them. Privacy remains outside this unit.

Modern Web Guidance guides read: `typography`, `css-layout`, `icons`. They informed inherited type, logical insets and retaining a named native button. Live source, rather than new design guidance, controls every visual value.

Rat Stack principles changed the implementation choices: find the cause first kept the fix on inline whitespace and table defaults instead of header x-offset overrides; tests detect broken behavior led to checks on built output rather than source strings; check the actual artifact keeps the old screenshots separate from unverified head behavior.

## Local tooling fault for the orchestrator

File-only formatting and lint initially failed because the shared dependency directory does not carry this fresh clone's pnpm install state or workspace links. Errors were `ERR_PNPM_VERIFY_DEPS_BEFORE_RUN`, missing `@xstate/effect/oxlint`, and missing `@foldkit/markdown/content`. This is the same setup limitation already recorded in `hyst-120.md`, not proof of a clean-install CI fault. Please record it on the Rat Stack board if further tracking is needed.

After reporting the limitation, dependency links were added only inside this clone and only pnpm's install-state check was disabled for the permitted commands. No lint configuration, version pin or check was changed. File-only Oxfmt, file-only Oxlint and `git diff --check` passed. No local build, test, typecheck, dev server, deployment, Cloudflare, Alchemy or wrangler command ran. GitHub CI and the independent verifier own the remaining proof.
