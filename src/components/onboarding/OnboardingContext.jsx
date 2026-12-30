import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const LOCAL_STORAGE_KEY = 'skillsetu_onboarding_state_v1';

const getStorageKeyForUser = (authUser) =>
  authUser?.id ? `${LOCAL_STORAGE_KEY}_${authUser.id}` : LOCAL_STORAGE_KEY;

const extractAuthDisplayName = (authUser) => {
  if (!authUser) return '';
  return (
    authUser.profile?.fullName?.trim() ||
    authUser.name?.trim() ||
    [authUser.firstName, authUser.lastName].filter(Boolean).join(' ').trim() ||
    (authUser.email ? authUser.email.split('@')[0] : '')
  );
};

const createEmptyState = () => ({
  profile: {
    fullName: '',
    currentRole: 'Software Engineer',
    educationLevel: "Bachelor's",
    degree: '',
    institution: '',
    graduationYear: '',
    yearsOfExperience: '1-2 years',
    currentCompany: '',
    location: '',
    statusType: 'professional',
  },
  skills: [],
  experience: [],
  interests: {
    roles: [],
    industries: [],
  },
  goals: {
    primaryGoal: 'Get a better role',
    targetRole: '',
    targetRoleId: null,
    learningTimeline: '6 months',
    learningPreferences: ['Projects & Real Code'],
    additionalNotes: '',
  },
  resume: null,
  preferences: {
    locationPreference: 'Any location',
    specificLocations: '',
    workStyle: 'Hybrid',
    opportunityTypes: ['Full-time'],
    experienceLevel: 'Mid level',
    salaryMin: '',
    salaryMax: '',
  },
  onboardingCompleted: false,
});

const toUiProficiency = (enumVal) => {
  const map = {
    BEGINNER: 'Beginner',
    INTERMEDIATE: 'Intermediate',
    ADVANCED: 'Advanced',
    EXPERT: 'Expert',
  };
  return map[String(enumVal || '').toUpperCase()] || 'Intermediate';
};

const toBackendProficiency = (uiVal) => {
  const map = {
    BEGINNER: 'BEGINNER',
    INTERMEDIATE: 'INTERMEDIATE',
    ADVANCED: 'ADVANCED',
    EXPERT: 'EXPERT',
  };
  return map[String(uiVal || '').toUpperCase()] || 'INTERMEDIATE';
};

