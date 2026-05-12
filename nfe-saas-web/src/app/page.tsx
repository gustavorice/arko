"use client";

import React, { useState, useRef, useMemo } from 'react';
import { 
  Receipt, 
  FileText, 
  Settings, 
  Search, 
  Bell, 
  UploadCloud, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  RefreshCcw,
  ArrowRightLeft,
  Plus
} from 'lucide-react';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<'notas' | 'devolucoes' | 'boletos'>('notas');
  const [isUploading, setIsUploading] = useState(false);
  const [isGeneratingReturn, setIsGeneratingReturn] = useState(false);
  const [companyId, setCompanyId] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estados do formulário de Devolução
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [naturezaOperacao, setNaturezaOperacao] = useState('Devolução de Compra');
  const [cfop, setCfop] = useState('5202');

  const [invoices, setInvoices] = useState<any[]>([]);

  const totalGasto = useMemo(() => {
    return invoices.reduce((acc, curr) => acc + curr.rawValue, 0);
  }, [invoices]);

  const handleUploadClick = () => {
    if (!companyId) {
      alert("Por favor, informe o ID da empresa no canto superior direito.");
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('companyId', companyId);

    try {
      const response = await fetch('http://localhost:3001/documents/upload-xml', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.message || 'Erro ao processar arquivo.');

      const doc = result.document;
      setInvoices((prev) => [
        {
          id: doc.id,
          key: doc.accessKey,
          supplier: doc.issuerName || 'Desconhecido',
          rawValue: doc.totalValue,
          date: new Date(doc.issueDate).toLocaleDateString('pt-BR'),
          status: doc.sefazStatus === 'AUTHORIZED' ? 'CONFIRMADA' : 'PENDENTE',
          type: doc.type // IN ou OUT
        },
        ...prev,
      ]);
      alert('Nota de Entrada processada com sucesso!');
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerateReturn = async () => {
    if (!selectedInvoiceId) {
      alert("Selecione uma nota fiscal de entrada.");
      return;
    }

    setIsGeneratingReturn(true);
    try {
      const response = await fetch(`http://localhost:3001/documents/${selectedInvoiceId}/return-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cfop,
          naturezaOperacao
        })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Erro ao emitir devolução.');

      const doc = result.returnInvoice.generatedDoc;
      
      // Adiciona a nota de saída na tabela principal também!
      setInvoices((prev) => [
        {
          id: doc.id,
          key: doc.accessKey,
          supplier: `PARA: ${doc.recipientName || 'Desconhecido'} (DEVOLUÇÃO)`,
          rawValue: doc.totalValue,
          date: new Date(doc.issueDate).toLocaleDateString('pt-BR'),
          status: 'CONFIRMADA', // Simulado
          type: 'OUT'
        },
        ...prev,
      ]);

      alert('Sucesso! NF-e de Devolução emitida e transmitida (Simulação) para a SEFAZ!');
      setActiveTab('notas'); // Volta para a tela inicial para ver a nota gerada
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsGeneratingReturn(false);
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900">
      
      {/* Sidebar */}
      <aside className="w-64 bg-slate-950 text-slate-300 flex flex-col transition-all duration-300 shadow-xl z-10">
        <div className="p-6 flex items-center space-x-3">
          <div className="w-10 h-10 flex items-center justify-center">
            <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" className="w-full h-full rounded-lg shadow-lg shadow-blue-900/30">
              <rect width="200" height="200" fill="#000a5c"/>
              <path d="M100 45 L45 135 L70 140 L100 85 L130 140 L155 135 Z" fill="#ffffff"/>
              <path d="M35 150 Q100 110 165 150" fill="none" stroke="#0066ff" strokeWidth="12" strokeLinecap="round"/>
            </svg>
          </div>
          <span className="text-white font-bold text-xl tracking-tight">Nfe-Arko</span>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-2">
          <button 
            onClick={() => setActiveTab('notas')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'notas' ? 'bg-blue-600/10 text-blue-400' : 'hover:bg-slate-900 hover:text-white'}`}
          >
            <FileText className="w-5 h-5" />
            <span className="font-medium">Gestão de Notas</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('devolucoes')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'devolucoes' ? 'bg-blue-600/10 text-blue-400' : 'hover:bg-slate-900 hover:text-white'}`}
          >
            <ArrowRightLeft className="w-5 h-5" />
            <span className="font-medium">Devoluções</span>
          </button>

          <button 
            onClick={() => setActiveTab('boletos')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'boletos' ? 'bg-blue-600/10 text-blue-400' : 'hover:bg-slate-900 hover:text-white'}`}
          >
            <Receipt className="w-5 h-5" />
            <span className="font-medium">Boletos</span>
          </button>

          <div className="pt-4 mt-4 border-t border-slate-800"></div>

          <button className="w-full flex items-center space-x-3 px-4 py-3 hover:bg-slate-900 rounded-xl transition-colors hover:text-white">
            <Settings className="w-5 h-5" />
            <span className="font-medium">Configurações</span>
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        
        {/* Header */}
        <header className="h-20 bg-white border-b border-slate-200 flex items-center justify-between px-8 z-10">
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            {activeTab === 'notas' && 'Monitor de Notas Fiscais'}
            {activeTab === 'devolucoes' && 'Central de Devoluções'}
            {activeTab === 'boletos' && 'Gestão de Boletos'}
          </h1>
          
          <div className="flex items-center space-x-4">
             <div className="flex items-center space-x-2 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition-colors">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Company ID:</span>
                <input 
                  type="text" 
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  placeholder="Cole o UUID aqui" 
                  className="bg-transparent border-none outline-none text-sm w-56 text-slate-700"
                />
             </div>
             <button className="relative p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Dashboard Views */}
        <div className="flex-1 overflow-y-auto p-8">
          
          {/* TAB: NOTAS */}
          {activeTab === 'notas' && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="grid grid-cols-3 gap-6 mb-8">
                <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-2xl shadow-lg shadow-blue-600/20 text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white opacity-10 rounded-full blur-2xl"></div>
                  <div className="text-blue-100 text-sm font-medium mb-1">Volume Financeiro Movimentado</div>
                  <div className="text-4xl font-bold tracking-tight">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalGasto)}
                  </div>
                </div>
                
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-center items-center">
                  <div className="text-slate-500 text-sm font-medium mb-1">Notas na Sessão Atual</div>
                  <div className="text-3xl font-bold text-slate-800">{invoices.length}</div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-center">
                  <input type="file" accept=".xml" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                  <button 
                    onClick={handleUploadClick}
                    disabled={isUploading}
                    className="w-full py-3 bg-slate-100 hover:bg-blue-50 text-blue-600 font-semibold rounded-xl transition-colors flex items-center justify-center space-x-2 border border-dashed border-blue-200 hover:border-blue-400"
                  >
                    {isUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <UploadCloud className="w-5 h-5" />}
                    <span>{isUploading ? 'Processando XML...' : 'Upload de NF-e (XML)'}</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-100">
                      <th className="px-6 py-4 font-semibold">Tipo</th>
                      <th className="px-6 py-4 font-semibold">Origem / Destino</th>
                      <th className="px-6 py-4 font-semibold">Chave de Acesso</th>
                      <th className="px-6 py-4 font-semibold">Data</th>
                      <th className="px-6 py-4 font-semibold">Valor</th>
                      <th className="px-6 py-4 font-semibold">Status SEFAZ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                          Você ainda não fez upload de nenhuma nota nesta sessão.
                        </td>
                      </tr>
                    )}
                    {invoices.map((invoice, i) => (
                      <tr key={i} className={`hover:bg-slate-50 transition-colors ${invoice.type === 'OUT' ? 'bg-orange-50/30' : ''}`}>
                        <td className="px-6 py-4">
                           {invoice.type === 'OUT' ? (
                             <span className="px-2 py-1 bg-orange-100 text-orange-700 text-xs font-bold rounded">SAÍDA</span>
                           ) : (
                             <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded">ENTRADA</span>
                           )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-800">{invoice.supplier}</div>
                        </td>
                        <td className="px-6 py-4">
                          <code className="text-xs text-slate-500 bg-slate-100 px-2 py-1.5 rounded border border-slate-200">
                            {invoice.key.substring(0, 15)}...
                          </code>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-600">{invoice.date}</td>
                        <td className="px-6 py-4 text-sm font-bold text-slate-800">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(invoice.rawValue)}
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-100">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirmada</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: DEVOLUÇÕES */}
          {activeTab === 'devolucoes' && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto">
              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">Emitir NF-e de Devolução</h2>
                    <p className="text-sm text-slate-500 mt-1">Selecione uma nota de entrada válida para inverter a operação e transmitir para a Sefaz.</p>
                  </div>
                  <div className="p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Nota Fiscal de Entrada Original</label>
                    <select 
                      value={selectedInvoiceId}
                      onChange={(e) => setSelectedInvoiceId(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                    >
                      <option value="">Selecione uma nota de entrada...</option>
                      {invoices.filter(inv => inv.type === 'IN' || !inv.type).map(inv => (
                        <option key={inv.id} value={inv.id}>
                          {inv.supplier} - {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inv.rawValue)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">Natureza da Operação</label>
                      <input 
                        type="text" 
                        value={naturezaOperacao}
                        onChange={(e) => setNaturezaOperacao(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">CFOP da Operação</label>
                      <select 
                        value={cfop}
                        onChange={(e) => setCfop(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                      >
                        <option value="5202">5202 - Devolução de compra p/ comercialização (Dentro do Estado)</option>
                        <option value="5201">5201 - Devolução de compra p/ industrialização</option>
                        <option value="6202">6202 - Devolução de compra (Interestadual)</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-slate-100 flex justify-end space-x-3">
                    <button className="px-6 py-2.5 bg-slate-100 text-slate-600 hover:bg-slate-200 font-semibold rounded-xl transition-colors">
                      Cancelar
                    </button>
                    <button 
                      onClick={handleGenerateReturn}
                      disabled={isGeneratingReturn}
                      className="px-6 py-2.5 bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-400 font-semibold rounded-xl transition-colors shadow-md shadow-blue-600/20 flex items-center space-x-2"
                    >
                      {isGeneratingReturn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      <span>{isGeneratingReturn ? 'Transmitindo para SEFAZ...' : 'Emitir NF-e de Devolução'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: BOLETOS */}
          {activeTab === 'boletos' && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
                <Receipt className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">Módulo Financeiro</h3>
              <p className="text-slate-500 max-w-md mt-2">
                A conciliação de boletos (Integração Febraban) entrará na Fase 2.
              </p>
            </div>
          )}
          
        </div>
      </main>
    </div>
  );
}
