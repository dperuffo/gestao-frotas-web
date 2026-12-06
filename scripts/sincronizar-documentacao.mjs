// Copia os dois documentos HTML (Arquitetura FNI e Documentação FNI) da pasta
// Benchmark para dentro do app, como módulos TypeScript (mesmo padrão de
// src/app/_landing/legal/*.ts — o conteúdo vai junto no build, sem depender
// de arquivo em disco no servidor). Uso:
//   node scripts/sincronizar-documentacao.mjs "/Volumes/Daniel_Externo/Projetos/Benchmark"
// Ajustes aplicados na cópia (o original em Benchmark não muda):
//  - Mermaid vem de /vendor/mermaid.min.js (hospedado aqui; a CSP do site não
//    libera cdnjs).
//  - A referência ao arquivo "Arquitetura FNI.html" vira link para a rota.
//
// Desde 06/12/2026 gera também a DOCUMENTAÇÃO DE USO (src/app/_docs/uso.ts),
// servida em /documentacao/uso para clientes (gestor, analista) e postos
// (gestor, colaborador, caixa). É um recorte da Documentação funcional SEM o
// conteúdo interno: rotas internas, RPCs, Edge Functions, rotinas agendadas,
// integrações internas, assinaturas (Stripe), segredos de autenticação
// internos, avisos técnicos e pendências. Cada corte procura marcadores
// exatos: se algum sumir numa edição futura do HTML, o script PARA com erro,
// em vez de publicar conteúdo interno sem perceber.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const pasta = process.argv[2];
if (!pasta) {
  console.error('Informe a pasta Benchmark: node scripts/sincronizar-documentacao.mjs "<pasta>"');
  process.exit(1);
}

function ajustesComuns(html) {
  html = html.replace(
    /https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/mermaid\/[\d.]+\/mermaid\.min\.js/g,
    "/vendor/mermaid.min.js"
  );
  return html.replace(
    "<code>Arquitetura FNI.html</code>",
    '<a href="/documentacao/arquitetura"><code>Arquitetura FNI</code></a>'
  );
}

function gravar(destino, html) {
  const conteudo =
    "// GERADO por scripts/sincronizar-documentacao.mjs — não editar à mão.\n" +
    `export const HTML: string = ${JSON.stringify(html)};\n`;
  writeFileSync(destino, conteudo);
  console.log(`${destino}: ${(html.length / 1024).toFixed(0)} KB`);
}

// ---------- Documentação de uso (cliente e posto) ----------

function exigir(html, trecho, rotulo) {
  if (!html.includes(trecho)) {
    throw new Error(`Documentação de uso: marcador não encontrado (${rotulo}). Ajuste o script antes de publicar.`);
  }
}

// Remove do primeiro "inicio" até logo antes de "fim" (fim fica).
function cortarAte(html, inicio, fim, rotulo) {
  const i = html.indexOf(inicio);
  const j = html.indexOf(fim, i + 1);
  if (i < 0 || j < 0) throw new Error(`Documentação de uso: trecho não encontrado (${rotulo}).`);
  return html.slice(0, i) + html.slice(j);
}

// Remove um bloco que começa em "inicio" e termina no primeiro "terminador" depois dele (inclusive).
function cortarBloco(html, inicio, terminador, rotulo) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error(`Documentação de uso: trecho não encontrado (${rotulo}).`);
  const j = html.indexOf(terminador, i);
  if (j < 0) throw new Error(`Documentação de uso: fim do trecho não encontrado (${rotulo}).`);
  return html.slice(0, i) + html.slice(j + terminador.length);
}

function trocar(html, de, para, rotulo) {
  exigir(html, de, rotulo);
  return html.replace(de, para);
}

