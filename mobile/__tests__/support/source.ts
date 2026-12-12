/** The app's own sources, read as TypeScript, for tests that hold a rule in every file. */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = path.join(__dirname, "..", "..");

/** Every source file of the app with this ending, as a path from mobile/. */
export function sources(ending: RegExp, folders: readonly string[] = ["src", "app"]): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const name = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(name);
      else if (ending.test(name)) found.push(name);
    }
  };
  folders.forEach(walk);
  return found.sort();
}

export const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), "utf8");

export const parse = (file: string): ts.SourceFile =>
  ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

/** Where a node stands ("src/components/Box.tsx:12"), as an editor opens it. */
export const at = (node: ts.Node): string => {
  const file = node.getSourceFile();
  return `${file.fileName}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
};

/** Every node of a file that `pick` takes. */
export function all<T extends ts.Node>(file: ts.Node, pick: (n: ts.Node) => n is T): T[] {
  const found: T[] = [];
  const walk = (n: ts.Node) => {
    if (pick(n)) found.push(n);
    ts.forEachChild(n, walk);
  };
  walk(file);
  return found;
}

export type Drawn = {
  /** "View", "Animated.View", "Focusable". */
  tag: string;
  /** Written in React Native, not a component of the app's own. */
  native: boolean;
  /** Each prop's own source ("true" for a bare one). */
  props: Record<string, string>;
  where: string;
};

/** Every element a file draws, with its props as written. */
export function elements(file: string): Drawn[] {
  const source = parse(file);
  const fromReactNative = new Set(
    all(source, ts.isImportDeclaration)
      .filter((d) => (d.moduleSpecifier as ts.StringLiteral).text === "react-native")
      .flatMap((d) => {
        const named = d.importClause?.namedBindings;
        return named && ts.isNamedImports(named) ? named.elements.map((e) => e.name.text) : [];
      }),
  );
  const opens = (n: ts.Node): n is ts.JsxOpeningElement | ts.JsxSelfClosingElement =>
    ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n);
  return all(source, opens).map((n) => {
    const tag = n.tagName.getText();
    const props: Record<string, string> = {};
    for (const p of n.attributes.properties) {
      if (ts.isJsxAttribute(p)) props[p.name.getText()] = p.initializer?.getText() ?? "true";
    }
    const native = fromReactNative.has(tag) || tag.startsWith("Animated.");
    return { tag, native, props, where: at(n) };
  });
}
