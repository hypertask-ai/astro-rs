import { NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { declarationsIn, winningValue } from "./css-cascade.js";
import { elementsIn } from "./html-tree.js";

const addresses = [
  "index.html",
  "blog/tags/accountability/index.html",
  "blog/linear-alternative/index.html",
];

const breadcrumbNodes =
  /^<a\b[^>]*>(?<home>[^<]*)<\/a>(?<spaceAfterHome>\s*)<span\b[^>]*>(?<separator>[^<]*)<\/span>(?<spaceAfterSeparator>\s*)<a\b[^>]*>(?<blog>[^<]*)<\/a>$/u;

const builtSite = Effect.gen(function* readBandPages() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const client = path.resolve(import.meta.dirname, "../dist/client");
  const files = yield* fs.readDirectory(client, { recursive: true });

  const sheets = yield* Effect.forEach(
    files.filter((file) => file.endsWith(".css")).toSorted(),
    (file) => fs.readFileString(path.join(client, file))
  );

  const pages = yield* Effect.all(
    addresses.map((file) =>
      fs
        .readFileString(path.join(client, file))
        .pipe(Effect.map((html) => [file, html] as const))
    )
  );

  return {
    declarations: declarationsIn(sheets.join("\n")),
    pages: new Map(pages),
  };
});

it.layer(NodeServices.layer)("shared mobile parity bands", (test) => {
  test.effect("separates breadcrumb links with the live inline spaces", () =>
    Effect.gen(function* checkBreadcrumbSpacing() {
      const site = yield* builtSite;

      for (const file of addresses.slice(1)) {
        const html = site.pages.get(file) ?? "";

        const breadcrumb =
          /<nav\b[^>]*aria-label="Breadcrumb"[^>]*>(?<body>[\s\S]*?)<\/nav>/u.exec(
            html
          )?.groups?.body ?? "";

        const nodes = breadcrumbNodes.exec(breadcrumb.trim())?.groups;

        expect(nodes).toBeDefined();

        expect(
          [
            nodes?.home,
            nodes?.spaceAfterHome,
            nodes?.separator,
            nodes?.spaceAfterSeparator,
            nodes?.blog,
          ]
            .join("")
            .replaceAll(/\s+/gu, " ")
            .trim()
        ).toBe("Home / Blog");
      }
    })
  );

  test.effect(
    "aligns unmarked table headings with their body cells at both widths",
    () =>
      Effect.gen(function* checkTableAlignment() {
        const site = yield* builtSite;
        const elements = elementsIn(site.pages.get(addresses[2] ?? "") ?? "");
        const headers = elements.filter((element) => element.tag === "th");

        expect(headers.length).toBeGreaterThan(0);

        for (const width of [390, 1440]) {
          for (const header of headers) {
            expect(
              winningValue(
                site.declarations,
                header.classes,
                "text-align",
                width
              )
            ).toBe("start");
          }
        }
      })
  );

  test.effect(
    "paints table body separators with the live inverted prose colour",
    () =>
      Effect.gen(function* checkTableBorders() {
        const site = yield* builtSite;
        const elements = elementsIn(site.pages.get(addresses[2] ?? "") ?? "");

        const bodyRows = elements.filter(
          (element) =>
            element.tag === "tr" &&
            elements[element.parent ?? -1]?.tag === "tbody"
        );

        expect(bodyRows.length).toBeGreaterThan(1);

        for (const width of [390, 1440]) {
          for (const row of bodyRows.slice(0, -1)) {
            expect(
              winningValue(
                site.declarations,
                row.classes,
                "border-bottom-color",
                width
              )
            ).toBe("#374151");
          }
        }
      })
  );

  test.effect("keeps the home command field's asymmetric live insets", () =>
    Effect.gen(function* checkCommandInsets() {
      const site = yield* builtSite;
      const elements = elementsIn(site.pages.get("index.html") ?? "");
      const command = elements.find((element) => element.tag === "code");
      const field = elements[command?.parent ?? -1];

      expect(field).toBeDefined();

      for (const width of [390, 1440]) {
        expect(
          winningValue(
            site.declarations,
            field?.classes ?? [],
            "padding-inline-start",
            width
          )
        ).toBe("14px");
        expect(
          winningValue(
            site.declarations,
            field?.classes ?? [],
            "padding-inline-end",
            width
          )
        ).toBe("12px");
      }
    })
  );

  test.effect("uses inherited menu type with the live glyph line boxes", () =>
    Effect.gen(function* checkMenuType() {
      const site = yield* builtSite;

      for (const html of site.pages.values()) {
        const menu =
          /<button\b[^>]*aria-controls="mobile-menu"[^>]*>[\s\S]*?<\/button>/u.exec(
            html
          )?.[0] ?? "";

        const elements = elementsIn(menu);
        const button = elements.find((element) => element.tag === "button");
        const glyph = elements.find((element) => element.tag === "span");

        expect(button).toBeDefined();
        expect(glyph).toBeDefined();

        for (const width of [390, 640]) {
          expect(
            winningValue(
              site.declarations,
              button?.classes ?? [],
              "font-family",
              width
            )
          ).toBe("inherit");
          expect(
            winningValue(
              site.declarations,
              glyph?.classes ?? [],
              "line-height",
              width
            )
          ).toBe(width === 390 ? "28px" : "32px");
        }
      }
    })
  );
});
