import { H2, InlineCode, Lead, P } from "@/components/article-prose";
import { Callout } from "@/components/Callout";
import { CodeBlock } from "@/components/CodeBlock";

const SAMPLE_TSX = `// app/posts/[slug]/page.tsx
import { getPost } from '@/lib/posts';
import { MDX } from '@/components/mdx';

export default async function PostPage({ params }) {
  const post = await getPost(params.slug);

  // 'use cache' marca este componente como cacheável
  // pelo runtime — nada precisa rodar no cliente.
  return (
    <article>
      <h1>{post.title}</h1>
      <MDX source={post.body} />
    </article>
  );
}`;

const SAMPLE_TS = `// lib/posts.ts
import { cache } from 'react';

export const getPost = cache(async (slug: string) => {
  const row = await db.posts.findUnique({ where: { slug } });
  if (!row) throw new Error('not found');
  return row;
});`;

export function RscMentalModelBody() {
  return (
    <>
      <Lead>
        RSC não é só &quot;renderizar no servidor&quot;. É uma fronteira nova
        entre dados, UI e cache — e a maioria dos tutoriais ainda explica como
        se fosse SSR clássico com pó mágico por cima.
      </Lead>

      <H2 id="sec-intro">Por que outro post sobre RSC?</H2>
      <P>
        Já existem dezenas de artigos sobre Server Components. Quase todos
        explicam <em>como</em> usar — poucos explicam <em>onde</em> a abstração
        realmente vive. Este post é uma tentativa de descrever o modelo mental
        que eu queria ter tido há dois anos.
      </P>
      <P>
        Eu vou partir de uma única afirmação incômoda: o nome &quot;Server
        Component&quot; é ruim. Ele te leva a pensar que o componente roda num
        servidor, quando na prática ele descreve uma{" "}
        <strong style={{ color: "var(--text)" }}>
          fronteira de serialização
        </strong>{" "}
        — não um lugar de execução.
      </P>

      <H2 id="sec-fronteira">A fronteira server/client</H2>
      <P>
        Pense num arquivo TSX como uma equação. De um lado, código que pode
        tocar o sistema de arquivos, o banco de dados, segredos. Do outro,
        código que pode tocar o DOM, eventos do navegador, refs. RSC formaliza
        essa fronteira no nível do <em>módulo</em>, não do componente.
      </P>

      <CodeBlock
        filename="app/posts/[slug]/page.tsx"
        lang="tsx"
        highlight={[7]}
      >
        {SAMPLE_TSX}
      </CodeBlock>

      <P>
        O componente acima nunca é enviado ao cliente como JavaScript. O que
        chega é o <em>resultado</em> da sua execução, serializado num formato
        chamado RSC payload. Isso é o que muda o jogo: você ganha o direito de
        importar bibliotecas pesadas (ORMs, SDKs de IA, parsers de markdown) sem
        pagar nada em bundle.
      </P>

      <Callout kind="aha">
        A pergunta certa não é &quot;isso roda no servidor ou no cliente?&quot;.
        É:{" "}
        <em>
          &quot;este módulo precisa cruzar a fronteira de serialização?&quot;
        </em>
      </Callout>

      <H2 id="sec-dados">Dados ficam onde nasceram</H2>
      <P>
        Uma das coisas mais subestimadas do RSC é como ele resolve o problema do{" "}
        <InlineCode>useEffect(fetch)</InlineCode> — aquele padrão em que você
        renderiza, faz uma chamada, mostra um spinner, e depois re-renderiza.
        Com RSC, você simplesmente lê os dados.
      </P>

      <CodeBlock filename="lib/posts.ts" lang="ts">
        {SAMPLE_TS}
      </CodeBlock>

      <P>
        <InlineCode>cache()</InlineCode> aqui é request-scoped: chamar{" "}
        <InlineCode>getPost(&apos;foo&apos;)</InlineCode> três vezes na mesma
        request faz uma query só. É o tipo de otimização que costumava precisar
        de DataLoader e um pouco de fé.
      </P>

      <H2 id="sec-cache">Cache: o componente esquecido</H2>
      <P>
        Todo mundo fala da fronteira server/client. Quase ninguém fala que o RSC
        também redefine <em>onde o cache mora</em>. Você tem agora quatro
        camadas distintas — request memoization, data cache, full-route cache,
        router cache — cada uma com seu próprio TTL e suas próprias regras de
        invalidação.
      </P>

      <Callout kind="warn">
        Se você sente que &quot;o Next está cachando coisas que eu não
        pedi&quot;, quase sempre é a <em>Full Route Cache</em>. Ela é estática
        por padrão; basta uma chamada não-determinística (cookies, headers,
        Date.now) para opt-out.
      </Callout>

      <H2 id="sec-quando">Quando NÃO usar RSC</H2>
      <P>
        RSC é uma ferramenta para apps onde o servidor tem algo a oferecer:
        dados, segredos, computação pesada. Para um dashboard que vive em cima
        de uma API JSON e precisa ser interativo em todo lugar, você vai gastar
        energia lutando contra a fronteira em vez de aproveitá-la. Use o que faz
        sentido para o seu produto, não para o seu CV.
      </P>

      <H2 id="sec-fim">Conclusão</H2>
      <P>
        React Server Components não é a próxima evolução do SSR. É uma proposta
        diferente sobre onde código JavaScript deve viver — uma que vale a pena
        entender com calma, antes de adotar com pressa.
      </P>
    </>
  );
}
