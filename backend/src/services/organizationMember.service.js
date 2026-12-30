import prisma from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { logAuthEvent } from './audit.service.js';

export const getMembers = async (organizationId, query = {}) => {
  const page = Number(query.page) || 1;
  const limit = Math.min(100, Number(query.limit) || 20);
  const skip = (page - 1) * limit;

  const where = { organizationId };
  if (query.role) where.role = query.role;
  if (query.accessLevel) where.accessLevel = query.accessLevel;
  if (query.status) where.status = query.status;

  const [total, members] = await Promise.all([
    prisma.organizationMember.count({ where }),
    prisma.organizationMember.findMany({
      where,
      skip,
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            accountType: true,
            status: true,
            profile: {
              select: {
                fullName: true,
                headline: true,
                location: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const items = members.map((m) => ({
    id: m.id,
    userId: m.userId,
    email: m.user?.email || null,
    fullName: m.user?.profile?.fullName || 'Anonymous Member',
    name: m.user?.profile?.fullName || 'Anonymous Member',
    headline: m.user?.profile?.headline || null,
    role: m.role,
    accessLevel: m.accessLevel,
    status: m.status,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    user: {
      id: m.user?.id || m.userId,
      email: m.user?.email || null,
      fullName: m.user?.profile?.fullName || 'Anonymous Member',
    },
  }));

  return {
    items,
    members: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const getMemberById = async (organizationId, memberId) => {
  const member = await prisma.organizationMember.findUnique({
    where: { id: memberId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          accountType: true,
          status: true,
          profile: {
            select: {
              fullName: true,
              headline: true,
              location: true,
              education: true,
            },
          },
        },
      },
      organization: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!member || member.organizationId !== organizationId) {
    throw ApiError.notFound('Organization member not found', 'MEMBER_NOT_FOUND');
  }

  return {
    id: member.id,
    userId: member.userId,
    organizationId: member.organizationId,
    email: member.user?.email || null,
    fullName: member.user?.profile?.fullName || 'Anonymous Member',
    name: member.user?.profile?.fullName || 'Anonymous Member',
    headline: member.user?.profile?.headline || null,
    role: member.role,
    accessLevel: member.accessLevel,
    status: member.status,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
    user: {
      id: member.user?.id || member.userId,
      email: member.user?.email || null,
      fullName: member.user?.profile?.fullName || 'Anonymous Member',
    },
  };
};

export const createMember = async (organizationId, data, currentUserId = null, currentMember = null) => {
  let targetUserId = data.userId;

  // Resolve normalized target role and accessLevel first so privilege checks happen before provisioning
  const roleUpper = (data.role || 'MEMBER').toUpperCase();
  let accessLevel = 'Viewer';
  if (data.accessLevel) {
    const al = data.accessLevel.toLowerCase();
    if (al.includes('owner')) accessLevel = 'Owner';
    else if (al.includes('admin')) accessLevel = 'Admin';
    else if (al.includes('editor')) accessLevel = 'Editor';
    else accessLevel = 'Viewer';
  } else {
    if (roleUpper === 'OWNER') accessLevel = 'Owner';
    else if (roleUpper === 'ADMIN') accessLevel = 'Admin';
    else if (roleUpper === 'EDITOR') accessLevel = 'Editor';
    else accessLevel = 'Viewer';
  }

  const actorLevel = String(currentMember?.accessLevel || '').toLowerCase();
  if (accessLevel === 'Owner' && actorLevel !== 'owner') {
    throw ApiError.forbidden('Only an organization owner can assign Owner privileges', 'FORBIDDEN_ROLE_ESCALATION');
  }

  // If email was provided instead of userId, lookup user by email or provision organization user
  if (!targetUserId && data.email) {
    const normEmail = data.email.toLowerCase().trim();
    let user = await prisma.user.findUnique({
      where: { email: normEmail },
    });

    if (user && user.accountType && user.accountType !== 'ORGANIZATION') {
      throw ApiError.conflict(
        'Cannot attach an individual personal account directly to an organization workspace',
        'ACCOUNT_TYPE_MISMATCH'
      );
    }

    if (!user) {
      const displayName = data.name || data.fullName || normEmail.split('@')[0];
      user = await prisma.user.create({
        data: {
          email: normEmail,
          accountType: 'ORGANIZATION',
          role: 'USER',
          status: 'ACTIVE',
          emailVerified: false,
          passwordHash: null,
        },
      });

      await prisma.individualProfile.create({
        data: {
          userId: user.id,
          fullName: displayName,
          headline: data.department ? `${data.department} Member` : 'Organization Member',
          completeness: 20,
        },
      });
    }
    targetUserId = user.id;
  }

  const existing = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: targetUserId,
        organizationId,
      },
    },
  });

  if (existing) {
    throw ApiError.conflict('User is already a member or pending invite of this organization', 'MEMBER_ALREADY_EXISTS');
  }

  const initialStatus = data.status === 'PENDING' || data.sendInvite ? 'PENDING' : 'ACTIVE';

  const member = await prisma.organizationMember.create({
    data: {
      userId: targetUserId,
      organizationId,
      role: roleUpper,
      accessLevel,
      status: initialStatus,
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          profile: {
            select: { fullName: true, headline: true },
          },
        },
      },
    },
  });

  if (currentUserId) {
    await logAuthEvent({
      userId: currentUserId,
      action: initialStatus === 'PENDING' ? 'ORGANIZATION_MEMBER_INVITED' : 'ORGANIZATION_MEMBER_ADDED',
      metadata: { organizationId, targetUserId, role: member.role, accessLevel: member.accessLevel, status: initialStatus },
    });
  }

  return {
    id: member.id,
    userId: member.userId,
    organizationId: member.organizationId,
    email: member.user?.email || data.email,
    fullName: member.user?.profile?.fullName || data.name || 'Anonymous Member',
    name: member.user?.profile?.fullName || data.name || 'Anonymous Member',
    role: member.role,
    accessLevel: member.accessLevel,
    status: member.status,
    createdAt: member.createdAt,
    invitationDelivery: {
      attempted: Boolean(data.sendInvite),
      sent: false,
      mode: 'DATABASE_ONLY',
      note: 'Membership record saved in database. External SMTP invitation email is not sent automatically in this endpoint.',
    },
    user: {
      id: member.user?.id || targetUserId,
      email: member.user?.email || data.email,
      fullName: member.user?.profile?.fullName || data.name || 'Anonymous Member',
    },
  };
};

const countActiveOrgAdmins = async (organizationId) => {
  const members = await prisma.organizationMember.findMany({
    where: { organizationId, status: 'ACTIVE' },
  });
  return members.filter(
    (m) => ['admin', 'owner'].includes(String(m.accessLevel || '').toLowerCase()) || m.role === 'ADMIN'
  );
};

export const updateMember = async (organizationId, memberId, data, currentUserId = null, currentMember = null) => {
  const existing = await prisma.organizationMember.findUnique({
    where: { id: memberId },
  });

  if (!existing || existing.organizationId !== organizationId) {
    throw ApiError.notFound('Organization member not found', 'MEMBER_NOT_FOUND');
  }

  const actorLevel = String(currentMember?.accessLevel || '').toLowerCase();
  const targetWasOwner = String(existing.accessLevel || '').toLowerCase() === 'owner';

  let accessLevel = data.accessLevel;
  if (data.role && !data.accessLevel) {
    const roleUpper = data.role.toUpperCase();
    if (roleUpper === 'OWNER') accessLevel = 'Owner';
    else if (roleUpper === 'ADMIN') accessLevel = 'Admin';
    else if (roleUpper === 'EDITOR') accessLevel = 'Editor';
    else accessLevel = 'Viewer';
  }

  const targetBecomesOwner = accessLevel && accessLevel.toLowerCase() === 'owner';
  if ((targetWasOwner || targetBecomesOwner) && actorLevel !== 'owner') {
    throw ApiError.forbidden('Only an organization owner can assign or modify Owner privileges', 'FORBIDDEN_ROLE_ESCALATION');
  }

  // Prevent demoting or deactivating the last active organization Admin/Owner
  const targetWasAdmin = ['admin', 'owner'].includes(String(existing.accessLevel || '').toLowerCase()) || existing.role === 'ADMIN';
  const nextAccessLower = accessLevel ? accessLevel.toLowerCase() : String(existing.accessLevel || '').toLowerCase();
  const nextRoleUpper = data.role ? data.role.toUpperCase() : existing.role;
  const nextStatus = data.status || existing.status;
  const stillActiveAdmin =
    nextStatus === 'ACTIVE' && (['admin', 'owner'].includes(nextAccessLower) || nextRoleUpper === 'ADMIN');

  if (existing.status === 'ACTIVE' && targetWasAdmin && !stillActiveAdmin) {
    const activeAdmins = await countActiveOrgAdmins(organizationId);
    if (activeAdmins.length <= 1) {
      throw ApiError.conflict('Cannot demote or deactivate the last active organization administrator', 'LAST_ADMIN_PROTECTED');
    }
  }

  const updated = await prisma.organizationMember.update({
    where: { id: memberId },
    data: {
      ...(data.role && { role: data.role.toUpperCase() }),
      ...(accessLevel && { accessLevel }),
      ...(data.status && { status: data.status }),
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          profile: { select: { fullName: true } },
        },
      },
    },
  });

  if (currentUserId) {
    await logAuthEvent({
      userId: currentUserId,
      action: 'ORGANIZATION_MEMBER_UPDATED',
      metadata: { organizationId, memberId, changes: data },
    });
  }

  return {
    id: updated.id,
    userId: updated.userId,
    organizationId: updated.organizationId,
    email: updated.user?.email,
    fullName: updated.user?.profile?.fullName || 'Anonymous Member',
    name: updated.user?.profile?.fullName || 'Anonymous Member',
    role: updated.role,
    accessLevel: updated.accessLevel,
    status: updated.status,
    updatedAt: updated.updatedAt,
    user: {
      id: updated.user?.id,
      email: updated.user?.email,
      fullName: updated.user?.profile?.fullName || 'Anonymous Member',
    },
  };
};

