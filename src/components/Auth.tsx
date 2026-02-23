import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import TestSupabase from './TestSupabase';

interface AuthProps {
  onLogin: (userData: any) => void;
}

const Auth: React.FC<AuthProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (isLogin) {
        // Login
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        // Busca perfil completo
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        const userData = {
          id: data.user.id,
          name: profile?.name || email.split('@')[0],
          email: data.user.email,
          city: profile?.city || '',
          isAdmin: profile?.is_admin || false,
        };

        onLogin(userData);
        setSuccess('Login realizado com sucesso!');
      } else {
        // Cadastro
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name, city }
          }
        });

        if (error) throw error;

        setSuccess('Cadastro realizado! Verifique seu e-mail para confirmar.');
        setIsLogin(true); // volta para tela de login
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao processar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-block bg-yellow-400 text-black font-black text-4xl px-6 py-2 rounded-xl mb-4">
            MARTELINHO
          </div>
          <h2 className="text-white text-2xl font-black">
            {isLogin ? 'ENTRAR' : 'CADASTRE-SE'}
          </h2>
        </div>

        <TestSupabase /> {/* Mantido para teste de conexão */}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <>
              <input
                type="text"
                placeholder="Nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-zinc-900 border border-yellow-400 text-white px-4 py-3 rounded-xl focus:outline-none"
                required
              />
              <input
                type="text"
                placeholder="Cidade, UF (ex: Mogi das Cruzes, SP)"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-zinc-900 border border-yellow-400 text-white px-4 py-3 rounded-xl focus:outline-none"
                required
              />
            </>
          )}

          <input
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-zinc-900 border border-yellow-400 text-white px-4 py-3 rounded-xl focus:outline-none"
            required
          />

          <input
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-zinc-900 border border-yellow-400 text-white px-4 py-3 rounded-xl focus:outline-none"
            required
          />

          {error && <p className="text-red-500 text-sm text-center">{error}</p>}
          {success && <p className="text-green-500 text-sm text-center">{success}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 hover:bg-yellow-300 text-black font-black py-4 rounded-xl transition-all disabled:opacity-50"
          >
            {loading ? 'CARREGANDO...' : isLogin ? 'ENTRAR AGORA' : 'CADASTRAR'}
          </button>
        </form>

        <p className="text-center text-zinc-400 mt-6 text-sm">
          {isLogin ? 'Não tem conta?' : 'Já tem conta?'}{' '}
          <button 
            onClick={() => setIsLogin(!isLogin)}
            className="text-yellow-400 hover:underline font-medium"
          >
            {isLogin ? 'Cadastre-se' : 'Faça login'}
          </button>
        </p>

        {/* Checkbox LGPD */}
        <div className="text-center text-[10px] text-zinc-500 mt-8">
          Ao continuar, você concorda com nossa{' '}
          <span className="text-yellow-400 underline">Política de Privacidade (LGPD)</span>
        </div>
      </div>
    </div>
  );
};

export default Auth;