#!/usr/bin/env python3
"""PDF do relatório geral (várias usinas num mês).

Uso: generate_relatorio_geral.py <json | -> <saida.pdf>
Com "-" o JSON (RelatorioGeralDados, ver shared/relatorio-geral-types.ts) é lido do stdin.
"""
import sys
import json
import os
import base64
from datetime import datetime

from jinja2 import Environment, FileSystemLoader
from weasyprint import HTML

template_dir = os.path.join(os.path.dirname(__file__), '..', 'templates')
env = Environment(loader=FileSystemLoader(template_dir), autoescape=True)


def br(value, casas=2):
    """1234.5 -> '1.234,50'"""
    try:
        num = float(value or 0)
    except (TypeError, ValueError):
        num = 0.0
    s = f"{num:,.{casas}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def logo_base64():
    with open(os.path.join(template_dir, 'logo.png'), 'rb') as f:
        return f"data:image/png;base64,{base64.b64encode(f.read()).decode()}"


def montar(dados):
    t = dados['totais']

    usinas = []
    for u in dados['usinas']:
        clientes = [c for c in dados['clientes'] if c['usinaId'] == u['id'] and c['incluida']]
        usinas.append({
            'nome': u['nome'],
            'uc': u['unidadeConsumidora'],
            'potencia': br(u['potenciaKwp']) if u['potenciaKwp'] else '-',
            'previsto': br(u['kwhPrevisto']),
            'gerado': br(u['kwhGerado']) if u['kwhGerado'] is not None else '—',
            'percentual': br(u['percentualPrevisto'], 1) + '%' if u['percentualPrevisto'] is not None else '—',
            'faturas': f"{u['faturasIncluidas']}",
            'receita': br(u['receita']),
            'equatorial': br(u['pagoEquatorial']),
            'lucro': br(u['lucro']),
            'ajustes': ('+' if u['ajustes'] >= 0 else '−') + br(abs(u['ajustes'])) if u['ajustes'] else '—',
            'lucro_liquido': br(u['lucroLiquido']),
            'sem_fatura': u['clientesSemFatura'],
            'clientes': [{
                'contrato': c.get('numeroContrato') or '',
                'nome': c['nome'],
                'uc': c.get('unidadeConsumidora') or '',
                'desconto': br(c['desconto'], 0 if float(c['desconto']).is_integer() else 2),
                'consumo': br(c['consumoKwh']),
                'saldo': br(c['saldoKwh']),
                'preco': br(c['precoKwh'], 4) if c.get('precoKwh') is not None else '—',
                'receita': br(c['receita']),
                'equatorial': br(c['pagoEquatorial']),
                'lucro': br(c['lucro']),
            } for c in clientes],
            'sub_consumo': br(sum(c['consumoKwh'] for c in clientes)),
            'sub_saldo': br(sum(c['saldoKwh'] for c in clientes)),
            'sub_receita': br(sum(c['receita'] for c in clientes)),
            'sub_equatorial': br(sum(c['pagoEquatorial'] for c in clientes)),
            'sub_lucro': br(sum(c['lucro'] for c in clientes)),
        })

    ajustes = [{
        'label': a['label'] or '(sem descrição)',
        'origem': 'Relatório geral' if a['origemTipo'] == 'geral' else a['origem'],
        'regra': (
            f"R$ {br(a['valorConfigurado'])}" if a['tipo'] == 'fixo'
            else f"{br(a['valorConfigurado'])}% da {'geração' if a['tipo'] == 'pct_geracao' else 'receita'}"
        ),
        'sinal': a['sinal'],
        'valor': br(a['valor']),
    } for a in dados['ajustes']]

    excluidas = len([c for c in dados['clientes'] if not c['incluida']])
    pct_geral = (t['kwhGerado'] / t['kwhPrevisto'] * 100) if t['kwhPrevisto'] else None

    return {
        'logo_base64': logo_base64(),
        'nome': dados['relatorio']['nome'],
        'periodo': dados['periodo'],
        'receita': br(t['receita']),
        'equatorial': br(t['pagoEquatorial']),
        'lucro_bruto': br(t['lucroBruto']),
        'ajustes_total': ('+' if t['ajustes'] >= 0 else '−') + br(abs(t['ajustes'])),
        'tem_ajustes': len(ajustes) > 0,
        'lucro_liquido': br(t['lucroLiquido']),
        'lucro_negativo': t['lucroLiquido'] < 0,
        'economia': br(t['economiaClientes']),
        'kwh_gerado': br(t['kwhGerado']),
        'kwh_previsto': br(t['kwhPrevisto']),
        'pct_previsto': br(pct_geral, 1) + '%' if pct_geral is not None else '—',
        'kwh_compensado': br(t['kwhCompensado']),
        'saldo_kwh': br(t['saldoKwh']),
        'preco_kwh': br(dados['precoKwhMes'], 4) if dados.get('precoKwhMes') is not None else '—',
        'clientes': t['clientes'],
        'faturas_incluidas': t['faturasIncluidas'],
        'faturas_excluidas': excluidas,
        'usinas': usinas,
        'ajustes': ajustes,
        'data_emissao': datetime.now().strftime('%d/%m/%Y às %H:%M'),
    }


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Uso: generate_relatorio_geral.py <json | -> <saida.pdf>"}))
        sys.exit(1)
    raw = sys.stdin.read() if sys.argv[1] == '-' else sys.argv[1]
    try:
        dados = json.loads(raw)
        html = env.get_template('relatorio_geral.html').render(montar(dados))
        HTML(string=html).write_pdf(sys.argv[2])
        print(json.dumps({"success": True, "path": sys.argv[2]}))
    except Exception as e:  # noqa: BLE001 - o Node só lê a mensagem
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == '__main__':
    main()
