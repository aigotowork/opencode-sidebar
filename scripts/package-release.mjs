import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const output = path.join(root, "release")
const staging = await mkdtemp(path.join(os.tmpdir(), "opencode-sidebar-release-"))
const bundle = path.join(staging, "opencode-sidebar")

async function copy(source, target) {
  await mkdir(path.dirname(target), { recursive: true })
  await cp(path.join(root, source), target, { recursive: true })
}

try {
  await mkdir(output, { recursive: true })
  await copy("dist", path.join(bundle, "extension"))
  // O SDK tem distribuição própria; não é parte do código executável da extensão.
  await rm(path.join(bundle, "extension", "sdk"), { recursive: true, force: true })
  await copy("dist/sdk", path.join(bundle, "sdk"))
  await copy("plugin", path.join(bundle, "plugin"))
  await copy("scripts/install-plugin.mjs", path.join(bundle, "scripts/install-plugin.mjs"))
  await copy("scripts/lib/opencode-paths.mjs", path.join(bundle, "scripts/lib/opencode-paths.mjs"))
  for (const entry of ["docs", "examples", "LICENSE", "NOTICE", "README.md", "README.zh-CN.md"]) {
    await copy(entry, path.join(bundle, entry))
  }
  const sdk = path.join(staging, "opencode-sidebar-sdk")
  await copy("dist/sdk", path.join(sdk, "sdk"))
  await copy("docs/page-sdk.md", path.join(sdk, "README.md"))
  await copy("docs/zh-CN/page-sdk.md", path.join(sdk, "README.zh-CN.md"))
  await copy("examples", path.join(sdk, "examples"))
  await copy("LICENSE", path.join(sdk, "LICENSE"))
  await copy("NOTICE", path.join(sdk, "NOTICE"))
  const assets = [["opencode-sidebar", "opencode-sidebar.zip"], ["opencode-sidebar-sdk", "opencode-sidebar-sdk.zip"]]
  const checksums = []
  for (const [directory, filename] of assets) {
    const destination = path.join(output, filename)
    await rm(destination, { force: true })
    execFileSync("zip", ["-qr", destination, directory], { cwd: staging, stdio: "inherit" })
    execFileSync("unzip", ["-tq", destination], { stdio: "inherit" })
    checksums.push(`${createHash("sha256").update(await readFile(destination)).digest("hex")}  ${filename}`)
  }
  await writeFile(path.join(output, "SHA256SUMS"), `${checksums.join("\n")}\n`)
  console.log(`Release artifacts: ${output}`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
