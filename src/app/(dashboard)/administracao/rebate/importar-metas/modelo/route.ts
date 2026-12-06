import { gerarXlsxModelo } from "@/lib/xlsx";

// Modelo da planilha de metas de rebate (ver ../actions.ts). Uma linha por
// meta. "periodo" é o mês (1-12) nas mensais, o trimestre (1-4) nas
// trimestrais e fica vazio nas anuais. Informe meta_litros, meta_reais ou as duas.
export async function GET() {
  const cabecalho = ["cnpj_cliente", "contrato", "periodicidade", "ano", "periodo", "meta_litros", "meta_reais"];
  const linhas = [
    ["12.345.678/0001-90", "Rebate Diesel 2027", "mensal", 2027, 1, 5000, ""],
    ["12.345.678/0001-90", "Rebate Diesel 2027", "trimestral", 2027, 1, 20000, ""],
    ["12.345.678/0001-90", "Rebate Diesel 2027", "anual", 2027, "", 80000, 480000],
  ];
  return new Response(gerarXlsxModelo(cabecalho, linhas, "Metas"), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modelo_metas_rebate.xlsx"',
    },
  });
}
