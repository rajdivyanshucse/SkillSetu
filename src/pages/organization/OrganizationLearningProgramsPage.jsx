import React, { useState, useEffect, useCallback } from 'react';
import { BookOpen, ArrowLeft, CalendarCheck, Plus, Trash2, AlertCircle } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useRouter } from '../../router/Router';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/Toast';
import api from '../../services/api';
import { adaptBackendLearningProgram } from '../../utils/organizationWorkspaceAdapter';
import OrganizationLearningPrograms from '../../components/learning/OrganizationLearningPrograms';
import OrganizationLearningInsights from '../../components/learning/OrganizationLearningInsights';
import LearningDisclaimer from '../../components/learning/LearningDisclaimer';
import LearningMethodology from '../../components/learning/LearningMethodology';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export const OrganizationLearningProgramsPage = () => {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const [programs, setPrograms] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [enrolledCount, setEnrolledCount] = useState('15');
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadPrograms = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.organization.getLearningPrograms({ limit: 100 });
      const list = Array.isArray(res?.data?.programs) ? res.data.programs : [];
      setPrograms(list.map(adaptBackendLearningProgram));
    } catch (err) {
      setLoadError(err.message || 'Unable to load learning programs.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms]);

  const handleCreateProgram = async (e) => {
    e.preventDefault();
    if (!title.trim() || isCreating) return;
    setIsCreating(true);
    try {
      await api.organization.createLearningProgram({
        title: title.trim(),
        description: description.trim() || undefined,
        enrolledCount: Math.max(0, parseInt(enrolledCount, 10) || 0),
        completedCount: 0,
        targetCapability: 85,
        status: 'ACTIVE',
      });
      setTitle('');
      setDescription('');
      await loadPrograms();
      addToast({ title: 'Learning Program Created', message: 'Program saved to organization catalog.', type: 'success' });
    } catch (err) {
      addToast({ title: 'Create Failed', message: err.message || 'Editor/Admin access required.', type: 'error' });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteProgram = async (programId) => {
    try {
      await api.organization.deleteLearningProgram(programId);
      await loadPrograms();
      addToast({ title: 'Program Removed', message: 'Learning program deleted.', type: 'info' });
    } catch (err) {
      addToast({ title: 'Delete Failed', message: err.message || 'Admin permission required.', type: 'error' });
    }
  };

  return (
    <OrganizationLayout activeRoute="/organization/learning">
      <div className="space-y-8 pb-16 max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/organization/learning')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 hover:text-stone-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Learning & Capability Intelligence
          </button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/learning/capabilities')}>
              Capability Coverage Matrix
            </Button>
            <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate('/organization/planning')}>
              <CalendarCheck className="w-3.5 h-3.5 mr-1" />
              Workforce Planning
            </Button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-border pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-amber-100/80 text-amber-900">
                <BookOpen className="w-5 h-5" />
              </span>
              <h1 className="text-2xl md:text-3xl font-serif font-bold text-stone-900">
                Enterprise Learning Programs
              </h1>
              <Badge variant="outline" className="text-xs font-semibold border-amber-300 text-amber-800 bg-amber-50">
                Workforce Development Cohorts
              </Badge>
            </div>
            <p className="mt-2 text-sm text-stone-600 max-w-3xl leading-relaxed">
              Structured upskilling initiatives mapped to workforce capability deficits.
            </p>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4" />
            <span>{loadError}</span>
          </div>
        )}

        {isAuthenticated && api.getToken() && (
          <Card className="p-5 border-surface-border bg-surface space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal-900">
              Create Learning Cohort
            </h3>
            <form onSubmit={handleCreateProgram} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Program title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="px-3 py-2 text-xs rounded border border-surface-border bg-canvas-subtle"
              />
              <input
                type="text"
                placeholder="Short description..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-xs rounded border border-surface-border bg-canvas-subtle"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  placeholder="Enrolled"
                  value={enrolledCount}
                  onChange={(e) => setEnrolledCount(e.target.value)}
                  className="w-20 px-2.5 py-2 text-xs rounded border border-surface-border bg-canvas-subtle"
                />
                <Button type="submit" size="sm" variant="primary" isLoading={isCreating} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                  Add
                </Button>
              </div>
            </form>
          </Card>
        )}

        {isLoading ? (
          <div className="h-44 rounded-xl bg-surface border border-surface-border animate-pulse" />
        ) : programs.length === 0 ? (
          <Card className="p-8 text-center text-xs text-charcoal-500">
            No learning programs persisted for this organization yet.
          </Card>
        ) : (
          <div className="space-y-4">
            <OrganizationLearningPrograms programs={programs} />
            {isAuthenticated && api.getToken() && (
              <div className="flex flex-wrap gap-2">
                {programs.map((p) => (
                  <button
                    key={`del-${p.id}`}
                    type="button"
                    onClick={() => handleDeleteProgram(p.id)}
                    className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete {p.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <OrganizationLearningInsights />
        <div className="space-y-6 pt-6">
          <LearningMethodology />
          <LearningDisclaimer />
        </div>
      </div>
    </OrganizationLayout>
  );
};

export default OrganizationLearningProgramsPage;
