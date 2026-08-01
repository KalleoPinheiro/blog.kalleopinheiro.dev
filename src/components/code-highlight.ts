/**
 * Tokenizador de código do blog.
 *
 * O `@still-void/ui` removeu o highlighting de propósito — o `CodeBlock` da lib
 * recebe markup pronto pela prop `rendered` e não opina sobre como ele é
 * gerado. Este módulo é essa geração: o mesmo tokenizador por regex que o
 * protótipo já usava, agora isolado do componente para poder ser testado como
 * função pura e para o `CodeBlock` deixar de ser Client Component.
 *
 * A saída vai para `dangerouslySetInnerHTML`, então `escapeHtml` roda **antes**
 * de qualquer substituição: é a fronteira de segurança do componente.
 */

const KEYWORDS = [
  "import",
  "from",
  "export",
  "default",
  "const",
  "let",
  "var",
  "function",
  "return",
  "await",
  "async",
  "if",
  "else",
  "for",
  "of",
  "in",
  "new",
  "class",
  "extends",
  "interface",
  "type",
  "as",
  "use",
  "typeof",
  "true",
  "false",
  "null",
  "undefined",
];

export function escapeHtml(source: string): string {
  return source
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Um regex só, com alternativas nomeadas, percorrendo a linha crua da esquerda
 * para a direita.
 *
 * O protótipo encadeava seis `.replace()` sequenciais, e cada passe enxergava o
 * markup que os anteriores tinham acabado de emitir: como `class` está na lista
 * de palavras-chave, o passe de keywords reescrevia o `class="tok-str"` do
 * passe de strings e produzia HTML quebrado
 * (`<span <span class="tok-key">class</span>="tok-str">`) em qualquer linha com
 * string, número ou comentário — ou seja, quase todas. Consumindo cada caractere
 * uma única vez o problema deixa de existir por construção.
 *
 * A ordem das alternativas é a precedência: comentário e string primeiro (o que
 * está dentro deles não é código), depois tag JSX, palavra-chave, chamada de
 * função e número.
 */
const TOKEN_PATTERN = new RegExp(
  [
    "(?<comment>\\/\\/.*$)",
    "(?<string>'[^']*'|\"[^\"]*\"|`[^`]*`)",
    "(?<bracket><\\/?)(?<tag>[A-Za-z][\\w.]*)",
    `(?<keyword>\\b(?:${KEYWORDS.join("|")})\\b)`,
    "(?<fn>[A-Za-z_$][\\w$]*(?=\\())",
    "(?<num>\\b\\d+(?:\\.\\d+)?\\b)",
  ].join("|"),
  "g",
);

function span(kind: string, text: string): string {
  return `<span class="tok-${kind}">${escapeHtml(text)}</span>`;
}

/**
 * Marca uma linha de código com os spans `.tok-*` (cores definidas em
 * `globals.css`). Linha vazia devolve `&nbsp;` para não colapsar a altura e
 * desalinhar a numeração do gutter.
 */
export function tokenize(line: string): string {
  let out = "";
  let last = 0;

  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const groups = match.groups ?? {};
    out += escapeHtml(line.slice(last, match.index));

    if (groups.comment !== undefined) out += span("com", groups.comment);
    else if (groups.string !== undefined) out += span("str", groups.string);
    else if (groups.tag !== undefined)
      out += escapeHtml(groups.bracket ?? "") + span("tag", groups.tag);
    else if (groups.keyword !== undefined) out += span("key", groups.keyword);
    else if (groups.fn !== undefined) out += span("fn", groups.fn);
    else if (groups.num !== undefined) out += span("num", groups.num);

    last = match.index + match[0].length;
  }

  out += escapeHtml(line.slice(last));
  return out || "&nbsp;";
}
