
import React, { useState } from 'react';
import Logo from './Logo';
import { PRIVACY_POLICY, TERMS_DISCLAIMER } from '../constants';
import { supabase } from '../lib/supabaseClient';

interface AuthProps {
  onLogin: (userData: any) => void;
}

const Auth: React.FC<AuthProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [agreedToLegal, setAgreedToLegal] = useState(false);
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<null | 'privacy' | 'terms'>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    name: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    cpf: '',
    address: '',
    isTrusted: true
  });

  const DEFAULT_AVATAR = '/avatar-placeholder.svg';

  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 2) return digits ? `(${digits}` : '';
    if (digits.length <= 6) return `(${digits.slice(0,2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0,2)}) ${digits.slice(2,6)}-${digits.slice(6)}`;
    return `(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`;
  };
  const formatCpf = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0,3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6)}`;
    return `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6,9)}-${digits.slice(9)}`;
  };

const isPasswordStrong = (value: string) => {
    const hasMin = value.length >= 8;
    const hasUpper = /[A-Z]/.test(value);
    const hasLower = /[a-z]/.test(value);
    const hasNumber = /\d/.test(value);
    return hasMin && hasUpper && hasLower && hasNumber;
  };
  const isPhoneValid = (value: string) => {
    const digits = value.replace(/\D/g, '');
    return digits.length === 10 || digits.length === 11;
  };
  const isEmailValid = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };
  const isCpfValid = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(digits)) return false;
    const calc = (base: string, factor: number) => {
      let sum = 0;
      for (let i = 0; i < base.length; i++) sum += Number(base[i]) * (factor - i);
      const mod = (sum * 10) % 11;
      return mod === 10 ? 0 : mod;
    };
    const d1 = calc(digits.slice(0, 9), 10);
    const d2 = calc(digits.slice(0, 10), 11);
    return d1 === Number(digits[9]) && d2 === Number(digits[10]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isLogin && (!agreedToLegal || !agreedToPrivacy)) {
      alert("Para sua segurança e conformidade com a LGPD, você deve aceitar os Termos e a Política de Privacidade individualmente.");
      return;
    }
    if (!formData.email || !formData.password) {
      setError('Informe e-mail e senha.');
      return;
    }
    if (!isEmailValid(formData.email)) {
      setError('E-mail invalido.');
      return;
    }

    if (!isLogin && !isPasswordStrong(formData.password)) {
      setError('Senha invalida. Use no minimo 8 caracteres.');
      return;
    }
    if (!isLogin && !isPhoneValid(formData.phone)) {
      setError('Telefone/WhatsApp invalido. Use DDD e 8 ou 9 digitos.');
      return;
    }
    if (!isLogin && !isCpfValid(formData.cpf)) {
      setError('CPF invalido.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });

        if (error || !data.user) throw error || new Error('Login inválido.');

        const emailConfirmed =
          (data.user as any).email_confirmed_at || (data.user as any).confirmed_at;
        if (!emailConfirmed) {
          setError('Seu e-mail ainda não foi validado. Verifique sua caixa de entrada.');
          return;
        }

        const meta = data.user.user_metadata || {};
        const displayName =
          meta.name ||
          meta.full_name ||
          formData.name ||
          formData.email.replace('@', '_').split('.')[0] ||
          'Usuario';

        const userData = {
          id: data.user.id,
          name: displayName,
          fullName: meta.full_name || formData.fullName || 'Nome Completo',
          email: data.user.email || formData.email,
          phone: meta.phone || formData.phone || '(00) 00000-0000',
          cpf: meta.cpf || formData.cpf || '000.000.000-00',
          address: meta.address || formData.address || 'São Paulo, SP',
          avatar: meta.avatar || DEFAULT_AVATAR,
          balance: Number(meta.balance) || 0,
          creditBalance: Number(meta.credit_balance) || 0,
          isTrustedMachine: Boolean(meta.is_trusted ?? formData.isTrusted),
          lastNickChange: Number(meta.last_nick_change) || Date.now(),
          reputationScore: Number(meta.reputation_score) || 0,
          successfulDeals: Number(meta.successful_deals) || 0,
          totalRatings: Number(meta.total_ratings) || 0
        };

        onLogin(userData);
        setSuccess('Login realizado com sucesso.');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: formData.email,
          password: formData.password,
          options: {
            data: {
              name: formData.name || formData.fullName,
              full_name: formData.fullName,
              phone: formData.phone,
              cpf: formData.cpf,
              address: formData.address,
              is_trusted: formData.isTrusted,
            },
          },
        });

        if (error) throw error;

        if (data.user) {
          await supabase.auth.updateUser({
            data: {
              avatar: DEFAULT_AVATAR,
              balance: 0,
              credit_balance: 0,
              reputation_score: 0,
              successful_deals: 0,
              total_ratings: 0,
            },
          });
        }

        setSuccess('Cadastro realizado! Verifique seu e-mail para confirmar.');
        setIsLogin(true);
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('email not confirmed')) {
        setError('Seu e-mail ainda não foi validado. Verifique sua caixa de entrada.');
      } else {
        setError(err?.message || 'Erro ao processar. Tente novamente.');
      }
} finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-yellow-400 overflow-y-auto selection:bg-black selection:text-yellow-400 flex items-center justify-center p-4 sm:p-6">
      <div className="fixed inset-0 opacity-[0.02] pointer-events-none select-none overflow-hidden">
        <div className="grid grid-cols-6 gap-10 p-10 rotate-12 scale-150">
          {Array.from({ length: 36 }).map((_, i) => (
            <div key={i} className="text-6xl font-black">🔨</div>
          ))}
        </div>
      </div>

      <div className="relative w-full max-w-md">
        <div className="bg-white border-4 border-black rounded-[32px] shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] overflow-hidden">
          <div className="bg-black p-6 text-center">
            <div className="inline-flex items-center justify-center p-2 bg-yellow-400 border-2 border-black rounded-xl mb-3">
              <Logo className="h-6" animated />
            </div>
            <h2 className="text-lg font-black uppercase italic tracking-tighter text-yellow-400 leading-none">
              {isLogin ? 'ENTRE NA DISPUTA' : 'CADASTRO SEGURO'}
            </h2>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {isLogin ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1 ml-1 text-black/40 tracking-widest">E-mail ou Apelido</label>
                    <input type="text" required className="w-full px-4 py-3 rounded-xl border-2 border-black font-bold outline-none focus:bg-yellow-50 transition-all text-sm" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="seu@email.com" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1 ml-1 text-black/40 tracking-widest">Senha</label>
                    <input type="password" required className="w-full px-4 py-3 rounded-xl border-2 border-black font-bold outline-none focus:bg-yellow-50 transition-all text-sm" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} placeholder="••••••••" />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <input type="text" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.fullName} onChange={e => setFormData({...formData, fullName: e.target.value})} placeholder="Nome Completo" />
                  <input type="text" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.phone} onChange={e => setFormData({...formData, phone: formatPhone(e.target.value)})} placeholder="Telefone/WhatsApp" />
                  <p className="text-[9px] font-black uppercase text-black/50">Ex: (11) 99999-9999</p>
                  <input type="text" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.cpf} onChange={e => setFormData({...formData, cpf: formatCpf(e.target.value)})} placeholder="CPF" />
                  <p className="text-[9px] font-black uppercase text-black/50">Ex: 123.456.789-09</p>
                  <input type="email" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="E-mail" />
                  <p className="text-[9px] font-black uppercase text-black/50">Ex: nome@dominio.com</p>
                  <input type="text" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} placeholder="Cidade, UF" list="cityStateList" />
                  <datalist id="cityStateList">
                    <option value="Sao Paulo, SP" />
                    <option value="Rio de Janeiro, RJ" />
                    <option value="Belo Horizonte, MG" />
                    <option value="Brasilia, DF" />
                    <option value="Salvador, BA" />
                    <option value="Fortaleza, CE" />
                    <option value="Curitiba, PR" />
                    <option value="Recife, PE" />
                    <option value="Porto Alegre, RS" />
                    <option value="Manaus, AM" />
                    <option value="Belem, PA" />
                    <option value="Goiania, GO" />
                    <option value="Florianopolis, SC" />
                    <option value="Vitoria, ES" />
                    <option value="Campo Grande, MS" />
                    <option value="Cuiaba, MT" />
                    <option value="Joao Pessoa, PB" />
                    <option value="Natal, RN" />
                    <option value="Maceio, AL" />
                    <option value="Aracaju, SE" />
                    <option value="Teresina, PI" />
                    <option value="Sao Luis, MA" />
                    <option value="Palmas, TO" />
                    <option value="Porto Velho, RO" />
                    <option value="Rio Branco, AC" />
                    <option value="Boa Vista, RR" />
                    <option value="Macapa, AP" />
                  </datalist>
                  <input type="password" required className="w-full px-4 py-2.5 rounded-xl border-2 border-black font-bold outline-none text-xs" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} placeholder="Criar Senha" />

                  <div className="bg-zinc-50 border-2 border-black p-4 rounded-xl space-y-3 mt-4">
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input type="checkbox" required className="w-5 h-5 accent-black mt-0.5 shrink-0" checked={agreedToPrivacy} onChange={e => setAgreedToPrivacy(e.target.checked)} />
                      <span className="text-[9px] font-black uppercase text-black leading-tight group-hover:text-yellow-600 transition-colors">
                        Aceito a <button type="button" onClick={() => setShowPrivacyModal('privacy')} className="underline">Política de Privacidade (LGPD)</button>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input type="checkbox" required className="w-5 h-5 accent-black mt-0.5 shrink-0" checked={agreedToLegal} onChange={e => setAgreedToLegal(e.target.checked)} />
                      <span className="text-[9px] font-black uppercase text-black leading-tight group-hover:text-yellow-600 transition-colors">
                        Concordo com os <button type="button" onClick={() => setShowPrivacyModal('terms')} className="underline">Termos de Uso e Mediação</button>
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {error && (
                <p className="text-red-600 text-xs font-bold uppercase text-center">{error}</p>
              )}
              {success && (
                <p className="text-green-700 text-xs font-bold uppercase text-center">{success}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-black text-yellow-400 font-black py-4 rounded-xl uppercase text-sm shadow-[0_4px_0_0_#FACC15] hover:translate-y-1 hover:shadow-none active:scale-95 transition-all border-2 border-black disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? 'PROCESSANDO...' : isLogin ? 'ENTRAR AGORA' : 'BATER MARTELO NO CADASTRO'}
              </button>
            </form>

            <div className="text-center pt-4 border-t-2 border-dashed border-black/5">
              <button onClick={() => setIsLogin(!isLogin)} className="text-[10px] font-black uppercase text-black/50 hover:text-black transition-colors">
                {isLogin ? 'Novo por aqui? ' : 'Já tem conta? '}
                <span className="text-black underline underline-offset-4 decoration-yellow-400 decoration-2">
                  {isLogin ? 'Cadastre-se' : 'Entrar'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showPrivacyModal && (
        <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white border-4 border-black max-w-lg w-full rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in duration-200">
             <div className="bg-black p-4 flex justify-between items-center">
                <h3 className="text-yellow-400 font-black uppercase italic tracking-tighter">
                  {showPrivacyModal === 'privacy' ? '🛡️ Política de Privacidade' : '📜 Termos de Uso'}
                </h3>
                <button onClick={() => setShowPrivacyModal(null)} className="text-white font-black">FECHAR ✕</button>
             </div>
             <div className="p-8 max-h-[60vh] overflow-y-auto font-bold uppercase text-[10px] text-zinc-600 leading-relaxed whitespace-pre-wrap">
                {showPrivacyModal === 'privacy' ? PRIVACY_POLICY.content : Object.values(TERMS_DISCLAIMER).join('\n\n')}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Auth;
