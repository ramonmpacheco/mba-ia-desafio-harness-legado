const { isBuiltin } = require('node:module')
const { assets, inside, property, readPackage, relative, walk } = require('./source.cjs')

const unusedDiagnostics = new Set([6133, 6138, 6192, 6196, 6198, 6199])

function typesAndLint(ts, project, report) {
  for (const diagnostic of project.diagnostics) {
    const rule = unusedDiagnostics.has(diagnostic.code) ? 'G2' : 'G1'
    const file = diagnostic.file ? relative(diagnostic.file.fileName) : project.name + '/tsconfig.json'
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
    report(rule, file, message, diagnostic.file, diagnostic.start)
  }
  for (const [file, module] of project.modules) {
    walk(ts, module.source, node => {
      if (node.kind === ts.SyntaxKind.AnyKeyword) {
        report('G2', file, 'Tipo any explícito', module.source, node.getStart())
      }
    })
  }
}

function unwrap(ts, node) {
  while (ts.isParenthesizedExpression(node)) node = node.expression
  return node
}

function envAccess(ts, node, isEnvironmentReceiver) {
  if (ts.isBindingElement(node) && (node.propertyName || node.name).text === 'env') {
    const declaration = node.parent.parent
    return declaration.initializer && isEnvironmentReceiver(declaration.initializer)
  }
  return property(ts, node) === 'env' && isEnvironmentReceiver(node.expression)
}

function isImportMeta(ts, node, aliases) {
  node = unwrap(ts, node)
  return (ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword) ||
    (ts.isIdentifier(node) && aliases.has(node.text))
}

function isProcess(ts, node, aliases) {
  node = unwrap(ts, node)
  if (ts.isIdentifier(node)) return aliases.has(node.text)
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require') {
    const specifier = node.arguments[0]
    return specifier && ts.isStringLiteralLike(specifier) && ['node:process', 'process'].includes(specifier.text)
  }
  return property(ts, node) === 'process' && ['globalThis', 'global'].includes(node.expression.getText())
}

function envAliases(ts, module, isApi) {
  const names = new Set(isApi ? ['process'] : [])
  const isReceiver = isApi ? isProcess : isImportMeta
  for (const imported of isApi ? module.imports : []) {
    if (!['process', 'node:process'].includes(imported.specifier)) continue
    const clause = imported.node?.importClause
    if (clause?.name) names.add(clause.name.text)
    if (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings)) names.add(clause.namedBindings.name.text)
  }
  const declarations = []
  walk(ts, module.source, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) declarations.push(node)
  })
  let previousSize
  do {
    previousSize = names.size
    for (const declaration of declarations) {
      if (isReceiver(ts, declaration.initializer, names)) names.add(declaration.name.text)
    }
  } while (names.size !== previousSize)
  return names
}

function checkArchitecture(ts, project, report) {
  const sourceRoot = project.name + '/src'
  for (const [file, module] of project.modules) {
    const inSource = inside(file, sourceRoot)
    const inDomain = inside(file, 'api/src/domain')
    function violation(rule, message, node) {
      report(rule, file, message, module.source, node?.getStart())
    }
    for (const imported of module.imports) {
      const { node, specifier, target } = imported
      if (inside(file, 'api/src/http') &&
        (imported.package === '@prisma/client' || (target && inside(target, 'api/src/repositories')))) {
        violation('G4', 'A camada HTTP importa ' + specifier, node)
      }
      if (inside(file, 'api/src/services') &&
        (['express', 'multer'].includes(imported.package) || (target && inside(target, 'api/src/http')))) {
        violation('G6', 'O serviço importa ' + specifier, node)
      }
      if (imported.package === 'openai' && !inside(file, 'api/src/integrations')) {
        violation('G7', 'O pacote openai pertence a api/src/integrations', node)
      }
      if (project.name === 'web' && target && inside(target, 'api')) {
        violation('G8', 'O front importa ' + target, node)
      }
      if (inDomain && (!target || !inside(target, 'api/src/domain'))) {
        violation('G12', 'O domínio importa um módulo externo ao domínio: ' + specifier, node)
      }
      if (project.name === 'api' && inSource && !inside(file, sourceRoot + '/config') &&
        ['process', 'node:process'].includes(specifier) && imported.names.includes('env')) {
        violation('G5', 'A leitura do ambiente pertence a src/config', node)
      }
    }

    if (inSource) {
      if (!inside(file, sourceRoot + '/config')) {
        const isApi = project.name === 'api'
        const aliases = envAliases(ts, module, isApi)
        const isReceiver = isApi ? isProcess : isImportMeta
        walk(ts, module.source, node => {
          if (envAccess(ts, node, receiver => isReceiver(ts, receiver, aliases))) {
            violation('G5', 'A leitura do ambiente pertence a src/config', node)
          }
        })
      }
      const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, module.source.languageVariant, module.source.text)
      for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        if ([ts.SyntaxKind.SingleLineCommentTrivia, ts.SyntaxKind.MultiLineCommentTrivia].includes(token) &&
          /\beslint-disable\b|@ts-(?:ignore|expect-error|nocheck)\b/.test(scanner.getTokenText())) {
          report('G11', file, 'Comentário de supressão', module.source, scanner.getTokenStart())
        }
      }
    }
  }
}

