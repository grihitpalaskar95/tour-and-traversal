import { useState } from 'react';
import type { CurrencyCode } from '../types/travel';

interface FooterProps {
  currency: CurrencyCode;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onOpenTrips: () => void;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP'];

export default function Footer({ currency, onChangeCurrency, onOpenTrips }: FooterProps) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubscribe = (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage({ type: 'err', text: 'Please enter a valid email address.' });
      return;
    }
    setMessage({ type: 'ok', text: 'Subscribed to seasonal dispatches.' });
    setEmail('');
  };

  return (
    <footer className="bg-[#050A14] border-t border-white/10 py-16">
      <div className="max-w-7xl mx-auto px-6 sm:px-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-5 space-y-3">
            <div className="font-display text-2xl font-semibold text-[#F4F1EA]">
              Meridian Voyages
            </div>
            <p className="text-sm text-[#94A3B8] max-w-sm leading-relaxed">
              Curated small-group circuits and private expeditions explored interactively across six continents.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="text-xs font-medium text-[#D4A55A] mb-3">Navigation</div>
            <a href="#globe" className="block text-[#CBD5E1] hover:text-[#F4F1EA] transition-colors">
              3D Globe Explorer
            </a>
            <a href="#featured" className="block text-[#CBD5E1] hover:text-[#F4F1EA] transition-colors">
              Featured Perspective Slider
            </a>
            <a href="#continents" className="block text-[#CBD5E1] hover:text-[#F4F1EA] transition-colors">
              Continent Directory
            </a>
            <button
              type="button"
              onClick={onOpenTrips}
              className="block text-[#CBD5E1] hover:text-[#F4F1EA] transition-colors cursor-pointer"
            >
              Saved Trips & Reservations
            </button>
          </div>

          <div className="md:col-span-4 space-y-3">
            <div className="text-xs font-medium text-[#D4A55A]">Seasonal Dispatch</div>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address for seasonal dispatch"
                className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-[#0B1424] border border-white/15 text-[#F4F1EA] placeholder:text-[#64748B] focus:outline-none focus:border-[#D4A55A]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Subscribe
              </button>
            </form>
            {message && (
              <p
                className={`text-xs ${
                  message.type === 'ok' ? 'text-[#D4A55A]' : 'text-[#F87171]'
                }`}
              >
                {message.text}
              </p>
            )}
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#94A3B8]">
          <span>© 2026 Meridian Voyages. All rights reserved.</span>
          <div className="flex items-center gap-2">
            <span>Currency:</span>
            <div className="flex items-center gap-1 p-0.5 bg-[#0B1424] border border-white/10">
              {CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeCurrency(code)}
                  className={`px-2 py-0.5 font-mono transition-colors cursor-pointer ${
                    currency === code
                      ? 'bg-[#D4A55A] text-[#050A14]'
                      : 'text-[#94A3B8] hover:text-[#F4F1EA]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
