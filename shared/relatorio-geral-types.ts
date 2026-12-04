/**
 * Contrato de GET /api/relatorios-gerais/:id/dados.
 *
 * O relatório geral junta várias usinas num mês só. Os totais contam apenas as
 * faturas incluídas; as excluídas continuam na lista (com incluida = false) para
 * poderem ser marcadas de volta.
 */

export interface RelatorioGeralTotais {
  /** Soma de valorComDesconto: o que entrou na conta. */
  receita: number;
  /** Soma de valorTotal: o que foi pago à Equatorial. */
  pagoEquatorial: number;
  /** Soma do lucro das faturas (antes das despesas). */
  lucroBruto: number;
  /** Receitas extras menos despesas (do relatório geral e, se ligado, das usinas). */
  ajustes: number;
  lucroLiquido: number;
  economiaClientes: number;
  kwhGerado: number;
  kwhPrevisto: number;
  /** Soma de consumoScee: energia compensada nas contas dos clientes. */
  kwhCompensado: number;
  /** Soma do saldo de créditos (kWh) que ficou na conta de cada cliente. */
  saldoKwh: number;
  faturasIncluidas: number;
  faturasTotal: number;
  clientes: number;
}

export interface RelatorioGeralUsina {
  id: string;
  nome: string;
  unidadeConsumidora: string;
  potenciaKwp: number;
  kwhPrevisto: number;
  /** null quando a geração do mês não foi lançada. */
  kwhGerado: number | null;
  percentualPrevisto: number | null;
  receita: number;
  pagoEquatorial: number;
  lucro: number;
  ajustes: number;
  lucroLiquido: number;
  clientesAtivos: number;
  faturasIncluidas: number;
  faturasTotal: number;
  /** Clientes ativos da usina sem fatura no mês. */
  clientesSemFatura: string[];
}

export interface RelatorioGeralCliente {
  faturaId: string;
  clienteId: string;
  nome: string;
  numeroContrato: string | null;
  unidadeConsumidora: string | null;
  usinaId: string;
  usinaNome: string;
  /** Desconto do cliente em %. */
  desconto: number;
  isPagante: boolean;
  consumoKwh: number;
  saldoKwh: number;
  /** Preço do kWh lido na fatura (R$). */
  precoKwh: number | null;
  receita: number;
  pagoEquatorial: number;
  lucro: number;
  economia: number;
  status: string;
  incluida: boolean;
  /** Como a fatura está no relatório da própria usina. */
  incluidaNaUsina: boolean;
  /** true quando a escolha foi feita neste relatório (não segue a usina). */
  escolhaPropria: boolean;
}

export interface RelatorioGeralAjuste {
  id: string;
  label: string;
  /** "geral" para os itens do próprio relatório; senão, o nome da usina. */
  origem: string;
  origemTipo: "geral" | "usina";
  tipo: "fixo" | "pct_geracao" | "pct_receita";
  sinal: "receita" | "despesa";
  /** Valor configurado (R$ ou %). */
  valorConfigurado: number;
  /** Valor em R$ já calculado para o mês, sempre positivo. */
  valor: number;
  mesReferencia: string | null;
}

export interface RelatorioGeralDados {
  relatorio: {
    id: string;
    nome: string;
    usinaIds: string[];
    incluirExtrasUsinas: boolean;
  };
  periodo: string;
  /** Preço do kWh cadastrado em "Preços kWh" para o mês (R$). */
  precoKwhMes: number | null;
  totais: RelatorioGeralTotais;
  usinas: RelatorioGeralUsina[];
  clientes: RelatorioGeralCliente[];
  ajustes: RelatorioGeralAjuste[];
}
