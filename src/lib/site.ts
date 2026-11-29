/**
 * Public site identity. The canonical URL lives here and nowhere else — the
 * build does not read environment variables.
 */
export const site = {
  name: "blog.kalleopinheiro.com.br",
  url: "https://blog.kalleopinheiro.com.br",
  description:
    "Notas sobre engenharia, IA e os atalhos que quase funcionam — React, TypeScript, LLMs e arquitetura de sistemas.",
  author: "Kalleo Pinheiro",
  authorHandle: "@kalleopinheiro",
  authorBio:
    "Eng. de software em Uberlândia. Tópicos favoritos: sistemas, IA e linguagens.",
  location: "Uberlândia",
  locale: "pt-BR",
  social: {
    github: "https://github.com/KalleoPinheiro",
    linkedin: "https://www.linkedin.com/in/kalleopinheiro/",
  },
} as const;
