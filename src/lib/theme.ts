/**
 * Chave de persistência do tema, compartilhada entre o `<ThemeScript>` (que
 * roda antes da pintura, no `<head>`) e o `<ThemeProvider>`. As duas precisam
 * concordar: se divergirem, o script pré-pintura lê um valor e o provider
 * escreve outro, e o flash de tema errado volta.
 *
 * O nome vem do protótipo ("Quiet Tech") e é mantido de propósito. O
 * `next-themes`, que usávamos antes, gravava a string crua `"dark"`; o
 * `ThemeManager` da lib grava `{"mode":…,"accent":…}` e trata JSON inválido
 * como "sem preferência". Reaproveitar a chave faz o valor antigo ser
 * sobrescrito pelo novo formato no primeiro acesso — trocar por uma chave nova
 * deixaria `qt-theme` órfão no localStorage de todo mundo, para sempre.
 *
 * Efeito colateral aceito: quem tinha o tema claro salvo volta uma única vez
 * para o padrão (`dark`) antes de a nova preferência passar a valer.
 */
export const THEME_STORAGE_KEY = "qt-theme";
