import {
  usinas,
  clientes,
  faturas,
  geracaoMensal,
  precosKwh,
  relatorioConfigs,
  relatoriosGerais,
  auditLogs,
  userProfiles,
  type Usina,
  type InsertUsina,
  type Cliente,
  type InsertCliente,
  type Fatura,
  type InsertFatura,
  type GeracaoMensal,
  type InsertGeracaoMensal,
  type PrecoKwh,
  type InsertPrecoKwh,
  type RelatorioConfig,
  type InsertRelatorioConfig,
  type RelatorioGeral,
  type InsertRelatorioGeral,
  type AuditLog,
  type InsertAuditLog,
  type UserProfile,
  type InsertUserProfile,
} from "@shared/schema";
import { users, type User } from "@shared/models/auth";
import {
  organizations,
  organizationMembers,
  type Organization,
  type OrganizationMember,
} from "@shared/models/organizations";
import { db } from "./db";
import { eq, desc, and, or, sql, type AnyColumn } from "drizzle-orm";
import { normalizeUC } from "@shared/uc-utils";

export interface IStorage {
  // Usinas
  getUsinas(): Promise<Usina[]>;
  getUsina(id: string): Promise<Usina | undefined>;
  createUsina(data: InsertUsina): Promise<Usina>;
  updateUsina(id: string, data: Partial<InsertUsina>): Promise<Usina | undefined>;
  deleteUsina(id: string): Promise<boolean>;

  // Clientes
  getClientes(): Promise<(Cliente & { usina?: Usina })[]>;
  getCliente(id: string): Promise<Cliente | undefined>;
  getClientesByUsina(usinaId: string): Promise<Cliente[]>;
  getClienteByUC(unidadeConsumidora: string): Promise<Cliente | undefined>;
  createCliente(data: InsertCliente): Promise<Cliente>;
  updateCliente(id: string, data: Partial<InsertCliente>): Promise<Cliente | undefined>;
  deleteCliente(id: string): Promise<boolean>;

  // Faturas
  getFaturas(status?: string): Promise<(Fatura & { cliente?: Cliente })[]>;
  getFatura(id: string): Promise<Fatura | undefined>;
  getFaturasByCliente(clienteId: string): Promise<Fatura[]>;
  createFatura(data: InsertFatura): Promise<Fatura>;
  updateFatura(id: string, data: Partial<InsertFatura>): Promise<Fatura | undefined>;
  deleteFatura(id: string): Promise<boolean>;

  // Geração Mensal
  getGeracoes(): Promise<(GeracaoMensal & { usina?: Usina })[]>;
  getGeracao(id: string): Promise<GeracaoMensal | undefined>;
  getGeracaoByUsina(usinaId: string, mesReferencia?: string): Promise<GeracaoMensal[]>;
  createGeracao(data: InsertGeracaoMensal): Promise<GeracaoMensal>;
  updateGeracao(id: string, data: Partial<InsertGeracaoMensal>): Promise<GeracaoMensal | undefined>;
  deleteGeracao(id: string): Promise<boolean>;

  // Configurações de Relatório (por Usina)
  getRelatorioConfig(usinaId: string): Promise<RelatorioConfig | undefined>;
  upsertRelatorioConfig(usinaId: string, data: Partial<InsertRelatorioConfig>): Promise<RelatorioConfig>;

  // Relatórios gerais (várias usinas)
  getRelatoriosGerais(): Promise<RelatorioGeral[]>;
  getRelatorioGeral(id: string): Promise<RelatorioGeral | undefined>;
  createRelatorioGeral(data: InsertRelatorioGeral): Promise<RelatorioGeral>;
  updateRelatorioGeral(id: string, data: Partial<InsertRelatorioGeral>): Promise<RelatorioGeral | undefined>;
  setRelatorioGeralFatura(id: string, faturaId: string, incluir: boolean | null): Promise<RelatorioGeral | undefined>;
  deleteRelatorioGeral(id: string): Promise<boolean>;

  // Audit Logs
  getAuditLogs(limit?: number): Promise<(AuditLog & { user?: User })[]>;
  createAuditLog(data: InsertAuditLog): Promise<AuditLog>;

  // User Profiles
  getUserProfile(userId: string): Promise<UserProfile | undefined>;
  upsertUserProfile(data: InsertUserProfile): Promise<UserProfile>;
  getUsersWithProfiles(): Promise<(User & { profile?: UserProfile })[]>;

  // Users
  getUser(userId: string): Promise<User | undefined>;

