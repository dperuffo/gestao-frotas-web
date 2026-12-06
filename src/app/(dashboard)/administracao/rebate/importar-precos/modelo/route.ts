import { gerarXlsxModelo } from "@/lib/xlsx";

// Modelo da planilha de preço bomba/líquido por abastecimento (ver ../actions.ts).
// "abastecimento" aceita o id interno ou o código de autorização do provedor.
// desconto_origem é opcional: pista, negociado ou campanha.
export async function GET() {
  const cabecalho = ["provedor", "abastecimento", "preco_bomba", "preco_liquido", "desconto_origem"];
  const linhas = [
    ["profrotas", "150232", "6,29", "5,98", "negociado"],
    ["TicketLog", "100", "6,49", "", ""],
  ];
  return new Response(gerarXlsxModelo(cabecalho, linhas, "Precos"), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modelo_preco_bomba_liquido.xlsx"',
    },
  });
}
