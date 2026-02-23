import React, { useMemo, useState } from 'react';
import { CATEGORIES } from '../../constants';
import { supabase } from '../../lib/supabaseClient';
import Logo from '../Logo';

interface OnboardingProps {
  userId: string;
  onComplete: () => void;
  onSkip: () => void;
}

const MAX_SELECTIONS = 5;

const Onboarding: React.FC<OnboardingProps> = ({ userId, onComplete, onSkip }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => CATEGORIES.map((c) => c.name), []);

  const toggle = (name: string) => {
    setSelected((prev) => {
      if (prev.includes(name)) return prev.filter((i) => i !== name);
      if (prev.length >= MAX_SELECTIONS) return prev;
      return [...prev, name];
    });
  };

  const handleContinue = async () => {
    if (!userId || selected.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        await supabase.auth.refreshSession();
      }
      const { error: upsertError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: userId,
            interests: selected,
            onboarding_completed: true
          },
          { onConflict: 'id' }
        );
      if (upsertError) throw upsertError;
      onComplete();
    } catch (err: any) {
      const message =
        err?.message ||
        (navigator.onLine ? 'Erro ao salvar. Tente novamente.' : 'Sem conexao. Verifique sua internet.');
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        await supabase.auth.refreshSession();
      }
      await supabase
        .from('profiles')
        .upsert(
          {
            id: userId,
            interests: [],
            onboarding_completed: true
          },
          { onConflict: 'id' }
        );
    } catch {
      // mesmo sem salvar, permite seguir
    } finally {
      setSaving(false);
      onSkip();
    }
  };

  return (
    <div className="fixed inset-0 z-[400] bg-yellow-400 flex flex-col items-center justify-center p-6 overflow-y-auto">
      <div className="max-w-3xl w-full space-y-8 py-10">
        <div className="flex items-start justify-between">
          <div className="w-10" />
          <div className="text-center space-y-4 flex-1">
          <div className="inline-flex items-center justify-center p-3 bg-white border-4 border-black rounded-2xl shadow-[6px_6px_0_0_rgba(0,0,0,1)]">
            <Logo className="h-10" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black uppercase italic tracking-tighter text-black">
            Bem-vindo ao Martelinho! 🛠️
          </h2>
          <p className="font-bold uppercase text-[10px] sm:text-xs text-black/60 tracking-widest">
            O que você espera encontrar por aqui? Escolha até 5 opções para ajudar a personalizar sua experiência.
          </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="px-3 py-2 rounded-full bg-black text-yellow-400 font-black text-[9px] uppercase border-2 border-black"
            aria-label="Pular por enquanto"
            title="Pular por enquanto"
          >
            Pular por enquanto
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {categories.map((name) => {
            const isSelected = selected.includes(name);
            const limitReached = selected.length >= MAX_SELECTIONS && !isSelected;
            return (
              <button
                key={name}
                type="button"
                onClick={() => toggle(name)}
                disabled={limitReached}
                className={`p-4 rounded-2xl border-4 border-black transition-all flex flex-col items-center gap-2 text-center uppercase text-[10px] font-black
                  ${isSelected
                    ? 'bg-black text-yellow-400 shadow-[4px_4px_0px_0px_rgba(255,255,255,1)]'
                    : 'bg-white text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]'}
                  ${limitReached ? 'opacity-40 cursor-not-allowed' : 'hover:-translate-y-0.5'}
                `}
              >
                {name}
              </button>
            );
          })}
        </div>

        <div className="pt-4 text-center space-y-3">
          {error && <p className="text-red-700 text-xs font-black uppercase">{error}</p>}
          <button
            type="button"
            disabled={selected.length === 0 || saving}
            onClick={handleContinue}
            className={`w-full max-w-sm py-4 rounded-2xl font-black uppercase text-sm sm:text-base tracking-widest shadow-xl transition-all
              ${selected.length > 0 && !saving
                ? 'bg-black text-yellow-400 hover:scale-[1.02] active:scale-95'
                : 'bg-black/20 text-black/40 cursor-not-allowed'}`}
          >
            {saving ? 'Salvando...' : 'Continuar'}
          </button>
          <p className="text-[9px] font-black uppercase text-black/50">
            Selecione até {MAX_SELECTIONS} opções. Selecionadas: {selected.length}
          </p>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
