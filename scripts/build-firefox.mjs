import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "extension");
const target = join(root, "dist", "firefox");

mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });
rmSync(join(target, "service-worker-loader.js"), { force: true });

const manifestPath = join(target, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.background = { scripts: ["assets/background.ts-BhNLg1wM.js"], type: "module" };
manifest.browser_specific_settings = {
  gecko: {
    id: "rail-journey-autofill@railjourney.local",
    strict_min_version: "140.0",
    data_collection_permissions: { required: ["none"] }
  }
};
for (const resource of manifest.web_accessible_resources) delete resource.use_dynamic_url;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

const assets = join(target, "assets");
for (const filename of readdirSync(assets).filter((name) => name.endsWith(".js"))) {
  const file = join(assets, filename);
  const script = readFileSync(file, "utf8");
  writeFileSync(file, script.replace(/\bchrome(?=\s*(?:\.|==))/g, "browser"));
}

console.log("Firefox extension built in dist/firefox");