  // Organizations
  getOrganizations(): Promise<Organization[]>;
  getOrganization(organizationId: string): Promise<Organization | undefined>;
  getOrganizationBySlug(slug: string): Promise<Organization | undefined>;
  createOrganization(data: { name: string; slug: string; description?: string }): Promise<Organization>;
  updateOrganization(organizationId: string, data: Partial<{ name: string; description: string; isActive: boolean }>): Promise<Organization | undefined>;

  // Organization Members
  getOrganizationMember(userId: string): Promise<OrganizationMember | undefined>;
  getOrganizationMembers(organizationId: string): Promise<(OrganizationMember & { user?: User })[]>;
  addOrganizationMember(data: { organizationId: string; userId: string; role: string }): Promise<OrganizationMember>;
  updateOrganizationMember(organizationId: string, userId: string, data: Partial<{ role: string; isActive: boolean }>): Promise<OrganizationMember | undefined>;

}

export class DatabaseStorage implements IStorage {
  // ==================== USINAS ====================
  async getUsinas(): Promise<Usina[]> {
    return db.select().from(usinas).orderBy(desc(usinas.createdAt));
  }

  async getUsina(id: string): Promise<Usina | undefined> {
    const [usina] = await db.select().from(usinas).where(eq(usinas.id, id));
    return usina;
  }

  async createUsina(data: InsertUsina): Promise<Usina> {
    const [usina] = await db.insert(usinas).values(data).returning();
    return usina;
  }

