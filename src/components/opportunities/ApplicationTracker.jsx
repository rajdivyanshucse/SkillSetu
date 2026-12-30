import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  Trash2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import api from '../../services/api';
import {
  adaptBackendApplication,
  toApiApplicationStatus,
} from '../../utils/opportunityAdapter';
import {
  opportunitiesData,
  getStoredApplicationStatuses,
  saveStoredApplicationStatuses,
} from '../../data/opportunityData';
import { OpportunityEmptyState } from './OpportunityEmptyState';

export const ApplicationTracker = ({ className = '' }) => {
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const { user, isAuthenticated } = useAuth();

  const [liveApplications, setLiveApplications] = useState(null);
  const [appStatuses, setAppStatuses] = useState(() => getStoredApplicationStatuses());
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [isMutatingId, setIsMutatingId] = useState(null);

  const loadApplications = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) {
      setLiveApplications(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.applications.list();
      const rows = Array.isArray(res?.data?.applications) ? res.data.applications : [];
      setLiveApplications(rows.map(adaptBackendApplication).filter(Boolean));
    } catch (err) {
      setLoadError(err.message || 'Unable to load applications.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const handleStatusChange = async (item, newStatus) => {
    if (liveApplications !== null && item.applicationId) {
      setIsMutatingId(item.applicationId);
      try {
        await api.applications.update(item.applicationId, {
          status: toApiApplicationStatus(newStatus),
        });
        setLiveApplications((prev) =>
          (prev || []).map((row) =>
            row.applicationId === item.applicationId
              ? {
                  ...row,
                  applicationData: {
                    ...row.applicationData,
                    status: newStatus,
                  },
                }
              : row
          )
        );
        addToast({
          title: 'Application Status Updated',
          message: `Status updated to ${newStatus}.`,
          type: 'success',
          duration: 3000,
        });
      } catch (err) {
        addToast({
          title: 'Update Failed',
          message: err.message || 'Could not update application status.',
          type: 'error',
        });
      } finally {
        setIsMutatingId(null);
      }
      return;
    }

    const existing = appStatuses[item.id] || {
      status: 'Applied',
      appliedDate: new Date().toISOString().split('T')[0],
      notes: '',
      nextAction: 'Review follow-up timeline',
    };

    const updated = {
      ...appStatuses,
      [item.id]: {
        ...existing,
        status: newStatus,
      },
    };

    setAppStatuses(updated);
    saveStoredApplicationStatuses(updated);

    addToast({
      title: 'Application Status Updated',
      message: `Status updated to ${newStatus}.`,
      type: 'success',
      duration: 3000,
    });
  };

  const handleRemoveApplication = async (item) => {
    if (liveApplications !== null && item.applicationId) {
      setIsMutatingId(item.applicationId);
      try {
        await api.applications.delete(item.applicationId);
        setLiveApplications((prev) =>
          (prev || []).filter((row) => row.applicationId !== item.applicationId)
        );
        addToast({
          title: 'Application Untracked',
          message: `Removed ${item.title} from application tracker.`,
          type: 'info',
          duration: 2500,
        });
      } catch (err) {
        addToast({
          title: 'Remove Failed',
          message: err.message || 'Unable to remove application.',
          type: 'error',
        });
      } finally {
        setIsMutatingId(null);
      }
      return;
    }

    const updated = { ...appStatuses };
    delete updated[item.id];
    setAppStatuses(updated);
    saveStoredApplicationStatuses(updated);

    addToast({
      title: 'Application Untracked',
      message: `Removed ${item.title} from application tracker.`,
      type: 'info',
      duration: 2500,
    });
  };

  const trackedOpportunities =
    liveApplications !== null
      ? liveApplications
      : Object.keys(appStatuses)
          .map((id) => {
            const opp = opportunitiesData.find((j) => j.id === id);
            if (!opp) return null;
            return {
              ...opp,
              applicationData: appStatuses[id],
            };
          })
          .filter(Boolean);

  if (loadError) {
    return (
      <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
        <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
        <Button variant="outline" size="xs" onClick={loadApplications} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
      </div>
    );
  }

  if (isLoading && liveApplications === null) {
    return <div className="h-40 rounded-xl bg-surface border border-surface-border animate-pulse" />;
  }

  if (trackedOpportunities.length === 0) {
    return <OpportunityEmptyState type="applications" />;
  }

  const statusOptions = ['Saved', 'Applied', 'Interview', 'Offer', 'Closed'];

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Desktop List / Table View */}
      <div className="hidden md:block bg-surface border border-surface-border rounded-xl shadow-subtle overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-canvas-subtle/80 border-b border-surface-border font-bold text-[10px] uppercase tracking-wider text-charcoal-500">
            <tr>
              <th className="py-3.5 px-4">Opportunity & Company</th>
              <th className="py-3.5 px-4">Compatibility</th>
              <th className="py-3.5 px-4">Date Tracked</th>
              <th className="py-3.5 px-4">Application Status</th>
              <th className="py-3.5 px-4">Next Suggested Action</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border">
            {trackedOpportunities.map((item) => (
              <tr key={item.applicationId || item.id} className="hover:bg-canvas-subtle/40 transition-colors">
                <td className="py-3.5 px-4">
                  <div
                    onClick={() => navigate(`/dashboard/jobs/${item.id}`)}
                    className="font-bold text-charcoal-900 hover:text-brand-700 cursor-pointer"
                  >
                    {item.title}
                  </div>
                  <div className="text-[11px] text-charcoal-500">{item.company}</div>
                </td>
                <td className="py-3.5 px-4">
                  <span className="font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-xs border border-brand-200">
                    {item.compatibility}% Fit
                  </span>
                </td>
                <td className="py-3.5 px-4 text-charcoal-600 font-mono">
                  {item.applicationData?.appliedDate || '—'}
                </td>
                <td className="py-3.5 px-4">
                  <select
                    aria-label={`Status for ${item.title}`}
                    disabled={isMutatingId === item.applicationId}
                    value={item.applicationData?.status || 'Applied'}
                    onChange={(e) => handleStatusChange(item, e.target.value)}
                    className="px-2 py-1 text-[11px] font-bold uppercase rounded-xs bg-canvas-subtle border border-surface-border text-charcoal-800 cursor-pointer"
                  >
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3.5 px-4 text-charcoal-600 max-w-xs truncate">
                  {item.applicationData?.nextAction || 'Await talent partner screening review'}
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => navigate(`/dashboard/jobs/${item.id}`)}
                      rightIcon={<ArrowRight className="w-3 h-3" />}
                    >
                      Details
                    </Button>
                    <button
                      type="button"
                      disabled={isMutatingId === item.applicationId}
                      onClick={() => handleRemoveApplication(item)}
                      className="p-1 rounded-sm text-charcoal-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Untrack application"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Card View */}
      <div className="md:hidden space-y-3">
        {trackedOpportunities.map((item) => (
          <Card key={item.applicationId || item.id} className="p-4 space-y-3 bg-surface">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-charcoal-500">
                  {item.company}
                </span>
                <h4
                  onClick={() => navigate(`/dashboard/jobs/${item.id}`)}
                  className="text-body-sm font-bold text-charcoal-900 cursor-pointer hover:text-brand-700"
                >
                  {item.title}
                </h4>
              </div>

              <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded-xs border border-brand-200">
                {item.compatibility}% Fit
              </span>
            </div>

            <div className="pt-2 border-t border-surface-border space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[10px] uppercase font-bold text-charcoal-400">
                  Status:
                </span>
                <select
                  disabled={isMutatingId === item.applicationId}
                  value={item.applicationData?.status || 'Applied'}
                  onChange={(e) => handleStatusChange(item, e.target.value)}
                  className="px-2 py-1 text-[11px] font-bold uppercase rounded-xs bg-canvas-subtle border border-surface-border text-charcoal-800"
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-[11px] text-charcoal-600 bg-canvas-subtle p-2 rounded-md">
                <strong className="text-charcoal-800 block text-[10px] uppercase">
                  Next Action:
                </strong>
                {item.applicationData?.nextAction || 'Await talent partner screening review'}
              </div>
            </div>

            <div className="pt-2 border-t border-surface-border flex items-center justify-between">
              <button
                type="button"
                disabled={isMutatingId === item.applicationId}
                onClick={() => handleRemoveApplication(item)}
                className="text-xs text-rose-600 font-semibold"
              >
                Untrack
              </button>

              <Button
                variant="outline"
                size="xs"
                rightIcon={<ArrowRight className="w-3 h-3" />}
                onClick={() => navigate(`/dashboard/jobs/${item.id}`)}
              >
                View Opportunity
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default ApplicationTracker;
