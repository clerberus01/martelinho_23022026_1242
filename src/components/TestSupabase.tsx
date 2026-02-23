import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function TestSupabase() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    console.log("[TestSupabase] Componente renderizado");
    async function test() {
      const { data, error } = await supabase
        .from('ads')
        .select('id, title')
        .limit(3);
      
      if (error) setError(error.message);
      else setData(data);
    }
    test();
  }, []);

  return (
    <div style={{ background: '#FFD700', padding: '20px', margin: '20px', border: '3px solid black', borderRadius: '12px', textAlign: 'center' }}>
      <h2 style={{ color: 'black', fontSize: '20px' }}>🔧 TESTE SUPABASE</h2>
      {error && <p style={{ color: 'red' }}>Erro: {error}</p>}
      {data && <p style={{ color: 'green' }}>✅ Conexão OK! {data.length} anúncios encontrados.</p>}
      {!data && !error && <p>Carregando...</p>}
    </div>
  );
}