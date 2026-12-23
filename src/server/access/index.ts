/**
 * The access rules. All Group data is read and written through this module, and nothing else
 * imports the Group tables. Each function takes the caller's user id and refuses with
 * `AccessDenied`. Only `openInvitation` also answers someone who is not signed in. Every rule has an integration test for the allowed and the refused case.
 */
export {
  activityInput,
  allowedChanges,
  cancelActivity,
  ChangeClosed,
  editActivity,
  listActivities,
  proposeActivity,
  readActivity,
  restoreActivity,
  StartsInPast,
  type ActivityChange,
  type ActivityInput,
  type Illustration,
} from "./activities";
export { deleteExpiredDemos, openDemoGroup, viewAs } from "./demo-groups";
export {
  createGroup,
  groupInput,
  listGroups,
  listMembers,
  memberName,
  readGroup,
  type GroupInput,
} from "./groups";
export {
  allowsInvitation,
  createInvitation,
  INVITATION_DAYS,
  InvitationClosed,
  joinGroup,
  openInvitation,
  readInvitation,
  revokeInvitation,
} from "./invitations";
export { followGroup } from "./live";
export { AccessDenied, type Membership } from "./membership";
export { allowedVoters, castVote, VotingClosed, type VoteAnswer } from "./votes";