export const deleteMember = async (organizationId, memberId, currentUserId = null, currentMember = null) => {
  const existing = await prisma.organizationMember.findUnique({
    where: { id: memberId },
  });

  if (!existing || existing.organizationId !== organizationId) {
    throw ApiError.notFound('Organization member not found', 'MEMBER_NOT_FOUND');
  }

  const actorLevel = String(currentMember?.accessLevel || '').toLowerCase();
  if (String(existing.accessLevel || '').toLowerCase() === 'owner' && actorLevel !== 'owner') {
    throw ApiError.forbidden('Only an organization owner can remove an organization Owner', 'FORBIDDEN_ROLE_ESCALATION');
  }

  const targetWasAdmin = ['admin', 'owner'].includes(String(existing.accessLevel || '').toLowerCase()) || existing.role === 'ADMIN';
  if (existing.status === 'ACTIVE' && targetWasAdmin) {
    const activeAdmins = await countActiveOrgAdmins(organizationId);
    if (activeAdmins.length <= 1) {
      throw ApiError.conflict('Cannot remove the last active organization administrator', 'LAST_ADMIN_PROTECTED');
    }
  }

  const deleted = await prisma.organizationMember.delete({
    where: { id: memberId },
  });

  if (currentUserId) {
    await logAuthEvent({
      userId: currentUserId,
      action: 'ORGANIZATION_MEMBER_REMOVED',
      metadata: { organizationId, memberId, targetUserId: existing.userId },
    });
  }

  return {
    id: deleted.id,
    message: 'Member successfully removed from organization',
  };
};

