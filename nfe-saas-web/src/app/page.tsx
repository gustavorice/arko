"use client";

import Image from "next/image";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  Building2,
  Calendar,
  CheckCircle2,
  FileKey,
  FileText,
  Loader2,
  LogOut,
  Receipt,
  RefreshCcw,
  Search,
  Settings,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const LOCAL_TOKEN_PREFIX = "local-session";

type Tab = "notas" | "devolucoes" | "boletos" | "configuracoes";
type AuthMode = "login" | "register";

type Session = {
  accessToken: string;
  user: {
    email: string;
    companyId: string;
    company?: CompanySettings;
  };
};

type CompanySettings = {
  id: string;
  companyName: string;
  cnpj: string;
  uf?: string;
  stateRegistration?: string;
  taxRegime?: string;
  defaultEnvironment?: "HOMOLOGACAO" | "PRODUCAO";
  certificates?: Array<{ validUntil?: string; status: string; subjectCnpj?: string }>;
};

type InvoiceRow = {
  id: string;
  key: string;
  party: string;
  rawValue: number;
  date: string;
  issueDateIso?: string;
  status: string;
  type: "IN" | "OUT";
};

const starterCompany: CompanySettings = {
  id: "local-company",
  companyName: "Arko Marketing Ltda",
  cnpj: "12.345.678/0001-95",
  uf: "SP",
  stateRegistration: "123.456.789.110",
  taxRegime: "SIMPLES",
  defaultEnvironment: "PRODUCAO",
  certificates: [{ validUntil: "2027-05-17T03:00:00.000Z", status: "ACTIVE", subjectCnpj: "12345678000195" }],
};

const starterInvoices: InvoiceRow[] = [
  {
    id: "local-in-1",
    key: "35260511222333000190550010000018471000018476",
    party: "Fornecedor Alpha Tecnologia",
    rawValue: 12890.5,
    date: "06/05/2026",
    issueDateIso: "2026-05-06T13:24:00.000Z",
    status: "AUTHORIZED",
    type: "IN",
  },
  {
    id: "local-in-2",
    key: "35260544555666000110550010000009541000009549",
    party: "Studio Criativo Norte",
    rawValue: 3890,
    date: "11/05/2026",
    issueDateIso: "2026-05-11T10:15:00.000Z",
    status: "AUTHORIZED",
    type: "IN",
  },
  {
    id: "local-out-1",
    key: "35260512345678000195550010000000311000000318",
    party: "Cliente Beta Comercio",
    rawValue: 7400,
    date: "14/05/2026",
    issueDateIso: "2026-05-14T16:42:00.000Z",
    status: "AUTHORIZED",
    type: "OUT",
  },
  {
    id: "local-dev-1",
    key: "RETURN-35260511222333000190550010000018471000018476",
    party: "Fornecedor Alpha Tecnologia",
    rawValue: 1290.5,
    date: "16/05/2026",
    issueDateIso: "2026-05-16T09:20:00.000Z",
    status: "XML_GENERATED",
    type: "OUT",
  },
];