function gerarUso(funcional) {
  let h = funcional;

  // Título e apresentação
  h = trocar(h, "<title>", "<title>Uso — ", "título");
  h = trocar(h, "FNI — Documentação funcional e de APIs</h1>", "FNI — Documentação de uso</h1>", "h1");
  h = h.replace(
    /<p class="mut">Gerada em[\s\S]*?<\/p>/,
    '<p class="mut">Como funcionam o painel web, o PDV, os aplicativos e a API de integração da FNI, para clientes e postos.</p>'
  );
  h = h.replace(
    /<div class="card toc"><b>Como ler<\/b>[\s\S]*?<\/div>/,
    '<div class="card toc"><b>Como ler</b><br>A Parte 1 explica o que cada funcionalidade faz, para quem, e desenha o fluxo. A Parte 2 descreve a API de integração, usada com a chave de API que a sua empresa gera em Integrações.</div>'
  );

  // Índice lateral: tira os links das seções removidas
  for (const ancora of ["web-assin", "api-int", "api-rpc", "rpc-pdv", "rpc-base", "api-edge", "api-cron", "api-terc"]) {
    h = h.replace(new RegExp(`<a[^>]*href="#${ancora}"[^>]*>[^<]*</a>\\n?`), "");
  }
  h = h.replace('<a href="#glossario">13. Glossário e pendências</a>', '<a href="#glossario">Glossário</a>');

  // Detalhes de implementação em seções que ficam
  h = h.replace(
    /Fala só com o Supabase por RPCs <code>SECURITY DEFINER<\/code>:.*?<\/code>\./,
    "Cada operação confere se o usuário pertence ao posto antes de executar."
  );
  h = trocar(h, "participant DB as Supabase (service role)", "participant DB as FNI (banco)", "diagrama da chave de API");

  // Avisos técnicos internos
  h = cortarBloco(h, '<div class="note">Permissões ficam em <code>permissoes_perfil', "</div>", "aviso de permissões");
  h = cortarBloco(h, '<div class="note">Horários do pg_cron estão em UTC', "</div>", "aviso do pg_cron");

  // 3.9 Assinaturas e cobrança (Stripe, Edge Functions)
  h = cortarAte(h, '<h3 id="web-assin">', '<h3 id="web-outros">', "3.9 assinaturas");
  // Linha "Administração" do resumo de módulos (só time FNI)
  h = cortarBloco(h, "<tr><td>Administração</td>", "</tr>\n", "linha Administração");

  // 6. Autenticação: só sobra a chave de API
  for (const [inicio, rotulo] of [
    ["<tr><td>Sessão Supabase (JWT)</td>", "sessão"],
    ["<tr><td><code>CRON_SECRET</code></td>", "cron"],
    ["<tr><td>Segredo de webhook</td>", "webhook"],
    ["<tr><td>Segredo na URL</td>", "uptime"],
  ]) {
    h = cortarBloco(h, inicio, "</tr>\n", `autenticação: ${rotulo}`);
  }
  h = trocar(
    h,
    "<p>Existem cinco mecanismos de autenticação, conforme quem chama:</p>",
    "<p>A integração com a FNI usa uma chave de API gerada pela sua empresa em Integrações:</p>",
    "texto de autenticação"
  );

  // 8 a 12: rotas internas, RPCs, Edge Functions, rotinas agendadas, integrações internas
  h = cortarAte(h, '<h2 id="api-int">', '<h2 id="glossario">', "seções 8 a 12");

  // 13: só o glossário (sem pendências nem histórico)
  h = trocar(h, "13. Glossário e pendências</h2>", "Glossário</h2>", "título do glossário");
  h = cortarAte(h, "<h4>Pendências conhecidas", "</main>", "pendências");

  // Rede de segurança: nada disto pode sobrar na versão de uso
  for (const proibido of [
    "CRON_SECRET",
    "seguranca_revogacoes_anon",
    "SECURITY DEFINER",
    'id="api-rpc"',
    'id="api-cron"',
    'id="api-edge"',
    "Pendências conhecidas",
    "service role",
  ]) {
    if (h.includes(proibido)) {
      throw new Error(`Documentação de uso ainda contém conteúdo interno: "${proibido}". Ajuste o script antes de publicar.`);
    }
  }
  return h;
}

// ---------- Execução ----------

const arquitetura = ajustesComuns(readFileSync(join(pasta, "Arquitetura FNI.html"), "utf8"));
const funcional = ajustesComuns(readFileSync(join(pasta, "Documentação FNI.html"), "utf8"));

gravar("src/app/_docs/arquitetura.ts", arquitetura);
gravar("src/app/_docs/funcional.ts", funcional);
gravar("src/app/_docs/uso.ts", gerarUso(funcional));
