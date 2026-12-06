export type CodeTokenKind =
  | "plain"
  | "keyword"
  | "function"
  | "link"
  | "string"
  | "constant"
  | "parameter"
  | "punctuation"
  | "comment";

export interface CodeToken {
  kind: CodeTokenKind;
  value: string;
}

export type CodeLanguage =
  | "auto"
  | "bash"
  | "sh"
  | "shell"
  | "ts"
  | "tsx"
  | "js"
  | "jsx"
  | "json"
  | "css"
  | "python"
  | "py"
  | "text"
  | "plain";

type NormalizedLanguage = "bash" | "tsx" | "json" | "css" | "python" | "text";

const SHELL_COMMANDS = new Set([
  "curl",
  "wget",
  "npm",
  "npx",
  "pnpm",
  "yarn",
  "bun",
  "node",
  "python",
  "python3",
  "pip",
  "uv",
  "git",
  "docker",
  "kubectl",
  "brew",
  "apt",
  "echo",
  "export",
  "source",
  "cd",
  "ls",
  "mkdir",
  "rm",
  "cp",
  "mv",
  "cat",
  "grep",
  "jq",
  "sed",
  "awk",
  "chmod",
  "chown",
  "ssh",
  "scp",
  "tar",
  "env",
]);

const SHELL_KEYWORDS = new Set([
  "if",
  "then",
  "else",
  "elif",
  "fi",
  "for",
  "in",
  "do",
  "done",
  "case",
  "esac",
  "while",
  "until",
  "function",
  "return",
  "exit",
  "local",
  "readonly",
  "set",
  "unset",
  "sudo",
]);

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

const JS_KEYWORDS = new Set([
  "import",
  "export",
  "from",
  "as",
  "default",
  "const",
  "let",
  "var",
  "function",
  "return",
  "async",
  "await",
  "if",
  "else",
  "switch",
  "case",
  "break",
  "continue",
  "for",
  "of",
  "in",
  "while",
  "do",
  "try",
  "catch",
  "finally",
  "throw",
  "new",
  "typeof",
  "instanceof",
  "void",
  "delete",
  "yield",
  "class",
  "extends",
  "implements",
  "interface",
  "type",
  "enum",
  "readonly",
  "public",
  "private",
  "protected",
  "satisfies",
  "keyof",
  "infer",
  "declare",
  "namespace",
]);

const JS_CONSTANTS = new Set([
  "true",
  "false",
  "null",
  "undefined",
  "NaN",
  "Infinity",
  "this",
  "super",
]);

const PY_KEYWORDS = new Set([
  "def",
  "class",
  "import",
  "from",
  "as",
  "return",
  "if",
  "elif",
  "else",
  "for",
  "in",
  "while",
  "break",
  "continue",
  "pass",
  "with",
  "try",
  "except",
  "finally",
  "raise",
  "assert",
  "async",
  "await",
  "yield",
  "lambda",
  "and",
  "or",
  "not",
  "is",
  "global",
  "nonlocal",
  "del",
  "match",
  "case",
]);

const PY_CONSTANTS = new Set(["True", "False", "None", "self", "cls"]);

