# Identity and Access Management (IAM)

IAM brings people into IdamBox from the customer's workforce records, keeps their status current and removes their access when they leave. midPoint decides the changes, Strapi holds the IdamBox Users, and Keycloak signs people in. Code: `apps/backend/src/iam/`, `apps/backend/src/keycloak/` and `docker/midpoint/`.

## Language

**Identity Source**:
The customer's authoritative record of its workforce, typically the HR system, from which people are brought into IdamBox. An IdamBox User that came from one carries that source.
_Avoid_: HR feed, Source system, Hub (the identity engine is not an Identity Source)

**Identity engine**:
The IAM component (midPoint) that reads Identity Sources, decides each person's joiner, mover and leaver changes, and provisions IdamBox Users. It is not an Identity Source and not an IdamBox Role.
_Avoid_: Hub, Identity Source, IdP (Keycloak authenticates; it is not the identity engine)

**Identity**:
A person as the identity engine holds them, linking their Identity Source records to their IdamBox User.
_Avoid_: User, Account (when meaning the person across systems)

**IdamBox User**:
A person's (or a service's) record inside IdamBox (`IdamBoxUser`), which holds their status and IdamBox Roles. An Identity has at most one.
_Avoid_: Account (in product copy), Identity

**Sourced user, Manual user**:
An IdamBox User provisioned from an Identity Source, and one created inside IdamBox. A sourced user's identity attributes and status belong to its Identity Source and are read-only in IdamBox; its IdamBox Roles are always granted inside IdamBox. A manual user is never changed by an Identity Source.
_Avoid_: Synced user, Local user, Imported user

**Joiner, Mover, Leaver**:
The three changes the identity engine acts on: a person starts, changes job or details, or leaves. A leaver's IdamBox User becomes inactive and is never deleted.
_Avoid_: New user, Deleted user

**Source service user**:
The IdamBox User that one Identity Source uses to call the SCIM interface. It holds the Identity Provisioning Role alone, never a birthright Role, and changes only users of its own source.
_Avoid_: API user, Service account (Keycloak's term)

**Keycloak sync**:
The background work that carries an IdamBox User's status to Keycloak after the change has committed in Strapi. It runs on the platform job runner.
_Avoid_: Outbox (the retired mechanism), Provisioning (the account creation inside the user write, ADR 0002)
