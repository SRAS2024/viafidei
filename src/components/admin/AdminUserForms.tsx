import type { AdminUser } from "@prisma/client";

import { MAX_NAME } from "@/lib/admin/directory-rules";
import { ROLE_CHOICES } from "@/lib/admin/permissions";

/** The fields Add admin and an admin's own page share. Plain form posts: no script needed. */

export function DetailsFields({
  idPrefix,
  user,
}: {
  idPrefix: string;
  user?: Pick<AdminUser, "firstName" | "lastName" | "email">;
}) {
  return (
    <>
      <label htmlFor={`${idPrefix}-first`}>First name</label>
      <input
        id={`${idPrefix}-first`}
        name="firstName"
        className="field"
        maxLength={MAX_NAME}
        autoComplete="off"
        defaultValue={user?.firstName}
        required
      />
      <label htmlFor={`${idPrefix}-last`}>Last name</label>
      <input
        id={`${idPrefix}-last`}
        name="lastName"
        className="field"
        maxLength={MAX_NAME}
        autoComplete="off"
        defaultValue={user?.lastName}
        required
      />
      <label htmlFor={`${idPrefix}-email`}>Email address</label>
      <input
        id={`${idPrefix}-email`}
        name="email"
        type="email"
        className="field"
        maxLength={254}
        autoCapitalize="none"
        autoComplete="off"
        aria-describedby={`${idPrefix}-email-help`}
        defaultValue={user?.email ?? undefined}
        required
      />
      <p className="admin__hint" id={`${idPrefix}-email-help`}>
        They sign in with it, and their links and sign-in codes go there.
      </p>
    </>
  );
}

export function RoleFields({ idPrefix, role }: { idPrefix: string; role?: string }) {
  return (
    <fieldset className="admin-users__roles">
      <legend>Role</legend>
      {ROLE_CHOICES.map((choice) => {
        const id = `${idPrefix}-role-${choice.value.toLowerCase()}`;
        return (
          <div key={choice.value} className="admin-users__choice">
            <input
              type="radio"
              id={id}
              name="role"
              value={choice.value}
              defaultChecked={role === choice.value}
              aria-describedby={`${id}-help`}
              required
            />
            <label htmlFor={id}>{choice.label}</label>
            <p id={`${id}-help`}>{choice.description}</p>
          </div>
        );
      })}
    </fieldset>
  );
}
