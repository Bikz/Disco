import { useState } from 'react';

import { canPerform } from '../../core/authorization';
import type {
  CloudProject,
  CloudRole,
  CloudViewerContext,
} from '../../lib/types';

const roleOptions: CloudRole[] = ['admin', 'publisher', 'editor', 'viewer'];

export function WorkspaceAccessPanel(props: {
  authMode: 'demo' | 'hosted';
  onInviteWorkspaceMember: (payload: {
    name: string;
    email: string;
    role: CloudRole;
  }) => Promise<void>;
  onUpdateWorkspaceMemberRole: (
    memberId: string,
    payload: {
      role: CloudRole;
    },
  ) => Promise<void>;
  project: CloudProject;
  viewer: CloudViewerContext;
}) {
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CloudRole>('viewer');
  const canManageAccess = canPerform(
    props.viewer.membership.role,
    'project.setup',
  );

  return (
    <section className="surface-grid surface-grid--foundation">
      <article className="writeback-card">
        <strong>Workspace access</strong>
        <p className="writeback-card__meta">
          Keep project ownership visible and make role changes explicit before
          team review expands further.
        </p>
        <div className="settings-form settings-form--stacked">
          <div className="settings-form__pair">
            <div className="settings-form__meta">
              <span className="settings-form__label">Workspace</span>
              <strong>{props.viewer.workspace.name}</strong>
            </div>
            <div className="settings-form__meta">
              <span className="settings-form__label">Access mode</span>
              <strong>
                {props.authMode === 'hosted' ? 'Hosted auth' : 'Demo fallback'}
              </strong>
            </div>
          </div>
          <div className="workspace-member-list">
            {props.project.workspaceMembers.map((member) => (
              <div className="workspace-member-row" key={member.id}>
                <div className="workspace-member-row__identity">
                  <strong>{member.name}</strong>
                  <span>
                    {member.email} · {member.status}
                  </span>
                </div>
                <label className="settings-form__field workspace-member-row__role">
                  <span>Role</span>
                  <select
                    disabled={!canManageAccess}
                    onChange={(event) =>
                      void props.onUpdateWorkspaceMemberRole(member.id, {
                        role: event.target.value as CloudRole,
                      })
                    }
                    value={member.role}
                  >
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          </div>
        </div>

        <form
          className="settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            void props.onInviteWorkspaceMember({
              name: inviteName,
              email: inviteEmail,
              role: inviteRole,
            });
            setInviteName('');
            setInviteEmail('');
            setInviteRole('viewer');
          }}
        >
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Name</span>
              <input
                disabled={!canManageAccess}
                onChange={(event) => setInviteName(event.target.value)}
                placeholder="Taylor"
                type="text"
                value={inviteName}
              />
            </label>
            <label className="settings-form__field">
              <span>Email</span>
              <input
                disabled={!canManageAccess}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="taylor@acme.test"
                type="email"
                value={inviteEmail}
              />
            </label>
          </div>
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Role</span>
              <select
                disabled={!canManageAccess}
                onChange={(event) =>
                  setInviteRole(event.target.value as CloudRole)
                }
                value={inviteRole}
              >
                {roleOptions.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
            <div className="settings-form__meta">
              <span className="settings-form__label">Review policy</span>
              <strong>
                {props.project.drafts[0]?.reviewPolicy ?? 'single-approval'}
              </strong>
              <span>
                Invite teammates before expanding review requirements.
              </span>
            </div>
          </div>
          <div className="settings-form__actions">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                !canManageAccess || !inviteName.trim() || !inviteEmail.trim()
              }
              type="submit"
            >
              Invite teammate
            </button>
          </div>
        </form>
      </article>
    </section>
  );
}
