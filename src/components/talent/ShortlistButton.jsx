import React, { useState } from 'react';
import { Bookmark, Check } from 'lucide-react';
import { STORAGE_KEY_TALENT_SHORTLIST } from '../../data/talentData';
import { useToast } from '../ui/Toast';
import { api } from '../../services/api';
import { UUID_REGEX } from '../../utils/organizationWorkspaceAdapter';

export const ShortlistButton = ({
  candidateId,
  candidateName = 'Candidate',
  shortlist = [],
  onToggleShortlist,
  size = 'md',
  className = '',
}) => {
  const { addToast } = useToast();
  const [busy, setBusy] = useState(false);
  const isShortlisted = shortlist.includes(candidateId);

  const handleToggle = async (e) => {
    e.stopPropagation();
    if (busy) return;

    const nextShortlisted = !isShortlisted;
    const isBackendId = UUID_REGEX.test(String(candidateId || ''));

    if (isBackendId) {
      setBusy(true);
      try {
        if (nextShortlisted) {
          await api.organization.addToShortlist(candidateId);
        } else {
          await api.organization.removeFromShortlist(candidateId);
        }
      } catch (err) {
        addToast({
          title: 'Shortlist Update Failed',
          message: err?.message || 'Unable to update organization shortlist.',
          type: 'error',
          duration: 3000,
        });
        setBusy(false);
        return;
      } finally {
        setBusy(false);
      }
    }

    const updated = nextShortlisted
      ? Array.from(new Set([...shortlist, candidateId]))
      : shortlist.filter((id) => id !== candidateId);

    try {
      localStorage.setItem(STORAGE_KEY_TALENT_SHORTLIST, JSON.stringify(updated));
    } catch {
      // ignore cache errors
    }

    addToast({
      title: nextShortlisted ? 'Added to Shortlist' : 'Removed from Shortlist',
      message: nextShortlisted
        ? `${candidateName} has been shortlisted for role evaluation.`
        : `${candidateName} was removed from your saved talent shortlist.`,
      type: nextShortlisted ? 'success' : 'info',
      duration: 3000,
    });

    if (onToggleShortlist) {
      onToggleShortlist(updated);
    }
  };

  const buttonSizeClasses = size === 'sm'
    ? 'px-2.5 py-1.5 text-xs'
    : 'px-3.5 py-2 text-xs font-semibold';

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-label={isShortlisted ? `Remove ${candidateName} from shortlist` : `Shortlist ${candidateName}`}
      className={`
        inline-flex items-center gap-1.5 rounded-lg border transition-all cursor-pointer select-none
        ${buttonSizeClasses}
        ${
          isShortlisted
            ? 'bg-accent-50 text-accent-800 border-accent-300 hover:bg-accent-100 font-bold shadow-2xs'
            : 'bg-surface text-charcoal-700 border-surface-border hover:bg-canvas-subtle hover:text-charcoal-900'
        }
        ${className}
      `}
    >
      <Bookmark
        className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-accent-600 text-accent-700' : 'text-charcoal-400'}`}
      />
      <span>{isShortlisted ? 'Shortlisted' : 'Shortlist'}</span>
    </button>
  );
};

export default ShortlistButton;
