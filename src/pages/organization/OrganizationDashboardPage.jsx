import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { OrganizationLayout } from '../../components/organization/OrganizationLayout';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import api from '../../services/api';
import {
  adaptBackendDepartmentsMap,
  adaptBackendWorkforceSkills,
  adaptBackendFutureSkills,
} from '../../utils/organizationWorkspaceAdapter';
import { mockOrganizationProfile } from '../../data/organizationData';
import {
  calculateWorkforceMetrics,
  generateSkillGapsList,
  generateActionSignals,
  generateWorkforceInsights,
} from '../../utils/workforceIntelligence';

import { WorkforceDashboardHeader } from '../../components/workforce/WorkforceDashboardHeader';
import { WorkforceKpiGrid } from '../../components/workforce/WorkforceKpiGrid';
import { WorkforceSnapshot } from '../../components/workforce/WorkforceSnapshot';
import { WorkforceSeniority } from '../../components/workforce/WorkforceSeniority';
import { SkillCoverageOverview } from '../../components/workforce/SkillCoverageOverview';
import { WorkforceSkillGaps } from '../../components/workforce/WorkforceSkillGaps';
import { FutureSkillSignals } from '../../components/workforce/FutureSkillSignals';
import { DevelopmentPriorities } from '../../components/workforce/DevelopmentPriorities';
import { WorkforceActionSignals } from '../../components/workforce/WorkforceActionSignals';
import { WorkforceInsights } from '../../components/workforce/WorkforceInsights';
import { WorkforceMethodology } from '../../components/workforce/WorkforceMethodology';
import { SkillDetailDrawer } from '../../components/workforce/SkillDetailDrawer';
import { Button } from '../../components/ui/Button';

