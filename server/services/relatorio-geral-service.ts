import { storage } from "../storage";
import { normalizeMonthRef, sameMonthRef } from "@shared/month-utils";
import type { ItemExtra, ItemExtraGeral, RelatorioGeral } from "@shared/schema";
import type {
  RelatorioGeralAjuste,
  RelatorioGeralCliente,
  RelatorioGeralDados,
  RelatorioGeralUsina,
} from "@shared/relatorio-geral-types";

export type { RelatorioGeralDados };

/** Decimais vêm do Postgres como texto ("1234.56"); dados legados às vezes em "1.234,56". */
const num = (v: string | number | null | undefined): number => {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = v.trim();
  const n = s.includes(",") ? parseFloat(s.replace(/\./g, "").replace(",", ".")) : parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};

const sum = <T>(itens: T[], pick: (i: T) => number) => itens.reduce((acc, i) => acc + pick(i), 0);

function valorDoItem(item: ItemExtra, kwhGerado: number, receita: number): number {
  if (item.tipo === "fixo") return item.valor;
  if (item.tipo === "pct_geracao") return kwhGerado * (item.valor / 100); // R$ 1:1 por kWh, como no relatório da usina
  if (item.tipo === "pct_receita") return receita * (item.valor / 100);
  return 0;
}

/** Item do relatório geral vale no mês dele, ou em todo mês se não tiver mês. */
function itemValeNoMes(item: ItemExtraGeral, periodo: string): boolean {
  return !item.mesReferencia || sameMonthRef(item.mesReferencia, periodo);
}

/** Mesma ordem do relatório da usina: nº do contrato, sem contrato no fim. */
function compararContrato(a: string | null, b: string | null): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });
}

/**
 * Monta o relatório geral de um mês. Só lê dados: nada aqui grava no banco.
 *
 * Uma fatura entra nas contas se o relatório geral disser que sim; sem escolha
 * própria, segue o "incluir no relatório" da usina dela.
 */
