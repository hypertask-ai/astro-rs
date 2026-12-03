import * as Cloudflare from "@alchemy.run/cloudflare";

import {
  htmlHandling,
  notFoundHandling,
  workerFirstRedirectSources,
} from "./hypertask/site-rules.js";
import { addSiteBasePath, normalizeSiteBasePath } from "./site-base-path.js";

const siteBasePath = normalizeSiteBasePath(process.env.SITE_BASE_PATH);

const previewWorkerName = "hypertask-ratstack";

const previewZoneName = "hypertask.ai";

export const liveSiteRoutes = [
  { pattern: "hypertask.ai/*", zoneName: "hypertask.ai" },
  { pattern: "www.hypertask.ai/*", zoneName: "hypertask.ai" },
];

export const siteRoutesFor = (basePath: string) =>
  basePath === ""
    ? liveSiteRoutes
    : [
        {
          pattern: `${previewZoneName}${basePath}*`,
          zoneName: previewZoneName,
        },
      ];

export const siteRoutes = siteRoutesFor(siteBasePath);

export class Website extends Cloudflare.Website.Foldkit<Website>()("Website", {
  assets: {
    htmlHandling,
    notFoundHandling,
    runWorkerFirst: [
      ...workerFirstRedirectSources.map((source) =>
        addSiteBasePath(siteBasePath, source)
      ),
      addSiteBasePath(siteBasePath, "/relay-8ddg/*"),
    ],
  },
  name: previewWorkerName,
  rootDir: "../web",
  routes: siteRoutes,
  workersDev: false,
}) {}
