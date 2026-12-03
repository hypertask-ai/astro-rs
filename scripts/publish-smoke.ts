// @effect-diagnostics nodeBuiltinImport:off -- The publish smoke check fetches live addresses in a GitHub-hosted job.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { Schema } from "effect";

import { normalizeSiteBasePath } from "../apps/web/src/site-base-path.ts";

const origin = "https://hypertask.ai";

const basePath = normalizeSiteBasePath(process.env.SITE_BASE_PATH);

const attempts = 12;

const waitMilliseconds = 5000;

const log = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

const fail = (line: string): void => {
  process.stderr.write(`${line}\n`);
};

const AnswerSchema = Schema.Struct({
  robots: Schema.NullOr(Schema.String),
  status: Schema.Int,
  title: Schema.String,
});

type Answer = typeof AnswerSchema.Type;

type PublishedAnswer = Answer & { readonly indexable: boolean };

const decodeAnswer = Schema.decodeUnknownSync(
  Schema.fromJsonString(AnswerSchema)
);

const noindex = (answer: Answer): boolean =>
  (answer.robots ?? "").includes("noindex");

const settled = (answer: PublishedAnswer, expectedTitle: string): boolean =>
  answer.status === 200 &&
  (basePath === ""
    ? !noindex(answer) && answer.indexable && answer.title === expectedTitle
    : noindex(answer));

// @effect-diagnostics-next-line asyncFunction:off -- This script awaits live HTTP answers outside any Effect runtime.
const get = async (address: string): Promise<PublishedAnswer> => {
  // @effect-diagnostics-next-line globalFetch:off -- This publish check fetches live addresses outside an Effect runtime, as rat-stack's other Node tools do.
  const response = await fetch(address, { redirect: "follow" });
  const body = await response.text();
  const title = /<title>(?<title>[^<]*)<\/title>/u.exec(body)?.groups?.title;

  return {
    indexable: body.includes('<meta name="robots" content="index, follow">'),
    robots: response.headers.get("x-robots-tag"),
    status: response.status,
    title: title ?? "",
  };
};

// @effect-diagnostics-next-line asyncFunction:off -- This script awaits live HTTP answers outside any Effect runtime.
const probe = async (
  address: string,
  remaining: number,
  expectedTitle: string
): Promise<PublishedAnswer> => {
  const answer = await get(address);

  if (settled(answer, expectedTitle) || remaining <= 1) {
    return answer;
  }

  await delay(waitMilliseconds);

  return await probe(address, remaining - 1, expectedTitle);
};

const walk = (current: string): readonly string[] =>
  readdirSync(current, { withFileTypes: true }).flatMap((entry) => {
    const location = path.join(current, entry.name);

    return entry.isDirectory() ? walk(location) : [location];
  });

const publishedAddress = (root: string, file: string): string =>
  `${basePath}/${path.relative(root, file).split(path.sep).join("/")}`;

const publishedFiles = (directory: string): readonly string[] =>
  walk(directory)
    .map((file) => publishedAddress(directory, file))
    .filter(
      (address) =>
        !address.endsWith("/index.html") &&
        !address.endsWith("/_headers") &&
        !address.endsWith("/_redirects")
    )
    .toSorted((left, right) => left.localeCompare(right));

const extraAddresses = (directory: string): readonly string[] => {
  const files = publishedFiles(directory);

  const kinds: readonly (readonly string[])[] = [
    [".xml", ".txt"],
    [".css"],
    [".js"],
  ];

  const picked = kinds.flatMap((extensions) => {
    const found = files.find((address) =>
      extensions.some((extension) => address.endsWith(extension))
    );

    return found === undefined ? [] : [found];
  });

  return basePath === ""
    ? picked
    : [...new Set([...picked, ...files])].slice(0, 3);
};

const reportPublished = (
  address: string,
  answer: Answer
): readonly string[] => {
  if (answer.status !== 200) {
    return [`${address} answered ${answer.status} instead of 200.`];
  }

  if (basePath === "") {
    if (noindex(answer)) {
      return [
        `${address} answered with the X-Robots-Tag noindex header, so the live site would be excluded from search.`,
      ];
    }

    log(`${address} answered 200 without the noindex header.`);

    return [];
  }

  if (noindex(answer)) {
    log(`${address} answered 200 with the noindex header.`);

    return [];
  }

  return [
    `${address} answered without the X-Robots-Tag noindex header, so the preview would compete with the live site in search.`,
  ];
};

