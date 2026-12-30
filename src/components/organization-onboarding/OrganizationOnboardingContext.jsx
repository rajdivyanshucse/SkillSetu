import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  STORAGE_KEY_ORG_ONBOARDING,
  STORAGE_KEY_ORG_COMPLETE,
  calculateOrgCompleteness,
} from '../../data/organizationData';

const createEmptyOrgState = (authUser = null) => {
  const membership = authUser?.organizationMemberships?.[0];
  const org = membership?.organization;
  return {
    company: {
      name: org?.name || '',
      legalName: '',
      type: 'Enterprise',
      size: org?.companySize || '11–50',
      primaryLocation: org?.location || '',
      locations: [],
      website: '',
      description: '',
    },
    industry: {
      primaryIndustry: org?.industry || '',
      businessFunctions: [],
    },
    workforce: {
      totalEmployees: 0,
      departments: {},
      experienceDistribution: {},
      workforceNotes: '',
    },
    skills: [],
    priorities: {
      strategicPriorities: [],
      workforceChallenges: [],
      additionalNotes: '',
    },
    futureSkills: [],
    preferences: {
      workforceStrategy: 'Hybrid',
      learningPreferences: [],
      hiringPreferences: [],
      operatingLocations: '',
      remoteSupport: 'Hybrid',
      budgetTier: 'Growth',
    },
    onboardingCompleted: Boolean(org?.onboardingCompleted),
  };
};

const getStorageKeys = (authUser) => {
  const suffix = authUser?.id ? `_${authUser.id}` : '';
  return {
    stateKey: `${STORAGE_KEY_ORG_ONBOARDING}${suffix}`,
    completeKey: `${STORAGE_KEY_ORG_COMPLETE}${suffix}`,
  };
};

const toBackendPriority = (val) => {
  const upper = String(val || '').toUpperCase();
  if (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(upper)) return upper;
  return 'MEDIUM';
};

const toBackendHorizon = (horizon) => {
  const str = String(horizon || '').toLowerCase();
  if (str.includes('0') || str.includes('6') || str.includes('near') || str.includes('short')) return 'SHORT_TERM';
  if (str.includes('2') || str.includes('3') || str.includes('long')) return 'LONG_TERM';
  return 'MEDIUM_TERM';
};

const hydrateFromBackend = (orgProfile, departments = [], orgSkills = [], futureSkills = [], authUser = null, baseState = null) => {
  const base = baseState || createEmptyOrgState(authUser);
  const meta = orgProfile?.onboardingMetadata || {};
  const deptMap = {};
  let deptTotalHeadcount = 0;

  (departments || []).forEach((d) => {
    if (d.name) {
      const hc = Number(d.headcount || 0);
      deptMap[d.name] = hc;
      deptTotalHeadcount += hc;
    }
  });

  const mappedSkills = (orgSkills || []).map((os) => ({
    id: os.id,
    skillId: os.skillId,
    name: os.name || os.skill?.name || 'Skill',
    category: os.category || os.skill?.category || 'General',
    capabilityLevel:
      (os.currentCapability || 0) >= 75
        ? 'Advanced'
        : (os.currentCapability || 0) >= 50
          ? 'Intermediate'
          : 'Beginner',
    coveragePct: Number(os.currentCapability ?? os.coveragePercentage ?? 50),
  }));

  // Include any uncatalogued custom skills persisted in onboardingMetadata
  const customSkills = Array.isArray(meta.customSkills) ? meta.customSkills : [];
  customSkills.forEach((cs) => {
    if (cs?.name && !mappedSkills.some((m) => m.name.toLowerCase() === cs.name.toLowerCase())) {
      mappedSkills.push(cs);
    }
  });

  const mappedFutureSkills = (futureSkills || []).map((fs) => ({
    id: fs.id,
    skillId: fs.skillId,
    name: fs.skillName || fs.skill?.name || fs.name || 'Skill',
    category: fs.category || fs.skill?.category || 'AI/ML',
    currentImportance: fs.currentImportance || 'Medium',
    futureImportance: fs.futurePriority || 'HIGH',
    horizon:
      fs.planningHorizon === 'SHORT_TERM'
        ? '0–12 months'
        : fs.planningHorizon === 'LONG_TERM'
          ? '2–3 years'
          : '1–2 years',
  }));

  const customFuture = Array.isArray(meta.customFutureSkills) ? meta.customFutureSkills : [];
  customFuture.forEach((cf) => {
    if (cf?.name && !mappedFutureSkills.some((m) => m.name.toLowerCase() === cf.name.toLowerCase())) {
      mappedFutureSkills.push(cf);
    }
  });

  return {
    ...base,
    company: {
      ...base.company,
      name: orgProfile?.name || base.company.name || '',
      legalName: orgProfile?.legalName || base.company.legalName || '',
      type: orgProfile?.organizationType || meta.organizationType || base.company.type || 'Enterprise',
      size: orgProfile?.companySize || base.company.size || '11–50',
      primaryLocation: orgProfile?.location || base.company.primaryLocation || '',
      locations: orgProfile?.location
        ? orgProfile.location.split(',').map((s) => s.trim()).filter(Boolean)
        : base.company.locations,
      website: orgProfile?.website || base.company.website || '',
      description: orgProfile?.description || base.company.description || '',
    },
    industry: {
      ...base.industry,
      ...(meta.industry || {}),
      primaryIndustry: orgProfile?.industry || meta.industry?.primaryIndustry || base.industry.primaryIndustry || '',
      businessFunctions:
        Array.isArray(meta.industry?.businessFunctions) && meta.industry.businessFunctions.length > 0
          ? meta.industry.businessFunctions
          : departments.length > 0
            ? departments.map((d) => d.name)
            : base.industry.businessFunctions,
    },
    workforce: {
      ...base.workforce,
      ...(meta.workforce || {}),
      totalEmployees:
        deptTotalHeadcount > 0
          ? deptTotalHeadcount
          : Number(meta.workforce?.totalEmployees || base.workforce.totalEmployees || 0),
      departments: Object.keys(deptMap).length > 0 ? deptMap : (meta.workforce?.departments || base.workforce.departments),
    },
    skills: mappedSkills.length > 0 ? mappedSkills : base.skills,
    priorities: {
      ...base.priorities,
      ...(meta.priorities || {}),
    },
    futureSkills: mappedFutureSkills.length > 0 ? mappedFutureSkills : base.futureSkills,
    preferences: {
      ...base.preferences,
      ...(meta.preferences || {}),
    },
    onboardingCompleted: Boolean(orgProfile?.onboardingCompleted),
  };
};

