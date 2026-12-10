#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."
for project in api web; do
  digest=$(node -e '
    const fs = require("node:fs")
    const crypto = require("node:crypto")
    const project = process.argv[1]
    const hash = crypto.createHash("sha256").update(process.versions.node).update(process.platform).update(process.arch)
    for (const filename of ["package.json", "package-lock.json"]) hash.update(fs.readFileSync(project + "/" + filename))
    if (project === "api") hash.update(fs.readFileSync("api/prisma/schema.prisma"))
    process.stdout.write(hash.digest("hex"))
  ' "$project")
  stamp="$project/node_modules/.balcao-dependencies"
  if [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$digest" ]; then
    continue
  fi

  (cd "$project" && npm ci --no-audit --no-fund)
  if [ "$project" = api ]; then
    (cd api && ./node_modules/.bin/prisma generate)
  fi
  printf '%s\n' "$digest" > "$stamp"
done