const mapProfileToOnboardingState = (backendProfile, authUser, fallbackState) => {
  const base = fallbackState || createEmptyState();
  const wp = backendProfile?.workPreferences || {};
  const lp = backendProfile?.learningPreferences || {};
  const authName = extractAuthDisplayName(authUser);

  const mappedSkills = Array.isArray(backendProfile?.skills) && backendProfile.skills.length > 0
    ? backendProfile.skills.map((us) => ({
        userSkillId: us.id,
        skillId: us.skillId,
        name: us.skill?.name || us.name || 'Skill',
        category: us.skill?.category || 'General',
        proficiency: toUiProficiency(us.proficiency),
      }))
    : base.skills;

  // Include any uncatalogued custom skills persisted in workPreferences
  const customSkills = Array.isArray(wp.customSkills) ? wp.customSkills : [];
  const mergedSkills = [...mappedSkills];
  customSkills.forEach((cs) => {
    if (cs?.name && !mergedSkills.some((m) => m.name.toLowerCase() === cs.name.toLowerCase())) {
      mergedSkills.push(cs);
    }
  });

  const mappedExperience =
    Array.isArray(backendProfile?.experiences) && backendProfile.experiences.length > 0
      ? backendProfile.experiences.map((exp) => ({
          id: exp.id,
          backendId: exp.id,
          role: exp.roleTitle,
          organization: exp.company,
          startDate: exp.startDate ? String(exp.startDate).slice(0, 7) : '',
          endDate: exp.endDate ? String(exp.endDate).slice(0, 7) : '',
          isPresent: Boolean(exp.isCurrent),
          description: exp.description || '',
          type: exp.employmentType === 'INTERNSHIP' ? 'internship' : 'work',
        }))
      : base.experience;

  const firstEdu = Array.isArray(backendProfile?.educations) ? backendProfile.educations[0] : null;
  const roleTitle = backendProfile?.targetRole?.name || backendProfile?.targetRole?.title || lp.targetRole || base.goals.targetRole || '';

  return {
    ...base,
    profile: {
      ...base.profile,
      fullName: backendProfile?.fullName?.trim() || authName || base.profile.fullName || '',
      email: authUser?.email || base.profile.email || '',
      avatar: authUser?.avatar || base.profile.avatar || null,
      currentRole: backendProfile?.headline || backendProfile?.currentStatus || base.profile.currentRole,
      educationLevel: backendProfile?.education || firstEdu?.degree || base.profile.educationLevel,
      degree: wp.degree || firstEdu?.fieldOfStudy || base.profile.degree || '',
      institution: wp.institution || firstEdu?.institution || base.profile.institution || '',
      graduationYear: wp.graduationYear || base.profile.graduationYear || '',
      yearsOfExperience: wp.yearsOfExperience || base.profile.yearsOfExperience || '1-2 years',
      currentCompany: wp.currentCompany || backendProfile?.experiences?.[0]?.company || base.profile.currentCompany || '',
      location: backendProfile?.location || base.profile.location || '',
      statusType:
        wp.statusType ||
        (backendProfile?.currentStatus === 'Student' ? 'student' : base.profile.statusType || 'professional'),
    },
    skills: mergedSkills,
    experience: mappedExperience,
    interests: {
      roles:
        Array.isArray(wp.roleInterests) && wp.roleInterests.length > 0
          ? wp.roleInterests
          : roleTitle
            ? [roleTitle]
            : base.interests.roles,
      industries:
        backendProfile?.targetIndustry
          ? backendProfile.targetIndustry.split(',').map((s) => s.trim()).filter(Boolean)
          : base.interests.industries,
    },
    goals: {
      ...base.goals,
      primaryGoal: backendProfile?.careerGoals?.[0] || base.goals.primaryGoal,
      targetRole: roleTitle,
      targetRoleId: backendProfile?.targetRoleId || base.goals.targetRoleId || null,
      learningTimeline: lp.timeline || base.goals.learningTimeline,
      learningPreferences: Array.isArray(lp.modalities) && lp.modalities.length > 0 ? lp.modalities : base.goals.learningPreferences,
      additionalNotes: backendProfile?.experienceSummary || lp.notes || base.goals.additionalNotes || '',
    },
    resume: wp.resumeMeta || base.resume || null,
    preferences: {
      ...base.preferences,
      locationPreference: wp.locationPreference || base.preferences.locationPreference,
      specificLocations: wp.specificLocations || base.preferences.specificLocations,
      workStyle: wp.workStyle || base.preferences.workStyle,
      opportunityTypes:
        Array.isArray(wp.opportunityTypes) && wp.opportunityTypes.length > 0
          ? wp.opportunityTypes
          : base.preferences.opportunityTypes,
      experienceLevel: wp.experienceLevel || base.preferences.experienceLevel,
      salaryMin: wp.salaryMin !== undefined ? String(wp.salaryMin) : base.preferences.salaryMin,
      salaryMax: wp.salaryMax !== undefined ? String(wp.salaryMax) : base.preferences.salaryMax,
    },
    onboardingCompleted: Boolean(backendProfile?.onboardingCompleted),
  };
};

const hydrateStateWithUser = (baseState, authUser) => {
  if (!authUser) return baseState;
  const authName = extractAuthDisplayName(authUser);
  const existingName = (baseState.profile?.fullName || '').trim();
  const safeName = existingName && existingName !== 'Rahul Sharma' ? existingName : authName;

  return {
    ...baseState,
    profile: {
      ...baseState.profile,
      fullName: safeName,
      email: baseState.profile?.email || authUser.email || '',
      avatar: baseState.profile?.avatar || authUser.avatar || null,
    },
    onboardingCompleted:
      Boolean(authUser.profile?.onboardingCompleted) || Boolean(baseState.onboardingCompleted),
  };
};

const OnboardingContext = createContext(null);