const [mode, ...arguments_] = process.argv.slice(2);

if (mode === "record") {
  const out = arguments_[0] ?? ".rat/publish/baseline.json";
  const answer = await get(`${origin}/`);

  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(answer, null, 2));

  log(
    `Recorded ${origin}/ before the deploy: status ${answer.status}, title ${JSON.stringify(answer.title)}.`
  );
} else if (mode === "check") {
  const baselinePath = arguments_[0] ?? ".rat/publish/baseline.json";
  const directory = arguments_[1] ?? "apps/web/dist/client";
  const expectedTitle = arguments_[2] ?? "";

  const baseline = decodeAnswer(readFileSync(baselinePath, "utf-8"));
  const failures: string[] = [];

  const homes =
    basePath === ""
      ? [`${origin}/`, "https://www.hypertask.ai/"]
      : [`${origin}${basePath}`];

  const homeAnswers = await Promise.all(
    homes.map((address) => probe(address, attempts, expectedTitle))
  );

  for (const [index, address] of homes.entries()) {
    const answer = homeAnswers[index];

    if (answer !== undefined) {
      failures.push(...reportPublished(address, answer));

      if (answer.title !== expectedTitle) {
        failures.push(
          `${address} answered the title ${JSON.stringify(answer.title)} instead of ${JSON.stringify(expectedTitle)}.`
        );
      }

      if (basePath === "" && !answer.indexable) {
        failures.push(
          `${address} answered without the index, follow robots meta tag, so the live home page is not marked indexable.`
        );
      }
    }
  }

  const extra = extraAddresses(directory);

  if (extra.length < 3) {
    failures.push(
      basePath === ""
        ? `${directory} is missing a published XML/text, CSS or JavaScript asset. The live check needs one of each kind. Fix: build the site before this check.`
        : `${directory} holds fewer than three published files, so three addresses under ${basePath} cannot be checked. Fix: build the site before this check.`
    );
  }

  const answers = await Promise.all(
    extra.map((address) => get(`${origin}${address}`))
  );

  for (const [index, address] of extra.entries()) {
    const answer = answers[index];

    if (answer !== undefined) {
      failures.push(...reportPublished(`${origin}${address}`, answer));
    }
  }

  if (basePath === "") {
    const routes = [
      "/pricing/",
      "/about/",
      "/blog/",
      "/install",
      "/robots.txt",
      "/sitemap-index.xml",
    ];

    const routeAnswers = await Promise.all(
      routes.map((route) => get(`${origin}${route}`))
    );

    for (const [index, route] of routes.entries()) {
      const address = `${origin}${route}`;
      const answer = routeAnswers[index];

      if (answer !== undefined) {
        failures.push(...reportPublished(address, answer));
      }
    }

    // @effect-diagnostics-next-line globalFetch:off -- This publish check inspects the live redirect without following it outside an Effect runtime.
    const redirect = await fetch(`${origin}/features`, {
      redirect: "manual",
    });

    if (
      redirect.status !== 301 ||
      !(redirect.headers.get("location") ?? "").endsWith("/")
    ) {
      failures.push(
        `${origin}/features answered ${redirect.status} with location ${JSON.stringify(redirect.headers.get("location"))} instead of a 301 redirect ending in /.`
      );
    }
  } else {
    const old = await get(`${origin}/`);

    if (old.status !== baseline.status) {
      failures.push(
        `${origin}/ answered ${old.status} instead of the ${baseline.status} it answered before the deploy.`
      );
    }

    if (old.title !== baseline.title) {
      failures.push(
        `${origin}/ answered the title ${JSON.stringify(old.title)} instead of the ${JSON.stringify(baseline.title)} it answered before the deploy.`
      );
    }

    if (failures.length === 0) {
      log(
        `${origin}/ still answers ${old.status} with the title it answered before the deploy.`
      );
    }
  }

  if (failures.length === 0) {
    log("The publish smoke check passed.");
  } else {
    for (const failure of failures) {
      fail(failure);
    }

    process.exitCode = 1;
  }
} else {
  fail(
    "Usage: node scripts/publish-smoke.ts record <baseline-file> | check <baseline-file> <client-directory> <expected-title>. Fix: run the publish workflow step that matches the mode you need."
  );
  process.exitCode = 1;
}