const OrganizationOnboardingContext = createContext(null);

export const OrganizationOnboardingProvider = ({ children }) => {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { stateKey, completeKey } = getStorageKeys(user);
  const syncInFlightRef = useRef(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [catalogSkills, setCatalogSkills] = useState([]);

  const [data, setData] = useState(() => {
    try {
      const saved = localStorage.getItem(stateKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return createEmptyOrgState(user);
  });

  const [isCompleted, setIsCompleted] = useState(() => {
    try {
      const orgCompleted = user?.organizationMemberships?.[0]?.organization?.onboardingCompleted;
      if (orgCompleted) return true;
      return localStorage.getItem(completeKey) === 'true';
    } catch {
      return false;
    }
  });

  // Hydrate from backend whenever an organization user authenticates
  useEffect(() => {
    let active = true;

    const loadLocal = () => {
      try {
        const saved = localStorage.getItem(stateKey);
        if (saved) return JSON.parse(saved);
      } catch {
        // ignore
      }
      return createEmptyOrgState(user);
    };

    const baseline = loadLocal();
    setData(baseline);
    setIsCompleted(
      Boolean(user?.organizationMemberships?.[0]?.organization?.onboardingCompleted) ||
        localStorage.getItem(completeKey) === 'true'
    );

    if (!isAuthenticated || !user?.id || user.accountType !== 'ORGANIZATION' || !api.getToken()) {
      return () => {
        active = false;
      };
    }

    setIsLoading(true);
    Promise.allSettled([
      api.organization.getProfile(),
      api.organization.getDepartments({ limit: 100 }),
      api.organization.getWorkforce({ limit: 100 }),
      api.organization.getFutureSkills({ limit: 100 }),
      api.skills.list({ limit: 100 }),
    ])
      .then(([profRes, deptRes, wfRes, fsRes, catalogRes]) => {
        if (!active) return;

        if (catalogRes.status === 'fulfilled' && Array.isArray(catalogRes.value?.data?.skills)) {
          setCatalogSkills(catalogRes.value.data.skills);
        }

        const profile = profRes.status === 'fulfilled' ? profRes.value?.data?.profile : null;
        const depts = deptRes.status === 'fulfilled' ? (deptRes.value?.data?.departments || []) : [];
        const wfSkills = wfRes.status === 'fulfilled' ? (wfRes.value?.data?.skills || []) : [];
        const fSkills = fsRes.status === 'fulfilled' ? (fsRes.value?.data?.futureSkills || []) : [];

        if (profile) {
          setData((prev) => hydrateFromBackend(profile, depts, wfSkills, fSkills, user, prev));
          if (profile.onboardingCompleted) {
            setIsCompleted(true);
            try {
              localStorage.setItem(completeKey, 'true');
            } catch {
              // ignore
            }
          }
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [stateKey, completeKey, isAuthenticated, user?.id, user?.accountType]);

  // Cache draft locally while stepping through onboarding
  useEffect(() => {
    try {
      localStorage.setItem(stateKey, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save organization onboarding draft:', e);
    }
  }, [data, stateKey]);

  const updateCompany = (fields) => {
    setData((prev) => ({
      ...prev,
      company: { ...prev.company, ...fields },
    }));
  };

  const updateIndustry = (fields) => {
    setData((prev) => ({
      ...prev,
      industry: { ...prev.industry, ...fields },
    }));
  };

  const updateWorkforce = (fields) => {
    setData((prev) => ({
      ...prev,
      workforce: { ...prev.workforce, ...fields },
    }));
  };

  const addSkill = (skillObj) => {
    setData((prev) => {
      const existingIdx = prev.skills.findIndex(
        (s) => s.name.toLowerCase() === skillObj.name.toLowerCase()
      );
      if (existingIdx !== -1) {
        const updated = [...prev.skills];
        updated[existingIdx] = { ...updated[existingIdx], ...skillObj };
        return { ...prev, skills: updated };
      }
      return {
        ...prev,
        skills: [...prev.skills, skillObj],
      };
    });
  };

  const updateSkill = (skillName, fields) => {
    setData((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.name.toLowerCase() === skillName.toLowerCase() ? { ...s, ...fields } : s
      ),
    }));
  };

  const removeSkill = (skillName) => {
    setData((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s.name.toLowerCase() !== skillName.toLowerCase()),
    }));
  };

  const updatePriorities = (fields) => {
    setData((prev) => ({
      ...prev,
      priorities: { ...prev.priorities, ...fields },
    }));
  };

  const addFutureSkill = (futureSkillObj) => {
    setData((prev) => {
      const existingIdx = prev.futureSkills.findIndex(
        (s) => s.name.toLowerCase() === futureSkillObj.name.toLowerCase()
      );
      if (existingIdx !== -1) {
        const updated = [...prev.futureSkills];
        updated[existingIdx] = { ...updated[existingIdx], ...futureSkillObj };
        return { ...prev, futureSkills: updated };
      }
      return {
        ...prev,
        futureSkills: [...prev.futureSkills, futureSkillObj],
      };
    });
  };

  const updateFutureSkill = (futureSkillName, fields) => {
    setData((prev) => ({
      ...prev,
      futureSkills: prev.futureSkills.map((s) =>
        s.name.toLowerCase() === futureSkillName.toLowerCase() ? { ...s, ...fields } : s
      ),
    }));
  };

  const removeFutureSkill = (futureSkillName) => {
    setData((prev) => ({
      ...prev,
      futureSkills: prev.futureSkills.filter(
        (s) => s.name.toLowerCase() !== futureSkillName.toLowerCase()
      ),
    }));
  };

  const updatePreferences = (fields) => {
    setData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...fields },
    }));
  };

  const syncToBackend = useCallback(
    async ({ finalizeOnboarding = false } = {}) => {
      if (!isAuthenticated || !user?.id || user.accountType !== 'ORGANIZATION' || !api.getToken()) {
        return { skipped: true };
      }
      if (syncInFlightRef.current) {
        return { inFlight: true };
      }

      syncInFlightRef.current = true;
      setIsSyncing(true);
      setSyncError(null);

      try {
        // Resolve master skill catalog for linking workforce & future skills
        let catalog = catalogSkills;
        if (catalog.length === 0) {
          const catRes = await api.skills.list({ limit: 100 });
          if (Array.isArray(catRes?.data?.skills)) {
            catalog = catRes.data.skills;
            setCatalogSkills(catalog);
          }
        }

        // 1. Sync departments safely (create new or update existing headcounts)
        const existingDeptsRes = await api.organization.getDepartments({ limit: 100 });
        const existingDepts = existingDeptsRes?.data?.departments || [];
        const deptEntries = Object.entries(data.workforce?.departments || {});

        for (const [deptName, rawHc] of deptEntries) {
          const cleanName = String(deptName || '').trim();
          const headcount = Math.max(0, parseInt(rawHc, 10) || 0);
          if (!cleanName || headcount <= 0) continue;

          const matchedDept = existingDepts.find((d) => d.name.toLowerCase() === cleanName.toLowerCase());
          if (matchedDept) {
            if (matchedDept.headcount !== headcount) {
              await api.organization.updateDepartment(matchedDept.id, { headcount });
            }
          } else {
            await api.organization.createDepartment({ name: cleanName, headcount });
          }
        }

        // 2. Sync catalog-backed workforce skills and retain uncatalogued custom skills in metadata
        const existingWfRes = await api.organization.getWorkforce({ limit: 100 });
        const existingWfSkills = existingWfRes?.data?.skills || [];
        const customSkills = [];

        for (const sk of data.skills || []) {
          const matchedCatalog =
            (sk.skillId && catalog.find((c) => c.id === sk.skillId)) ||
            catalog.find((c) => c.name.toLowerCase() === String(sk.name || '').toLowerCase());

          if (!matchedCatalog) {
            customSkills.push(sk);
            continue;
          }

          const currentCap = Math.min(100, Math.max(0, Number(sk.coveragePct ?? 50)));
          const existingOrgSkill = existingWfSkills.find((w) => w.skillId === matchedCatalog.id);
          if (existingOrgSkill) {
            await api.organization.updateWorkforceSkill(existingOrgSkill.skillId, {
              currentCapability: currentCap,
            });
          } else {
            await api.organization.addWorkforceSkill({
              skillId: matchedCatalog.id,
              currentCapability: currentCap,
              targetCapability: 80,
              priority: currentCap < 40 ? 'HIGH' : 'MEDIUM',
            });
          }
        }

        // 3. Sync catalog-backed future skills
        const existingFutureRes = await api.organization.getFutureSkills({ limit: 100 });
        const existingFuture = existingFutureRes?.data?.futureSkills || [];
        const customFutureSkills = [];

        for (const fs of data.futureSkills || []) {
          const matchedCatalog =
            (fs.skillId && catalog.find((c) => c.id === fs.skillId)) ||
            catalog.find((c) => c.name.toLowerCase() === String(fs.name || '').toLowerCase());

          if (!matchedCatalog) {
            customFutureSkills.push(fs);
            continue;
          }

          const horizon = toBackendHorizon(fs.horizon);
          const futurePriority = toBackendPriority(fs.futureImportance);
          const existingFs = existingFuture.find(
            (e) => e.skillId === matchedCatalog.id && e.planningHorizon === horizon
          );
          if (!existingFs) {
            await api.organization.createFutureSkill({
              skillId: matchedCatalog.id,
              planningHorizon: horizon,
              futurePriority,
            });
          }
        }

        // 4. Update organization profile + onboardingMetadata + onboardingCompleted
        const updatePayload = {
          ...(data.company?.name?.trim() && { name: data.company.name.trim() }),
          ...(data.company?.legalName !== undefined && data.company.legalName?.trim() && { legalName: data.company.legalName.trim() }),
          ...(data.industry?.primaryIndustry?.trim() && { industry: data.industry.primaryIndustry.trim() }),
          ...(data.company?.size && { companySize: data.company.size }),
          ...(data.company?.primaryLocation !== undefined && { location: data.company.primaryLocation }),
          ...(data.company?.description !== undefined && { description: data.company.description }),
          ...(data.company?.website !== undefined && data.company.website !== '' && { website: data.company.website }),
          ...(data.company?.type && { organizationType: data.company.type }),
          onboardingMetadata: {
            organizationType: data.company?.type || 'Enterprise',
            industry: data.industry,
            workforce: data.workforce,
            priorities: data.priorities,
            preferences: data.preferences,
            customSkills,
            customFutureSkills,
          },
          ...(finalizeOnboarding && { onboardingCompleted: true }),
        };

        const updatedRes = await api.organization.updateProfile(updatePayload);
        if (finalizeOnboarding) {
          setIsCompleted(true);
          try {
            localStorage.setItem(completeKey, 'true');
          } catch {
            // ignore
          }
        }

        await refreshUser();
        return { success: true, profile: updatedRes?.data?.profile };
      } catch (err) {
        setSyncError(err.message || 'Failed to save organization onboarding');
        throw err;
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [catalogSkills, completeKey, data, isAuthenticated, refreshUser, user?.accountType, user?.id]
  );

  const markCompleted = async () => {
    await syncToBackend({ finalizeOnboarding: true });
  };

  const resetOnboarding = () => {
    setData(createEmptyOrgState(user));
    setIsCompleted(false);
    try {
      localStorage.removeItem(stateKey);
      localStorage.removeItem(completeKey);
    } catch {
      // ignore
    }
  };

  const completeness = calculateOrgCompleteness(data);

  return (
    <OrganizationOnboardingContext.Provider
      value={{
        data,
        completeness,
        isCompleted,
        isLoading,
        isSyncing,
        syncError,
        updateCompany,
        updateIndustry,
        updateWorkforce,
        addSkill,
        updateSkill,
        removeSkill,
        updatePriorities,
        addFutureSkill,
        updateFutureSkill,
        removeFutureSkill,
        updatePreferences,
        syncToBackend,
        markCompleted,
        resetOnboarding,
      }}
    >
      {children}
    </OrganizationOnboardingContext.Provider>
  );
};

export const useOrganizationOnboarding = () => {
  const context = useContext(OrganizationOnboardingContext);
  if (!context) {
    throw new Error(
      'useOrganizationOnboarding must be used within an OrganizationOnboardingProvider'
    );
  }
  return context;
};

export default OrganizationOnboardingContext;
