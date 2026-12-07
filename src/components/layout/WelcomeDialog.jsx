import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Compass, Rocket, Sparkles } from 'lucide-react';
import Dialog from '../ui/Dialog';
import { homeApi, startProductTour } from '../../api/endpoints/home';
import { useAuth } from '../../hooks/useAuth';
import { useT } from '../../i18n/LanguageContext';
import { suppressSetupPrompt } from './SetupGate';
import './welcome-dialog.css';

const OPTIONS = [
  { choice: 'SETUP', icon: Rocket, title: 'Set up my company', badge: 'Recommended · about 3 minutes', body: 'Seven short steps with ready-made defaults. Most people just click "Use recommended" and Next.' },
  { choice: 'TOUR', icon: Compass, title: 'Show me around first', badge: '1 minute', body: 'A quick tour of where everything is. You can start setup right after.' },
  { choice: 'SKIP', icon: Sparkles, title: 'I\'ll explore on my own', body: 'Open Workspace Setup from the menu whenever you are ready.' },
];

/**
 * First thing a new workspace admin sees. The answer is saved on the company (PUT /api/home/onboarding/choice),
 * so it is asked once, not on every sign-in or browser.
 */
export default function WelcomeDialog() {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(true);
  const choose = useMutation({
    mutationFn: homeApi.chooseOnboarding,
    onSuccess: (state) => queryClient.setQueryData(['home-onboarding'], state),
  });

  function pick(choice) {
    setOpen(false);
    suppressSetupPrompt(user?.id);
    choose.mutate(choice);
    if (choice === 'SETUP') navigate('/onboarding');
    if (choice === 'TOUR') {
      navigate('/dashboard');
      window.setTimeout(startProductTour, 400);
    }
  }

  const firstName = (user?.fullName || user?.name || '').split(' ')[0];

  return (
    <Dialog
      open={open}
      onClose={() => pick('SKIP')}
      title={firstName ? `${t('Welcome to Vettri')}, ${firstName}!` : `${t('Welcome to Vettri')}!`}
      description={t('How would you like to start? You can change your mind any time.')}
      size="md"
    >
      <div className="hz-welcome">
        {OPTIONS.map(({ choice, icon: Icon, title, badge, body }) => (
          <button
            key={choice}
            type="button"
            className={`hz-welcome__option${choice === 'SETUP' ? ' hz-welcome__option--primary' : ''}`}
            onClick={() => pick(choice)}
            disabled={choose.isPending}
          >
            <span className="hz-welcome__icon" aria-hidden="true"><Icon size={20} /></span>
            <span className="hz-welcome__text">
              <strong>{t(title)}</strong>
              {badge && <small className="hz-welcome__badge">{t(badge)}</small>}
              <span>{t(body)}</span>
            </span>
            <ArrowRight size={18} className="hz-welcome__arrow" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Dialog>
  );
}
