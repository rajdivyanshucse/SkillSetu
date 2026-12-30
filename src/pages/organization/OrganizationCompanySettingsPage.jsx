import React, { useState, useEffect } from 'react';
import SettingsLayout from '../../components/settings/SettingsLayout';
import SettingsHeader from '../../components/settings/SettingsHeader';
import SettingsSection from '../../components/settings/SettingsSection';
import SettingsSaveBar from '../../components/settings/SettingsSaveBar';
import Input from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { useOrganizationOnboarding } from '../../components/organization-onboarding/OrganizationOnboardingContext';
import { getStoredOrganizationSettings, saveOrganizationSettings } from '../../utils/settingsIntelligence';

export const OrganizationCompanySettingsPage = () => {
  const { addToast } = useToast();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { data: onboardingData, updateCompany } = useOrganizationOnboarding();
  const initialOrg = getStoredOrganizationSettings();

  const [company, setCompany] = useState({
    companyName: onboardingData?.company?.name || initialOrg.companyName || '',
    industry: onboardingData?.industry?.primaryIndustry || onboardingData?.company?.industry || initialOrg.industry || 'Information Technology',
    companySize: onboardingData?.company?.size || initialOrg.companySize || '11–50',
    location: onboardingData?.company?.primaryLocation || initialOrg.location || '',
    website: onboardingData?.company?.website || initialOrg.website || '',
    description: onboardingData?.company?.description || initialOrg.description || '',
  });

  const [savedSnapshot, setSavedSnapshot] = useState(company);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) {
      return () => {
        active = false;
      };
    }

    setIsLoading(true);
    api.organization
      .getProfile()
      .then((res) => {
        if (!active || !res?.data?.profile) return;
        const p = res.data.profile;
        const loaded = {
          companyName: p.name || '',
          industry: p.industry || 'Information Technology',
          companySize: p.companySize || '11–50',
          location: p.location || '',
          website: p.website || '',
          description: p.description || '',
        };
        setCompany(loaded);
        setSavedSnapshot(loaded);
      })
      .catch((err) => {
        console.warn('[OrganizationCompanySettings] Failed to load profile:', err.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.accountType]);

  const handleChange = (field, value) => {
    setCompany((prev) => ({ ...prev, [field]: value }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    if (!company.companyName?.trim()) {
      addToast({
        title: 'Company Name Required',
        message: 'Organization name cannot be empty.',
        type: 'warning',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (isAuthenticated && user?.accountType === 'ORGANIZATION' && api.getToken()) {
        await api.organization.updateProfile({
          name: company.companyName.trim(),
          industry: company.industry,
          companySize: company.companySize,
          location: company.location,
          website: company.website?.trim() || '',
          description: company.description,
        });
        await refreshUser();
      }

      saveOrganizationSettings(company);
      if (updateCompany) {
        updateCompany({
          name: company.companyName,
          primaryLocation: company.location,
          size: company.companySize,
          website: company.website,
          description: company.description,
        });
      }
      setSavedSnapshot(company);
      setHasChanges(false);
      addToast({
        title: 'Company Information Saved',
        message: 'Organization profile updated and persisted to database.',
        type: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Save Failed',
        message: err.message || 'Unable to update organization profile. Editor or Admin permission is required.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setCompany(savedSnapshot);
    setHasChanges(false);
  };

  return (
    <SettingsLayout type="organization" activeRoute="/organization/settings">
      <div className="space-y-6">
        <SettingsHeader
          title="Company Profile & Identity"
          subtitle="Manage legal company details, corporate website, headquarters location, and organizational mission."
          backUrl="/organization/settings"
          backLabel="Back to Organization Settings Hub"
        />

        <SettingsSection
          title="Corporate Details"
          description="Information persisted on your SkillSetu organization profile."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Company Name"
              value={company.companyName}
              onChange={(e) => handleChange('companyName', e.target.value)}
              disabled={isLoading}
              placeholder="e.g. Nexora Technologies Inc."
              required
            />

            <div className="space-y-1.5">
              <label className="text-body-sm font-semibold text-charcoal-900 block">
                Industry Domain
              </label>
              <Select
                value={company.industry}
                disabled={isLoading}
                onChange={(e) => handleChange('industry', e.target.value)}
                options={Array.from(
                  new Set([
                    company.industry,
                    'Information Technology',
                    'Enterprise Software & Cloud Platforms',
                    'FinTech & Digital Banking',
                    'HealthTech & Life Sciences',
                    'E-commerce & Retail Tech',
                    'AI, Data & Analytics',
                    'Telecommunications & Infrastructure',
                  ].filter(Boolean))
                )}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-body-sm font-semibold text-charcoal-900 block">
                Company Size Tier
              </label>
              <Select
                value={company.companySize}
                disabled={isLoading}
                onChange={(e) => handleChange('companySize', e.target.value)}
                options={Array.from(
                  new Set([
                    company.companySize,
                    '1–10',
                    '11–50',
                    '51–200',
                    '201–500',
                    '501–1000',
                    '1000+',
                  ].filter(Boolean))
                )}
              />
            </div>

            <Input
              label="Headquarters & Office Locations"
              value={company.location}
              disabled={isLoading}
              onChange={(e) => handleChange('location', e.target.value)}
              placeholder="e.g. Bengaluru, India (HQ)"
            />

            <div className="sm:col-span-2">
              <Input
                label="Corporate Website"
                value={company.website}
                disabled={isLoading}
                onChange={(e) => handleChange('website', e.target.value)}
                placeholder="https://company.example.com"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-body-sm font-semibold text-charcoal-900 block">
                Organization Description & Mission
              </label>
              <textarea
                rows={3}
                value={company.description}
                disabled={isLoading}
                onChange={(e) => handleChange('description', e.target.value)}
                placeholder="Describe your organization's mission and engineering core..."
                className="w-full p-3 rounded-md bg-surface text-charcoal-900 border border-surface-border text-body-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 outline-none resize-y"
              />
            </div>
          </div>
        </SettingsSection>

        <SettingsSaveBar
          hasChanges={hasChanges}
          onSave={handleSave}
          onCancel={handleCancel}
          isSaving={isSaving}
        />
      </div>
    </SettingsLayout>
  );
};

export default OrganizationCompanySettingsPage;
