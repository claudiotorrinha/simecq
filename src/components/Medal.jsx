import { Medal } from 'lucide-react';

export const renderMedal = (pos) => {
  if (pos === 1) return <span className="flex-align text-success"><Medal size={16} /> 1º</span>;
  if (pos === 2) return <span className="flex-align" style={{ color: '#cbd5e1' }}><Medal size={16} /> 2º</span>;
  if (pos === 3) return <span className="flex-align" style={{ color: '#b45309' }}><Medal size={16} /> 3º</span>;
  return <span style={{ opacity: 0.5 }}>{pos}º</span>;
};