export function detectCodeLanguage(code: string): NormalizedLanguage {
  const trimmed = code.trim();
  if (!trimmed) return "text";

  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      if (/^\{\s*"[^"]+"\s*:/.test(trimmed)) return "json";
    }
  }

  if (
    /^#!\s*\/.*\b(?:bash|sh|zsh)\b/.test(trimmed) ||
    /^(?:\$\s+)?(?:curl|wget|npm|npx|pnpm|yarn|bun|pip|uv|git|docker|brew|apt|export|echo|cd|mkdir|chmod|ssh)\b/m.test(
      trimmed,
    )
  ) {
    return "bash";
  }

  if (
    /(?:^|\n)\s*(?:def\s+[A-Za-z_]\w*\s*\(|from\s+[A-Za-z_][\w.]*\s+import\s+|@[A-Za-z_][\w.]*\s*\n\s*(?:async\s+)?def\s+)/.test(
      trimmed,
    )
  ) {
    return "python";
  }

  if (
    /(?:^|\n)\s*(?:import\s+[\s\S]*?\s+from\s+["']|export\s+(?:default|const|let|function|class|type|interface)\b|(?:const|let|var|function|interface|type)\s+[A-Za-z_$][\w$]*\s*[=(:<{])/.test(
      trimmed,
    ) ||
    /^<[A-Za-z][\w.-]*(?:\s|>|\/)/.test(trimmed)
  ) {
    return "tsx";
  }

  if (
    /(?:^|\n)\s*(?:@(?:import|media|keyframes|layer|container|supports)\b|:root\s*\{|\.[A-Za-z_][\w-]*\s*\{)/.test(
      trimmed,
    )
  ) {
    return "css";
  }

  return "text";
}

function normalizeLanguage(
  language: CodeLanguage,
  code: string,
): NormalizedLanguage {
  switch (language) {
    case "auto":
      return detectCodeLanguage(code);
    case "bash":
    case "sh":
    case "shell":
      return "bash";
    case "ts":
    case "tsx":
    case "js":
    case "jsx":
      return "tsx";
    case "json":
      return "json";
    case "css":
      return "css";
    case "python":
    case "py":
      return "python";
    case "text":
    case "plain":
      return "text";
  }
}

function mergeTokens(raw: CodeToken[]): CodeToken[] {
  if (raw.length <= 1) return raw;
  const merged: CodeToken[] = [];
  for (const token of raw) {
    if (!token.value) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === token.kind) {
      prev.value += token.value;
    } else {
      merged.push({ kind: token.kind, value: token.value });
    }
  }
  return merged;
}

function pushDoubleQuotedWithVars(out: CodeToken[], text: string) {
  const varRe = /\$(?:\{[A-Za-z_]\w*\}|[A-Za-z_]\w*|\d+)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = varRe.exec(text)) !== null) {
    if (match.index > last) {
      out.push({ kind: "string", value: text.slice(last, match.index) });
    }
    out.push({ kind: "constant", value: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    out.push({ kind: "string", value: text.slice(last) });
  }
}

function readQuoted(code: string, start: number, quote: string): number {
  let i = start + quote.length;
  while (i < code.length) {
    if (code[i] === "\\" && quote.length === 1) {
      i += 2;
      continue;
    }
    if (code.startsWith(quote, i)) {
      return i + quote.length;
    }
    i += 1;
  }
  return code.length;
}

function tokenizeBash(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  let i = 0;
  let expectCommand = true;

  while (i < code.length) {
    const rest = code.slice(i);

    const ws = /^\s+/.exec(rest);
    if (ws) {
      out.push({ kind: "plain", value: ws[0] });
      if (ws[0].includes("\n")) {
        const prevNonSpace = code.slice(0, i).trimEnd();
        if (!prevNonSpace.endsWith("\\")) expectCommand = true;
      }
      i += ws[0].length;
      continue;
    }

    if (
      code[i] === "\u0023" &&
      (i === 0 || /[\s;|&(]/.test(code[i - 1] ?? ""))
    ) {
      const end = code.indexOf("\n", i);
      const sliceEnd = end === -1 ? code.length : end;
      out.push({ kind: "comment", value: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    if (code[i] === '"') {
      const end = readQuoted(code, i, '"');
      pushDoubleQuotedWithVars(out, code.slice(i, end));
      expectCommand = false;
      i = end;
      continue;
    }

    if (code[i] === "'") {
      const end = readQuoted(code, i, "'");
      out.push({ kind: "string", value: code.slice(i, end) });
      expectCommand = false;
      i = end;
      continue;
    }

    const envAssign = /^[A-Za-z_]\w*(?==)/.exec(rest);
    if (envAssign && expectCommand) {
      out.push({ kind: "parameter", value: envAssign[0] });
      out.push({ kind: "punctuation", value: "=" });
      i += envAssign[0].length + 1;
      continue;
    }

    const variable = /^\$(?:\{[^}\n]+\}|[A-Za-z_]\w*|[0-9?*@!$-])/.exec(rest);
    if (variable) {
      out.push({ kind: "constant", value: variable[0] });
      expectCommand = false;
      i += variable[0].length;
      continue;
    }

    const url = /^https?:\/\/[^\s"'\\]+/.exec(rest);
    if (url) {
      out.push({ kind: "link", value: url[0] });
      expectCommand = false;
      i += url[0].length;
      continue;
    }

    const flag = /^--?[A-Za-z0-9][\w-]*/.exec(rest);
    if (flag && (i === 0 || /\s/.test(code[i - 1] ?? ""))) {
      out.push({ kind: "keyword", value: flag[0] });
      expectCommand = false;
      i += flag[0].length;
      if (code[i] === "=") {
        out.push({ kind: "punctuation", value: "=" });
        i += 1;
      }
      continue;
    }

    const op = /^(?:&&|\|\||>>|<<|[|;&<>()\\])/.exec(rest);
    if (op) {
      out.push({ kind: "punctuation", value: op[0] });
      if (op[0] !== "\\" && op[0] !== ">" && op[0] !== ">>" && op[0] !== "<") {
        expectCommand = true;
      }
      i += op[0].length;
      continue;
    }

    const num = /^-?\d+(?:\.\d+)?\b/.exec(rest);
    if (num && (i === 0 || /[\s=(,:]/.test(code[i - 1] ?? ""))) {
      out.push({ kind: "constant", value: num[0] });
      expectCommand = false;
      i += num[0].length;
      continue;
    }

    const word = /^[A-Za-z0-9_./:-]+/.exec(rest);
    if (word) {
      const text = word[0];
      let kind: CodeTokenKind = "plain";
      if (SHELL_KEYWORDS.has(text)) {
        kind = "keyword";
        expectCommand = text !== "fi" && text !== "done" && text !== "esac";
      } else if (expectCommand || SHELL_COMMANDS.has(text)) {
        kind = "function";
        expectCommand = text === "sudo" || text === "npx" || text === "env";
      } else if (HTTP_METHODS.has(text) || /^(?:true|false)$/.test(text)) {
        kind = "constant";
      }
      out.push({ kind, value: text });
      i += text.length;
      continue;
    }

    out.push({ kind: "plain", value: code[i]! });
    i += 1;
  }

  return mergeTokens(out);
}

function tokenizeJson(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  let i = 0;

  while (i < code.length) {
    const rest = code.slice(i);
    const ws = /^\s+/.exec(rest);
    if (ws) {
      out.push({ kind: "plain", value: ws[0] });
      i += ws[0].length;
      continue;
    }

    if (code[i] === '"') {
      const end = readQuoted(code, i, '"');
      const value = code.slice(i, end);
      const isKey = /^\s*:/.test(code.slice(end));
      out.push({ kind: isKey ? "function" : "string", value });
      i = end;
      continue;
    }

    const num = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(rest);
    if (num) {
      out.push({ kind: "constant", value: num[0] });
      i += num[0].length;
      continue;
    }

    const lit = /^(?:true|false|null)\b/.exec(rest);
    if (lit) {
      out.push({ kind: "constant", value: lit[0] });
      i += lit[0].length;
      continue;
    }

    if (/^[{}[\]:,]/.test(rest)) {
      out.push({ kind: "punctuation", value: code[i]! });
      i += 1;
      continue;
    }

    out.push({ kind: "plain", value: code[i]! });
    i += 1;
  }

  return mergeTokens(out);
}

function tokenizeTsx(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  let i = 0;
  let inJsxTag = false;

  while (i < code.length) {
    const rest = code.slice(i);

    const ws = /^\s+/.exec(rest);
    if (ws) {
      out.push({ kind: "plain", value: ws[0] });
      i += ws[0].length;
      continue;
    }

    if (rest.startsWith("//")) {
      const end = code.indexOf("\n", i);
      const sliceEnd = end === -1 ? code.length : end;
      out.push({ kind: "comment", value: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    if (rest.startsWith("/*")) {
      const end = code.indexOf("*/", i + 2);
      const sliceEnd = end === -1 ? code.length : end + 2;
      out.push({ kind: "comment", value: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    if (code[i] === '"' || code[i] === "'" || code[i] === "`") {
      const end = readQuoted(code, i, code[i]!);
      out.push({ kind: "string", value: code.slice(i, end) });
      i = end;
      continue;
    }

    const jsxTag = /^(<\/?)([A-Za-z][\w.-]*)/.exec(rest);
    if (jsxTag) {
      const [, open, tagName] = jsxTag;
      out.push({ kind: "punctuation", value: open! });
      const isComponent = /^[A-Z]/.test(tagName!);
      out.push({
        kind: isComponent ? "function" : "keyword",
        value: tagName!,
      });
      inJsxTag = open === "<";
      i += jsxTag[0].length;
      continue;
    }

    if (inJsxTag && rest.startsWith("/>")) {
      out.push({ kind: "punctuation", value: "/>" });
      inJsxTag = false;
      i += 2;
      continue;
    }

    if (inJsxTag && code[i] === ">") {
      out.push({ kind: "punctuation", value: ">" });
      inJsxTag = false;
      i += 1;
      continue;
    }

    if (inJsxTag) {
      const attr = /^[A-Za-z_:][\w:.-]*(?=\s*=|\s|\/?>)/.exec(rest);
      if (attr) {
        out.push({ kind: "parameter", value: attr[0] });
        i += attr[0].length;
        continue;
      }
    }

    const decorator = /^@[A-Za-z_$][\w$.]*/.exec(rest);
    if (decorator) {
      out.push({ kind: "function", value: decorator[0] });
      i += decorator[0].length;
      continue;
    }

    const num =
      /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)n?\b/.exec(
        rest,
      );
    if (num) {
      out.push({ kind: "constant", value: num[0] });
      i += num[0].length;
      continue;
    }

    const ident = /^[A-Za-z_$][\w$]*/.exec(rest);
    if (ident) {
      const name = ident[0];
      const after = code.slice(i + name.length);
      let kind: CodeTokenKind = "plain";
      if (JS_KEYWORDS.has(name)) {
        kind = "keyword";
      } else if (JS_CONSTANTS.has(name) || /^[A-Z][A-Z0-9_]{2,}$/.test(name)) {
        kind = "constant";
      } else if (/^\s*\(/.test(after) || /^[A-Z]/.test(name)) {
        kind = "function";
      } else if (/^\s*:/.test(after)) {
        kind = "parameter";
      }
      out.push({ kind, value: name });
      i += name.length;
      continue;
    }

    const punct =
      /^(?:=>|\.\.\.|===|!==|==|!=|<=|>=|&&|\|\||\?\?|[{}()[\].,:;?+\-*/%&|^!~=<>])/.exec(
        rest,
      );
    if (punct) {
      out.push({ kind: "punctuation", value: punct[0] });
      i += punct[0].length;
      continue;
    }

    out.push({ kind: "plain", value: code[i]! });
    i += 1;
  }

  return mergeTokens(out);
}

function tokenizePython(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  let i = 0;

  while (i < code.length) {
    const rest = code.slice(i);

    const ws = /^\s+/.exec(rest);
    if (ws) {
      out.push({ kind: "plain", value: ws[0] });
      i += ws[0].length;
      continue;
    }

    if (code[i] === "\u0023") {
      const end = code.indexOf("\n", i);
      const sliceEnd = end === -1 ? code.length : end;
      out.push({ kind: "comment", value: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    const strPrefix = /^(?:[rRfFbBuU]{1,2})?(?:"""|'''|"|')/.exec(rest);
    if (strPrefix) {
      const quote = strPrefix[0].endsWith('"""')
        ? '"""'
        : strPrefix[0].endsWith("'''")
          ? "'''"
          : strPrefix[0].slice(-1);
      const prefixLen = strPrefix[0].length - quote.length;
      const end = readQuoted(code, i + prefixLen, quote);
      out.push({ kind: "string", value: code.slice(i, end) });
      i = end;
      continue;
    }

    const decorator = /^@[A-Za-z_][\w.]*/.exec(rest);
    if (decorator) {
      out.push({ kind: "function", value: decorator[0] });
      i += decorator[0].length;
      continue;
    }

    const num = /^\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?\b/.exec(rest);
    if (num) {
      out.push({ kind: "constant", value: num[0] });
      i += num[0].length;
      continue;
    }

    const ident = /^[A-Za-z_]\w*/.exec(rest);
    if (ident) {
      const name = ident[0];
      const after = code.slice(i + name.length);
      let kind: CodeTokenKind = "plain";
      if (PY_KEYWORDS.has(name)) {
        kind = "keyword";
      } else if (PY_CONSTANTS.has(name) || /^[A-Z][A-Z0-9_]{2,}$/.test(name)) {
        kind = "constant";
      } else if (/^\s*\(/.test(after) || /^[A-Z]/.test(name)) {
        kind = "function";
      } else if (/^\s*=(?!=)/.test(after)) {
        kind = "parameter";
      }
      out.push({ kind, value: name });
      i += name.length;
      continue;
    }

    const punct =
      /^(?:->|==|!=|<=|>=|\*\*|\/\/|[{}()[\].,:;+\-*/%&|^~=<>])/.exec(rest);
    if (punct) {
      out.push({ kind: "punctuation", value: punct[0] });
      i += punct[0].length;
      continue;
    }

    out.push({ kind: "plain", value: code[i]! });
    i += 1;
  }

  return mergeTokens(out);
}

function tokenizeCss(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  let i = 0;
  let depth = 0;

  while (i < code.length) {
    const rest = code.slice(i);

    const ws = /^\s+/.exec(rest);
    if (ws) {
      out.push({ kind: "plain", value: ws[0] });
      i += ws[0].length;
      continue;
    }

    if (rest.startsWith("/*")) {
      const end = code.indexOf("*/", i + 2);
      const sliceEnd = end === -1 ? code.length : end + 2;
      out.push({ kind: "comment", value: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    if (code[i] === '"' || code[i] === "'") {
      const end = readQuoted(code, i, code[i]!);
      out.push({ kind: "string", value: code.slice(i, end) });
      i = end;
      continue;
    }

    const atRule = /^@[A-Za-z-]+/.exec(rest);
    if (atRule) {
      out.push({ kind: "keyword", value: atRule[0] });
      i += atRule[0].length;
      continue;
    }

    const customProp = /^--[A-Za-z0-9_-]+/.exec(rest);
    if (customProp) {
      out.push({ kind: "constant", value: customProp[0] });
      i += customProp[0].length;
      continue;
    }

    if (depth > 0) {
      const prop = /^[A-Za-z-]+(?=\s*:)/.exec(rest);
      if (prop) {
        out.push({ kind: "function", value: prop[0] });
        i += prop[0].length;
        continue;
      }
    }

    const numUnit =
      /^-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|vh|vw|%|s|ms|deg|fr)?/.exec(rest);
    if (numUnit && /\d/.test(numUnit[0])) {
      out.push({ kind: "constant", value: numUnit[0] });
      i += numUnit[0].length;
      continue;
    }

    const fn = /^[A-Za-z_-][\w-]*(?=\()/.exec(rest);
    if (fn) {
      out.push({ kind: "function", value: fn[0] });
      i += fn[0].length;
      continue;
    }

    const sel = /^(?:\.[A-Za-z_][\w-]*|::?[A-Za-z-]+)/.exec(rest);
    if (sel && depth === 0) {
      out.push({ kind: "keyword", value: sel[0] });
      i += sel[0].length;
      continue;
    }

    if (code[i] === "{") {
      depth += 1;
      out.push({ kind: "punctuation", value: "{" });
      i += 1;
      continue;
    }

    if (code[i] === "}") {
      depth = Math.max(0, depth - 1);
      out.push({ kind: "punctuation", value: "}" });
      i += 1;
      continue;
    }

    if (/^[():;,>+~*]/.test(rest)) {
      out.push({ kind: "punctuation", value: code[i]! });
      i += 1;
      continue;
    }

    const word = /^[A-Za-z0-9_-]+/.exec(rest);
    if (word) {
      out.push({
        kind: depth === 0 ? "function" : "string",
        value: word[0],
      });
      i += word[0].length;
      continue;
    }

    out.push({ kind: "plain", value: code[i]! });
    i += 1;
  }

  return mergeTokens(out);
}

export function tokenizeCode(
  code: string,
  language: CodeLanguage = "auto",
): { language: NormalizedLanguage; tokens: CodeToken[] } {
  const resolved = normalizeLanguage(language, code);
  switch (resolved) {
    case "bash":
      return { language: resolved, tokens: tokenizeBash(code) };
    case "json":
      return { language: resolved, tokens: tokenizeJson(code) };
    case "tsx":
      return { language: resolved, tokens: tokenizeTsx(code) };
    case "python":
      return { language: resolved, tokens: tokenizePython(code) };
    case "css":
      return { language: resolved, tokens: tokenizeCss(code) };
    case "text":
      return { language: "text", tokens: [{ kind: "plain", value: code }] };
  }
}
