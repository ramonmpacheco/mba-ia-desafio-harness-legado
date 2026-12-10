const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { loadProject, relative, root } = require('./gates/source.cjs')
const { checkArchitecture, checkCycles, checkReachability, typesAndLint } = require('./gates/rules.cjs')

const preCommit = process.argv.includes('--pre-commit')
const violations = new Set()

function report(rule, file, message, source, offset) {
  const location = source && offset !== undefined ? ':' + (source.getLineAndCharacterOfPosition(offset).line + 1) : ''
  violations.add(`${rule} ${file}${location} ${String(message).replace(/\s+/g, ' ').trim()}`)
}

function check(rule, subject, run) {
  try {
    run()
  } catch (error) {
    report(rule, subject, error.message)
  }
}

function unitTests() {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-vitest-'))
  try {
    const reportFile = path.join(output, 'results.json')
    const api = path.join(root, 'api')
    const runner = path.join(api, 'node_modules/vitest/vitest.mjs')
    if (!fs.existsSync(runner)) {
      report('G3', 'api/package.json', 'Vitest indisponível. Prepare as dependências com ./scripts/dependencies.sh.')
      return
    }
    const result = spawnSync(process.execPath, [runner, 'run', '--reporter=json', '--outputFile=' + reportFile], {
      cwd: api,
      encoding: 'utf8',
      timeout: 120_000,
    })
    if (result.status === 0) return
    const tests = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')).testResults : []
    for (const test of tests ?? []) {
      if (test.status !== 'failed') continue
      const file = relative(path.resolve(api, test.name))
      const assertions = test.assertionResults?.filter(assertion => assertion.status === 'failed') ?? []
      if (!assertions.length) report('G3', file, test.message || 'A suíte falhou')
      for (const assertion of assertions) report('G3', file, assertion.fullName || assertion.title)
    }
    if (![...violations].some(entry => entry.startsWith('G3 '))) {
      report('G3', 'api/vitest.config.mts', result.error?.message || result.stderr || 'Vitest falhou sem gerar relatório')
    }
  } finally {
    fs.rmSync(output, { recursive: true, force: true })
  }
}

let ts
try {
  ts = require('../api/node_modules/typescript')
} catch {
  report('G1', 'api/package.json', 'TypeScript indisponível. Prepare as dependências com ./scripts/dependencies.sh.')
}

if (ts) {
  for (const projectName of ['api', 'web']) {
    check('G1', projectName + '/tsconfig.json', () => {
      const project = loadProject(ts, projectName)
      typesAndLint(ts, project, report)
      if (preCommit) return
      check('G4', projectName + '/tsconfig.json', () => checkArchitecture(ts, project, report))
      check('G9', projectName + '/tsconfig.json', () => checkCycles(project, report))
      check('G10', projectName + '/package.json', () => checkReachability(ts, project, report))
    })
  }
}
if (!preCommit) check('G3', 'api/vitest.config.mts', unitTests)

if (violations.size) {
  const ruleNumber = entry => Number(entry.slice(1).split(' ')[0])
  for (const entry of [...violations].sort((a, b) => ruleNumber(a) - ruleNumber(b) || a.localeCompare(b, 'en'))) {
    console.error(entry)
  }
  process.exitCode = 1
} else {
  console.log(preCommit ? 'Tipos e lint passaram.' : 'Todos os gates passaram.')
}
