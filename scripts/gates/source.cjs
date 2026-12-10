const fs = require('node:fs')
const path = require('node:path')
const { isBuiltin } = require('node:module')

const root = path.resolve(__dirname, '../..')
const relative = file => path.relative(root, file).split(path.sep).join('/')
const inside = (file, folder) => file === folder || file.startsWith(folder + '/')
const codeExtensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']
const assetExtensions = ['.css', '.scss', '.sass', '.less', '.json', '.svg', '.png', '.webp', '.ico', '.woff', '.woff2']
const excluded = ['**/node_modules/**', '**/dist/**', '**/coverage/**']

function packageName(specifier) {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('#') || isBuiltin(specifier)) {
    return undefined
  }
  const parts = specifier.split('/')
  return parts.slice(0, specifier.startsWith('@') ? 2 : 1).join('/')
}

function walk(ts, node, visit) {
  visit(node)
  ts.forEachChild(node, child => walk(ts, child, visit))
}

function stringLiteral(ts, node) {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined
}

function property(ts, node) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node)) return stringLiteral(ts, node.argumentExpression)
}

function bindingNames(pattern) {
  return pattern.elements.map(element => element.dotDotDotToken ? '*' : (element.propertyName || element.name).text || '*')
}

function namespaceNames(ts, binding, checker) {
  const symbol = checker.getSymbolAtLocation(binding)
  if (!symbol) return ['*']

  const names = new Set()
  walk(ts, binding.getSourceFile(), node => {
    if (!ts.isIdentifier(node) || node === binding || node.text !== binding.text ||
      checker.getSymbolAtLocation(node) !== symbol) return
    const parent = node.parent
    const member = property(ts, parent)
    if (member && parent.expression === node) names.add(member)
    else if (ts.isQualifiedName(parent) && parent.left === node) names.add(parent.right.text)
    else if (ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)) {
      for (const name of bindingNames(parent.name)) names.add(name)
    } else names.add('*')
  })
  return [...names]
}

function importedNames(ts, clause, checker) {
  if (!clause) return []
  const names = clause.name ? ['default'] : []
  if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
    for (const element of clause.namedBindings.elements) names.push((element.propertyName || element.name).text)
  }
  if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
    names.push(...namespaceNames(ts, clause.namedBindings.name, checker))
  }
  return names
}

function requiredNames(ts, call, checker) {
  let parent = call.parent
  while (ts.isAwaitExpression(parent) || ts.isParenthesizedExpression(parent)) parent = parent.parent
  if (ts.isVariableDeclaration(parent)) {
    if (ts.isObjectBindingPattern(parent.name)) return bindingNames(parent.name)
    if (ts.isIdentifier(parent.name)) return namespaceNames(ts, parent.name, checker)
  }
  const member = property(ts, parent)
  return member ? [member] : ['*']
}

function moduleReferences(ts, node, checker) {
  if (ts.isImportDeclaration(node)) {
    return [{ specifier: stringLiteral(ts, node.moduleSpecifier), names: importedNames(ts, node.importClause, checker) }]
  }
  if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
    const names = node.exportClause && ts.isNamedExports(node.exportClause)
      ? node.exportClause.elements.map(item => (item.propertyName || item.name).text)
      : ['*']
    return [{ specifier: stringLiteral(ts, node.moduleSpecifier), names }]
  }
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return [{ specifier: stringLiteral(ts, node.moduleReference.expression), names: namespaceNames(ts, node.name, checker) }]
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    let qualifier = node.qualifier
    while (qualifier && ts.isQualifiedName(qualifier)) qualifier = qualifier.left
    return [{ specifier: stringLiteral(ts, node.argument.literal), names: qualifier ? [qualifier.getText()] : ['*'] }]
  }
  if (ts.isCallExpression(node) && node.arguments.length) {
    const loader = node.expression
    if (
      loader.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(loader) && loader.text === 'require') ||
      (ts.isPropertyAccessExpression(loader) && loader.expression.getText() === 'module' && loader.name.text === 'require')
    ) {
      return [{ specifier: stringLiteral(ts, node.arguments[0]), names: requiredNames(ts, node, checker) }]
    }
  }
  return []
}

function loadProject(ts, name) {
  const directory = path.join(root, name)
  const configPath = path.join(directory, 'tsconfig.json')
  const config = ts.readConfigFile(configPath, ts.sys.readFile)
  const project = ts.parseJsonConfigFileContent(config.config ?? {}, ts.sys, directory, {}, configPath)
  const options = {
    ...project.options,
    allowJs: true,
    checkJs: true,
    moduleDetection: ts.ModuleDetectionKind.Force,
    noEmit: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
  }
  const files = ts.sys.readDirectory(directory, codeExtensions, excluded)
  const program = ts.createProgram([...new Set([...project.fileNames, ...files])], options)
  const checker = program.getTypeChecker()
  const resolver = ts.createModuleResolutionCache(directory, file => file, options)

  function resolve(specifier, from) {
    const resolved = ts.resolveModuleName(specifier, from, options, ts.sys, resolver).resolvedModule
    if (resolved) return relative(resolved.resolvedFileName)
    if (specifier.startsWith('.') || specifier.startsWith('/')) {
      const target = path.resolve(path.dirname(from), specifier.split('?')[0])
      if (fs.existsSync(target) && fs.statSync(target).isFile()) return relative(target)
      return relative(target)
    }
  }

  const modules = new Map()
  for (const filename of files) {
    const source = program.getSourceFile(filename)
    if (!source) continue
    const imports = []
    walk(ts, source, node => {
      for (const reference of moduleReferences(ts, node, checker)) {
        if (!reference.specifier) continue
        imports.push({
          ...reference,
          node,
          package: packageName(reference.specifier),
          target: resolve(reference.specifier, filename),
        })
      }
    })
    for (const reference of source.typeReferenceDirectives) {
      imports.push({ specifier: reference.fileName, package: reference.fileName, names: [] })
    }
    const symbol = checker.getSymbolAtLocation(source)
    const exports = symbol ? checker.getExportsOfModule(symbol).map(item => item.name) : []
    modules.set(relative(filename), { source, imports, exports })
  }

  const diagnostics = [...(config.error ? [config.error] : []), ...project.errors, ...ts.getPreEmitDiagnostics(program)]
  return { name, directory, modules, diagnostics, options }
}

function readPackage(project) {
  return JSON.parse(fs.readFileSync(path.join(project.directory, 'package.json'), 'utf8'))
}

function assets(ts, project) {
  return ts.sys.readDirectory(project.directory, assetExtensions, excluded).map(relative)
}

module.exports = { assets, inside, loadProject, property, readPackage, relative, root, walk }
