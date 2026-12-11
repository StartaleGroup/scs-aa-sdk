import { dirname, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const configPath = fileURLToPath(
  new URL("../tsconfig/tsconfig.types.json", import.meta.url)
)
const diagnosticHost = {
  getCanonicalFileName: (fileName) => fileName,
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getNewLine: () => ts.sys.newLine
}

function reportDiagnostics(diagnostics) {
  process.stderr.write(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, diagnosticHost)
  )
  process.exitCode = 1
}

const config = ts.getParsedCommandLineOfConfigFile(
  configPath,
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) =>
      reportDiagnostics([diagnostic])
  }
)

if (config) {
  const program = ts.createProgram({
    rootNames: config.fileNames,
    options: config.options,
    configFileParsingDiagnostics: config.errors
  })
  const diagnostics = ts.getPreEmitDiagnostics(program)
  if (diagnostics.length) {
    reportDiagnostics(diagnostics)
  } else {
    const result = program.emit(undefined, undefined, undefined, true, {
      afterDeclarations: [makeExplicitSpecifiers(config.options)]
    })
    if (result.diagnostics.length) reportDiagnostics(result.diagnostics)
    if (result.emitSkipped) process.exitCode = 1
  }
}

function makeExplicitSpecifiers(options) {
  const resolutionCache = ts.createModuleResolutionCache(
    ts.sys.getCurrentDirectory(),
    diagnosticHost.getCanonicalFileName,
    options
  )

  // Rewrite during emit so the declaration maps use the final specifier text.
  return (context) => (sourceFile) => {
    const { factory } = context
    const sourcePath = sourceFile.fileName

    function rewrite(specifier) {
      if (!specifier || !ts.isStringLiteral(specifier)) return specifier
      if (!/^(?:\.{1,2})(?:\/|$)/.test(specifier.text)) return specifier

      const { resolvedModule } = ts.resolveModuleName(
        specifier.text,
        sourcePath,
        options,
        ts.sys,
        resolutionCache
      )
      if (resolvedModule?.extension !== ts.Extension.Ts) return specifier

      const jsPath = relative(
        dirname(sourcePath),
        resolvedModule.resolvedFileName
      )
        .split(sep)
        .join("/")
        .replace(/\.ts$/, ".js")
      const text = jsPath.startsWith("../") ? jsPath : `./${jsPath}`
      if (text === specifier.text) return specifier
      return ts.setTextRange(factory.createStringLiteral(text), specifier)
    }

    function visit(node) {
      if (ts.isImportDeclaration(node)) {
        return factory.updateImportDeclaration(
          node,
          node.modifiers,
          node.importClause,
          rewrite(node.moduleSpecifier),
          node.attributes
        )
      }
      if (ts.isExportDeclaration(node)) {
        return factory.updateExportDeclaration(
          node,
          node.modifiers,
          node.isTypeOnly,
          node.exportClause,
          rewrite(node.moduleSpecifier),
          node.attributes
        )
      }
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        const visited = ts.visitEachChild(node, visit, context)
        return factory.updateImportTypeNode(
          visited,
          factory.updateLiteralTypeNode(
            visited.argument,
            rewrite(visited.argument.literal)
          ),
          visited.attributes,
          visited.qualifier,
          visited.typeArguments,
          visited.isTypeOf
        )
      }
      return ts.visitEachChild(node, visit, context)
    }

    return ts.visitNode(sourceFile, visit)
  }
}
