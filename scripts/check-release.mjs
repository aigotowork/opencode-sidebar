import { readFile, readdir, stat } from "node:fs/promises"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const json = async (name) => JSON.parse(await readFile(path.join(root, name), "utf8"))
const pkg = await json("package.json")
const manifest = await json("public/manifest.json")
if (pkg.version !== manifest.version) throw new Error("Package and manifest versions differ")
if (pkg.name !== "opencode-sidebar" || !pkg.private) throw new Error("Release identity must be private opencode-sidebar")
if (pkg.license !== "PolyForm-Noncommercial-1.0.0") throw new Error("Release license must be PolyForm Noncommercial 1.0.0")
const tag = process.env.GITHUB_REF_TYPE === "tag" ? process.env.GITHUB_REF_NAME?.replace(/^v/, "") : undefined
if (tag && tag !== pkg.version) throw new Error(`Tag ${tag} differs from version ${pkg.version}`)
for (const file of ["dist/manifest.json", "dist/sidepanel.html", "dist/options.html", "dist/assets/background.js", "dist/assets/content.js", "dist/assets/offscreen.js", "dist/sdk/opencode-sidebar.js", "dist/sdk/types/sdk/index.d.ts", "plugin/opencode-sidebar.agent.md"]) {
  if (!(await stat(path.join(root, file))).isFile()) throw new Error(`Missing release file: ${file}`)
}
for (const file of ["LICENSE", "NOTICE", "README.md", "README.zh-CN.md", "docs/index.md", "docs/zh-CN/index.md"]) {
  if (!(await stat(path.join(root, file))).isFile()) throw new Error(`Missing documentation or license file: ${file}`)
}
if ((await readdir(path.join(root, "dist/sdk"))).some((name) => !["opencode-sidebar.js", "types"].includes(name))) throw new Error("SDK contains unrelated build files")
const lock = await json("package-lock.json")
const builtManifest = await json("dist/manifest.json")
if (lock.version !== pkg.version || lock.packages[""].version !== pkg.version || builtManifest.version !== pkg.version) throw new Error("Source, lock and built versions differ")
if (manifest.default_locale !== "en" || builtManifest.default_locale !== "en") throw new Error("English must be the default locale")
for (const directory of ["public/_locales", "dist/_locales"]) {
  if (JSON.stringify((await readdir(path.join(root, directory))).filter((name) => name !== ".DS_Store").sort()) !== JSON.stringify(["en", "zh_CN"])) throw new Error(`Unexpected locale resources: ${directory}`)
}
async function markdownFiles(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true })
  const files = await Promise.all(entries.map((entry) => {
    const name = path.posix.join(directory, entry.name)
    return entry.isDirectory() ? markdownFiles(name) : name.endsWith(".md") ? [name] : []
  }))
  return files.flat()
}
const documents = ["README.md", "README.zh-CN.md", ...await markdownFiles("docs")]
for (const file of documents) {
  const text = await readFile(path.join(root, file), "utf8")
  for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0]
    if (!target || /^[a-z]+:/i.test(target)) continue
    await stat(path.resolve(root, path.dirname(file), decodeURIComponent(target))).catch(() => { throw new Error(`Broken link in ${file}: ${target}`) })
  }
}
const englishDocs = (await readdir(path.join(root, "docs"))).filter((name) => name.endsWith(".md")).sort()
const chineseDocs = (await readdir(path.join(root, "docs/zh-CN"))).filter((name) => name.endsWith(".md")).sort()
if (JSON.stringify(englishDocs) !== JSON.stringify(chineseDocs)) throw new Error("Bilingual documentation files differ")
const checksums = await readFile(path.join(root, "release/SHA256SUMS"), "utf8")
for (const name of ["opencode-sidebar", "opencode-sidebar-sdk"]) {
  const archive = path.join(root, "release", `${name}.zip`)
  const digest = createHash("sha256").update(await readFile(archive)).digest("hex")
  if (!checksums.split("\n").includes(`${digest}  ${name}.zip`)) throw new Error(`Checksum mismatch: ${name}`)
  const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n")
  for (const required of ["LICENSE", "NOTICE", "README.md", "README.zh-CN.md", "sdk/opencode-sidebar.js", "examples/page-integration.html"]) {
    if (!entries.includes(`${name}/${required}`)) throw new Error(`Missing archive entry: ${name}/${required}`)
  }
  if (entries.some((entry) => /(?:^|\/)(?:node_modules|coverage|\.git|web|adr)(?:\/|$)|changelog|pt[-_]BR/i.test(entry))) throw new Error(`Obsolete or private archive content: ${name}`)
  execFileSync("unzip", ["-tq", archive], { stdio: "inherit" })
}
console.log(`OpenCode Sidebar ${pkg.version}: release inputs verified`)