export async function buildRelatorioGeral(
  rel: RelatorioGeral,
  periodoRaw: string,
): Promise<RelatorioGeralDados> {
  const periodo = normalizeMonthRef(periodoRaw);
  const usinaIds = rel.usinaIds ?? [];
  const override = rel.faturasOverride ?? {};

  const [todasUsinas, todosClientes, todasFaturas, todasGeracoes, precoMes] = await Promise.all([
    storage.getUsinas(),
    storage.getClientes(),
    storage.getFaturas(),
    storage.getGeracoes(),
    storage.getPrecoKwhByMes(periodo),
  ]);

  // Mantém a ordem em que as usinas foram escolhidas e ignora usinas apagadas.
  const usinas = usinaIds
    .map((id) => todasUsinas.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => !!u);

  const configs = await Promise.all(usinas.map((u) => storage.getRelatorioConfig(u.id)));

  const clientesPorId = new Map(todosClientes.map((c) => [c.id, c]));
  const usinaPorId = new Map(usinas.map((u) => [u.id, u]));

  const clientes: RelatorioGeralCliente[] = [];
  for (const f of todasFaturas) {
    if (!sameMonthRef(f.mesReferencia, periodo)) continue;
    const cliente = clientesPorId.get(f.clienteId);
    // Como no relatório da usina: a fatura pertence à usina do cliente.
    const usina = cliente ? usinaPorId.get(cliente.usinaId) : undefined;
    if (!cliente || !usina) continue;

    const incluidaNaUsina = f.incluirRelatorio !== false;
    const escolha = override[f.id];
    const escolhaPropria = typeof escolha === "boolean";

    clientes.push({
      faturaId: f.id,
      clienteId: cliente.id,
      nome: cliente.nome,
      numeroContrato: cliente.numeroContrato,
      unidadeConsumidora: cliente.unidadeConsumidoraNova || cliente.unidadeConsumidora,
      usinaId: usina.id,
      usinaNome: usina.nome,
      desconto: num(cliente.desconto),
      isPagante: cliente.isPagante,
      consumoKwh: num(f.consumoScee),
      saldoKwh: num(f.saldoKwh),
      precoKwh: f.precoKwh ? num(f.precoKwh) : null,
      receita: num(f.valorComDesconto),
      pagoEquatorial: num(f.valorTotal),
      lucro: num(f.lucro),
      economia: num(f.economia),
      status: f.status,
      incluida: escolhaPropria ? escolha : incluidaNaUsina,
      incluidaNaUsina,
      escolhaPropria,
    });
  }

  const ordemUsina = new Map(usinas.map((u, i) => [u.id, i]));
  clientes.sort(
    (a, b) =>
      (ordemUsina.get(a.usinaId) ?? 0) - (ordemUsina.get(b.usinaId) ?? 0) ||
      compararContrato(a.numeroContrato, b.numeroContrato) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );

  const incluidas = clientes.filter((c) => c.incluida);
  const ajustes: RelatorioGeralAjuste[] = [];

  const resumoUsinas: RelatorioGeralUsina[] = usinas.map((usina, i) => {
    const daUsina = clientes.filter((c) => c.usinaId === usina.id);
    const incl = daUsina.filter((c) => c.incluida);
    const geracoes = todasGeracoes.filter(
      (g) => g.usinaId === usina.id && sameMonthRef(g.mesReferencia, periodo),
    );
    const kwhGerado = geracoes.length ? sum(geracoes, (g) => num(g.kwhGerado)) : null;
    const kwhPrevisto = num(usina.producaoMensalPrevista);
    const receita = sum(incl, (c) => c.receita);

    let ajustesUsina = 0;
    if (rel.incluirExtrasUsinas) {
      for (const item of configs[i]?.itensExtras ?? []) {
        const valor = valorDoItem(item, kwhGerado ?? 0, receita);
        ajustesUsina += item.sinal === "receita" ? valor : -valor;
        ajustes.push({
          id: `${usina.id}:${item.id}`,
          label: item.label,
          origem: usina.nome,
          origemTipo: "usina",
          tipo: item.tipo,
          sinal: item.sinal,
          valorConfigurado: item.valor,
          valor,
          mesReferencia: null,
        });
      }
    }

    const comFatura = new Set(daUsina.map((c) => c.clienteId));
    const ativos = todosClientes.filter((c) => c.usinaId === usina.id && c.ativo);
    const lucro = sum(incl, (c) => c.lucro);

    return {
      id: usina.id,
      nome: usina.nome,
      unidadeConsumidora: usina.unidadeConsumidora,
      potenciaKwp: num(usina.potenciaKwp),
      kwhPrevisto,
      kwhGerado,
      percentualPrevisto: kwhGerado !== null && kwhPrevisto > 0 ? (kwhGerado / kwhPrevisto) * 100 : null,
      receita,
      pagoEquatorial: sum(incl, (c) => c.pagoEquatorial),
      lucro,
      ajustes: ajustesUsina,
      lucroLiquido: lucro + ajustesUsina,
      clientesAtivos: ativos.length,
      faturasIncluidas: incl.length,
      faturasTotal: daUsina.length,
      clientesSemFatura: ativos.filter((c) => !comFatura.has(c.id)).map((c) => c.nome),
    };
  });

  const kwhGeradoTotal = sum(resumoUsinas, (u) => u.kwhGerado ?? 0);
  const receitaTotal = sum(incluidas, (c) => c.receita);

  // Itens do próprio relatório geral: % calculado sobre o total das usinas.
  for (const item of (rel.itensExtras ?? []).filter((it) => itemValeNoMes(it, periodo))) {
    ajustes.push({
      id: item.id,
      label: item.label,
      origem: "geral",
      origemTipo: "geral",
      tipo: item.tipo,
      sinal: item.sinal,
      valorConfigurado: item.valor,
      valor: valorDoItem(item, kwhGeradoTotal, receitaTotal),
      mesReferencia: item.mesReferencia ?? null,
    });
  }

  const totalAjustes = sum(ajustes, (a) => (a.sinal === "receita" ? a.valor : -a.valor));
  const lucroBruto = sum(incluidas, (c) => c.lucro);

  return {
    relatorio: {
      id: rel.id,
      nome: rel.nome,
      usinaIds,
      incluirExtrasUsinas: rel.incluirExtrasUsinas,
    },
    periodo,
    precoKwhMes: precoMes ? num(precoMes.precoKwhCalculado) : null,
    totais: {
      receita: receitaTotal,
      pagoEquatorial: sum(incluidas, (c) => c.pagoEquatorial),
      lucroBruto,
      ajustes: totalAjustes,
      lucroLiquido: lucroBruto + totalAjustes,
      economiaClientes: sum(incluidas, (c) => c.economia),
      kwhGerado: kwhGeradoTotal,
      kwhPrevisto: sum(resumoUsinas, (u) => u.kwhPrevisto),
      kwhCompensado: sum(incluidas, (c) => c.consumoKwh),
      saldoKwh: sum(incluidas, (c) => c.saldoKwh),
      faturasIncluidas: incluidas.length,
      faturasTotal: clientes.length,
      clientes: new Set(incluidas.map((c) => c.clienteId)).size,
    },
    usinas: resumoUsinas,
    clientes,
    ajustes,
  };
}