  async updateUsina(id: string, data: Partial<InsertUsina>): Promise<Usina | undefined> {
    const [usina] = await db
      .update(usinas)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(usinas.id, id))
      .returning();
    return usina;
  }

  async deleteUsina(id: string): Promise<boolean> {
    const result = await db.delete(usinas).where(eq(usinas.id, id));
    return true;
  }

  // ==================== CLIENTES ====================
  async getClientes(): Promise<(Cliente & { usina?: Usina })[]> {
    const result = await db
      .select()
      .from(clientes)
      .leftJoin(usinas, eq(clientes.usinaId, usinas.id))
      .orderBy(desc(clientes.createdAt));

    return result.map((row) => ({
      ...row.clientes,
      usina: row.usinas || undefined,
    }));
  }

  async getCliente(id: string): Promise<Cliente | undefined> {
    const [cliente] = await db.select().from(clientes).where(eq(clientes.id, id));
    return cliente;
  }

  async getClientesByUsina(usinaId: string): Promise<Cliente[]> {
    return db.select().from(clientes).where(eq(clientes.usinaId, usinaId));
  }

  async getClienteByUC(unidadeConsumidora: string): Promise<Cliente | undefined> {
    // Aceita a UC em qualquer grafia — "3.235.881.012-93", "323588101293" ou
    // "0000323588101293" são a mesma coisa. Normaliza os DOIS lados da comparação
    // (o valor buscado e o gravado no banco), já que registros antigos podem ter
    // sido salvos com pontuação ou zeros à esquerda.
    const normalized = normalizeUC(unidadeConsumidora);
    if (!normalized) return undefined;

    // Equivalente SQL de normalizeUC. Usa '[^0-9]' em vez de '\D' de propósito:
    // a barra invertida seria consumida pelo escaping da string e o replace viraria no-op.
    const normalizedCol = (col: AnyColumn) =>
      sql`ltrim(regexp_replace(coalesce(${col}, ''), '[^0-9]', '', 'g'), '0')`;

    // Prioriza a UC nova; cai para a legada se não houver match.
    const [byNova] = await db
      .select()
      .from(clientes)
      .where(eq(normalizedCol(clientes.unidadeConsumidoraNova), normalized));
    if (byNova) return byNova;

    const [byLegada] = await db
      .select()
      .from(clientes)
      .where(eq(normalizedCol(clientes.unidadeConsumidora), normalized));
    return byLegada;
  }

  async createCliente(data: InsertCliente): Promise<Cliente> {
    const [cliente] = await db.insert(clientes).values(data).returning();
    return cliente;
  }

  async updateCliente(id: string, data: Partial<InsertCliente>): Promise<Cliente | undefined> {
    const [cliente] = await db
      .update(clientes)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(clientes.id, id))
      .returning();
    return cliente;
  }

  async deleteCliente(id: string): Promise<boolean> {
    await db.delete(clientes).where(eq(clientes.id, id));
    return true;
  }

  // ==================== FATURAS ====================
  async getFaturas(status?: string, usinaId?: string, mesReferencia?: string): Promise<(Fatura & { cliente?: Cliente })[]> {
    let query = db
      .select()
      .from(faturas)
      .leftJoin(clientes, eq(faturas.clienteId, clientes.id))
      .orderBy(desc(faturas.createdAt));

    const result = await query;

    console.log("🔍 DEBUG getFaturas - Total faturas do banco:", result.length);
    console.log("🔍 DEBUG getFaturas - Filtros recebidos:", { status, usinaId, mesReferencia });

    // Log primeiros 3 meses para ver formato
    if (result.length > 0) {
      console.log("🔍 DEBUG getFaturas - Primeiros 3 meses no banco:",
        result.slice(0, 3).map(r => r.faturas.mesReferencia)
      );
    }

    const filtered = result
      .filter((row) => {
        const statusMatch = !status || row.faturas.status === status;
        const usinaMatch = !usinaId || row.faturas.usinaId === usinaId || row.clientes?.usinaId === usinaId;

        // Comparação case-insensitive para mesReferencia (JAN/2026 === Jan/2026 === jan/2026)
        const mesMatch = !mesReferencia ||
          row.faturas.mesReferencia?.toUpperCase() === mesReferencia.toUpperCase();

        return statusMatch && usinaMatch && mesMatch;
      })
      .map((row) => ({
        ...row.faturas,
        cliente: row.clientes || undefined,
      }));

    console.log("🔍 DEBUG getFaturas - Faturas após filtro:", filtered.length);

    return filtered;
  }

  async getFatura(id: string): Promise<Fatura | undefined> {
    const [fatura] = await db.select().from(faturas).where(eq(faturas.id, id));
    return fatura;
  }

  async getFaturaByClienteAndMonth(clienteId: string, mesReferencia: string): Promise<Fatura | undefined> {
    // Comparação case-insensitive para tolerar variações de formato (Mar/2026 vs MAR/2026)
    const rows = await db
      .select()
      .from(faturas)
      .where(eq(faturas.clienteId, clienteId));
    const target = mesReferencia.toUpperCase();
    return rows.find((f) => (f.mesReferencia || "").toUpperCase() === target);
  }

  async getFaturasByCliente(clienteId: string): Promise<Fatura[]> {
    return db.select().from(faturas).where(eq(faturas.clienteId, clienteId));
  }

  async createFatura(data: InsertFatura): Promise<Fatura> {
    const [fatura] = await db.insert(faturas).values(data).returning();
    return fatura;
  }

  async updateFatura(id: string, data: Partial<InsertFatura>): Promise<Fatura | undefined> {
    const [fatura] = await db
      .update(faturas)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(faturas.id, id))
      .returning();
    return fatura;
  }

  async deleteFatura(id: string): Promise<boolean> {
    await db.delete(faturas).where(eq(faturas.id, id));
    return true;
  }

  // ==================== GERAÇÃO MENSAL ====================
  async getGeracoes(): Promise<(GeracaoMensal & { usina?: Usina })[]> {
    const result = await db
      .select()
      .from(geracaoMensal)
      .leftJoin(usinas, eq(geracaoMensal.usinaId, usinas.id))
      .orderBy(desc(geracaoMensal.createdAt));

    return result.map((row) => ({
      ...row.geracao_mensal,
      usina: row.usinas || undefined,
    }));
  }

  async getGeracao(id: string): Promise<GeracaoMensal | undefined> {
    const [geracao] = await db.select().from(geracaoMensal).where(eq(geracaoMensal.id, id));
    return geracao;
  }

  async getGeracaoByUsina(usinaId: string, mesReferencia?: string): Promise<GeracaoMensal[]> {
    if (mesReferencia) {
      return db
        .select()
        .from(geracaoMensal)
        .where(
          and(eq(geracaoMensal.usinaId, usinaId), eq(geracaoMensal.mesReferencia, mesReferencia))
        );
    }
    return db.select().from(geracaoMensal).where(eq(geracaoMensal.usinaId, usinaId));
  }

  async createGeracao(data: InsertGeracaoMensal): Promise<GeracaoMensal> {
    // Check if generation is below 90% of expected
    const usina = await this.getUsina(data.usinaId);
    const alertaBaixaGeracao =
      usina && parseFloat(data.kwhGerado) < parseFloat(usina.producaoMensalPrevista) * 0.9;

    const [geracao] = await db
      .insert(geracaoMensal)
      .values({ ...data, alertaBaixaGeracao })
      .returning();
    return geracao;
  }

  async updateGeracao(
    id: string,
    data: Partial<InsertGeracaoMensal>
  ): Promise<GeracaoMensal | undefined> {
    // Recalculate alert if kwhGerado is updated
    let alertaBaixaGeracao: boolean | undefined;
    if (data.kwhGerado && data.usinaId) {
      const usina = await this.getUsina(data.usinaId);
      alertaBaixaGeracao =
        usina && parseFloat(data.kwhGerado) < parseFloat(usina.producaoMensalPrevista) * 0.9;
    }

    const [geracao] = await db
      .update(geracaoMensal)
      .set({ ...data, ...(alertaBaixaGeracao !== undefined && { alertaBaixaGeracao }) })
      .where(eq(geracaoMensal.id, id))
      .returning();
    return geracao;
  }

  async deleteGeracao(id: string): Promise<boolean> {
    await db.delete(geracaoMensal).where(eq(geracaoMensal.id, id));
    return true;
  }

  // ==================== PREÇOS KWH ====================
  async getPrecosKwh(): Promise<PrecoKwh[]> {
    return db.select().from(precosKwh).orderBy(desc(precosKwh.mesReferencia));
  }

  async getPrecoKwh(id: string): Promise<PrecoKwh | undefined> {
    const [preco] = await db.select().from(precosKwh).where(eq(precosKwh.id, id));
    return preco;
  }

  async getPrecoKwhByMes(mesReferencia: string): Promise<PrecoKwh | undefined> {
    // Comparação case-insensitive para tolerar variações de formato
    const rows = await db.select().from(precosKwh);
    const target = mesReferencia.toUpperCase();
    return rows.find((p) => (p.mesReferencia || "").toUpperCase() === target);
  }

  async createPrecoKwh(data: InsertPrecoKwh): Promise<PrecoKwh> {
    // Calcular preço do kWh usando a fórmula: {(TE+TUSD)/((1-ICMS)*(1-(PIS+COFINS)))}/1000
    const tusd = parseFloat(data.tusd);
    const te = parseFloat(data.te);
    const icms = parseFloat(data.icms) / 100; // Converter % para decimal
    const pis = parseFloat(data.pis) / 100;
    const cofins = parseFloat(data.cofins) / 100;

    const precoKwhCalculado = ((te + tusd) / ((1 - icms) * (1 - (pis + cofins)))) / 1000;

    const [preco] = await db
      .insert(precosKwh)
      .values({ ...data, precoKwhCalculado: precoKwhCalculado.toFixed(6) })
      .returning();
    return preco;
  }

  async updatePrecoKwh(id: string, data: Partial<InsertPrecoKwh>): Promise<PrecoKwh | undefined> {
    // Recalcular preço se qualquer um dos valores mudar
    let precoKwhCalculado: string | undefined;

    // Buscar valores atuais se necessário para o cálculo
    const current = await this.getPrecoKwh(id);
    if (!current) return undefined;

    const tusd = data.tusd !== undefined ? parseFloat(data.tusd) : parseFloat(current.tusd);
    const te = data.te !== undefined ? parseFloat(data.te) : parseFloat(current.te);
    const icms = data.icms !== undefined ? parseFloat(data.icms) / 100 : parseFloat(current.icms) / 100;
    const pis = data.pis !== undefined ? parseFloat(data.pis) / 100 : parseFloat(current.pis) / 100;
    const cofins = data.cofins !== undefined ? parseFloat(data.cofins) / 100 : parseFloat(current.cofins) / 100;

    precoKwhCalculado = (((te + tusd) / ((1 - icms) * (1 - (pis + cofins)))) / 1000).toFixed(6);

    const [preco] = await db
      .update(precosKwh)
      .set({ ...data, precoKwhCalculado })
      .where(eq(precosKwh.id, id))
      .returning();
    return preco;
  }

  async deletePrecoKwh(id: string): Promise<boolean> {
    await db.delete(precosKwh).where(eq(precosKwh.id, id));
    return true;
  }

  async getUltimoPrecoKwh(): Promise<PrecoKwh | undefined> {
    const [preco] = await db
      .select()
      .from(precosKwh)
      .orderBy(desc(precosKwh.createdAt))
      .limit(1);
    return preco;
  }

  // ==================== AUDIT LOGS ====================
  async getAuditLogs(limit = 100): Promise<(AuditLog & { user?: User })[]> {
    const result = await db
      .select()
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    return result.map((row) => ({
      ...row.audit_logs,
      user: row.users || undefined,
    }));
  }

  async createAuditLog(data: InsertAuditLog): Promise<AuditLog> {
    const [log] = await db.insert(auditLogs).values(data).returning();
    return log;
  }

  // ==================== USER PROFILES ====================
  async getUserProfile(userId: string): Promise<UserProfile | undefined> {
    const [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    return profile;
  }

  async upsertUserProfile(data: InsertUserProfile): Promise<UserProfile> {
    const [profile] = await db
      .insert(userProfiles)
      .values(data)
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: { role: data.role, updatedAt: new Date() },
      })
      .returning();
    return profile;
  }

  // ==================== CONFIGURAÇÕES DE RELATÓRIO ====================
  async getRelatorioConfig(usinaId: string): Promise<RelatorioConfig | undefined> {
    const [config] = await db
      .select()
      .from(relatorioConfigs)
      .where(eq(relatorioConfigs.usinaId, usinaId));
    return config;
  }

  async upsertRelatorioConfig(
    usinaId: string,
    data: Partial<InsertRelatorioConfig>,
  ): Promise<RelatorioConfig> {
    const values = {
      usinaId,
      colunas: data.colunas ?? null,
      resumoBoxes: data.resumoBoxes ?? null,
      itensExtras: data.itensExtras ?? null,
    };
    const [config] = await db
      .insert(relatorioConfigs)
      .values(values)
      .onConflictDoUpdate({
        target: relatorioConfigs.usinaId,
        set: {
          colunas: values.colunas,
          resumoBoxes: values.resumoBoxes,
          itensExtras: values.itensExtras,
          updatedAt: new Date(),
        },
      })
      .returning();
    return config;
  }

  // ==================== RELATÓRIOS GERAIS ====================
  async getRelatoriosGerais(): Promise<RelatorioGeral[]> {
    return db.select().from(relatoriosGerais).orderBy(relatoriosGerais.nome);
  }

  async getRelatorioGeral(id: string): Promise<RelatorioGeral | undefined> {
    const [rel] = await db.select().from(relatoriosGerais).where(eq(relatoriosGerais.id, id));
    return rel;
  }

  async createRelatorioGeral(data: InsertRelatorioGeral): Promise<RelatorioGeral> {
    const [rel] = await db.insert(relatoriosGerais).values(data).returning();
    return rel;
  }

  async updateRelatorioGeral(
    id: string,
    data: Partial<InsertRelatorioGeral>,
  ): Promise<RelatorioGeral | undefined> {
    const [rel] = await db
      .update(relatoriosGerais)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(relatoriosGerais.id, id))
      .returning();
    return rel;
  }

  /**
   * Marca uma fatura como incluída/excluída só neste relatório. incluir = null
   * apaga a escolha e a fatura volta a seguir o relatório da usina. Feito no
   * próprio UPDATE para dois cliques seguidos não se sobrescreverem.
   */
  async setRelatorioGeralFatura(
    id: string,
    faturaId: string,
    incluir: boolean | null,
  ): Promise<RelatorioGeral | undefined> {
    const atual = sql`COALESCE(${relatoriosGerais.faturasOverride}, '{}'::jsonb)`;
    const novo =
      incluir === null
        ? sql`${atual} - ${faturaId}::text`
        : sql`${atual} || jsonb_build_object(${faturaId}::text, ${incluir}::boolean)`;
    const [rel] = await db
      .update(relatoriosGerais)
      .set({ faturasOverride: novo as any, updatedAt: new Date() })
      .where(eq(relatoriosGerais.id, id))
      .returning();
    return rel;
  }

  async deleteRelatorioGeral(id: string): Promise<boolean> {
    await db.delete(relatoriosGerais).where(eq(relatoriosGerais.id, id));
    return true;
  }

  async getUsersWithProfiles(): Promise<(User & { profile?: UserProfile })[]> {
    const result = await db
      .select()
      .from(users)
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .orderBy(desc(users.createdAt));

    return result.map((row) => ({
      ...row.users,
      profile: row.user_profiles || undefined,
    }));
  }

  // ==================== USERS ====================
  async getUser(userId: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    return user;
  }

  // ==================== ORGANIZATIONS ====================
  async getOrganizations(): Promise<Organization[]> {
    return await db
      .select()
      .from(organizations)
      .orderBy(desc(organizations.createdAt));
  }

  async getOrganization(organizationId: string): Promise<Organization | undefined> {
    const [organization] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return organization;
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | undefined> {
    const [organization] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug));
    return organization;
  }

  async createOrganization(data: { name: string; slug: string; description?: string }): Promise<Organization> {
    const [organization] = await db
      .insert(organizations)
      .values({
        name: data.name,
        slug: data.slug,
        description: data.description,
        isActive: true,
      })
      .returning();
    return organization;
  }

  async updateOrganization(
    organizationId: string,
    data: Partial<{ name: string; description: string; isActive: boolean }>
  ): Promise<Organization | undefined> {
    const [organization] = await db
      .update(organizations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(organizations.id, organizationId))
      .returning();
    return organization;
  }

  // ==================== ORGANIZATION MEMBERS ====================
  async getOrganizationMember(userId: string): Promise<OrganizationMember | undefined> {
    const [member] = await db
      .select()
      .from(organizationMembers)
      .where(eq(organizationMembers.userId, userId));
    return member;
  }

  async getOrganizationMembers(organizationId: string): Promise<(OrganizationMember & { user?: User })[]> {
    const result = await db
      .select()
      .from(organizationMembers)
      .leftJoin(users, eq(organizationMembers.userId, users.id))
      .where(eq(organizationMembers.organizationId, organizationId))
      .orderBy(desc(organizationMembers.joinedAt));

    return result.map((row) => ({
      ...row.organization_members,
      user: row.users || undefined,
    }));
  }

  async addOrganizationMember(data: { organizationId: string; userId: string; role: string }): Promise<OrganizationMember> {
    const [member] = await db
      .insert(organizationMembers)
      .values({
        organizationId: data.organizationId,
        userId: data.userId,
        role: data.role,
        isActive: true,
      })
      .returning();
    return member;
  }

  async updateOrganizationMember(
    organizationId: string,
    userId: string,
    data: Partial<{ role: string; isActive: boolean }>
  ): Promise<OrganizationMember | undefined> {
    const [member] = await db
      .update(organizationMembers)
      .set(data)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId)
        )
      )
      .returning();
    return member;
  }

  async fixMonthConsistency() {
    let updatedFaturas = 0;
    let deletedFaturas = 0;
    let updatedGeracoes = 0;
    let deletedGeracoes = 0;

    const normalizeMonthReference = (monthRef: string): string => {
      if (!monthRef) return "";
      const parts = monthRef.trim().split("/");
      if (parts.length !== 2) return monthRef;
      
      let [month, year] = parts;
      month = month.charAt(0).toUpperCase() + month.slice(1).toLowerCase();
      if (year.length === 2) {
        year = "20" + year;
      }
      return `${month}/${year}`;
    };

    // Fix Faturas
    const allFaturas = await db.select().from(faturas);
    for (const f of allFaturas) {
      if (!f.mesReferencia) continue;
      
      const normalized = normalizeMonthReference(f.mesReferencia);
      if (normalized !== f.mesReferencia) {
        // Check if collision exists
        const existing = await db.select()
          .from(faturas)
          .where(and(
            eq(faturas.clienteId, f.clienteId),
            eq(faturas.mesReferencia, normalized)
          ));
        
        // Filter out self
        const collision = existing.find(e => e.id !== f.id);

        if (collision) {
          // Duplicate exists, delete this one
          await db.delete(faturas).where(eq(faturas.id, f.id));
          deletedFaturas++;
        } else {
          // No collision, update format
          await db.update(faturas)
            .set({ mesReferencia: normalized })
            .where(eq(faturas.id, f.id));
          updatedFaturas++;
        }
      }
    }

    // Fix Geracoes
    const allGeracoes = await db.select().from(geracaoMensal);
    for (const g of allGeracoes) {
      if (!g.mesReferencia) continue;
      
      const normalized = normalizeMonthReference(g.mesReferencia);
      if (normalized !== g.mesReferencia) {
        // Check if collision exists
        const existing = await db.select()
          .from(geracaoMensal)
          .where(and(
            eq(geracaoMensal.usinaId, g.usinaId),
            eq(geracaoMensal.mesReferencia, normalized)
          ));
        
        const collision = existing.find(e => e.id !== g.id);

        if (collision) {
          // Duplicate exists, delete this one
          await db.delete(geracaoMensal).where(eq(geracaoMensal.id, g.id));
          deletedGeracoes++;
        } else {
          // No collision, update format
          await db.update(geracaoMensal)
            .set({ mesReferencia: normalized })
            .where(eq(geracaoMensal.id, g.id));
          updatedGeracoes++;
        }
      }
    }

    return { updatedFaturas, deletedFaturas, updatedGeracoes, deletedGeracoes };
  }
}

export const storage = new DatabaseStorage();
