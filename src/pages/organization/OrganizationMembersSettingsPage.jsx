import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import SettingsLayout from '../../components/settings/SettingsLayout';
import SettingsHeader from '../../components/settings/SettingsHeader';
import OrganizationMembersTable from '../../components/settings/OrganizationMembersTable';
import Card from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/Toast';
import api from '../../services/api';
import { getStoredOrganizationMembers, saveOrganizationMembers } from '../../utils/settingsIntelligence';

const mapBackendMember = (m) => ({
  id: m.id,
  userId: m.userId,
  name: m.fullName || m.name || m.user?.fullName || m.email || 'Member',
  email: m.email || m.user?.email || '',
  role: m.accessLevel || m.role || 'Viewer',
  backendRole: m.role || 'MEMBER',
  access: `${m.accessLevel || m.role || 'Viewer'} Permissions`,
  status: m.status === 'PENDING' ? 'Invited' : m.status === 'ACTIVE' ? 'Active' : m.status || 'Active',
  lastActive: m.updatedAt ? new Date(m.updatedAt).toLocaleDateString() : 'Active',
  avatar: String(m.fullName || m.name || m.email || 'SS').slice(0, 2).toUpperCase(),
});

const toBackendRolePayload = (uiRole) => {
  const r = String(uiRole || '').toLowerCase();
  if (r.includes('owner')) return { role: 'OWNER', accessLevel: 'Owner' };
  if (r.includes('admin')) return { role: 'ADMIN', accessLevel: 'Admin' };
  if (r.includes('editor') || r.includes('planner') || r.includes('hr') || r.includes('lead')) {
    return { role: 'EDITOR', accessLevel: 'Editor' };
  }
  return { role: 'VIEWER', accessLevel: 'Viewer' };
};

export const OrganizationMembersSettingsPage = () => {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { addToast } = useToast();

  const [members, setMembers] = useState(() => (api.getToken() ? [] : getStoredOrganizationMembers()));
  const [invitations, setInvitations] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadMembersAndInvites = useCallback(async () => {
    if (!isAuthenticated || user?.accountType !== 'ORGANIZATION' || !api.getToken()) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [memRes, invRes] = await Promise.allSettled([
        api.organization.getMembers({ limit: 100 }),
        api.organization.getMyInvitations(),
      ]);

      if (memRes.status === 'fulfilled' && Array.isArray(memRes.value?.data?.members)) {
        const mapped = memRes.value.data.members.map(mapBackendMember);
        setMembers(mapped);
        saveOrganizationMembers(mapped);
      } else if (memRes.status === 'rejected') {
        setLoadError(memRes.reason?.message || 'Unable to load organization members.');
      }

      if (invRes.status === 'fulfilled' && Array.isArray(invRes.value?.data?.invitations)) {
        setInvitations(invRes.value.data.invitations);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load organization members.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.accountType]);

  useEffect(() => {
    loadMembersAndInvites();
  }, [loadMembersAndInvites]);

  const handleInviteMember = async ({ name, email, role }) => {
    const mappedRole = toBackendRolePayload(role);
    const res = await api.organization.addMember({
      email,
      name,
      ...mappedRole,
      status: 'PENDING',
      sendInvite: true,
    });
    const created = res?.data?.member;
    await loadMembersAndInvites();
    return created;
  };

  const handleChangeMemberRole = async (memberId, nextUiRole) => {
    const mappedRole = toBackendRolePayload(nextUiRole);
    await api.organization.updateMember(memberId, mappedRole);
    await loadMembersAndInvites();
  };

  const handleRemoveMember = async (memberId) => {
    await api.organization.deleteMember(memberId);
    await loadMembersAndInvites();
  };

  const handleRespondInvitation = async (invitationId, accept) => {
    try {
      if (accept) {
        await api.organization.acceptInvitation(invitationId);
        addToast({ title: 'Invitation Accepted', message: 'You now have active membership.', type: 'success' });
      } else {
        await api.organization.rejectInvitation(invitationId);
        addToast({ title: 'Invitation Declined', message: 'Organization invitation declined.', type: 'info' });
      }
      await Promise.all([loadMembersAndInvites(), refreshUser()]);
    } catch (err) {
      addToast({ title: 'Action Failed', message: err.message || 'Unable to process invitation.', type: 'error' });
    }
  };

  return (
    <SettingsLayout type="organization" activeRoute="/organization/settings">
      <div className="space-y-6">
        <SettingsHeader
          title="Team Members & Roles"
          subtitle="Manage workspace collaborators, invite workforce planners, assign roles, and enforce access boundaries."
          backUrl="/organization/settings"
          backLabel="Back to Organization Settings Hub"
        />

        {loadError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-900">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</span>
            <Button variant="outline" size="xs" onClick={loadMembersAndInvites} leftIcon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
          </div>
        )}

        {invitations.length > 0 && (
          <Card className="p-4 border-brand-200 bg-brand-50/40 space-y-3">
            <div className="text-xs font-bold text-charcoal-900 uppercase tracking-wider">
              Pending Invitations For Your Account ({invitations.length})
            </div>
            <div className="space-y-2">
              {invitations.map((inv) => (
                <div key={inv.id} className="p-3 rounded-lg bg-surface border border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-charcoal-900">{inv.organization?.name || 'Organization'}</span>
                    <span className="text-charcoal-500 ml-2">Role: {inv.accessLevel}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="xs" variant="primary" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => handleRespondInvitation(inv.id, true)}>
                      Accept
                    </Button>
                    <Button size="xs" variant="outline" leftIcon={<XCircle className="w-3.5 h-3.5" />} onClick={() => handleRespondInvitation(inv.id, false)}>
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {isLoading && members.length === 0 ? (
          <div className="h-40 rounded-xl bg-surface border border-surface-border animate-pulse" />
        ) : (
          <OrganizationMembersTable
            members={members}
            onInviteMember={isAuthenticated && api.getToken() ? handleInviteMember : null}
            onChangeRole={isAuthenticated && api.getToken() ? handleChangeMemberRole : null}
            onRemoveMember={isAuthenticated && api.getToken() ? handleRemoveMember : null}
            onUpdateMembers={(updated) => {
              setMembers(updated);
              saveOrganizationMembers(updated);
            }}
          />
        )}
      </div>
    </SettingsLayout>
  );
};

export default OrganizationMembersSettingsPage;
