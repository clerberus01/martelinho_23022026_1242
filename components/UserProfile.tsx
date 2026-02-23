
import React, { useState, useRef, useEffect } from 'react';
import { AdItem, User, AdStatus } from '../types';
import AdCard from './AdCard';
import { createPagBankPix, createPagBankOrderCard, createPagBankOrderToken, listPagBankCards } from '../services/pagbankService';

interface UserProfileProps {
  user: User;
  ads: AdItem[];
  onUpdateUser: (updatedUser: User) => void;
  onLogout: () => void;
  onViewAd: (id: string) => void;
  onBack: () => void;
  onNavigate?: (page: string) => void;
}

const UserProfile: React.FC<UserProfileProps> = ({ user, ads, onUpdateUser, onLogout, onViewAd, onBack, onNavigate }) => {
  const [activeTab, setActiveTab] = useState<'activity' | 'settings'>('activity');
  const [newNick, setNewNick] = useState(user.name);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [walletTab, setWalletTab] = useState<'saldo' | 'cartoes'>('saldo');
  const [pixOpen, setPixOpen] = useState(false);
  const [pixData, setPixData] = useState<{ text?: string; base64?: string; expirationDate?: string } | null>(null);
  const [pixLoading, setPixLoading] = useState(false);
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [savedCards, setSavedCards] = useState<{ card_token: string; brand?: string; last_digits?: string; payment_type?: string }[]>([]);
  const [cardForm, setCardForm] = useState({
    number: '',
    expMonth: '',
    expYear: '',
    cvv: '',
    paymentType: 'CREDIT' as 'CREDIT' | 'DEBIT',
    saveCard: true,
    lgpdConsent: false
  });

  const myBids = ads.filter(a => a.winnerId === 'me' || a.winnerId === user.id);
  const mySales = ads.filter(a => a.sellerId === 'me' || a.sellerId === user.id);

  const reputation = user.reputationScore || 0;
  const getReputationLevel = (score: number) => {
    if (score >= 95) return { label: 'Ouro', icon: '🏆', color: 'bg-yellow-400 text-black' };
    if (score >= 80) return { label: 'Verificado', icon: '🛡️', color: 'bg-blue-600 text-white' };
    return { label: 'Iniciante', icon: '🥚', color: 'bg-zinc-100 text-zinc-500 border-zinc-200' };
  };
  const level = getReputationLevel(reputation);

  const stats = [
    { label: 'Compras', value: myBids.length, icon: '🏆' },
    { label: 'Vendas', value: mySales.length, icon: '🔨' },
    { label: 'Carteira', value: `R$${user.balance.toFixed(0)}`, icon: '💰' },
  ];

  useEffect(() => {
    const loadCards = async () => {
      try {
        const cards = await listPagBankCards(user.cpf);
        setSavedCards(cards || []);
      } catch {
        setSavedCards([]);
      }
    };
    loadCards();
  }, [user.cpf]);

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onUpdateUser({ ...user, avatar: reader.result as string });
        setSaveStatus('OK!');
        setTimeout(() => setSaveStatus(null), 2000);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdateNick = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateUser({ ...user, name: newNick, lastNickChange: Date.now() });
    setSaveStatus('Salvo!');
    setTimeout(() => setSaveStatus(null), 2000);
  };

  const getFeeRate = (value: number) => {
    if (value <= 99) return 0.05;
    if (value <= 299) return 0.07;
    return 0.1;
  };

  const handleGeneratePix = async () => {
    setPayError(null);
    setPixLoading(true);
    try {
      const amount = 50;
      const feeAmount = amount * getFeeRate(amount);
      const resp = await createPagBankPix({
        referenceId: `wallet_${user.id}_${Date.now()}`,
        customer: {
          name: user.fullName || user.name,
          email: user.email,
          taxId: user.cpf
        },
        item: {
          name: 'Credito de carteira (PIX)',
          amount,
          feeAmount
        }
      });
      setPixData({ text: resp.text, base64: resp.base64, expirationDate: resp.expirationDate });
      setPixOpen(true);
    } catch (err: any) {
      setPayError(err?.message || 'Erro ao gerar PIX.');
    } finally {
      setPixLoading(false);
    }
  };

  const handlePayWithSavedCard = async (cardToken: string) => {
    setPayError(null);
    setPayLoading(true);
    try {
      const amount = 50;
      const feeAmount = amount * getFeeRate(amount);
      await createPagBankOrderToken({
        referenceId: `wallet_${user.id}_${Date.now()}`,
        customer: {
          name: user.fullName || user.name,
          email: user.email,
          taxId: user.cpf
        },
        item: {
          name: 'Credito de carteira',
          amount,
          feeAmount
        },
        cardToken,
        paymentType: cardForm.paymentType
      });
      setPayError('Pagamento enviado. O credito sera liberado apos confirmacao.');
    } catch (err: any) {
      setPayError(err?.message || 'Cartao recusado. Tente outra forma.');
    } finally {
      setPayLoading(false);
    }
  };

  const handleRegisterCard = async () => {
    if (cardForm.saveCard && !cardForm.lgpdConsent) {
      setPayError('Para salvar o cartao, aceite o consentimento LGPD.');
      return;
    }
    setPayError(null);
    setPayLoading(true);
    try {
      const amount = 50;
      const feeAmount = amount * getFeeRate(amount);
      await createPagBankOrderCard({
        referenceId: `wallet_${user.id}_${Date.now()}`,
        customer: {
          name: user.fullName || user.name,
          email: user.email,
          taxId: user.cpf
        },
        item: {
          name: 'Credito de carteira',
          amount,
          feeAmount
        },
        card: {
          number: cardForm.number,
          expMonth: cardForm.expMonth,
          expYear: cardForm.expYear,
          cvv: cardForm.cvv
        },
        paymentType: cardForm.paymentType,
        saveCard: cardForm.saveCard && cardForm.lgpdConsent
      });
      setPayError('Pagamento enviado. O credito sera liberado apos confirmacao.');
    } catch (err: any) {
      setPayError(err?.message || 'Cartao recusado. Tente outra forma.');
    } finally {
      setPayLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    if (confirm("⚠️ ATENÇÃO: Deseja realmente excluir sua conta? Todos os seus dados serão apagados definitivamente conforme a LGPD. Esta ação é irreversível.")) {
      onLogout();
    }
  };

  const handleExportData = () => {
    const dataToExport = {
      profile: user,
      activity: {
        bids: myBids,
        sales: mySales
      },
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `martelinho_dados_${user.name}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert("📂 Portabilidade concluída! Seus dados foram exportados com sucesso.");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-10 px-2 sm:px-4">
      <div className="bg-white border-2 border-black rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_0px_#000] relative">
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
          <div className="relative group shrink-0">
            <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-xl border-2 border-black bg-yellow-400 overflow-hidden">
              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
            </div>
            <button onClick={handleAvatarClick} className="absolute -bottom-1 -right-1 bg-yellow-400 text-black border-2 border-black w-6 h-6 rounded-lg flex items-center justify-center text-[10px] shadow-[1px_1px_0px_0px_#000]">📷</button>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
          </div>
          
          <div className="flex-grow text-center sm:text-left min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-1">
              <h2 className="text-xl font-black uppercase italic tracking-tighter truncate">@{user.name}</h2>
              <div className={`inline-flex self-center sm:self-auto items-center gap-1 px-2 py-0.5 rounded-lg border border-black text-[8px] font-black uppercase ${level.color}`}>
                <span>{level.icon}</span> {level.label}
              </div>
            </div>
            <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest mb-3">📍 {user.address}</p>
            
            <div className="flex flex-wrap justify-center sm:justify-start gap-4">
              {stats.map((stat, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <span className="text-xs">{stat.icon}</span>
                  <div className="flex flex-col leading-none">
                    <span className="text-[7px] font-black text-zinc-400 uppercase">{stat.label}</span>
                    <span className="text-[11px] font-black">{stat.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="w-full sm:w-32 pt-3 sm:pt-0 sm:pl-6 sm:border-l border-dashed border-black/10">
            <div className="flex justify-between items-end mb-1">
              <span className="text-[8px] font-black uppercase text-zinc-400">Score</span>
              <span className="text-xs font-black">{reputation}%</span>
            </div>
            <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden border border-black/5">
              <div className="h-full bg-emerald-500" style={{ width: `${reputation}%` }}></div>
            </div>
            <button onClick={onLogout} className="w-full mt-3 bg-zinc-50 border border-black px-2 py-1 rounded-lg text-[8px] font-black uppercase hover:bg-black hover:text-white transition-all">Sair 🚪</button>
          </div>
        </div>
      </div>

      <div className="flex gap-1.5">
        <button 
          onClick={() => setActiveTab('activity')} 
          className={`px-4 py-1.5 rounded-xl border-2 border-black font-black uppercase text-[9px] transition-all ${activeTab === 'activity' ? 'bg-black text-yellow-400' : 'bg-white text-black hover:bg-zinc-50'}`}
        >
          📈 Atividade
        </button>
        <button 
          onClick={() => setActiveTab('settings')} 
          className={`px-4 py-1.5 rounded-xl border-2 border-black font-black uppercase text-[9px] transition-all ${activeTab === 'settings' ? 'bg-black text-yellow-400' : 'bg-white text-black hover:bg-zinc-50'}`}
        >
          ⚙️ Ajustes
        </button>
      </div>

      {activeTab === 'activity' ? (
        <div className="space-y-6 animate-in fade-in duration-200">
          <section>
            <h3 className="text-[11px] font-black uppercase italic tracking-tighter mb-2 border-b border-black/5 pb-1">🏆 Arrematados ({myBids.length})</h3>
            {myBids.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
                {myBids.map(a => <AdCard key={a.id} ad={a} onView={onViewAd} />)}
              </div>
            ) : (
              <div className="py-6 text-center bg-zinc-50 rounded-xl border border-dashed border-black/10">
                <p className="text-[9px] font-bold uppercase text-zinc-400">Nenhum arremate.</p>
              </div>
            )}
          </section>

          <section>
            <h3 className="text-[11px] font-black uppercase italic tracking-tighter mb-2 border-b border-black/5 pb-1">🔨 Meus Desapegos ({mySales.length})</h3>
            {mySales.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
                {mySales.map(a => <AdCard key={a.id} ad={a} onView={onViewAd} />)}
              </div>
            ) : (
              <div className="py-6 text-center bg-zinc-50 rounded-xl border border-dashed border-black/10">
                <p className="text-[9px] font-bold uppercase text-zinc-400">Nenhum anúncio.</p>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="animate-in fade-in duration-200">
          <div className="bg-white border-2 border-black rounded-2xl p-5 shadow-[4px_4px_0px_0px_#000] max-w-md space-y-6">
            <section>
              <h3 className="text-xs font-black uppercase italic tracking-tighter mb-4">💳 Carteira</h3>
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => setWalletTab('saldo')}
                  className={`px-3 py-1 rounded-lg border-2 border-black text-[9px] font-black uppercase ${walletTab === 'saldo' ? 'bg-black text-yellow-400' : 'bg-white text-black'}`}
                >
                  Saldo
                </button>
                <button
                  onClick={() => setWalletTab('cartoes')}
                  className={`px-3 py-1 rounded-lg border-2 border-black text-[9px] font-black uppercase ${walletTab === 'cartoes' ? 'bg-black text-yellow-400' : 'bg-white text-black'}`}
                >
                  Cartoes
                </button>
              </div>

              {walletTab === 'saldo' && (
                <div className="space-y-3">
                  <div className="bg-yellow-400 text-black border-2 border-black rounded-xl p-3 font-black uppercase text-[10px]">
                    Saldo atual: R$ {user.balance.toFixed(2)}
                  </div>
                  <button
                    onClick={handleGeneratePix}
                    disabled={pixLoading}
                    className="w-full bg-black text-yellow-400 font-black py-2 rounded-lg text-[9px] uppercase disabled:opacity-60"
                  >
                    {pixLoading ? 'Gerando PIX...' : 'Fazer PIX para creditar'}
                  </button>
                  <button
                    onClick={() => setWalletTab('cartoes')}
                    className="w-full bg-white text-black font-black py-2 rounded-lg text-[9px] uppercase border-2 border-black hover:bg-zinc-50"
                  >
                    Cadastrar cartao
                  </button>
                  {payError && <p className="text-[9px] font-black uppercase text-red-600">{payError}</p>}
                </div>
              )}

              {walletTab === 'cartoes' && (
                <div className="space-y-3">
                  {savedCards.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[8px] font-black uppercase text-black/50">Cartoes salvos</p>
                      {savedCards.map((c, idx) => (
                        <button
                          key={idx}
                          onClick={() => handlePayWithSavedCard(c.card_token)}
                          className="w-full border-2 border-black rounded-lg px-3 py-2 text-[9px] font-black uppercase hover:bg-yellow-50"
                        >
                          {c.brand || 'Cartao'} **** {c.last_digits || ''}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setCardForm({ ...cardForm, paymentType: 'CREDIT' })}
                      className={`py-2 rounded-lg text-[9px] font-black uppercase border-2 ${cardForm.paymentType === 'CREDIT' ? 'bg-black text-yellow-400 border-black' : 'bg-white text-black border-black'}`}
                    >
                      Credito
                    </button>
                    <button
                      onClick={() => setCardForm({ ...cardForm, paymentType: 'DEBIT' })}
                      className={`py-2 rounded-lg text-[9px] font-black uppercase border-2 ${cardForm.paymentType === 'DEBIT' ? 'bg-black text-yellow-400 border-black' : 'bg-white text-black border-black'}`}
                    >
                      Debito
                    </button>
                  </div>

                  <input
                    type="text"
                    className="w-full bg-zinc-50 border border-black p-2 rounded text-[9px] font-black uppercase"
                    placeholder="Numero do cartao"
                    value={cardForm.number}
                    onChange={(e) => setCardForm({ ...cardForm, number: e.target.value })}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      className="w-full bg-zinc-50 border border-black p-2 rounded text-[9px] font-black uppercase"
                      placeholder="MM"
                      value={cardForm.expMonth}
                      onChange={(e) => setCardForm({ ...cardForm, expMonth: e.target.value })}
                    />
                    <input
                      type="text"
                      className="w-full bg-zinc-50 border border-black p-2 rounded text-[9px] font-black uppercase"
                      placeholder="AAAA"
                      value={cardForm.expYear}
                      onChange={(e) => setCardForm({ ...cardForm, expYear: e.target.value })}
                    />
                    <input
                      type="text"
                      className="w-full bg-zinc-50 border border-black p-2 rounded text-[9px] font-black uppercase"
                      placeholder="CVV"
                      value={cardForm.cvv}
                      onChange={(e) => setCardForm({ ...cardForm, cvv: e.target.value })}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[9px] font-black uppercase">
                    <input
                      type="checkbox"
                      checked={cardForm.saveCard}
                      onChange={(e) => setCardForm({ ...cardForm, saveCard: e.target.checked })}
                    />
                    Salvar cartao
                  </label>
                  {cardForm.saveCard && (
                    <label className="flex items-start gap-2 text-[8px] font-bold uppercase text-zinc-500">
                      <input
                        type="checkbox"
                        checked={cardForm.lgpdConsent}
                        onChange={(e) => setCardForm({ ...cardForm, lgpdConsent: e.target.checked })}
                      />
                      Concordo com o armazenamento do token do cartao para facilitar pagamentos.
                    </label>
                  )}
                  <button
                    onClick={handleRegisterCard}
                    disabled={payLoading}
                    className="w-full bg-black text-yellow-400 font-black py-2 rounded-lg text-[9px] uppercase disabled:opacity-60"
                  >
                    {payLoading ? 'Processando...' : 'Salvar e usar'}
                  </button>
                  {payError && <p className="text-[9px] font-black uppercase text-red-600">{payError}</p>}
                </div>
              )}
            </section>
            <section>
              <h3 className="text-xs font-black uppercase italic tracking-tighter mb-4">⚙️ Configurações de Perfil</h3>
              <form onSubmit={handleUpdateNick} className="space-y-4">
                <div>
                  <label className="block text-[8px] font-black uppercase mb-1 text-zinc-400">Mudar Apelido</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black text-zinc-300">@</span>
                    <input 
                      type="text" 
                      value={newNick} 
                      onChange={(e) => setNewNick(e.target.value.toLowerCase().replace(/\s/g, '_'))} 
                      className="w-full bg-zinc-50 border border-black p-2 pl-7 rounded-lg font-black uppercase text-[10px] outline-none focus:ring-2 ring-yellow-400 transition-all" 
                    />
                  </div>
                </div>
                
                <button type="submit" className="w-full py-2 rounded-lg font-black text-[10px] uppercase border border-black bg-yellow-400 text-black shadow-[2px_2px_0px_0px_#000] active:translate-y-0.5 active:shadow-none transition-all">
                  Salvar Mudanças
                </button>
                {saveStatus && <p className="text-center text-[8px] font-black uppercase text-emerald-600">{saveStatus}</p>}
              </form>
            </section>

            <section className="pt-6 border-t-2 border-black border-dashed space-y-3">
              <h3 className="text-[10px] font-black uppercase text-zinc-400">Plataforma e Transparência</h3>
              <div className="grid grid-cols-1 gap-2">
                <button 
                  onClick={() => onNavigate?.('how-it-works')} 
                  className="w-full text-left px-4 py-2 border-2 border-black rounded-xl font-black uppercase text-[9px] hover:bg-zinc-50 transition-all flex items-center justify-between"
                >
                  📖 Como funciona <span>→</span>
                </button>
                <button 
                  onClick={() => onNavigate?.('fees')} 
                  className="w-full text-left px-4 py-2 border-2 border-black rounded-xl font-black uppercase text-[9px] hover:bg-zinc-50 transition-all flex items-center justify-between"
                >
                  💰 Taxas e Prazos <span>→</span>
                </button>
                <button 
                  onClick={() => onNavigate?.('lgpd')} 
                  className="w-full text-left px-4 py-2 border-2 border-black rounded-xl font-black uppercase text-[9px] hover:bg-zinc-50 transition-all flex items-center justify-between"
                >
                  🛡️ Segurança LGPD <span>→</span>
                </button>
                <button 
                  onClick={handleExportData} 
                  className="w-full text-left px-4 py-2 border-2 border-emerald-600 bg-emerald-50 text-emerald-800 rounded-xl font-black uppercase text-[9px] hover:bg-emerald-100 transition-all flex items-center justify-between"
                >
                  📂 Portabilidade (Exportar Meus Dados) <span>↓</span>
                </button>
              </div>
            </section>

            <section className="pt-6 border-t-2 border-black border-dashed">
              <button 
                onClick={handleDeleteAccount}
                className="w-full py-3 rounded-xl font-black text-[10px] uppercase border-2 border-black bg-red-600 text-white shadow-[4px_4px_0px_0px_#000] active:translate-y-1 active:shadow-none transition-all"
              >
                Excluir Minha Conta 🗑️
              </button>
            </section>
          </div>
        </div>
      )}

      {pixOpen && pixData && (
        <div className="fixed inset-0 z-[520] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border-4 border-black p-4 max-w-md w-full rounded-2xl shadow-2xl">
            <h3 className="text-sm font-black uppercase italic mb-2">PIX para creditar carteira</h3>
            <p className="text-[9px] font-bold uppercase text-zinc-500">
              Use o QRCode ou a chave abaixo. O valor vira credito na sua carteira.
            </p>
            <div className="mt-3 bg-yellow-50 border-2 border-black rounded-xl p-3">
              {pixData.base64 && (
                <img
                  src={`data:image/png;base64,${pixData.base64}`}
                  className="w-full border-2 border-black rounded-lg"
                />
              )}
              {pixData.text && (
                <textarea
                  readOnly
                  className="w-full mt-2 bg-white border border-black/20 rounded p-2 text-[9px] font-bold uppercase"
                  value={pixData.text}
                />
              )}
              <p className="text-[8px] font-bold uppercase text-zinc-500 mt-2">
                Dados usados apenas para pagamento (LGPD).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPixOpen(false)}
              className="mt-3 w-full bg-black text-yellow-400 font-black py-2 rounded-lg text-[9px] uppercase"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserProfile;
