import { Fragment, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { PageHeader } from "@/components/page-header";
import { MonthPicker } from "@/components/month-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle,
  Download,
  FileDown,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, addTokenToUrl, queryClient } from "@/lib/queryClient";
import { cn, formatCurrency, formatNumber, getCurrentMonthRef } from "@/lib/utils";
import type { ItemExtraGeral, RelatorioGeral, Usina } from "@shared/schema";
import type { RelatorioGeralCliente, RelatorioGeralDados } from "@shared/relatorio-geral-types";

const STORAGE_KEY = "relatorio-geral-selecionado";

const formatPct = (v: number, casas = 1) =>
  `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
const formatKwh = (v: number) => `${formatNumber(v)} kWh`;
const formatPreco = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

function dadosKey(id: string, periodo: string) {
  return [`/api/relatorios-gerais/${id}/dados?periodo=${encodeURIComponent(periodo)}`];
}

// ============================================================================
// Página
// ============================================================================

export default function RelatoriosPage() {
  const { toast } = useToast();
  const [periodo, setPeriodo] = useState<string>(getCurrentMonthRef());
  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [dialog, setDialog] = useState<"novo" | "editar" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const { data: relatorios = [], isLoading: loadingLista } = useQuery<RelatorioGeral[]>({
    queryKey: ["/api/relatorios-gerais"],
  });
  const { data: usinas = [] } = useQuery<Usina[]>({ queryKey: ["/api/usinas"] });

  // Mantém uma seleção válida (a salva no navegador ou a primeira da lista).
  useEffect(() => {
    if (loadingLista) return;
    if (relatorios.length === 0) {
      if (selectedId) setSelectedId(null);
      return;
    }
    if (!selectedId || !relatorios.some((r) => r.id === selectedId)) {
      setSelectedId(relatorios[0].id);
    }
  }, [relatorios, loadingLista, selectedId]);

  useEffect(() => {
    if (selectedId) localStorage.setItem(STORAGE_KEY, selectedId);
  }, [selectedId]);

  const selecionado = relatorios.find((r) => r.id === selectedId) ?? null;

  const { data: dados, isLoading: loadingDados, isError } = useQuery<RelatorioGeralDados>({
    queryKey: dadosKey(selectedId ?? "", periodo),
    enabled: !!selectedId,
  });

  const invalidarDados = () =>
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("/api/relatorios-gerais"),
    });

  const excluirMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/relatorios-gerais/${id}`),
    onSuccess: () => {
      setSelectedId(null);
      localStorage.removeItem(STORAGE_KEY);
      invalidarDados();
      toast({ title: "Relatório excluído", description: "As faturas e usinas não foram alteradas." });
    },
    onError: (e: Error) => toast({ title: "Erro ao excluir", description: e.message, variant: "destructive" }),
  });

  const gerarPdf = async () => {
    if (!selectedId) return;
    setGerandoPdf(true);
    try {
      const res = await apiRequest("POST", `/api/relatorios-gerais/${selectedId}/pdf`, { periodo });
      const data = await res.json();
      // Content-Disposition + location.href é o que funciona no iOS/PWA.
      window.location.href = addTokenToUrl(data.downloadUrl);
    } catch (e: any) {
      toast({ title: "Erro ao gerar PDF", description: e.message, variant: "destructive" });
    } finally {
      setGerandoPdf(false);
    }
  };

  const exportarCsv = () => {
    if (!selectedId) return;
    const qs = new URLSearchParams({ periodo });
    window.location.href = addTokenToUrl(`/api/relatorios-gerais/${selectedId}/export.csv?${qs}`);
  };

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Relatórios"
        description="Relatório geral: várias usinas somadas num mês, com despesas e escolha de faturas"
        actions={
          selecionado && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportarCsv} data-testid="button-export-csv">
                <Download className="h-4 w-4 mr-2" />
                CSV
              </Button>
              <Button onClick={gerarPdf} disabled={gerandoPdf || !dados} data-testid="button-gerar-pdf">
                {gerandoPdf ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <FileDown className="h-4 w-4 mr-2" />
                )}
                Gerar PDF
              </Button>
            </div>
          )
        }
      />

      {loadingLista ? (
        <Skeleton className="h-10 w-96" />
      ) : relatorios.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Layers className="h-6 w-6" />
            </div>
            <p className="font-medium">Nenhum relatório geral ainda</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Escolha as usinas que entram juntas (ex.: as 4 usinas do Willian). Depois é só trocar o mês
              para ver quanto entrou, quanto foi pago à Equatorial e o lucro somado.
            </p>
            <Button className="mt-2" onClick={() => setDialog("novo")}>
              <Plus className="h-4 w-4 mr-2" />
              Criar relatório geral
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Relatório:</span>
              <Select value={selectedId ?? undefined} onValueChange={setSelectedId}>
                <SelectTrigger className="w-64" data-testid="select-relatorio-geral">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {relatorios.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.nome} · {(r.usinaIds ?? []).length} usina{(r.usinaIds ?? []).length === 1 ? "" : "s"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Mês:</span>
              <MonthPicker value={periodo} onChange={setPeriodo} />
            </div>
            <div className="flex gap-1 ml-auto">
              <Button variant="ghost" size="sm" onClick={() => setDialog("editar")} disabled={!selecionado}>
                <Pencil className="h-4 w-4 mr-1" />
                Usinas
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDialog("novo")}>
                <Plus className="h-4 w-4 mr-1" />
                Novo
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConfirmDelete(true)}
                disabled={!selecionado}
                aria-label="Excluir relatório geral"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>

          {isError ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <AlertTriangle className="h-8 w-8 text-destructive" />
                <p className="font-medium">Não foi possível montar o relatório</p>
              </CardContent>
            </Card>
          ) : loadingDados || !dados ? (
            <RelatorioSkeleton />
          ) : (
            <RelatorioGeralView dados={dados} relatorio={selecionado!} onChange={invalidarDados} />
          )}
        </>
      )}

      <RelatorioDialog
        open={dialog !== null}
        modo={dialog ?? "novo"}
        relatorio={dialog === "editar" ? selecionado : null}
        usinas={usinas}
        onClose={() => setDialog(null)}
        onSaved={(rel) => {
          setSelectedId(rel.id);
          invalidarDados();
        }}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir "{selecionado?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Apaga só este relatório geral e as despesas dele. Faturas, clientes e usinas não são alterados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => selecionado && excluirMutation.mutate(selecionado.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RelatorioSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

