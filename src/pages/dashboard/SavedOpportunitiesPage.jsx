import React, { useState, useEffect, useCallback } from 'react';
import { Search, AlertCircle, RefreshCw } from 'lucide-react';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { Button } from '../../components/ui/Button';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { OpportunityCard } from '../../components/opportunities/OpportunityCard';
import { OpportunityEmptyState } from '../../components/opportunities/OpportunityEmptyState';
import api from '../../services/api';
import { adaptBackendOpportunity } from '../../utils/opportunityAdapter';
import {
  opportunitiesData,
  getStoredSavedOpportunities,
  filterOpportunities,
  sortOpportunities,
} from '../../data/opportunityData';

export const SavedOpportunitiesPage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();

  const [savedItems, setSavedItems] = useState([]);
  const [savedIds, setSavedIds] = useState(() => getStoredSavedOpportunities());
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadSaved = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'INDIVIDUAL' || !api.getToken()) {
      const localIds = getStoredSavedOpportunities();
      setSavedIds(localIds);
      setSavedItems(opportunitiesData.filter((job) => localIds.includes(job.id)));
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.opportunities.getSaved();
      const rows = Array.isArray(res?.data?.savedOpportunities) ? res.data.savedOpportunities : [];
      const adapted = rows
        .map((row) => adaptBackendOpportunity(row.opportunity || row))
        .filter(Boolean);
      setSavedItems(adapted);
      setSavedIds(adapted.map((item) => item.id));
    } catch (err) {
      setLoadError(err.message || 'Unable to load saved opportunities.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const handleToggleSave = (nextSavedState, updatedList, toggledId) => {
    if (!nextSavedState && toggledId) {
      setSavedIds((prev) => prev.filter((id) => id !== toggledId));
      setSavedItems((prev) => prev.filter((item) => item.id !== toggledId));
      return;
    }
    if (Array.isArray(updatedList)) {
      setSavedIds(updatedList);
      setSavedItems(opportunitiesData.filter((job) => updatedList.includes(job.id)));
    }
  };

  const filteredSaved = filterOpportunities(savedItems, { searchQuery });
  const sortedSaved = sortOpportunities(filteredSaved, sortBy);

  const sortOptions = [
    { value: 'recommended', label: 'Recommended Matches' },
    { value: 'compatibility', label: 'Highest Compatibility' },
    { value: 'recent', label: 'Most Recent' },
    { value: 'salary', label: 'Highest Compensation' },
  ];

  return (
    <DashboardLayout
      activeRoute="/dashboard/saved"
      breadcrumbItems={[
        { label: 'Individual Workspace' },
        { label: 'Opportunities & Jobs', href: '/dashboard/jobs' },
        { label: 'Saved Opportunities' },
      ]}
    >
      <div className="space-y-6">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadSaved} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal-900 tracking-tight">
              Saved Opportunities
            </h1>
            <p className="text-body-sm text-charcoal-600 mt-1">
              Keep track of opportunities you may want to explore or apply to later.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/dashboard/jobs')}
          >
            Explore All Opportunities
          </Button>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 rounded-xl bg-surface border border-surface-border animate-pulse" />
            ))}
          </div>
        ) : savedItems.length === 0 ? (
          <OpportunityEmptyState type="saved" />
        ) : (
          <div className="space-y-4">
            <div className="bg-surface border border-surface-border rounded-xl p-4 shadow-subtle flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-md">
                <Search className="w-4 h-4 text-charcoal-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your saved opportunities..."
                  className="w-full pl-9 pr-4 py-2 text-xs font-medium bg-canvas-subtle/80 border border-surface-border rounded-lg text-charcoal-900 placeholder:text-charcoal-400 focus:bg-surface focus:ring-1 focus:ring-brand-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-charcoal-500 font-semibold">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold bg-canvas-subtle/80 border border-surface-border rounded-lg text-charcoal-800 focus:ring-1 focus:ring-brand-500 cursor-pointer"
                >
                  {sortOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {sortedSaved.length === 0 ? (
              <OpportunityEmptyState
                type="filtered"
                onReset={() => setSearchQuery('')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedSaved.map((job) => (
                  <OpportunityCard
                    key={job.id}
                    opportunity={job}
                    isSaved={savedIds.includes(job.id)}
                    onToggleSave={handleToggleSave}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default SavedOpportunitiesPage;