export const OnboardingProvider = ({ children }) => {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const storageKey = getStorageKeyForUser(user);
  const syncInFlightRef = useRef(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [availableSkills, setAvailableSkills] = useState([]);

  const [data, setData] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        return hydrateStateWithUser(JSON.parse(saved), user);
      }
    } catch (e) {
      console.warn('Failed to load onboarding state from localStorage:', e);
    }
    return hydrateStateWithUser(createEmptyState(), user);
  });

  // Hydrate from backend whenever an individual user authenticates
  useEffect(() => {
    let active = true;

    const loadLocal = () => {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) return hydrateStateWithUser(JSON.parse(saved), user);
      } catch {
        // ignore storage errors
      }
      return hydrateStateWithUser(createEmptyState(), user);
    };

    const localBaseline = loadLocal();
    setData(localBaseline);

    if (!isAuthenticated || !user?.id || user.accountType !== 'INDIVIDUAL') {
      return () => {
        active = false;
      };
    }

    setIsLoading(true);
    Promise.allSettled([
      api.profile.get(),
      api.skills.list({ limit: 100 }),
      api.intelligence.getCareer(),
    ])
      .then(([profileRes, skillsRes, careerRes]) => {
        if (!active) return;
        if (skillsRes.status === 'fulfilled' && Array.isArray(skillsRes.value?.data?.skills)) {
          setAvailableSkills(skillsRes.value.data.skills);
        }
        if (careerRes.status === 'fulfilled' && Array.isArray(careerRes.value?.data?.availableRoles)) {
          setAvailableRoles(careerRes.value.data.availableRoles);
        }
        if (profileRes.status === 'fulfilled' && profileRes.value?.data?.profile) {
          setData((prev) => mapProfileToOnboardingState(profileRes.value.data.profile, user, prev));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [storageKey, isAuthenticated, user?.id, user?.accountType]);

  // Keep user-scoped draft in localStorage as temporary step cache while editing
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save onboarding state to localStorage:', e);
    }
  }, [data, storageKey]);

  const updateProfile = (profileData) => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...profileData },
    }));
  };

  const addSkill = (skillObj) => {
    setData((prev) => {
      if (prev.skills.some((s) => s.name.toLowerCase() === skillObj.name.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        skills: [...prev.skills, skillObj],
      };
    });
  };

  const removeSkill = (skillName) => {
    setData((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s.name.toLowerCase() !== skillName.toLowerCase()),
    }));
  };

  const updateSkillProficiency = (skillName, proficiency) => {
    setData((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.name.toLowerCase() === skillName.toLowerCase()
          ? { ...s, proficiency }
          : s
      ),
    }));
  };

  const addExperience = (exp) => {
    setData((prev) => ({
      ...prev,
      experience: [...prev.experience, { ...exp, id: `exp-${Date.now()}` }],
    }));
  };

  const updateExperience = (id, updatedFields) => {
    setData((prev) => ({
      ...prev,
      experience: prev.experience.map((item) =>
        item.id === id ? { ...item, ...updatedFields } : item
      ),
    }));
  };

  const removeExperience = (id) => {
    setData((prev) => ({
      ...prev,
      experience: prev.experience.filter((item) => item.id !== id),
    }));
  };

  const updateInterests = (interestsData) => {
    setData((prev) => ({
      ...prev,
      interests: { ...prev.interests, ...interestsData },
    }));
  };

  const updateGoals = (goalsData) => {
    setData((prev) => ({
      ...prev,
      goals: { ...prev.goals, ...goalsData },
    }));
  };

  const setResume = (resumeData) => {
    setData((prev) => ({
      ...prev,
      resume: resumeData,
    }));
  };

  const updatePreferences = (prefData) => {
    setData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...prefData },
    }));
  };

  const syncToBackend = useCallback(
    async ({ finalizeOnboarding = false } = {}) => {
      if (!isAuthenticated || !user?.id || user.accountType !== 'INDIVIDUAL') {
        return { skipped: true };
      }
      if (syncInFlightRef.current) {
        return { inFlight: true };
      }

      syncInFlightRef.current = true;
      setIsSyncing(true);
      setSyncError(null);

      try {
        // Resolve catalog roles and skills if not yet loaded
        let rolesList = availableRoles;
        let catalogSkills = availableSkills;
        if (!rolesList.length || !catalogSkills.length) {
          const [skillsRes, careerRes] = await Promise.allSettled([
            api.skills.list({ limit: 100 }),
            api.intelligence.getCareer(),
          ]);
          if (skillsRes.status === 'fulfilled' && Array.isArray(skillsRes.value?.data?.skills)) {
            catalogSkills = skillsRes.value.data.skills;
            setAvailableSkills(catalogSkills);
          }
          if (careerRes.status === 'fulfilled' && Array.isArray(careerRes.value?.data?.availableRoles)) {
            rolesList = careerRes.value.data.availableRoles;
            setAvailableRoles(rolesList);
          }
        }

        // 1. Match target role ID from goals.targetRole or interests.roles[0]
        const targetRoleName = (data.goals?.targetRole || data.interests?.roles?.[0] || '').trim().toLowerCase();
        let matchedRoleId = data.goals?.targetRoleId || null;
        if (!matchedRoleId && targetRoleName && rolesList.length > 0) {
          const exact = rolesList.find((r) => (r.name || r.title || '').toLowerCase() === targetRoleName);
          const partial =
            exact ||
            rolesList.find(
              (r) => {
                const rTitle = (r.name || r.title || '').toLowerCase();
                return rTitle && (rTitle.includes(targetRoleName) || targetRoleName.includes(rTitle));
              }
            );
          matchedRoleId = partial?.id || rolesList[0]?.id || null;
        }

        if (matchedRoleId) {
          await api.profile.setTargetRole(matchedRoleId);
        }

        // 2. Partition skills into catalog-backed UserSkill rows vs custom labels
        const uncataloguedSkills = [];
        const existingSkillsRes = await api.profile.getSkills();
        const currentUserSkills = existingSkillsRes?.data?.skills || [];
        const desiredCatalogIds = new Set();

        for (const item of data.skills || []) {
          const itemNameLower = String(item.name || '').trim().toLowerCase();
          if (!itemNameLower) continue;

          const matchedCatalog =
            (item.skillId && catalogSkills.find((c) => c.id === item.skillId)) ||
            catalogSkills.find((c) => c.name.toLowerCase() === itemNameLower);

          if (!matchedCatalog) {
            uncataloguedSkills.push(item);
            continue;
          }

          desiredCatalogIds.add(matchedCatalog.id);
          const existingUserSkill = currentUserSkills.find((us) => us.skillId === matchedCatalog.id);
          const backendProf = toBackendProficiency(item.proficiency);

          if (existingUserSkill) {
            if (existingUserSkill.proficiency !== backendProf) {
              await api.profile.updateSkill(matchedCatalog.id, { proficiency: backendProf });
            }
          } else {
            await api.profile.addSkill({ skillId: matchedCatalog.id, proficiency: backendProf });
          }
        }

        for (const existingUs of currentUserSkills) {
          if (!desiredCatalogIds.has(existingUs.skillId)) {
            await api.profile.removeSkill(existingUs.skillId);
          }
        }

        // 3. Persist new experience entries without duplicating already-saved records
        const currentProfileRes = await api.profile.get();
        const existingExperiences = currentProfileRes?.data?.profile?.experiences || [];
        const existingEducations = currentProfileRes?.data?.profile?.educations || [];

        const updatedExperienceList = [];
        for (const exp of data.experience || []) {
          if (exp.backendId && existingExperiences.some((e) => e.id === exp.backendId)) {
            updatedExperienceList.push(exp);
            continue;
          }
          const alreadyExists = existingExperiences.find(
            (e) =>
              e.company.toLowerCase() === String(exp.organization || '').trim().toLowerCase() &&
              e.roleTitle.toLowerCase() === String(exp.role || '').trim().toLowerCase()
          );
          if (alreadyExists) {
            updatedExperienceList.push({ ...exp, backendId: alreadyExists.id });
            continue;
          }

          const startIso = exp.startDate
            ? new Date(exp.startDate.length === 7 ? `${exp.startDate}-01` : exp.startDate).toISOString()
            : new Date().toISOString();
          const endIso =
            !exp.isPresent && exp.endDate
              ? new Date(exp.endDate.length === 7 ? `${exp.endDate}-01` : exp.endDate).toISOString()
              : null;

          const createdExpRes = await api.profile.addExperience({
            company: exp.organization || 'Organization',
            roleTitle: exp.role || 'Contributor',
            employmentType: exp.type === 'internship' ? 'INTERNSHIP' : 'FULL_TIME',
            location: data.profile?.location || undefined,
            startDate: startIso,
            endDate: endIso,
            isCurrent: Boolean(exp.isPresent),
            description: exp.description || undefined,
          });
          const createdId = createdExpRes?.data?.experience?.id;
          updatedExperienceList.push({ ...exp, backendId: createdId || exp.id });
        }

        // 4. Persist education entry if provided and not already present
        if (data.profile?.institution?.trim() || data.profile?.degree?.trim()) {
          const instName = data.profile.institution?.trim() || 'Institution';
          const degName = data.profile.educationLevel || "Bachelor's";
          const fieldName = data.profile.degree?.trim() || 'General Studies';
          const hasEdu = existingEducations.some(
            (e) =>
              e.institution.toLowerCase() === instName.toLowerCase() &&
              e.degree.toLowerCase() === degName.toLowerCase()
          );
          if (!hasEdu) {
            await api.profile.addEducation({
              institution: instName,
              degree: degName,
              fieldOfStudy: fieldName,
              startDate: new Date().toISOString(),
              isCurrent: data.profile?.statusType === 'student',
            });
          }
        }

        // 5. Persist core profile fields & structured preferences cleanly
        const careerGoalsList = [data.goals?.primaryGoal].filter(Boolean);
        const targetIndustries = (data.interests?.industries || []).join(', ');

        const updatePayload = {
          ...(data.profile?.fullName?.trim() && { fullName: data.profile.fullName.trim() }),
          headline: data.profile?.currentRole || undefined,
          location: data.profile?.location?.trim() || undefined,
          education: data.profile?.educationLevel || undefined,
          currentStatus: data.profile?.statusType === 'student' ? 'Student' : 'Active Professional',
          ...(targetIndustries && { targetIndustry: targetIndustries }),
          ...(data.goals?.additionalNotes?.trim() && { experienceSummary: data.goals.additionalNotes.trim() }),
          careerGoals: careerGoalsList,
          learningPreferences: {
            targetRole: data.goals?.targetRole || '',
            timeline: data.goals?.learningTimeline || '6 months',
            modalities: data.goals?.learningPreferences || [],
            notes: data.goals?.additionalNotes || '',
          },
          workPreferences: {
            locationPreference: data.preferences?.locationPreference || 'Any location',
            specificLocations: data.preferences?.specificLocations || '',
            workStyle: data.preferences?.workStyle || 'Hybrid',
            opportunityTypes: data.preferences?.opportunityTypes || ['Full-time'],
            experienceLevel: data.preferences?.experienceLevel || 'Mid level',
            salaryMin: data.preferences?.salaryMin || '',
            salaryMax: data.preferences?.salaryMax || '',
            degree: data.profile?.degree || '',
            institution: data.profile?.institution || '',
            graduationYear: data.profile?.graduationYear || '',
            yearsOfExperience: data.profile?.yearsOfExperience || '',
            currentCompany: data.profile?.currentCompany || '',
            statusType: data.profile?.statusType || 'professional',
            roleInterests: data.interests?.roles || [],
            customSkills: uncataloguedSkills,
            resumeMeta: data.resume || null,
          },
          ...(finalizeOnboarding && { onboardingCompleted: true }),
        };

        const profileUpdateRes = await api.profile.update(updatePayload);
        const savedProfile = profileUpdateRes?.data?.profile;

        setData((prev) => {
          const next = savedProfile
            ? mapProfileToOnboardingState(savedProfile, user, { ...prev, experience: updatedExperienceList })
            : { ...prev, experience: updatedExperienceList, onboardingCompleted: finalizeOnboarding || prev.onboardingCompleted };
          return next;
        });

        await refreshUser();
        return { success: true, profile: savedProfile };
      } catch (err) {
        setSyncError(err.message || 'Failed to save onboarding profile');
        throw err;
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [availableRoles, availableSkills, data, isAuthenticated, refreshUser, user]
  );

  const calculateCompleteness = () => {
    let score = 0;
    if (data.profile.fullName) score += 15;
    if (data.profile.currentRole) score += 10;
    if (data.profile.educationLevel) score += 5;
    if (data.skills.length >= 1) score += 20;
    if (data.skills.length >= 4) score += 5;
    if (data.experience.length >= 1) score += 15;
    if (data.interests.roles.length >= 1) score += 10;
    if (data.goals.primaryGoal) score += 10;
    if (data.resume) score += 5;
    if (data.preferences.workStyle) score += 5;
    return Math.min(100, Math.max(20, score));
  };

  const resetOnboarding = () => {
    const cleanState = hydrateStateWithUser(createEmptyState(), user);
    setData(cleanState);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  return (
    <OnboardingContext.Provider
      value={{
        data,
        isLoading,
        isSyncing,
        syncError,
        availableRoles,
        availableSkills,
        updateProfile,
        addSkill,
        removeSkill,
        updateSkillProficiency,
        addExperience,
        updateExperience,
        removeExperience,
        updateInterests,
        updateGoals,
        setResume,
        updatePreferences,
        calculateCompleteness,
        syncToBackend,
        resetOnboarding,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
};

export const useOnboarding = () => {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
};

export default OnboardingContext;
