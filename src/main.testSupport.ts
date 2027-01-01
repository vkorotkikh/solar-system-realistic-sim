/// <reference types="node" />
import { readFileSync } from 'node:fs';
import * as ts from 'typescript';

// Run the real startup declarations in isolation. Only take declarations in
// startSimulation itself so a same-named local in a nested function cannot match.
export const mainFile = ts.createSourceFile(
  'main.ts', readFileSync(new URL('./main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.ESNext, true,
);
const start = mainFile.statements.filter(ts.isFunctionDeclaration).find(fn => fn.name?.text === 'startSimulation');
if (!start?.body) throw new Error('Missing startSimulation in main.ts');
const statements = start.body.statements;

export function declaration(name: string): ts.Statement {
  const matches = statements.filter(node => {
    if (ts.isFunctionDeclaration(node)) return node.name?.text === name;
    return ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText() === name);
  });
  if (matches.length !== 1) throw new Error(`Expected one declaration of ${name} in startSimulation, found ${matches.length}`);
  return matches[0];
}

export function mainSource(...names: string[]): string {
  const selected = new Set(names.map(declaration));
  return statements.filter(statement => selected.has(statement)).map(statement => statement.getText()).join('\n');
}

export function instantiate<T>(source: string, tail: string, bindings: Record<string, unknown>): T {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  });
  return Function(...Object.keys(bindings), `${outputText}\n${tail}`)(...Object.values(bindings)) as T;
}

export function frameStages(): ts.ArrayLiteralExpression {
  const statement = declaration('frameLifecycle');
  const init = ts.isVariableStatement(statement)
    && statement.declarationList.declarations.find(d => d.name.getText() === 'frameLifecycle')?.initializer;
  const options = init && ts.isCallExpression(init) && init.arguments[0];
  const stages = options && ts.isObjectLiteralExpression(options) && options.properties.find(p =>
    ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === 'stages');
  if (!stages || !ts.isPropertyAssignment(stages) || !ts.isArrayLiteralExpression(stages.initializer)) {
    throw new Error('Missing registered frame stages in main.ts');
  }
  return stages.initializer;
}