// ============================================================================
// Conteúdo do relatório
// ============================================================================

function RelatorioGeralView({
  dados,
  relatorio,
  onChange,
}: {
  dados: RelatorioGeralDados;
  relatorio: RelatorioGeral;
  onChange: () => void;
}) {
  const t = dados.totais;
  const temAjustes = dados.ajustes.length > 0;
  const pctPrevisto = t.kwhPrevisto > 0 ? (t.kwhGerado / t.kwhPrevisto) * 100 : null;
  const excluidas = t.faturasTotal - t.faturasIncluidas;

  return (
    <div className="space-y-6">
      {/* Os três números que importam */}
      <div className="grid gap-4 md:grid-cols-3">
        <DestaqueCard
          titulo="Entrou na conta"
          valor={formatCurrency(t.receita)}
          detalhe={`pago pelos clientes · ${t.faturasIncluidas} fatura${t.faturasIncluidas === 1 ? "" : "s"}`}
          icone={<ArrowDownRight className="h-5 w-5" />}
          tom="receita"
        />
        <DestaqueCard
          titulo="Pago à Equatorial"
          valor={formatCurrency(t.pagoEquatorial)}
          detalhe="soma das contas de energia"
          icone={<ArrowUpRight className="h-5 w-5" />}
          tom="despesa"
        />
        <DestaqueCard
          titulo={temAjustes ? "Lucro líquido do mês" : "Lucro do mês"}
          valor={formatCurrency(t.lucroLiquido)}
          detalhe={
            temAjustes
              ? `bruto ${formatCurrency(t.lucroBruto)} · ajustes ${t.ajustes >= 0 ? "+" : "−"}${formatCurrency(Math.abs(t.ajustes))}`
              : `${dados.usinas.length} usinas somadas`
          }
          icone={<Wallet className="h-5 w-5" />}
          tom={t.lucroLiquido < 0 ? "despesa" : "lucro"}
        />
      </div>

      {/* Dados de apoio */}
      <Card>
        <CardContent className="grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
          <MiniStat
            label="Geração total"
            valor={formatKwh(t.kwhGerado)}
            sub={pctPrevisto !== null ? `${formatPct(pctPrevisto)} do previsto` : undefined}
            alerta={pctPrevisto !== null && pctPrevisto < 80}
          />
          <MiniStat label="kWh compensado" valor={formatKwh(t.kwhCompensado)} sub="nas contas dos clientes" />
          <MiniStat label="Saldo dos clientes" valor={formatKwh(t.saldoKwh)} sub="créditos acumulados" />
          <MiniStat
            label="Preço do kWh"
            valor={dados.precoKwhMes !== null ? formatPreco(dados.precoKwhMes) : "—"}
            sub={dados.precoKwhMes !== null ? dados.periodo : "não cadastrado no mês"}
            alerta={dados.precoKwhMes === null}
          />
          <MiniStat label="Economia dos clientes" valor={formatCurrency(t.economiaClientes)} />
          <MiniStat
            label="Clientes"
            valor={String(t.clientes)}
            sub={excluidas > 0 ? `${excluidas} fatura${excluidas === 1 ? "" : "s"} fora` : "todas as faturas"}
          />
        </CardContent>
      </Card>

      <Tabs defaultValue="usinas" className="space-y-4">
        <TabsList>
          <TabsTrigger value="usinas">Por usina</TabsTrigger>
          <TabsTrigger value="clientes">
            Clientes e faturas
            <Badge variant="secondary" className="ml-2">
              {t.faturasIncluidas}/{t.faturasTotal}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="despesas">
            Despesas
            {temAjustes && (
              <Badge variant="secondary" className="ml-2">
                {dados.ajustes.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="usinas">
          <UsinasTab dados={dados} />
        </TabsContent>
        <TabsContent value="clientes">
          <ClientesTab dados={dados} relatorioId={relatorio.id} onChange={onChange} />
        </TabsContent>
        <TabsContent value="despesas">
          <DespesasTab dados={dados} relatorio={relatorio} onChange={onChange} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function DestaqueCard({
  titulo,
  valor,
  detalhe,
  icone,
  tom,
}: {
  titulo: string;
  valor: string;
  detalhe: string;
  icone: React.ReactNode;
  tom: "receita" | "despesa" | "lucro";
}) {
  const estilos = {
    receita: "border-l-green-500 [&_.icone]:bg-green-500/10 [&_.icone]:text-green-600 dark:[&_.icone]:text-green-400",
    despesa: "border-l-red-500 [&_.icone]:bg-red-500/10 [&_.icone]:text-red-600 dark:[&_.icone]:text-red-400",
    lucro: "border-l-primary bg-primary/5 [&_.icone]:bg-primary/15 [&_.icone]:text-primary",
  }[tom];
  return (
    <Card className={cn("border-l-4", estilos)}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{titulo}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{valor}</p>
            <p className="mt-1 text-sm text-muted-foreground">{detalhe}</p>
          </div>
          <div className="icone flex h-10 w-10 shrink-0 items-center justify-center rounded-md">{icone}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({ label, valor, sub, alerta }: { label: string; valor: string; sub?: string; alerta?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-lg font-semibold tabular-nums">{valor}</p>
      {sub && (
        <p className={cn("text-xs", alerta ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
          {sub}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Aba: por usina
// ---------------------------------------------------------------------------

function UsinasTab({ dados }: { dados: RelatorioGeralDados }) {
  const t = dados.totais;
  const temAjustes = dados.ajustes.length > 0;
  const semFatura = dados.usinas.filter((u) => u.clientesSemFatura.length > 0);

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usina</TableHead>
                <TableHead className="text-right">Gerado</TableHead>
                <TableHead className="text-right">% previsto</TableHead>
                <TableHead className="text-right">Faturas</TableHead>
                <TableHead className="text-right">Entrou</TableHead>
                <TableHead className="text-right">Equatorial</TableHead>
                <TableHead className="text-right">Lucro</TableHead>
                {temAjustes && <TableHead className="text-right">Ajustes</TableHead>}
                {temAjustes && <TableHead className="text-right">Líquido</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.usinas.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Link href={`/usinas/${u.id}`} className="font-medium hover:underline">
                      {u.nome}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      UC {u.unidadeConsumidora}
                      {u.potenciaKwp > 0 && ` · ${formatNumber(u.potenciaKwp)} kWp`}
                    </p>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {u.kwhGerado !== null ? (
                      formatNumber(u.kwhGerado)
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">não lançada</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {u.percentualPrevisto !== null ? formatPct(u.percentualPrevisto) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {u.faturasIncluidas}
                    {u.faturasIncluidas !== u.faturasTotal && (
                      <span className="text-muted-foreground">/{u.faturasTotal}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(u.receita)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(u.pagoEquatorial)}</TableCell>
                  <TableCell className="text-right font-mono text-green-600 dark:text-green-400">
                    {formatCurrency(u.lucro)}
                  </TableCell>
                  {temAjustes && (
                    <TableCell className="text-right font-mono text-muted-foreground">
                      {u.ajustes === 0 ? "—" : `${u.ajustes > 0 ? "+" : "−"}${formatCurrency(Math.abs(u.ajustes))}`}
                    </TableCell>
                  )}
                  {temAjustes && (
                    <TableCell className="text-right font-mono font-medium">{formatCurrency(u.lucroLiquido)}</TableCell>
                  )}
                </TableRow>
              ))}
              <TableRow className="border-t-2 bg-muted/40 font-semibold">
                <TableCell>Total</TableCell>
                <TableCell className="text-right font-mono">{formatNumber(t.kwhGerado)}</TableCell>
                <TableCell className="text-right font-mono">
                  {t.kwhPrevisto > 0 ? formatPct((t.kwhGerado / t.kwhPrevisto) * 100) : "—"}
                </TableCell>
                <TableCell className="text-right font-mono">{t.faturasIncluidas}</TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(t.receita)}</TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(t.pagoEquatorial)}</TableCell>
                <TableCell className="text-right font-mono text-green-600 dark:text-green-400">
                  {formatCurrency(t.lucroBruto)}
                </TableCell>
                {temAjustes && (
                  <TableCell className="text-right font-mono">
                    {`${t.ajustes >= 0 ? "+" : "−"}${formatCurrency(Math.abs(t.ajustes))}`}
                  </TableCell>
                )}
                {temAjustes && (
                  <TableCell className="text-right font-mono">{formatCurrency(t.lucroLiquido)}</TableCell>
                )}
              </TableRow>
            </TableBody>
          </Table>
        </div>
        {semFatura.length > 0 && (
          <div className="space-y-1 border-t p-4 text-sm">
            {semFatura.map((u) => (
              <p key={u.id} className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <b>{u.nome}</b>: {u.clientesSemFatura.length} cliente
                  {u.clientesSemFatura.length === 1 ? "" : "s"} sem fatura em {dados.periodo} (
                  {u.clientesSemFatura.join(", ")})
                </span>
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Aba: clientes e faturas (com a escolha do que entra)
// ---------------------------------------------------------------------------

function ClientesTab({
  dados,
  relatorioId,
  onChange,
}: {
  dados: RelatorioGeralDados;
  relatorioId: string;
  onChange: () => void;
}) {
  const { toast } = useToast();
  const key = dadosKey(relatorioId, dados.periodo);

  const toggle = useMutation({
    mutationFn: async ({ faturaId, incluir }: { faturaId: string; incluir: boolean | null }) =>
      apiRequest("PUT", `/api/relatorios-gerais/${relatorioId}/faturas/${faturaId}`, { incluir }),
    // Marca na hora; os totais chegam do servidor logo em seguida.
    onMutate: ({ faturaId, incluir }) => {
      queryClient.setQueryData<RelatorioGeralDados>(key, (old) =>
        old && {
          ...old,
          clientes: old.clientes.map((c) =>
            c.faturaId === faturaId
              ? { ...c, incluida: incluir ?? c.incluidaNaUsina, escolhaPropria: incluir !== null }
              : c,
          ),
        },
      );
    },
    onError: (e: Error) => {
      toast({ title: "Erro ao atualizar fatura", description: e.message, variant: "destructive" });
    },
    onSettled: onChange,
  });

  const porUsina = useMemo(
    () =>
      dados.usinas.map((u) => ({
        usina: u,
        clientes: dados.clientes.filter((c) => c.usinaId === u.id),
      })),
    [dados],
  );

  if (dados.clientes.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          Nenhuma fatura destas usinas em {dados.periodo}.
        </CardContent>
      </Card>
    );
  }

  const COLS = 11;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Clientes de {dados.periodo}</CardTitle>
        <CardDescription>
          Desmarque as faturas que não devem entrar no relatório geral. A escolha vale só aqui: o relatório de
          cada usina continua como está.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <TooltipProvider>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>Contrato</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>UC</TableHead>
                  <TableHead className="text-right">Desconto</TableHead>
                  <TableHead className="text-right">Consumo</TableHead>
                  <TableHead className="text-right">Saldo kWh</TableHead>
                  <TableHead className="text-right">Preço kWh</TableHead>
                  <TableHead className="text-right">Entrou</TableHead>
                  <TableHead className="text-right">Equatorial</TableHead>
                  <TableHead className="text-right">Lucro</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porUsina.map(({ usina, clientes }) => {
                  const incl = clientes.filter((c) => c.incluida);
                  return (
                    <Fragment key={usina.id}>
                      <TableRow className="bg-muted/60 hover:bg-muted/60">
                        <TableCell colSpan={COLS} className="py-2">
                          <span className="flex items-center gap-2 font-medium">
                            <Building2 className="h-4 w-4 text-primary" />
                            {usina.nome}
                            <span className="text-xs font-normal text-muted-foreground">
                              {incl.length}/{clientes.length} faturas no relatório
                            </span>
                          </span>
                        </TableCell>
                      </TableRow>
                      {clientes.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={COLS} className="text-sm text-muted-foreground">
                            Sem faturas em {dados.periodo}.
                          </TableCell>
                        </TableRow>
                      )}
                      {clientes.map((c) => (
                        <ClienteRow
                          key={c.faturaId}
                          c={c}
                          pendente={toggle.isPending && toggle.variables?.faturaId === c.faturaId}
                          onToggle={(incluir) => toggle.mutate({ faturaId: c.faturaId, incluir })}
                        />
                      ))}
                      {clientes.length > 0 && (
                        <TableRow className="text-sm font-medium hover:bg-transparent">
                          <TableCell colSpan={5} className="text-right text-muted-foreground">
                            Subtotal
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatNumber(incl.reduce((a, c) => a + c.consumoKwh, 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatNumber(incl.reduce((a, c) => a + c.saldoKwh, 0))}
                          </TableCell>
                          <TableCell />
                          <TableCell className="text-right font-mono">
                            {formatCurrency(incl.reduce((a, c) => a + c.receita, 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(incl.reduce((a, c) => a + c.pagoEquatorial, 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-green-600 dark:text-green-400">
                            {formatCurrency(incl.reduce((a, c) => a + c.lucro, 0))}
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TooltipProvider>
      </CardContent>
    </Card>
  );
}

function ClienteRow({
  c,
  pendente,
  onToggle,
}: {
  c: RelatorioGeralCliente;
  pendente: boolean;
  onToggle: (incluir: boolean | null) => void;
}) {
  return (
    <TableRow className={cn(!c.incluida && "opacity-50")}>
      <TableCell>
        <Checkbox
          checked={c.incluida}
          disabled={pendente}
          onCheckedChange={(v) => onToggle(v === true)}
          aria-label={`Incluir fatura de ${c.nome}`}
        />
      </TableCell>
      <TableCell className="font-mono text-sm">{c.numeroContrato || "—"}</TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <span className={cn("font-medium", !c.incluida && "line-through")}>{c.nome}</span>
          {!c.isPagante && (
            <Badge variant="outline" className="text-[10px]">
              não pagante
            </Badge>
          )}
          {c.escolhaPropria && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onToggle(null)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Voltar a seguir o relatório da usina"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                Escolhido só neste relatório. No relatório da usina está{" "}
                {c.incluidaNaUsina ? "incluída" : "excluída"}. Clique para seguir a usina.
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">{c.unidadeConsumidora || "—"}</TableCell>
      <TableCell className="text-right font-mono">{formatPct(c.desconto, c.desconto % 1 === 0 ? 0 : 2)}</TableCell>
      <TableCell className="text-right font-mono">{formatNumber(c.consumoKwh)}</TableCell>
      <TableCell className="text-right font-mono">{formatNumber(c.saldoKwh)}</TableCell>
      <TableCell className="text-right font-mono text-muted-foreground">
        {c.precoKwh !== null ? formatPreco(c.precoKwh) : "—"}
      </TableCell>
      <TableCell className="text-right font-mono">{formatCurrency(c.receita)}</TableCell>
      <TableCell className="text-right font-mono">{formatCurrency(c.pagoEquatorial)}</TableCell>
      <TableCell className="text-right font-mono text-green-600 dark:text-green-400">
        {formatCurrency(c.lucro)}
      </TableCell>
    </TableRow>
  );
}

// ---------------------------------------------------------------------------
// Aba: despesas
// ---------------------------------------------------------------------------

function DespesasTab({
  dados,
  relatorio,
  onChange,
}: {
  dados: RelatorioGeralDados;
  relatorio: RelatorioGeral;
  onChange: () => void;
}) {
  const { toast } = useToast();
  const [itens, setItens] = useState<ItemExtraGeral[]>(relatorio.itensExtras ?? []);
  const [incluirUsinas, setIncluirUsinas] = useState(relatorio.incluirExtrasUsinas);

  useEffect(() => {
    setItens(relatorio.itensExtras ?? []);
    setIncluirUsinas(relatorio.incluirExtrasUsinas);
  }, [relatorio]);

  const alterado =
    JSON.stringify(itens) !== JSON.stringify(relatorio.itensExtras ?? []) ||
    incluirUsinas !== relatorio.incluirExtrasUsinas;

  const salvar = useMutation({
    mutationFn: async () =>
      apiRequest("PATCH", `/api/relatorios-gerais/${relatorio.id}`, {
        itensExtras: itens,
        incluirExtrasUsinas: incluirUsinas,
      }),
    onSuccess: () => {
      onChange();
      toast({ title: "Despesas salvas" });
    },
    onError: (e: Error) => toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" }),
  });

  const t = dados.totais;
  const valorItem = (it: ItemExtraGeral) => {
    if (it.tipo === "fixo") return it.valor;
    if (it.tipo === "pct_geracao") return t.kwhGerado * (it.valor / 100);
    return t.receita * (it.valor / 100);
  };
  const vale = (it: ItemExtraGeral) =>
    !it.mesReferencia || it.mesReferencia.toUpperCase() === dados.periodo.toUpperCase();

  const update = (id: string, patch: Partial<ItemExtraGeral>) =>
    setItens((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const ajustesUsinas = dados.ajustes.filter((a) => a.origemTipo === "usina");
  const outrosMeses = itens.filter((it) => !vale(it));

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Despesas e receitas do relatório geral</CardTitle>
            <CardDescription>
              Ex.: manutenção, aluguel do terreno, comissão. "% da geração" usa R$ 1 por kWh gerado, somando as
              usinas.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setItens((prev) => [
                ...prev,
                {
                  id: crypto.randomUUID(),
                  label: "",
                  tipo: "fixo",
                  valor: 0,
                  sinal: "despesa",
                  mesReferencia: dados.periodo,
                },
              ])
            }
          >
            <Plus className="h-4 w-4 mr-1" />
            Adicionar
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {itens.filter(vale).length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma despesa em {dados.periodo}.</p>
          )}
          {itens.filter(vale).map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
              <Input
                className="w-full sm:min-w-[14rem] sm:flex-1"
                placeholder="Descrição (ex: Manutenção)"
                value={it.label}
                onChange={(e) => update(it.id, { label: e.target.value })}
              />
              <Select value={it.tipo} onValueChange={(v) => update(it.id, { tipo: v as ItemExtraGeral["tipo"] })}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixo">Valor (R$)</SelectItem>
                  <SelectItem value="pct_geracao">% geração</SelectItem>
                  <SelectItem value="pct_receita">% receita</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                step="any"
                className="w-24"
                placeholder={it.tipo === "fixo" ? "R$" : "%"}
                value={Number.isFinite(it.valor) ? it.valor : ""}
                onChange={(e) => update(it.id, { valor: parseFloat(e.target.value) || 0 })}
              />
              <Select value={it.sinal} onValueChange={(v) => update(it.id, { sinal: v as ItemExtraGeral["sinal"] })}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="despesa">Despesa (−)</SelectItem>
                  <SelectItem value="receita">Receita (+)</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={it.mesReferencia ? "mes" : "todos"}
                onValueChange={(v) => update(it.id, { mesReferencia: v === "mes" ? dados.periodo : null })}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mes">Só {it.mesReferencia ?? dados.periodo}</SelectItem>
                  <SelectItem value="todos">Todo mês</SelectItem>
                </SelectContent>
              </Select>
              <span
                className={cn(
                  "ml-auto font-mono text-sm",
                  it.sinal === "receita" ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400",
                )}
              >
                {it.sinal === "receita" ? "+" : "−"}
                {formatCurrency(valorItem(it))}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setItens((prev) => prev.filter((x) => x.id !== it.id))}
                aria-label="Remover despesa"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          {outrosMeses.length > 0 && (
            <p className="text-xs text-muted-foreground">
              + {outrosMeses.length} lançamento{outrosMeses.length === 1 ? "" : "s"} de outros meses (aparecem ao
              escolher o mês deles).
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div className="flex items-center gap-2">
              <Switch id="extras-usinas" checked={incluirUsinas} onCheckedChange={setIncluirUsinas} />
              <Label htmlFor="extras-usinas" className="text-sm">
                Somar também os itens extras configurados em cada usina
              </Label>
            </div>
            <Button onClick={() => salvar.mutate()} disabled={!alterado || salvar.isPending}>
              {salvar.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4 mr-2" />
              )}
              Salvar despesas
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Itens vindos das usinas</CardTitle>
          <CardDescription>
            Configurados na aba "Config. Relatório" de cada usina.
            {!relatorio.incluirExtrasUsinas && " Desligados neste relatório."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {!relatorio.incluirExtrasUsinas ? (
            <p className="text-sm text-muted-foreground">Não estão sendo somados.</p>
          ) : ajustesUsinas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma usina tem itens extras.</p>
          ) : (
            ajustesUsinas.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{a.label || "(sem descrição)"}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.origem}</p>
                </div>
                <span
                  className={cn(
                    "shrink-0 font-mono",
                    a.sinal === "receita" ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400",
                  )}
                >
                  {a.sinal === "receita" ? "+" : "−"}
                  {formatCurrency(a.valor)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Criar / editar (nome e usinas)
// ============================================================================

function RelatorioDialog({
  open,
  modo,
  relatorio,
  usinas,
  onClose,
  onSaved,
}: {
  open: boolean;
  modo: "novo" | "editar";
  relatorio: RelatorioGeral | null;
  usinas: Usina[];
  onClose: () => void;
  onSaved: (rel: RelatorioGeral) => void;
}) {
  const { toast } = useToast();
  const [nome, setNome] = useState("");
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setNome(relatorio?.nome ?? "");
    setIds(relatorio?.usinaIds ?? []);
  }, [open, relatorio]);

  const salvar = useMutation({
    mutationFn: async () => {
      const body = { nome, usinaIds: ids };
      const res =
        modo === "editar" && relatorio
          ? await apiRequest("PATCH", `/api/relatorios-gerais/${relatorio.id}`, body)
          : await apiRequest("POST", "/api/relatorios-gerais", body);
      return (await res.json()) as RelatorioGeral;
    },
    onSuccess: (rel) => {
      onSaved(rel);
      onClose();
      toast({ title: modo === "editar" ? "Relatório atualizado" : "Relatório criado" });
    },
    onError: (e: Error) => toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" }),
  });

  const toggle = (id: string) =>
    setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{modo === "editar" ? "Editar relatório geral" : "Novo relatório geral"}</DialogTitle>
          <DialogDescription>Escolha as usinas que serão somadas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="rg-nome">Nome</Label>
            <Input
              id="rg-nome"
              placeholder="Ex.: Usinas do Willian"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Usinas ({ids.length})</Label>
            <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
              {usinas.map((u) => (
                <label
                  key={u.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
                >
                  <Checkbox checked={ids.includes(u.id)} onCheckedChange={() => toggle(u.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.nome}</span>
                    <span className="block text-xs text-muted-foreground">UC {u.unidadeConsumidora}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={() => salvar.mutate()}
            disabled={!nome.trim() || ids.length === 0 || salvar.isPending}
          >
            {salvar.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
