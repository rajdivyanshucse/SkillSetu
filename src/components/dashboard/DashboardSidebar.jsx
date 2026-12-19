import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Compass,
  Layers,
  Sparkles,
  GitBranch,
  Briefcase,
  Bookmark,
  Send,
  User,
  Settings,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  BookOpen,
  ArrowLeft,
  Sliders,
} from 'lucide-react';
import { useRouter } from '../../router/Router';
import Tooltip from '../ui/Tooltip';
import { useToast } from '../ui/Toast';
import { individualSettingsNav } from '../settings/SettingsSidebar';

export const DashboardSidebar = ({
  collapsed = false,
  onToggleCollapse,
  activeRoute = '/dashboard',
  userProfile = {},
  className = '',
  onItemClick,
}) => {
  const { navigate, currentPath } = useRouter();
  const { addToast } = useToast();

  const effectiveRoute = activeRoute || currentPath;
  const isSettingsRoute = effectiveRoute.startsWith('/dashboard/settings');

  // Controls whether the nested Settings navigation panel overlays the primary navigation
  const [showSettingsNav, setShowSettingsNav] = useState(() => isSettingsRoute);

  useEffect(() => {
    if (effectiveRoute.startsWith('/dashboard/settings')) {
      setShowSettingsNav(true);
    } else {
      setShowSettingsNav(false);
    }
  }, [effectiveRoute]);

  const navSections = [
    {
      title: 'OVERVIEW',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
          route: '/dashboard',
          badge: null,
        },
        {
          id: 'executive-intelligence',
          label: 'Executive Radar',
          icon: <TrendingUp className="w-4 h-4" />,
          route: '/intelligence',
          badge: 'Synthesis',
        },
        {
          id: 'recommendations',
          label: 'Recommendations',
          icon: <Sparkles className="w-4 h-4" />,
          route: '/dashboard/recommendations',
          badge: 'Explainable',
        },
      ],
    },
    {
      title: 'INTELLIGENCE',
      items: [
        {
          id: 'skill-intelligence',
          label: 'Skill Intelligence',
          icon: <Layers className="w-4 h-4" />,
          route: '/dashboard/skill-intelligence',
          badge: 'Preview',
        },
        {
          id: 'career-intelligence',
          label: 'Career Intelligence',
          icon: <Compass className="w-4 h-4" />,
          route: '/dashboard/career-intelligence',
          badge: 'Preview',
        },
        {
          id: 'skill-gaps',
          label: 'Skill Gaps',
          icon: <GitBranch className="w-4 h-4" />,
          route: '/dashboard/skill-gaps',
          badge: 'Calibrated',
        },
        {
          id: 'career-roadmap',
          label: 'Career Roadmap',
          icon: <Sparkles className="w-4 h-4" />,
          route: '/dashboard/career-roadmap',
          badge: 'Active',
        },
        {
          id: 'growth',
          label: 'Growth',
          icon: <TrendingUp className="w-4 h-4" />,
          route: '/dashboard/growth',
          badge: 'Active',
        },
        {
          id: 'learning',
          label: 'Learning',
          icon: <BookOpen className="w-4 h-4" />,
          route: '/dashboard/learning',
          badge: 'Active',
        },
      ],
    },
    {
      title: 'OPPORTUNITIES',
      items: [
        {
          id: 'jobs',
          label: 'Jobs & Opportunities',
          icon: <Briefcase className="w-4 h-4" />,
          route: '/dashboard/jobs',
          badge: '12 Matches',
        },
        {
          id: 'compensation',
          label: 'Compensation',
          icon: <TrendingUp className="w-4 h-4" />,
          route: '/dashboard/compensation',
          badge: 'Active',
        },
        {
          id: 'saved',
          label: 'Saved',
          icon: <Bookmark className="w-4 h-4" />,
          route: '/dashboard/saved',
          badge: null,
        },
        {
          id: 'applications',
          label: 'Applications',
          icon: <Send className="w-4 h-4" />,
          route: '/dashboard/applications',
          badge: null,
        },
      ],
    },
    {
      title: 'ACCOUNT',
      items: [
        {
          id: 'profile',
          label: 'Profile Calibration',
          icon: <User className="w-4 h-4" />,
          route: '/onboarding/review',
          badge: `${userProfile.completeness || 92}%`,
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings className="w-4 h-4" />,
          route: '/dashboard/settings',
          badge: 'Active',
        },
      ],
    },
  ];

  return (
    <aside
      className={`
        relative bg-surface border-r border-surface-border flex flex-col justify-between
        transition-all duration-200 h-screen sticky top-0 select-none shrink-0 z-20
        ${collapsed ? 'w-16' : 'w-64'}
        ${className}
      `}
    >
      <AnimatePresence mode="wait" initial={false}>
        {showSettingsNav ? (
          /* ======================================================= */
          /* NESTED SETTINGS NAVIGATION LAYER (SAME SIDEBAR FOOTPRINT) */
          /* ======================================================= */
          <motion.div
            key="settings-nav-layer"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="flex-1 min-h-0 flex flex-col"
          >
            {/* Settings Header with Back control */}
            <div className="h-16 px-3 border-b border-surface-border flex items-center justify-between shrink-0">
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() => setShowSettingsNav(false)}
                  className="flex items-center gap-2.5 p-1 rounded-md text-charcoal-700 hover:text-charcoal-900 hover:bg-canvas-subtle transition-colors cursor-pointer group truncate"
                  aria-label="Back to workspace navigation"
                  title="Back to workspace navigation"
                >
                  <div className="w-7 h-7 rounded-md bg-canvas-muted group-hover:bg-brand-50 group-hover:text-brand-700 flex items-center justify-center transition-colors shrink-0">
                    <ArrowLeft className="w-4 h-4 text-charcoal-600 group-hover:text-brand-600" />
                  </div>
                  <div className="flex flex-col text-left truncate">
                    <span className="text-body-sm font-bold text-charcoal-900 tracking-tight leading-none truncate">
                      Settings
                    </span>
                    <span className="text-[10px] font-semibold text-brand-600 mt-1 uppercase tracking-wider truncate">
                      ← Back to Workspace
                    </span>
                  </div>
                </button>
              ) : (
                <Tooltip content="Back to workspace navigation" position="right">
                  <button
                    type="button"
                    onClick={() => setShowSettingsNav(false)}
                    className="w-8 h-8 rounded-md bg-canvas-muted hover:bg-brand-50 text-charcoal-600 hover:text-brand-600 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Back to workspace navigation"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </Tooltip>
              )}

              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  className="p-1 rounded-sm text-charcoal-400 hover:text-charcoal-800 hover:bg-canvas-subtle transition-colors cursor-pointer shrink-0"
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                  {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* Settings context indicator */}
            {!collapsed && (
              <div className="shrink-0 p-2.5 mx-2.5 my-2.5 rounded-md bg-canvas-subtle/80 border border-surface-border flex items-center justify-between">
                <div className="flex items-center gap-2 truncate">
                  <div className="w-6 h-6 rounded-xs bg-brand-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                    <Sliders className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex flex-col truncate">
                    <span className="text-xs font-semibold text-charcoal-900 truncate leading-none">
                      Preferences & Privacy
                    </span>
                    <span className="text-[10px] text-charcoal-500 mt-0.5 truncate">
                      Individual Settings
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Scrollable Settings Navigation List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3">
              {individualSettingsNav.map((sec) => (
                <div key={sec.group} className="space-y-1">
                  {!collapsed && (
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-charcoal-400">
                      {sec.group}
                    </div>
                  )}

                  <div className="space-y-0.5">
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = effectiveRoute === item.route;

                      const navButton = (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            navigate(item.route);
                            onItemClick?.();
                          }}
                          className={`
                            w-full flex items-center justify-between px-2.5 py-2 rounded-sm text-body-sm
                            font-medium transition-colors duration-150 cursor-pointer text-left
                            ${isActive
                              ? 'bg-brand-50 text-brand-800 font-semibold border border-brand-200/60 shadow-xs'
                              : 'text-charcoal-700 hover:bg-canvas-subtle hover:text-charcoal-900 border border-transparent'
                            }
                            ${item.isDanger && !isActive ? 'hover:text-status-danger-text hover:bg-red-50/50' : ''}
                          `}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`
                                shrink-0
                                ${isActive
                                  ? 'text-brand-600'
                                  : item.isDanger
                                    ? 'text-charcoal-400'
                                    : 'text-charcoal-500'
                                }
                              `}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            {!collapsed && <span className="truncate">{item.label}</span>}
                          </div>

                          {!collapsed && item.isDanger && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded-xs font-semibold bg-red-100 text-status-danger-text">
                              Closure
                            </span>
                          )}
                        </button>
                      );

                      return collapsed ? (
                        <Tooltip key={item.id} content={item.label} position="right">
                          {navButton}
                        </Tooltip>
                      ) : (
                        navButton
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        ) : (
          /* ======================================================= */
          /* PRIMARY WORKSPACE APPLICATION NAVIGATION LAYER          */
          /* ======================================================= */
          <motion.div
            key="primary-nav-layer"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="flex-1 min-h-0 flex flex-col"
          >
            {/* Top Header & Branding */}
            <div className="h-16 px-4 border-b border-surface-border flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigate('/dashboard');
                  onItemClick?.();
                }}
                className="flex items-center gap-2.5 overflow-hidden text-left cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-md bg-brand-500 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-subtle group-hover:bg-brand-600 transition-colors">
                  <GraduationCap className="w-4 h-4" />
                </div>
                {!collapsed && (
                  <div className="flex flex-col truncate">
                    <span className="text-body-sm font-bold text-charcoal-900 tracking-tight leading-none truncate">
                      SkillSetu
                    </span>
                    <span className="text-[10px] font-semibold text-brand-600 mt-1 uppercase tracking-wider truncate">
                      Career Intelligence
                    </span>
                  </div>
                )}
              </button>

              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  className="p-1 rounded-sm text-charcoal-400 hover:text-charcoal-800 hover:bg-canvas-subtle transition-colors cursor-pointer shrink-0"
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                  {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* Workspace role context indicator */}
            {!collapsed && (
              <div className="shrink-0 p-3 mx-2 my-2.5 rounded-md bg-canvas-subtle/70 border border-surface-border flex items-center justify-between">
                <div className="flex items-center gap-2 truncate">
                  <div className="w-6 h-6 rounded-xs bg-brand-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex flex-col truncate">
                    <span className="text-xs font-semibold text-charcoal-900 truncate leading-none">
                      {userProfile.targetRole || 'Backend Engineer'}
                    </span>
                    <span className="text-[10px] text-charcoal-500 mt-0.5 truncate">
                      Individual Workspace
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Scrollable Navigation Sections */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-4">
              {navSections.map((group) => (
                <div key={group.title} className="space-y-1">
                  {!collapsed && (
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-charcoal-400">
                      {group.title}
                    </div>
                  )}

                  {group.items.map((item) => {
                    const isSettingsActive = effectiveRoute.startsWith('/dashboard/settings');
                    const isActive = item.id === 'settings'
                      ? isSettingsActive
                      : item.route && (
                        effectiveRoute === item.route ||
                        (item.route !== '/dashboard' && effectiveRoute.startsWith(`${item.route}/`))
                      );

                    const navItemContent = (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.id === 'settings') {
                            setShowSettingsNav(true);
                            navigate('/dashboard/settings');
                            onItemClick?.();
                          } else if (item.route) {
                            setShowSettingsNav(false);
                            navigate(item.route);
                            onItemClick?.();
                          } else if (item.action) {
                            item.action();
                          }
                        }}
                        className={`
                          w-full flex items-center justify-between px-2.5 py-2 rounded-sm text-body-sm
                          font-medium transition-colors duration-150 cursor-pointer text-left
                          ${isActive
                            ? 'bg-brand-50 text-brand-800 font-semibold border border-brand-200/60 shadow-xs'
                            : 'text-charcoal-700 hover:bg-canvas-subtle hover:text-charcoal-900 border border-transparent'
                          }
                        `}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`${isActive ? 'text-brand-600' : 'text-charcoal-500'} shrink-0`}>
                            {item.icon}
                          </span>
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </div>

                        {!collapsed && item.badge && (
                          <span
                            className={`
                              text-[10px] px-1.5 py-0.2 rounded-xs font-semibold
                              ${isActive
                                ? 'bg-brand-200/80 text-brand-900'
                                : item.isFuture
                                  ? 'bg-canvas-muted text-charcoal-500 border border-surface-border'
                                  : 'bg-brand-100 text-brand-800'
                              }
                            `}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );

                    return collapsed ? (
                      <Tooltip key={item.id} content={item.label} position="right">
                        {navItemContent}
                      </Tooltip>
                    ) : (
                      navItemContent
                    );
                  })}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Profile Pill - Pinned at bottom outside scroll area */}
      <div className="shrink-0 p-3 border-t border-surface-border bg-canvas-subtle/30">
        {!collapsed ? (
          <button
            type="button"
            onClick={() => {
              navigate('/onboarding/review');
              onItemClick?.();
            }}
            className="w-full flex items-center justify-between p-1.5 rounded-md hover:bg-canvas-subtle border border-transparent hover:border-surface-border transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 truncate">
              <div className="w-8 h-8 rounded-full bg-brand-100 border border-brand-200 text-brand-800 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                {userProfile.avatar ? (
                  <img src={userProfile.avatar} alt={userProfile.fullName || 'User'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  userProfile.avatarInitials || 'U'
                )}
              </div>
              <div className="flex flex-col truncate">
                <span className="text-body-sm font-semibold text-charcoal-900 truncate leading-none">
                  {userProfile.fullName || userProfile.email || 'SkillSetu User'}
                </span>
                <span className="text-[11px] text-charcoal-500 mt-1 truncate">
                  {userProfile.currentRole || 'SkillSetu Member'}
                </span>
              </div>
            </div>
          </button>
        ) : (
          <div className="flex justify-center">
            <Tooltip content={`${userProfile.fullName || 'User'} (${userProfile.currentRole || 'SkillSetu Member'})`} position="right">
              <button
                type="button"
                onClick={() => {
                  navigate('/onboarding/review');
                  onItemClick?.();
                }}
                className="w-8 h-8 rounded-full bg-brand-100 border border-brand-200 text-brand-800 flex items-center justify-center font-bold text-xs cursor-pointer hover:ring-2 hover:ring-brand-400 transition-all overflow-hidden"
              >
                {userProfile.avatar ? (
                  <img src={userProfile.avatar} alt={userProfile.fullName || 'User'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  userProfile.avatarInitials || 'U'
                )}
              </button>
            </Tooltip>
          </div>
        )}
      </div>
    </aside>
  );
};

export default DashboardSidebar;