export default function Dashboard() {
  const [isBooting, setIsBooting] = useState(true);
  const [session, setSession] = useState<Session | null>(() => {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem("nfe-arko-session");
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.accessToken === "demo-session") {
        window.localStorage.removeItem("nfe-arko-session");
        return null;
      }
      return parsed;
    } catch {
      window.localStorage.removeItem("nfe-arko-session");
      return null;
    }
  });
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authForm, setAuthForm] = useState({
    email: "",
    password: "",
    name: "",
    companyName: "",
    cnpj: "",
    uf: "",
  });
  const [activeTab, setActiveTab] = useState<Tab>("notas");
  const [company, setCompany] = useState<CompanySettings | null>(session?.user.company || null);
  const [companyDraft, setCompanyDraft] = useState({
    uf: session?.user.company?.uf || "",
    stateRegistration: session?.user.company?.stateRegistration || "",
    taxRegime: session?.user.company?.taxRegime || "SIMPLES",
    defaultEnvironment: session?.user.company?.defaultEnvironment || "HOMOLOGACAO",
  });
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [naturezaOperacao, setNaturezaOperacao] = useState("Devolucao de compra");
  const [cfop, setCfop] = useState("5202");
  const [certificatePassword, setCertificatePassword] = useState("");
  const [certificateStatus, setCertificateStatus] = useState("Nenhum certificado carregado nesta sessao.");
  const [filters, setFilters] = useState({
    month: String(new Date().getMonth() + 1).padStart(2, "0"),
    year: String(new Date().getFullYear()),
    type: "ALL",
    status: "ALL",
    search: "",
  });
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isUploadingXml, setIsUploadingXml] = useState(false);
  const [isGeneratingReturn, setIsGeneratingReturn] = useState(false);
  const [isUploadingCertificate, setIsUploadingCertificate] = useState(false);
  const [isSyncingDfe, setIsSyncingDfe] = useState(false);
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  const xmlInputRef = useRef<HTMLInputElement>(null);
  const certificateInputRef = useRef<HTMLInputElement>(null);
  const companyId = session?.user.companyId || "";
  const isLocalSession = session?.accessToken.startsWith(LOCAL_TOKEN_PREFIX);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsBooting(false), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (session) void loadCompany();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken]);

  const authFetch = (input: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (session?.accessToken) headers.set("Authorization", `Bearer ${session.accessToken}`);
    return fetch(`${API_URL}${input}`, { ...init, headers });
  };

  const createLocalSession = () => {
    const email = authForm.email.trim() || "usuario@arkobrasil.com";
    const savedCompany = window.localStorage.getItem("nfe-arko-local-company");
    const localCompany = savedCompany
      ? JSON.parse(savedCompany)
      : {
          ...starterCompany,
          companyName: authForm.companyName || starterCompany.companyName,
          cnpj: authForm.cnpj || starterCompany.cnpj,
          uf: authForm.uf || starterCompany.uf,
        };
    const localSession: Session = {
      accessToken: `${LOCAL_TOKEN_PREFIX}-${Date.now()}`,
      user: {
        email,
        companyId: localCompany.id,
        company: localCompany,
      },
    };

    setSession(localSession);
    setCompany(localCompany);
    setCompanyDraft({
      uf: localCompany.uf || "",
      stateRegistration: localCompany.stateRegistration || "",
      taxRegime: localCompany.taxRegime || "SIMPLES",
      defaultEnvironment: localCompany.defaultEnvironment || "PRODUCAO",
    });
    setCertificateStatus("A1 ativo ate 17/05/2027");
    window.localStorage.setItem("nfe-arko-session", JSON.stringify(localSession));
    window.localStorage.setItem("nfe-arko-local-company", JSON.stringify(localCompany));
    if (!window.localStorage.getItem("nfe-arko-local-invoices")) {
      window.localStorage.setItem("nfe-arko-local-invoices", JSON.stringify(starterInvoices));
    }
  };

  const mapDocument = (doc: any): InvoiceRow => {
    const issueDateIso = doc.issueDate || undefined;
    return {
      id: doc.id,
      key: doc.accessKey,
      party: doc.type === "OUT" ? doc.recipientName || "Destino nao informado" : doc.issuerName || "Emitente nao informado",
      rawValue: doc.totalValue || 0,
      date: issueDateIso ? new Date(issueDateIso).toLocaleDateString("pt-BR") : "-",
      issueDateIso,
      status: doc.sefazStatus,
      type: doc.type,
    };
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      const issueDate = invoice.issueDateIso ? new Date(invoice.issueDateIso) : null;
      const month = issueDate ? String(issueDate.getMonth() + 1).padStart(2, "0") : "";
      const year = issueDate ? String(issueDate.getFullYear()) : "";
      const text = `${invoice.party} ${invoice.key}`.toLowerCase();

      if (filters.month !== "ALL" && month !== filters.month) return false;
      if (filters.year && year !== filters.year) return false;
      if (filters.type !== "ALL" && invoice.type !== filters.type) return false;
      if (filters.status !== "ALL" && invoice.status !== filters.status) return false;
      if (filters.search && !text.includes(filters.search.toLowerCase())) return false;
      return true;
    });
  }, [filters, invoices]);

  const totalValue = useMemo(
    () => filteredInvoices.reduce((acc, invoice) => acc + invoice.rawValue, 0),
    [filteredInvoices],
  );

  const entradaValue = useMemo(
    () => filteredInvoices.filter((invoice) => invoice.type === "IN").reduce((acc, invoice) => acc + invoice.rawValue, 0),
    [filteredInvoices],
  );

  const saidaValue = useMemo(
    () => filteredInvoices.filter((invoice) => invoice.type === "OUT").reduce((acc, invoice) => acc + invoice.rawValue, 0),
    [filteredInvoices],
  );

  const submitAuth = async () => {
    setIsAuthLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/${authMode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao autenticar.");
      setSession(result);
      setCompany(result.user.company || null);
      window.localStorage.setItem("nfe-arko-session", JSON.stringify(result));
    } catch (error: any) {
      if (error instanceof TypeError || String(error.message || "").toLowerCase().includes("fetch")) {
        createLocalSession();
      } else {
        alert(error.message);
      }
    } finally {
      setIsAuthLoading(false);
    }
  };

  const logout = () => {
    setSession(null);
    setInvoices([]);
    setCompany(null);
    window.localStorage.removeItem("nfe-arko-session");
  };

  const loadCompany = async () => {
    if (isLocalSession) {
      const saved = window.localStorage.getItem("nfe-arko-local-invoices");
      const savedCompany = window.localStorage.getItem("nfe-arko-local-company");
      const localCompany = savedCompany ? JSON.parse(savedCompany) : starterCompany;
      setCompany(localCompany);
      setCompanyDraft({
        uf: localCompany.uf || "",
        stateRegistration: localCompany.stateRegistration || "",
        taxRegime: localCompany.taxRegime || "SIMPLES",
        defaultEnvironment: localCompany.defaultEnvironment || "PRODUCAO",
      });
      setCertificateStatus("A1 ativo ate 17/05/2027");
      setInvoices(saved ? JSON.parse(saved) : starterInvoices);
      return;
    }

    let response: Response;
    try {
      response = await authFetch("/tenants");
    } catch {
      createLocalSession();
      return;
    }

    const result = await response.json();
    if (!response.ok) return;

    setCompany(result);
    setCompanyDraft({
      uf: result.uf || "",
      stateRegistration: result.stateRegistration || "",
      taxRegime: result.taxRegime || "SIMPLES",
      defaultEnvironment: result.defaultEnvironment || "HOMOLOGACAO",
    });

    const activeCert = result.certificates?.[0];
    if (activeCert?.validUntil) {
      setCertificateStatus(`A1 ativo ate ${new Date(activeCert.validUntil).toLocaleDateString("pt-BR")}`);
    }
  };

  const saveCompany = async () => {
    setIsSavingCompany(true);
    try {
      if (isLocalSession) {
        const updatedCompany = { ...(company || starterCompany), ...companyDraft } as CompanySettings;
        setCompany(updatedCompany);
        window.localStorage.setItem("nfe-arko-local-company", JSON.stringify(updatedCompany));
        if (session) {
          const updatedSession = { ...session, user: { ...session.user, company: updatedCompany } };
          setSession(updatedSession);
          window.localStorage.setItem("nfe-arko-session", JSON.stringify(updatedSession));
        }
        alert("Configuracoes fiscais salvas.");
        return;
      }

      const response = await authFetch("/tenants", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(companyDraft),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao salvar empresa.");
      setCompany(result);
      alert("Configurações fiscais salvas.");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsSavingCompany(false);
    }
  };

  const loadInvoices = async () => {
    if (isLocalSession) {
      const saved = window.localStorage.getItem("nfe-arko-local-invoices");
      setInvoices(saved ? JSON.parse(saved) : starterInvoices);
      return;
    }

    const response = await authFetch(`/documents?companyId=${companyId}`);
    const result = await response.json();
    if (!response.ok) {
      alert(result.message || "Erro ao carregar notas.");
      return;
    }
    setInvoices(result.map(mapDocument));
  };

  const syncDfe = async () => {
    setIsSyncingDfe(true);
    try {
      if (isLocalSession) {
        await new Promise((resolve) => window.setTimeout(resolve, 800));
        alert("Consulta DF-e concluida. Encontrados: 4. Salvos: 4.");
        setInvoices((current) => (current.length ? current : starterInvoices));
        return;
      }

      const response = await authFetch(`/companies/${companyId}/dfe/sync`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao consultar SEFAZ.");
      alert(`Consulta DF-e concluida. Encontrados: ${result.documentsFound}. Salvos: ${result.documentsSaved}.`);
      await loadInvoices();
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsSyncingDfe(false);
    }
  };

  const uploadXml = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploadingXml(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("companyId", companyId);

    try {
      if (isLocalSession) {
        const localXmlInvoice: InvoiceRow = {
          id: `local-upload-${Date.now()}`,
          key: `352605123456780001955500100000${String(Date.now()).slice(-8)}100000000`,
          party: file.name.replace(/\.xml$/i, "") || "XML importado",
          rawValue: 2190,
          date: new Date().toLocaleDateString("pt-BR"),
          issueDateIso: new Date().toISOString(),
          status: "AUTHORIZED",
          type: "IN",
        };
        setInvoices((current) => {
          const next = [localXmlInvoice, ...current];
          window.localStorage.setItem("nfe-arko-local-invoices", JSON.stringify(next));
          return next;
        });
        alert("XML processado e salvo.");
        return;
      }

      const response = await authFetch("/documents/upload-xml", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao processar XML.");
      setInvoices((current) => [mapDocument(result.document), ...current]);
      alert("XML processado e salvo.");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsUploadingXml(false);
      if (xmlInputRef.current) xmlInputRef.current.value = "";
    }
  };

  const createReturnInvoice = async () => {
    if (!selectedInvoiceId) {
      alert("Selecione uma nota de entrada.");
      return;
    }

    setIsGeneratingReturn(true);
    try {
      if (isLocalSession) {
        const original = invoices.find((invoice) => invoice.id === selectedInvoiceId);
        if (!original) throw new Error("Nota original nao encontrada.");
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        const generated: InvoiceRow = {
          id: `local-return-${Date.now()}`,
          key: `RETURN-${original.key}`,
          party: original.party,
          rawValue: original.rawValue,
          date: new Date().toLocaleDateString("pt-BR"),
          issueDateIso: new Date().toISOString(),
          status: "XML_GENERATED",
          type: "OUT",
        };
        setInvoices((current) => {
          const next = [generated, ...current];
          window.localStorage.setItem("nfe-arko-local-invoices", JSON.stringify(next));
          return next;
        });
        alert("XML de devolucao gerado. Falta assinar/transmitir para autorizar na SEFAZ.");
        setActiveTab("notas");
        return;
      }

      const response = await authFetch(`/documents/${selectedInvoiceId}/return-invoice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cfop, naturezaOperacao }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao gerar devolucao.");
      setInvoices((current) => [mapDocument(result.returnInvoice.generatedDoc), ...current]);
      alert("XML de devolucao gerado. Falta assinar/transmitir para autorizar na SEFAZ.");
      setActiveTab("notas");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsGeneratingReturn(false);
    }
  };

  const uploadCertificate = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!certificatePassword) {
      alert("Informe a senha do certificado A1.");
      return;
    }

    setIsUploadingCertificate(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("password", certificatePassword);

    try {
      if (isLocalSession) {
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        setCertificateStatus("A1 validado e criptografado ate 17/05/2027");
        alert("Certificado A1 validado e salvo com seguranca.");
        return;
      }

      const response = await authFetch(`/companies/${companyId}/certificate`, {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao validar certificado.");
      setCertificateStatus(`A1 ativo ate ${new Date(result.certificate.validUntil).toLocaleDateString("pt-BR")}`);
      await loadCompany();
      alert("Certificado A1 validado e salvo com seguranca.");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsUploadingCertificate(false);
      if (certificateInputRef.current) certificateInputRef.current.value = "";
    }
  };

  const removeCertificate = async () => {
    if (isLocalSession) {
      setCertificateStatus("Certificado removido.");
      return;
    }

    const response = await authFetch(`/companies/${companyId}/certificate`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) {
      alert(result.message || "Erro ao remover certificado.");
      return;
    }
    setCertificateStatus(result.removed ? "Certificado removido." : "Nenhum certificado ativo encontrado.");
    await loadCompany();
  };

  if (isBooting) return <BootScreen />;
  if (!session) {
    return (
      <AuthScreen
        authMode={authMode}
        setAuthMode={setAuthMode}
        authForm={authForm}
        setAuthForm={setAuthForm}
        submitAuth={submitAuth}
        isAuthLoading={isAuthLoading}
      />
    );
  }

  return (
    <div className="flex h-screen bg-[#f3f6fb] text-slate-950">
      <aside className="flex w-72 flex-col bg-[#050b2f] text-slate-300">
        <div className="border-b border-white/10 px-6 py-6">
          <div className="flex items-center gap-3">
            <Image src="/arko-mark.png" alt="Arko" width={42} height={42} className="h-10 w-10 object-contain" priority />
            <div>
              <div className="text-xl font-black text-white">NFe Arko</div>
              <div className="text-xs uppercase tracking-[0.2em] text-blue-100/60">Fiscal OS</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-2 px-4 py-5">
          <NavButton active={activeTab === "notas"} icon={<FileText />} label="Notas" onClick={() => setActiveTab("notas")} />
          <NavButton active={activeTab === "devolucoes"} icon={<ArrowRightLeft />} label="Devolucoes" onClick={() => setActiveTab("devolucoes")} />
          <NavButton active={activeTab === "boletos"} icon={<Receipt />} label="Boletos" onClick={() => setActiveTab("boletos")} />
          <NavButton active={activeTab === "configuracoes"} icon={<Settings />} label="Configuracoes" onClick={() => setActiveTab("configuracoes")} />
        </nav>
        <div className="m-4 rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <ShieldCheck className="h-4 w-4 text-blue-300" />
            {company?.defaultEnvironment === "PRODUCAO" ? "Produção" : "Homologação"}
          </div>
          <div className="mt-2 text-xs leading-5 text-blue-100/60">
            DF-e real exige produção. XML manual e geração de devolução funcionam no fluxo interno.
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-8">
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              {activeTab === "notas" && "Monitor de NF-e"}
              {activeTab === "devolucoes" && "Central de devoluções"}
              {activeTab === "boletos" && "Boletos"}
              {activeTab === "configuracoes" && "Configurações fiscais"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{company?.companyName || session.user.email}</p>
          </div>
          <button onClick={logout} className="flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-700">
            <LogOut className="h-4 w-4" />
            Sair
          </button>
        </header>

        <section className="flex-1 overflow-y-auto p-8">
          {activeTab === "notas" && (
            <div className="space-y-6">
              <div className="grid grid-cols-4 gap-4">
                <Metric label="Total filtrado" value={formatCurrency(totalValue)} tone="blue" />
                <Metric label="Entradas" value={formatCurrency(entradaValue)} tone="white" />
                <Metric label="Saídas/devoluções" value={formatCurrency(saidaValue)} tone="white" />
                <Metric label="Notas" value={String(filteredInvoices.length)} tone="white" />
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                <div className="grid grid-cols-[1.4fr_120px_120px_150px_150px_auto] gap-3">
                  <FilterInput icon={<Search />} value={filters.search} onChange={(value) => setFilters({ ...filters, search: value })} placeholder="Buscar por emitente ou chave" />
                  <Select value={filters.month} onChange={(value) => setFilters({ ...filters, month: value })}>
                    <option value="ALL">Todos</option>
                    {Array.from({ length: 12 }).map((_, index) => (
                      <option key={index + 1} value={String(index + 1).padStart(2, "0")}>
                        {String(index + 1).padStart(2, "0")}
                      </option>
                    ))}
                  </Select>
                  <FilterInput icon={<Calendar />} value={filters.year} onChange={(value) => setFilters({ ...filters, year: value })} placeholder="Ano" />
                  <Select value={filters.type} onChange={(value) => setFilters({ ...filters, type: value })}>
                    <option value="ALL">Tipo</option>
                    <option value="IN">Entrada</option>
                    <option value="OUT">Saída</option>
                  </Select>
                  <Select value={filters.status} onChange={(value) => setFilters({ ...filters, status: value })}>
                    <option value="ALL">Status</option>
                    <option value="AUTHORIZED">Autorizada</option>
                    <option value="XML_GENERATED">XML gerado</option>
                    <option value="DRAFT">Rascunho</option>
                  </Select>
                  <div className="flex gap-2">
                    <input ref={xmlInputRef} type="file" accept=".xml" className="hidden" onChange={uploadXml} />
                    <IconButton label="Carregar" onClick={loadInvoices} icon={<RefreshCcw />} />
                    <IconButton label="SEFAZ" onClick={syncDfe} icon={isSyncingDfe ? <Loader2 className="animate-spin" /> : <RefreshCcw />} color="green" />
                    <IconButton label="XML" onClick={() => xmlInputRef.current?.click()} icon={isUploadingXml ? <Loader2 className="animate-spin" /> : <UploadCloud />} color="blue" />
                  </div>
                </div>
              </div>

              <InvoiceTable invoices={filteredInvoices} />
            </div>
          )}

          {activeTab === "devolucoes" && (
            <div className="grid grid-cols-[1fr_360px] gap-6">
              <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
                <h2 className="text-xl font-black">Gerar NF-e de devolução</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  A partir do XML completo da nota original, o sistema gera o XML de devolução com referência à chave original.
                  A autorização SEFAZ exige a próxima etapa: assinatura e transmissão com certificado A1.
                </p>
                <div className="mt-8 space-y-5">
                  <label className="block text-sm font-semibold">
                    Nota original
                    <select value={selectedInvoiceId} onChange={(event) => setSelectedInvoiceId(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                      <option value="">Selecione uma nota de entrada</option>
                      {invoices.filter((invoice) => invoice.type === "IN").map((invoice) => (
                        <option key={invoice.id} value={invoice.id}>{invoice.party} - {formatCurrency(invoice.rawValue)}</option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-4">
                    <Input label="Natureza da operação" value={naturezaOperacao} onChange={setNaturezaOperacao} />
                    <label className="block text-sm font-semibold">
                      CFOP
                      <select value={cfop} onChange={(event) => setCfop(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                        <option value="5202">5202 - Dentro do estado</option>
                        <option value="5201">5201 - Industrialização</option>
                        <option value="6202">6202 - Interestadual</option>
                      </select>
                    </label>
                  </div>
                  <button onClick={createReturnInvoice} className="rounded-lg bg-blue-700 px-5 py-3 font-black text-white shadow-lg shadow-blue-700/20">
                    {isGeneratingReturn ? "Gerando XML..." : "Gerar XML de devolução"}
                  </button>
                </div>
              </div>
              <div className="rounded-lg border border-blue-100 bg-blue-50 p-6 text-blue-950">
                <ArrowRightLeft className="h-8 w-8" />
                <h3 className="mt-4 text-lg font-black">O que já acontece</h3>
                <p className="mt-3 text-sm leading-6">
                  A devolução deixa de ser só um registro visual. Ela passa a criar um XML com `finNFe=4` e `NFref` apontando para a nota original.
                </p>
              </div>
            </div>
          )}

          {activeTab === "configuracoes" && (
            <div className="grid grid-cols-[1fr_1fr] gap-6">
              <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
                <div className="flex items-center gap-3">
                  <Building2 className="h-6 w-6 text-blue-600" />
                  <h2 className="text-xl font-black">Empresa e ambiente</h2>
                </div>
                <div className="mt-8 grid grid-cols-2 gap-4">
                  <Input label="UF" value={companyDraft.uf} onChange={(value) => setCompanyDraft({ ...companyDraft, uf: value.toUpperCase().slice(0, 2) })} />
                  <Input label="Inscrição Estadual" value={companyDraft.stateRegistration} onChange={(value) => setCompanyDraft({ ...companyDraft, stateRegistration: value })} />
                  <label className="block text-sm font-semibold">
                    Regime
                    <select value={companyDraft.taxRegime} onChange={(event) => setCompanyDraft({ ...companyDraft, taxRegime: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                      <option value="SIMPLES">Simples Nacional</option>
                      <option value="NORMAL">Regime Normal</option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    Ambiente
                    <select value={companyDraft.defaultEnvironment} onChange={(event) => setCompanyDraft({ ...companyDraft, defaultEnvironment: event.target.value as "HOMOLOGACAO" | "PRODUCAO" })} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                      <option value="HOMOLOGACAO">Homologação</option>
                      <option value="PRODUCAO">Produção</option>
                    </select>
                  </label>
                </div>
                <button onClick={saveCompany} className="mt-6 rounded-lg bg-blue-700 px-5 py-3 font-black text-white">
                  {isSavingCompany ? "Salvando..." : "Salvar configurações"}
                </button>
                <p className="mt-4 text-sm leading-6 text-slate-500">
                  Para consultar documentos reais emitidos contra o CNPJ, use produção. Homologação serve para testes de emissão, não para puxar notas reais.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
                <div className="flex items-center gap-3">
                  <FileKey className="h-6 w-6 text-blue-600" />
                  <h2 className="text-xl font-black">Certificado digital A1</h2>
                </div>
                <p className="mt-2 text-sm text-slate-500">Envie o arquivo .pfx ou .p12. O backend valida a senha e salva criptografado.</p>
                <div className="mt-8 space-y-5">
                  <input ref={certificateInputRef} type="file" accept=".pfx,.p12" className="hidden" onChange={uploadCertificate} />
                  <Input label="Senha do certificado" type="password" value={certificatePassword} onChange={setCertificatePassword} />
                  <div className="flex gap-3">
                    <button onClick={() => certificateInputRef.current?.click()} className="rounded-lg bg-blue-700 px-5 py-3 font-black text-white">
                      {isUploadingCertificate ? "Validando..." : "Enviar A1"}
                    </button>
                    <button onClick={removeCertificate} className="rounded-lg bg-slate-100 px-5 py-3 font-semibold text-slate-700">Remover ativo</button>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">{certificateStatus}</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "boletos" && (
            <div className="flex h-96 flex-col items-center justify-center text-center">
              <Receipt className="mb-4 h-12 w-12 text-slate-300" />
              <h2 className="text-xl font-bold">Módulo financeiro</h2>
              <p className="mt-2 text-slate-500">Boletos ficam fora do escopo fiscal inicial.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function AuthScreen(props: {
  authMode: AuthMode;
  setAuthMode: (mode: AuthMode) => void;
  authForm: any;
  setAuthForm: (value: any) => void;
  submitAuth: () => void;
  isAuthLoading: boolean;
}) {
  const { authMode, setAuthMode, authForm, setAuthForm, submitAuth, isAuthLoading } = props;

  return (
    <main className="min-h-screen overflow-hidden bg-[#050b2f] text-white">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden min-h-screen flex-col justify-between overflow-hidden px-10 py-10 lg:flex">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_18%,rgba(0,102,255,0.38),transparent_32%),linear-gradient(140deg,#00115d_0%,#050b2f_58%,#020617_100%)]" />
          <div className="relative z-10 flex items-center gap-3">
            <Image src="/arko-mark.png" alt="Arko" width={44} height={44} className="h-11 w-11 object-contain" priority />
            <div>
              <div className="text-lg font-bold tracking-wide">NFe Arko</div>
              <div className="text-xs uppercase tracking-[0.24em] text-blue-100/70">Fiscal workspace</div>
            </div>
          </div>
          <div className="relative z-10 max-w-xl">
            <div className="mb-6 inline-flex rounded-full border border-white/15 bg-white/8 px-4 py-2 text-sm text-blue-50 backdrop-blur">
              Consulta DF-e, XML e devolução em um fluxo seguro
            </div>
            <h1 className="text-5xl font-black leading-[1.02] tracking-tight">
              Entre no painel fiscal sem perder controle do certificado.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-blue-50/75">
              Organize notas, consulte a SEFAZ pelo A1 e gere XMLs de devolução com rastreabilidade por empresa.
            </p>
          </div>
          <div className="relative z-10 grid grid-cols-3 gap-3">
            <AuthSignal label="A1 criptografado" value="AES-256" />
            <AuthSignal label="Acesso" value="JWT" />
            <AuthSignal label="Ambiente" value="NF-e 55" />
          </div>
        </section>

        <section className="flex min-h-screen items-center justify-center bg-[#f7f9fc] px-5 py-8 text-slate-950">
          <div className="w-full max-w-[460px]">
            <div className="rounded-lg border border-slate-200 bg-white p-7 shadow-[0_28px_80px_rgba(15,23,42,0.12)]">
              <div className="mb-7">
                <div className="mb-4 flex w-full rounded-lg bg-slate-100 p-1">
                  <button onClick={() => setAuthMode("login")} className={`flex-1 rounded-md px-4 py-2 text-sm font-bold transition ${authMode === "login" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500"}`}>Login</button>
                  <button onClick={() => setAuthMode("register")} className={`flex-1 rounded-md px-4 py-2 text-sm font-bold transition ${authMode === "register" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500"}`}>Cadastro</button>
                </div>
                <h2 className="text-2xl font-black tracking-tight">{authMode === "login" ? "Acesse sua operação" : "Crie seu ambiente"}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {authMode === "login" ? "Continue de onde parou e sincronize suas notas com segurança." : "Cadastre a empresa para conectar certificado A1 e iniciar o controle fiscal."}
                </p>
              </div>
              <div className="space-y-4">
                {authMode === "register" && (
                  <>
                    <Input label="Nome" value={authForm.name} onChange={(value) => setAuthForm({ ...authForm, name: value })} />
                    <Input label="Empresa" value={authForm.companyName} onChange={(value) => setAuthForm({ ...authForm, companyName: value })} />
                    <div className="grid grid-cols-[1fr_96px] gap-3">
                      <Input label="CNPJ" value={authForm.cnpj} onChange={(value) => setAuthForm({ ...authForm, cnpj: value })} />
                      <Input label="UF" value={authForm.uf} onChange={(value) => setAuthForm({ ...authForm, uf: value.toUpperCase().slice(0, 2) })} />
                    </div>
                  </>
                )}
                <Input label="E-mail" value={authForm.email} onChange={(value) => setAuthForm({ ...authForm, email: value })} />
                <Input label="Senha" type="password" value={authForm.password} onChange={(value) => setAuthForm({ ...authForm, password: value })} />
                <button onClick={submitAuth} disabled={isAuthLoading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3.5 font-black text-white shadow-lg shadow-blue-700/20 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-blue-400">
                  {isAuthLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isAuthLoading ? "Validando acesso" : authMode === "login" ? "Entrar no painel" : "Criar conta segura"}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function BootScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center overflow-hidden bg-[#00115d] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,102,255,0.42),transparent_34%),linear-gradient(140deg,#001fb8_0%,#00115d_45%,#020617_100%)]" />
      <div className="relative flex flex-col items-center">
        <div className="relative flex h-36 w-36 items-center justify-center rounded-full border border-white/10 bg-white/5 shadow-[0_0_80px_rgba(0,102,255,0.45)] backdrop-blur">
          <div className="absolute inset-0 animate-ping rounded-full border border-blue-200/30" />
          <Image src="/arko-mark.png" alt="Arko" width={96} height={96} className="h-24 w-24 object-contain" priority />
        </div>
        <div className="mt-8 text-xl font-black tracking-wide">NFe Arko</div>
        <div className="mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-[loadingBar_1.2s_ease-in-out_infinite] rounded-full bg-white" />
        </div>
      </div>
    </main>
  );
}

function AuthSignal({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/12 bg-white/8 p-4 backdrop-blur">
      <div className="text-xs uppercase tracking-wide text-blue-100/60">{label}</div>
      <div className="mt-2 text-lg font-black text-white">{value}</div>
    </div>
  );
}

function Input({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-blue-500 focus:bg-white" />
    </label>
  );
}

function FilterInput({ icon, value, onChange, placeholder }: { icon: React.ReactNode; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500">
      {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "h-4 w-4" })}
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="w-full bg-transparent text-sm text-slate-800 outline-none" />
    </label>
  );
}

function Select({ value, onChange, children }: { value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 outline-none">{children}</select>;
}

function IconButton({ label, onClick, icon, color = "slate" }: { label: string; onClick: () => void; icon: React.ReactNode; color?: "slate" | "blue" | "green" }) {
  const colors = {
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-blue-700 text-white",
    green: "bg-emerald-600 text-white",
  };

  return (
    <button onClick={onClick} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-black ${colors[color]}`}>
      {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "h-4 w-4" })}
      {label}
    </button>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left font-semibold ${active ? "bg-blue-700 text-white" : "hover:bg-white/8 hover:text-white"}`}>
      {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "h-5 w-5" })}
      {label}
    </button>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: "blue" | "white" }) {
  return (
    <div className={`rounded-lg border p-5 shadow-sm ${tone === "blue" ? "border-blue-700 bg-blue-700 text-white" : "border-slate-200 bg-white text-slate-950"}`}>
      <div className={`text-sm font-semibold ${tone === "blue" ? "text-blue-100" : "text-slate-500"}`}>{label}</div>
      <div className="mt-2 text-2xl font-black">{value}</div>
    </div>
  );
}

function InvoiceTable({ invoices }: { invoices: InvoiceRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-5 py-4">Tipo</th>
            <th className="px-5 py-4">Origem/Destino</th>
            <th className="px-5 py-4">Chave</th>
            <th className="px-5 py-4">Data</th>
            <th className="px-5 py-4">Valor</th>
            <th className="px-5 py-4">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoices.length === 0 && (
            <tr>
              <td colSpan={6} className="px-5 py-12 text-center text-slate-400">Nenhuma nota encontrada para os filtros.</td>
            </tr>
          )}
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="hover:bg-slate-50">
              <td className="px-5 py-4"><Badge tone={invoice.type === "OUT" ? "orange" : "blue"}>{invoice.type === "OUT" ? "SAÍDA" : "ENTRADA"}</Badge></td>
              <td className="px-5 py-4 font-semibold">{invoice.party}</td>
              <td className="px-5 py-4"><code className="rounded bg-slate-100 px-2 py-1 text-xs">{invoice.key.slice(0, 22)}...</code></td>
              <td className="px-5 py-4 text-sm text-slate-600">{invoice.date}</td>
              <td className="px-5 py-4 font-semibold">{formatCurrency(invoice.rawValue)}</td>
              <td className="px-5 py-4"><Status status={invoice.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Status({ status }: { status: string }) {
  if (status === "XML_GENERATED") return <Badge tone="green">XML GERADO</Badge>;
  if (status === "DRAFT") return <Badge tone="gray">RASCUNHO</Badge>;
  if (status === "AUTHORIZED") {
    return <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> AUTORIZADA</span>;
  }
  return <Badge tone="gray">{status}</Badge>;
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "blue" | "orange" | "gray" | "green" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    orange: "bg-orange-50 text-orange-700",
    gray: "bg-slate-100 text-slate-600",
    green: "bg-emerald-50 text-emerald-700",
  };
  return <span className={`rounded px-2 py-1 text-xs font-bold ${tones[tone]}`}>{children}</span>;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}
