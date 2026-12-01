import { NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { declarationsIn, winningValue } from "./css-cascade.js";
import type { Declaration } from "./css-cascade.js";
import { customPropertiesIn, resolveColour } from "./css-paint.js";
import { ancestorsOf, elementsIn } from "./html-tree.js";
import type { Element } from "./html-tree.js";

const fullyTransparent = /^(?:transparent|#0000|#0000{6}|rgba\(0,0,0,0\))$/u;

const isFullyTransparent = (colour: string | undefined): boolean =>
  fullyTransparent.test((colour ?? "").replaceAll(/\s+/gu, "").toLowerCase());

const pageFiles = [
  "index.html",
  "about/index.html",
  "hallmark/index.html",
  "hypertask-vs-linear/index.html",
  "pricing/index.html",
  "use-cases/agency/index.html",
  "use-cases/marketing/index.html",
];

const builtSite = Effect.gen(function* readParityPages() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const client = path.resolve(import.meta.dirname, "../dist/client");
  const files = yield* fs.readDirectory(client, { recursive: true });

  const sheets = yield* Effect.forEach(
    files.filter((file) => file.endsWith(".css")).toSorted(),
    (file) => fs.readFileString(path.join(client, file))
  );

  const css = sheets.join("\n");

  const pages = yield* Effect.all(
    pageFiles.map((file) =>
      fs
        .readFileString(path.join(client, file))
        .pipe(Effect.map((html) => [file, html] as const))
    )
  );

  return {
    declarations: declarationsIn(css),
    pages: new Map(pages),
    variables: customPropertiesIn(css),
  };
});

const requiredElement = (html: string, pattern: RegExp): Element => {
  const [element] = elementsIn(pattern.exec(html)?.[0] ?? "");

  if (element === undefined) {
    throw new Error(`No rendered element matches ${pattern.source}`);
  }

  return element;
};

const inheritedValue = (
  declarations: readonly Declaration[],
  elements: readonly Element[],
  index: number,
  property: string,
  width: number
): string | undefined => {
  const element = elements[index];

  if (element === undefined) {
    throw new Error(`No rendered element at ${index}`);
  }

  for (const ancestor of [element, ...ancestorsOf(elements, index)]) {
    const value = winningValue(declarations, ancestor.classes, property, width);

    if (value !== undefined && value !== "inherit") {
      return value;
    }
  }

  return undefined;
};

it.layer(NodeServices.layer)("stable live parity bands", (test) => {
  test.effect(
    "keeps the header's solid links in normal paint order and anchors the login hint",
    () =>
      Effect.gen(function* checkHeaderPaint() {
        const site = yield* builtSite;

        for (const html of site.pages.values()) {
          for (const id of [
            "get-started-button",
            "mobile-get-started-button",
            "login-button",
          ]) {
            const link = requiredElement(
              html,
              new RegExp(`<a\\b[^>]*id="${id}"[^>]*>`, "u")
            );

            for (const width of [390, 1440]) {
              expect(
                winningValue(
                  site.declarations,
                  link.classes,
                  "position",
                  width
                ) ?? "static"
              ).toBe(id === "login-button" ? "relative" : "static");
            }
          }
        }
      })
  );

  test.effect(
    "keeps the cookie title white while muting only its explanatory paragraph",
    () =>
      Effect.gen(function* checkCookieInk() {
        const site = yield* builtSite;

        for (const html of site.pages.values()) {
          const banner =
            /<section\b[^>]*id="cookie-consent"[^>]*>[\s\S]*?<\/section>/u.exec(
              html
            )?.[0] ?? "";

          const elements = elementsIn(banner);

          for (const tag of ["strong", "p"]) {
            const index = elements.findIndex((element) => element.tag === tag);

            for (const width of [390, 1440]) {
              const ink = resolveColour(
                inheritedValue(
                  site.declarations,
                  elements,
                  index,
                  "color",
                  width
                ) ?? "",
                site.variables
              );

              expect(ink).toMatch(
                tag === "strong" ? /^#f{3}(?:f{3})?$/u : /^#(?:fff9|ffffff99)$/u
              );
            }
          }
        }
      })
  );

  test.effect(
    "paints the About heading with live's white rather than the frame's off-white",
    () =>
      Effect.gen(function* checkAboutInk() {
        const site = yield* builtSite;
        const elements = elementsIn(site.pages.get("about/index.html") ?? "");
        const index = elements.findIndex((element) => element.tag === "h1");

        for (const width of [390, 1440]) {
          const ink = resolveColour(
            inheritedValue(
              site.declarations,
              elements,
              index,
              "color",
              width
            ) ?? "",
            site.variables
          );

          expect(ink).toMatch(/^#f{3}(?:f{3})?$/u);
        }
      })
  );

  test.effect(
    "keeps each use-case glow behind later module and footer text",
    () =>
      Effect.gen(function* checkGlowPaint() {
        const site = yield* builtSite;

        for (const file of [
          "use-cases/agency/index.html",
          "use-cases/marketing/index.html",
        ]) {
          const elements = elementsIn(site.pages.get(file) ?? "");

          for (const width of [390, 1440]) {
            const glows = elements.flatMap((element, index) =>
              (
                winningValue(
                  site.declarations,
                  element.classes,
                  "filter",
                  width
                ) ?? ""
              ).startsWith("blur(")
                ? [index]
                : []
            );

            expect(glows).toHaveLength(2);

            for (const index of glows) {
              const parent = elements[index]?.parent;

              const wrapper =
                parent === undefined ? undefined : elements[parent];

              expect(wrapper).toBeDefined();
              expect(
                Number(
                  winningValue(
                    site.declarations,
                    wrapper?.classes ?? [],
                    "z-index",
                    width
                  ) ?? "auto"
                )
              ).toBeLessThan(0);
            }
          }
        }
      })
  );

  test.effect(
    "uses the live Hallmark serif fallback without changing home or pricing type",
    () =>
      Effect.gen(function* checkPricingFonts() {
        const site = yield* builtSite;

        for (const file of [
          "index.html",
          "pricing/index.html",
          "hallmark/index.html",
        ]) {
          const html = site.pages.get(file) ?? "";

          const title = requiredElement(
            html,
            /<h1\b[^>]*>Free forever\.[\s\S]*?<\/h1>/u
          );

          const price = requiredElement(html, /<div\b[^>]*>\$8<\/div>/u);

          for (const element of [title, price]) {
            for (const width of [390, 1440]) {
              const family =
                winningValue(
                  site.declarations,
                  element.classes,
                  "font-family",
                  width
                ) ?? "";

              expect(family.replaceAll(/["'\s]/gu, "").toLowerCase()).toBe(
                file === "hallmark/index.html"
                  ? "georgia,serif"
                  : "newsreader,georgia,serif"
              );
            }
          }
        }
      })
  );

  test.effect(
    "keeps the comparison product name separated from its inline mark",
    () =>
      Effect.gen(function* checkProductSpace() {
        const site = yield* builtSite;
        const html = site.pages.get("hypertask-vs-linear/index.html") ?? "";

        const heading =
          /<thead\b[^>]*>[\s\S]*?<\/thead>/u.exec(html)?.[0] ?? "";

        expect(heading).toMatch(
          /<span\b[^>]*aria-hidden="true"[^>]*><\/span> Hypertask/u
        );
      })
  );

  test.effect(
    "gives comparison actions the live line boxes, shared height and transparent secondary surface",
    () =>
      Effect.gen(function* checkComparisonActions() {
        const site = yield* builtSite;
        const html = site.pages.get("hypertask-vs-linear/index.html") ?? "";
        const label = "Point your agent at Hypertask";

        const link = requiredElement(
          html,
          new RegExp(`<a\\b[^>]*>${label}<\\/a>`, "u")
        );

        const elements = elementsIn(html);

        const index = elements.findIndex(
          (element) => element.classes.join(" ") === link.classes.join(" ")
        );

        const [parent] = ancestorsOf(elements, index);

        expect(parent).toBeDefined();

        for (const width of [390, 1440]) {
          const background = winningValue(
            site.declarations,
            link.classes,
            "background-color",
            width
          );

          expect(
            winningValue(site.declarations, link.classes, "line-height", width)
          ).toBe(width >= 1024 ? "28px" : "24px");
          expect(background).toBeDefined();
          expect(isFullyTransparent(background)).toBe(true);
          expect(
            winningValue(
              site.declarations,
              parent?.classes ?? [],
              "align-items",
              width
            )
          ).toBe("stretch");
        }
      })
  );
});
