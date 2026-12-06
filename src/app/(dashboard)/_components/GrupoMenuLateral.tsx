import type { LucideIcon } from "lucide-react";
import { BotaoFavoritoMenu } from "./BotaoFavoritoMenu";
import { GrupoRetratil } from "./GrupoRetratil";
import { ItemMenuAtivo } from "./ItemMenuAtivo";
import { BadgeMenu } from "./ProvedorBadgesMenu";

// Fase reorganizacao-menu (04/08/2026, pedido do Daniel: "Fazer uma sugestao
// de reorganizacao do menu" / "Organizacao de temas iguais" — a seção
// Operação tinha crescido, fase após fase, até virar uma lista só de 33
// itens sem nenhuma subdivisão, bem mais desbalanceada que Cadastros (9) e a
// antiga Gestão (11); "Acho que esta bastante confuso para o usuario") —
// componente único que renderiza QUALQUER grupo temático do menu lateral
// (cliente ou posto), extraído do bloco que antes era copiado quase
// idêntico pra cada seção (Gestão/Cadastros/Operação) dentro de
// layout.tsx. Badges por item viram um lookup (`badges[item.href]`) em vez
// de um `item.href === "/x" && contagem > 0` por seção — motivo real: com
// 10 grupos novos, repetir esses condicionais em cada um teria multiplicado
// o mesmo bug-prone copy/paste que já existia (achado ao revisar o arquivo
// antes desta fase: o badge de `/antifraude` em menuOperacao já era código
// morto, porque a rota saiu do menu faz tempo e ninguém tinha limpado).
// Fase Ícones-Padrão-Menu (04/08/2026, pedido do Daniel: "adotar o mesmo
// padrão de ícone" pra Central de Ajuda e Assistente FNI) — a "Assistente
// FNI" costumava usar a logo da marca (`logo: true`, campo removido aqui)
// em vez de um ícone lucide-react como todo o resto do menu; padronizado
// pra `icon: Bot` como qualquer outro item.
//
// Fase Design-System-Corporate-Blue (26/08/2026) — design.md: "Navigation:
// ... Active item: accent color indicator. Font weight 500 when active."
// Este componente continua Server Component de propósito (não "use
// client"): ele é quem renderiza `<item.icon />`, e isso só é seguro
// server-side. O destaque de rota ativa (que exige usePathname, só
// disponível em Client Component) fica isolado em ItemMenuAtivo.tsx — um
// componente-folha que recebe apenas primitivos + o ícone/label já
// renderizados (children), nunca a função do ícone em si. Ver o comentário
// em ItemMenuAtivo.tsx pra o bug de produção que essa separação corrige.
// `externo`: rota que NÃO é uma página do dashboard (ex.: /documentacao, um Route
// Handler que devolve HTML próprio, fora do layout). Renderiza <a> comum numa
// nova aba, em vez de <Link>, para o Next não tentar navegação/prefetch de
// Server Component nessa rota.
export type ItemMenuLateral = { href: string; label: string; icon?: LucideIcon; externo?: boolean };

export function GrupoMenuLateral({
  titulo,
  itens,
  badges,
  tourPorHref,
  dataTourTitulo,
  favoritos,
  primeiro = false,
}: {
  titulo: string;
  itens: ItemMenuLateral[];
  badges?: Record<string, number>;
  tourPorHref?: Record<string, string>;
  dataTourTitulo?: string;
  // Fase reorganizacao-menu — o cabeçalho do primeiro grupo de cada menu
  // (Visão Geral) não tem a margem superior que separa os demais entre si
  // (mesmo espaçamento que "Gestão" já tinha antes de virar vários grupos).
  // Passado explicitamente em vez de detectar via CSS `:first-child` porque
  // o grupo "Roteirização e Abastecimento" precisa ficar dentro de um
  // `<div data-tour="menu-operacao">` (ver layout.tsx) — o que o tornaria o
  // "primeiro filho" desse `<div>` sem realmente ser o primeiro grupo do
  // menu, quebrando a detecção via CSS.
  primeiro?: boolean;
  // Fase Acesso-Rápido-Favoritos (04/08/2026, pedido do Daniel: "mecanismo
  // de acesso rápido... favoritos... usar inteligência artificial pra
  // posicionar as abas mais utilizadas") — hrefs atualmente no acesso
  // rápido deste usuário (fixados manualmente ou sugeridos por frecência),
  // só pra desenhar a estrela cheia/vazia ao lado de cada item. Opcional
  // porque o bloco de Administração em layout.tsx é renderizado à parte
  // (sem passar por este componente) e ficou fora desta primeira rodada.
  favoritos?: Set<string>;
}) {
  if (itens.length === 0) return null;

  // 06/12/2026 (pedido do Daniel) — dentro de cada grupo, os itens aparecem em
  // ordem alfabética, nas três visões (cliente, posto e admin). A ordem é
  // aplicada aqui, na hora de desenhar, para valer para todos os grupos sem
  // depender da ordem em que cada lista foi escrita em layout.tsx.
  // localeCompare em pt-BR ignora acentos e maiúsculas ("Índice" fica junto do "I").
  // Exceção: o Dashboard fica sempre em primeiro (é a tela de entrada).
  const itensOrdenados = [...itens].sort((a, b) => {
    if (a.href === "/dashboard") return -1;
    if (b.href === "/dashboard") return 1;
    return a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" });
  });

  return (
    <GrupoRetratil
      titulo={titulo}
      hrefs={itensOrdenados.filter((i) => !i.externo).map((i) => i.href)}
      dataTourTitulo={dataTourTitulo}
      primeiro={primeiro}
    >
      <ul className="space-y-1">
        {itensOrdenados.map((item) => {
          // Só itens que o grupo recebeu no mapa de badges têm bolinha; o
          // número em si é atualizado no navegador (<ProvedorBadgesMenu>).
          const temBadge = !!badges && item.href in badges;
          return (
            <li key={item.href} className="group flex items-center gap-1">
              {item.externo ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.label}
                  className="menu-item-link glass-nav-texto flex flex-1 items-center justify-between rounded-lg px-3 py-2 text-sm transition hover:bg-slate-900/5 dark:hover:bg-white/10"
                >
                  <span className="flex items-center gap-2">
                    {item.icon && <item.icon className="glass-nav-icone h-4 w-4 shrink-0" />}
                    <span className="menu-item-label">{item.label}</span>
                  </span>
                </a>
              ) : (
              <ItemMenuAtivo
                href={item.href}
                dataTour={tourPorHref?.[item.href]}
                title={item.label}
                className="menu-item-link glass-nav-texto flex flex-1 items-center justify-between rounded-lg px-3 py-2 text-sm transition hover:bg-slate-900/5 dark:hover:bg-white/10"
                classNameAtivo="glass-nav-ativo"
              >
                <span className="flex items-center gap-2">
                  {item.icon && <item.icon className="glass-nav-icone h-4 w-4 shrink-0" />}
                  <span className="menu-item-label">{item.label}</span>
                </span>
                {temBadge && <BadgeMenu href={item.href} inicial={badges![item.href] ?? 0} />}
              </ItemMenuAtivo>
              )}
              {favoritos && (
                <span className="menu-item-extra">
                  <BotaoFavoritoMenu href={item.href} favoritadoInicial={favoritos.has(item.href)} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </GrupoRetratil>
  );
}
