/**
 * Public site identity. The canonical URL lives here and nowhere else — the
 * build does not read environment variables.
 */
export const site = {
  name: "blog.kalleopinheiro.dev",
  url: "https://blog.kalleopinheiro.dev",
  description:
    "Notas sobre engenharia, IA e os atalhos que quase funcionam — React, TypeScript, LLMs e arquitetura de sistemas.",
  author: "Kalleo Pinheiro",
  authorHandle: "@kalleopinheiro",
  authorBio:
    "Eng. de software em São Paulo. Tópicos favoritos: sistemas, IA e linguagens.",
  locale: "pt-BR",
  social: {
    github: "https://github.com/KalleoPinheiro",
    linkedin: "https://www.linkedin.com/in/kalleopinheiro/",
  },
} as const;