export const getPendingInvitationsForUser = async (userId) => {
  const pending = await prisma.organizationMember.findMany({
    where: { userId, status: 'PENDING' },
    include: {
      organization: {
        select: { id: true, name: true, industry: true, companySize: true, location: true },
      },
    },
  });

  return pending.map((m) => ({
    id: m.id,
    organizationId: m.organizationId,
    role: m.role,
    accessLevel: m.accessLevel,
    status: m.status,
    organization: m.organization,
    createdAt: m.createdAt,
  }));
};

export const respondToInvitation = async (userId, memberId, accept = true) => {
  const existing = await prisma.organizationMember.findUnique({
    where: { id: memberId },
    include: { organization: true },
  });

  if (!existing || existing.userId !== userId) {
    throw ApiError.notFound('Invitation not found for this account', 'INVITATION_NOT_FOUND');
  }

  if (existing.status !== 'PENDING') {
    throw ApiError.conflict('This invitation has already been processed', 'INVITATION_ALREADY_PROCESSED');
  }

  if (!accept) {
    await prisma.organizationMember.update({
      where: { id: memberId },
      data: { status: 'INACTIVE' },
    });
    await logAuthEvent({
      userId,
      action: 'ORGANIZATION_INVITE_REJECTED',
      metadata: { organizationId: existing.organizationId, memberId },
    });
    return { id: memberId, status: 'INACTIVE', accepted: false };
  }

  const updated = await prisma.organizationMember.update({
    where: { id: memberId },
    data: { status: 'ACTIVE' },
  });

  await logAuthEvent({
    userId,
    action: 'ORGANIZATION_INVITE_ACCEPTED',
    metadata: { organizationId: existing.organizationId, memberId },
  });

  return {
    id: updated.id,
    organizationId: updated.organizationId,
    status: updated.status,
    accepted: true,
    organization: existing.organization || null,
  };
};

export default {
  getMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember,
  getPendingInvitationsForUser,
  respondToInvitation,
};