export const OrganizationDashboardPage = () => {
  const { user, isAuthenticated } = useAuth();
  const { data: onboardingData } = useOrganizationOnboarding();

  const [selectedSkill, setSelectedSkill] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [liveState, setLiveState] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadDashboard = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [dashRes, profRes, deptRes, wfRes, fsRes] = await Promise.allSettled([
        api.dashboard.getOrganization(),
        api.organization.getProfile(),
        api.organization.getDepartments({ limit: 100 }),
        api.organization.getWorkforce({ limit: 100 }),
        api.organization.getFutureSkills({ limit: 100 }),
      ]);

      const dash = dashRes.status === 'fulfilled' ? dashRes.value?.data : null;
      if (dashRes.status === 'rejected') {
        setLoadError(dashRes.reason?.message || 'Unable to load organization dashboard.');
      }

      const prof = profRes.status === 'fulfilled' ? profRes.value?.data?.profile : null;
      const depts = deptRes.status === 'fulfilled' ? (deptRes.value?.data?.departments || []) : [];
      const wfSkills = wfRes.status === 'fulfilled' ? (wfRes.value?.data?.skills || []) : [];
      const fSkills = fsRes.status === 'fulfilled' ? (fsRes.value?.data?.futureSkills || []) : [];

      const totalHeadcount =
        depts.reduce((sum, d) => sum + Number(d.headcount || 0), 0) ||
        Number(dash?.snapshot?.workforceCount || 0);

      const meta = prof?.onboardingMetadata || {};
      const deptMap = adaptBackendDepartmentsMap(depts);

      setLiveState({
        company: {
          name: prof?.name || dash?.snapshot?.organizationName || 'Organization',
          industry: prof?.industry || dash?.snapshot?.industry || 'Technology',
          locations: prof?.location
            ? prof.location.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
        },
        workforce: {
          totalEmployees: totalHeadcount,
          departments: deptMap,
          seniority: meta.workforce?.experienceDistribution || {},
          hiringPlan: {
            priorityRolesCount: (dash?.planning?.capacityGap || 0),
          },
        },
        currentSkills: adaptBackendWorkforceSkills(wfSkills),
        futureSkills: adaptBackendFutureSkills(fSkills),
        strategicPriorities: meta.priorities?.strategicPriorities || [],
        apiDashboard: dash,
      });
    } catch (err) {
      setLoadError(err.message || 'Unable to load organization dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const effectiveOrgData = liveState
    ? liveState
    : {
        ...mockOrganizationProfile,
        ...onboardingData,
        company: {
          ...mockOrganizationProfile.company,
          ...(onboardingData.company || {}),
        },
        workforce: {
          ...mockOrganizationProfile.workforce,
          ...(onboardingData.workforce || {}),
        },
        currentSkills:
          onboardingData.skills?.length > 0
            ? onboardingData.skills
            : onboardingData.currentSkills?.length > 0
              ? onboardingData.currentSkills
              : mockOrganizationProfile.currentSkills,
        futureSkills:
          onboardingData.futureSkills?.length > 0
            ? onboardingData.futureSkills
            : mockOrganizationProfile.futureSkills,
        strategicPriorities:
          onboardingData.priorities?.strategicPriorities?.length > 0
            ? onboardingData.priorities.strategicPriorities
            : mockOrganizationProfile.strategicPriorities,
      };

  const metrics = calculateWorkforceMetrics(effectiveOrgData);
  const skillGaps = generateSkillGapsList(effectiveOrgData);
  const actionSignals = generateActionSignals(effectiveOrgData);
  const insights = generateWorkforceInsights(effectiveOrgData);

  const handleOpenSkill = (skillName) => {
    setSelectedSkill(skillName);
    setDrawerOpen(true);
  };

  return (
    <OrganizationLayout activeRoute="/organization/dashboard">
      <div className="space-y-6 pb-12">
        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadDashboard} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {isLoading && !liveState ? (
          <div className="space-y-4">
            <div className="h-28 rounded-xl bg-surface border border-surface-border animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-surface border border-surface-border animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <>
            <WorkforceDashboardHeader
              companyName={effectiveOrgData.company?.name || 'Organization'}
              industry={effectiveOrgData.company?.industry || 'Technology'}
              employeeCount={effectiveOrgData.workforce?.totalEmployees || 0}
              locations={effectiveOrgData.company?.locations || []}
            />

            <WorkforceKpiGrid metrics={metrics} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <WorkforceSnapshot
                  totalHeadcount={effectiveOrgData.workforce?.totalEmployees || 0}
                  departments={effectiveOrgData.workforce?.departments || {}}
                />
              </div>
              <div className="lg:col-span-5">
                <WorkforceSeniority
                  totalHeadcount={effectiveOrgData.workforce?.totalEmployees || 0}
                  seniority={effectiveOrgData.workforce?.seniority || {}}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6">
                <SkillCoverageOverview
                  skills={effectiveOrgData.currentSkills}
                  onSelectSkill={handleOpenSkill}
                />
              </div>
              <div className="lg:col-span-6">
                <WorkforceSkillGaps
                  gaps={skillGaps}
                  onSelectSkill={handleOpenSkill}
                  maxDisplay={4}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6">
                <FutureSkillSignals
                  futureSkills={effectiveOrgData.futureSkills}
                  onSelectSkill={handleOpenSkill}
                />
              </div>
              <div className="lg:col-span-6">
                <DevelopmentPriorities
                  strategicPriorities={effectiveOrgData.strategicPriorities}
                  hiringPlan={effectiveOrgData.workforce?.hiringPlan}
                />
              </div>
            </div>

            <WorkforceActionSignals
              actionSignals={actionSignals}
              onSelectSkill={handleOpenSkill}
            />

            <WorkforceInsights insights={insights} />

            <WorkforceMethodology />
          </>
        )}
      </div>

      <SkillDetailDrawer
        skillName={selectedSkill}
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedSkill(null);
        }}
        orgData={effectiveOrgData}
      />
    </OrganizationLayout>
  );
};

export default OrganizationDashboardPage;
