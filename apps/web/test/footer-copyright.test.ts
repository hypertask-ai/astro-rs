import { NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import liveCopyright from "./fixtures/live-footer-copyright.json" with { type: "json" };
import { footerCopyrightLineHeight, footerMarks } from "./footer-rules.js";

const pageSuffix = "index.html";

const homePage = "index.html";

const sameClasses = (
  left: readonly string[],
  right: readonly string[]
): boolean => left.toSorted().join(" ") === right.toSorted().join(" ");

const pageFiles = (files: readonly string[]): readonly string[] =>
  files.filter((file) => file.endsWith(pageSuffix) && file !== homePage);

const stylesheetFiles = (files: readonly string[]): readonly string[] =>
  files.filter((file) => file.endsWith(".css"));

it.layer(NodeServices.layer)("page footer copyright", (test) => {
  const builtSite = Effect.gen(function* readBuiltSite() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const client = path.resolve(import.meta.dirname, "../dist/client");
    const listing = yield* fs.readDirectory(client, { recursive: true });
    const files = listing.map((file) => file.split(path.sep).join("/"));

    return {
      css: (yield* Effect.forEach(stylesheetFiles(files), (file) =>
        fs.readFileString(path.join(client, file))
      )).join("\n"),
      pages: yield* Effect.forEach(pageFiles(files), (file) =>
        Effect.map(fs.readFileString(path.join(client, file)), (html) => ({
          file,
          html,
        }))
      ),
    };
  });

  test.effect(
    "gives the footer copyright the line box the live site gives it",
    () =>
      Effect.gen(function* checkFooterCopyright() {
        const site = yield* builtSite;

        expect(site.pages.length).toBeGreaterThan(0);

        const first = footerMarks(site.pages.at(0)?.html ?? "");

        const ownCopyright = site.pages.filter(
          ({ html }) =>
            !sameClasses(
              footerMarks(html).copyrightClasses,
              first.copyrightClasses
            )
        );

        expect(first.copyrightClasses.length).toBeGreaterThan(0);

        expect(ownCopyright.map(({ file }) => file)).toEqual([]);

        expect(
          footerCopyrightLineHeight(site.css, first.copyrightClasses)
        ).toBe(liveCopyright.lineHeight);
      })
  );
});