function checkCycles(project, report) {
  const sourceRoot = project.name + '/src'
  const edges = new Map([...project.modules]
    .filter(([file]) => inside(file, sourceRoot))
    .map(([file, module]) => [file, module.imports.filter(item => item.target && inside(item.target, sourceRoot))]))

  function reaches(file, target, seen) {
    if (file === target) return true
    if (seen.has(file)) return false
    seen.add(file)
    return (edges.get(file) ?? []).some(item => reaches(item.target, target, seen))
  }

  for (const [file, imports] of edges) {
    for (const imported of imports) {
      if (reaches(imported.target, file, new Set())) {
        report('G9', file, 'Ciclo via ' + imported.target, project.modules.get(file).source, imported.node?.getStart())
      }
    }
  }
}

function checkReachability(ts, project, report) {
  const fixtures = new Set(assets(ts, project))
  const entries = project.name === 'api'
    ? ['api/src/main.ts', 'api/src/jobs/triage-worker.ts', 'api/prisma/seed.ts', 'api/vitest.config.mts', 'api/vitest.integration.config.mts']
    : ['web/index.html', 'web/src/main.tsx', 'web/vite.config.ts']

  // package.json, tsconfig.json and the lockfile are already consumed by npm and TypeScript.
  const metadata = ['package.json', 'package-lock.json', 'tsconfig.json'].map(file => project.name + '/' + file)
  const visited = new Set(metadata)
  const consumed = new Map()
  const dependencies = new Set()
  const usedTypes = new Set(project.options.types ?? [])
  let usesNode = project.name === 'api' && project.options.types === undefined

  function follow(file) {
    if (visited.has(file)) return
    visited.add(file)
    for (const imported of project.modules.get(file)?.imports ?? []) {
      if (imported.package) dependencies.add(imported.package)
      if (isBuiltin(imported.specifier)) usesNode = true
      if (imported.target && inside(imported.target, project.name) && !inside(imported.target, project.name + '/node_modules')) {
        const names = consumed.get(imported.target) ?? new Set()
        for (const name of imported.names) names.add(name)
        consumed.set(imported.target, names)
        follow(imported.target)
      }
    }
  }

  for (const file of project.modules.keys()) {
    if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) entries.push(file)
    if (file.startsWith(project.name + '/src/') && /\.d\.[cm]?ts$/.test(file)) entries.push(file)
  }
  for (const entry of entries) follow(entry)

  for (const file of new Set([...project.modules.keys(), ...fixtures])) {
    if (file.includes('/node_modules/')) continue
    if (!visited.has(file)) {
      report('G10', file, 'Arquivo sem uso')
      continue
    }
    const imported = consumed.get(file)
    if (!imported?.has('*')) {
      for (const name of project.modules.get(file)?.exports ?? []) {
        if (!imported?.has(name) && !(name === 'default' && /(?:\/vite|\/vitest(?:\.integration)?)\.config\./.test(file))) {
          report('G10', file, 'Export sem uso: ' + name)
        }
      }
    }
  }

  const manifest = readPackage(project)
  const declared = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies }
  const scriptCommands = Object.values(manifest.scripts ?? {}).flatMap(script =>
    script.split(/[;&|]+/).map(command => command.trim().split(/\s+/, 1)[0]))
  for (const name of Object.keys(declared)) {
    if (dependencies.has(name) || scriptCommands.includes(name)) continue
    if (name === 'typescript' && scriptCommands.includes('tsc')) continue
    if (name === '@types/node' && (usesNode || usedTypes.has('node'))) continue
    if (name.startsWith('@types/')) {
      const lib = name.slice(7).replace(/^([^_]+)__(.+)$/, '@$1/$2')
      if (dependencies.has(lib) || usedTypes.has(lib)) continue
    }
    report('G10', project.name + '/package.json', 'Dependência sem uso: ' + name)
  }
}

module.exports = { typesAndLint, checkArchitecture, checkCycles, checkReachability }
