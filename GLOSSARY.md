# Postific

Postific is a social media management app. A **Workspace** connects social accounts, creates and schedules posts, answers the audience, and reads results. Use these words in code, tickets, ADRs and docs. Detail lives in `product-discovery/05-architecture/domain-model.md`.

## Language

### Workspace and people

**Workspace**:
The organizational unit that owns connected accounts, posts and settings (BC-02).
_Avoid_: Team, org, tenant

**Member**:
A user with a **Role** in one **Workspace**. Status is pending, active or removed.
_Avoid_: Collaborator

**Role**:
What a **Member** may do: Owner, Admin or Creator (ADR-074). The UI shows Owner as "Account Owner".
_Avoid_: Permission level

**Invitation**:
A pending offer to join a **Workspace**. It ends as accepted, revoked or expired.
_Avoid_: Invite link

**Connected Account**:
A social media account linked to a **Workspace** on one **Platform**.
_Avoid_: Channel, profile

**Platform**:
A social network Postific publishes to, such as Instagram, Facebook or TikTok.
_Avoid_: Network

### Publishing

**Post**:
A unit of content that will be or has been published (aggregate root of BC-03).
_Avoid_: Article, update

**Post Target**:
One publication target of a **Post** on one **Connected Account**.
_Avoid_: Destination

**Content Format**:
The form a **Post Target** takes on its **Platform**: post, reel, story or pin (ADR-039).
_Avoid_: Media type

**Content Status**:
Where a **Post** is in its life: draft, in review, ready to schedule, scheduled, published, failed or imported.
_Avoid_: State

**Draft**:
A **Post** that is not scheduled or published yet.
_Avoid_: Unsaved post

**Schedule**:
Fixing a future publish time for a **Post**.
_Avoid_: Queue

**Imported Post**:
A **Post** created directly on the **Platform** and pulled in. It is terminal and immutable (ADR-093).
_Avoid_: Synced post

**Safety Check**:
The pre-publish validation of a **Post**. Tier 2 is a planned feature.
_Avoid_: Lint, validator

**Created Via**:
Where a **Post** came from: the app or MCP.
_Avoid_: Source

### Audience and results

**Inbox Item**:
A comment or reply from the audience that enters the inbox (BC-05, ADR-040).
_Avoid_: Message, notification

**Reply**:
A response sent from Postific to an **Inbox Item**. The incoming message is a Comment, not a Reply.

**Post Metrics**:
Performance numbers of one **Post** on one **Platform** (BC-06).
_Avoid_: Stats

**Workspace Snapshot**:
The analytics summary of a **Workspace** for a period.
_Avoid_: Report

### Other contexts

**Media Item**:
A file uploaded to a **Workspace** and attached to **Post Targets** (BC-08).
_Avoid_: Asset, attachment

**Start Page**:
A public shareable page with links (BC-07).
_Avoid_: Link-in-bio, landing page

**MCP Grant**:
The permission a **Member** gives one AI client for one **Workspace** (BC-04, ADR-138).
_Avoid_: Token, API key

**Notification**:
One in-app notification for one user (BC-09).
_Avoid_: Alert

### Architecture

**Bounded Context (BC)**:
A domain boundary, BC-01 to BC-10. Its code lives in `apps/web/src/domains/<name>/`.
_Avoid_: Module, feature area

**Outstand**:
The external service that talks to the social networks for Postific.
_Avoid_: The API

**ACL**:
The anti-corruption layer that translates **Outstand** into domain language (ADR-119).
_Avoid_: Adapter wrapper
